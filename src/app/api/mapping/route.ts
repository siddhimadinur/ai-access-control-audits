import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { autoDetectMappings } from "@/lib/csv-parser";

export async function GET(req: NextRequest) {
  const importId = req.nextUrl.searchParams.get("importId");
  if (!importId) {
    return NextResponse.json({ error: "importId required" }, { status: 400 });
  }

  const importRecord = await prisma.import.findUnique({
    where: { id: importId },
  });
  if (!importRecord) {
    return NextResponse.json({ error: "Import not found" }, { status: 404 });
  }

  const rawRows = await prisma.rawRow.findMany({
    where: { importId },
    orderBy: { rowIndex: "asc" },
    take: 5,
  });

  const sampleRows = rawRows.map((r) => JSON.parse(r.data) as Record<string, string>);
  const headers = sampleRows.length > 0 ? Object.keys(sampleRows[0]) : [];

  const suggestions = autoDetectMappings(
    headers,
    importRecord.type as "ROLES" | "TICKETS" | "TERMINATIONS"
  );

  // Check for existing mappings
  const existingMappings = await prisma.columnMapping.findMany({
    where: { importId },
  });

  return NextResponse.json({
    headers,
    sampleRows,
    suggestions: existingMappings.length > 0
      ? existingMappings.map((m) => ({
          sourceColumn: m.sourceColumn,
          targetField: m.targetField,
          confidence: 1,
        }))
      : suggestions,
  });
}

interface MappingEntry {
  sourceColumn: string;
  targetField: string;
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { importId, mappings } = body as {
      importId: string;
      mappings: MappingEntry[];
    };

    if (!importId || !mappings || mappings.length === 0) {
      return NextResponse.json(
        { error: "importId and mappings are required" },
        { status: 400 }
      );
    }

    const importRecord = await prisma.import.findUnique({
      where: { id: importId },
    });

    if (!importRecord) {
      return NextResponse.json({ error: "Import not found" }, { status: 404 });
    }

    // Delete existing mappings for this import
    await prisma.columnMapping.deleteMany({ where: { importId } });

    // Save new mappings
    await prisma.columnMapping.createMany({
      data: mappings.map((m) => ({
        importId,
        sourceColumn: m.sourceColumn,
        targetField: m.targetField,
      })),
    });

    // Materialize the data
    const rawRows = await prisma.rawRow.findMany({
      where: { importId },
      orderBy: { rowIndex: "asc" },
    });

    const mappingLookup = Object.fromEntries(
      mappings.map((m) => [m.sourceColumn, m.targetField])
    );

    if (importRecord.type === "ROLES") {
      await materializeRoles(rawRows, mappingLookup, importId);
    } else if (importRecord.type === "TICKETS") {
      await materializeTickets(rawRows, mappingLookup, importId);
    } else if (importRecord.type === "TERMINATIONS") {
      await materializeTerminations(rawRows, mappingLookup, importId);
    }

    await prisma.import.update({
      where: { id: importId },
      data: { status: "MAPPED" },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Mapping error:", error);
    return NextResponse.json(
      { error: "Failed to process mappings" },
      { status: 500 }
    );
  }
}

function applyMapping(
  rawData: Record<string, string>,
  mappingLookup: Record<string, string>
): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [sourceCol, targetField] of Object.entries(mappingLookup)) {
    if (rawData[sourceCol] !== undefined && rawData[sourceCol] !== "") {
      result[targetField] = rawData[sourceCol];
    }
  }
  return result;
}

function parseDate(value: string | undefined): Date | null {
  if (!value) return null;
  const d = new Date(value);
  return isNaN(d.getTime()) ? null : d;
}

async function materializeRoles(
  rawRows: { data: string }[],
  mappingLookup: Record<string, string>,
  importId: string
) {
  for (const raw of rawRows) {
    const data = applyMapping(JSON.parse(raw.data), mappingLookup);
    if (!data.employeeName && !data.employeeId) continue;

    // Find or create person
    const person = await findOrCreatePerson(
      {
        employeeId: data.employeeId || data.employeeName,
        name: data.employeeName || data.employeeId,
        email: data.email || null,
        department: data.department || null,
        jobTitle: data.jobTitle || null,
        jobDescription: data.jobDescription || null,
        terminationDate: parseDate(data.terminationDate),
      },
      importId
    );

    // Create role assignment
    if (data.roleName) {
      await prisma.roleAssignment.create({
        data: {
          personId: person.id,
          roleName: data.roleName,
          roleLevel: data.roleLevel || null,
          assignedDate: parseDate(data.assignedDate),
          removedDate: parseDate(data.removedDate),
          importId,
        },
      });
    }
  }
}

async function materializeTickets(
  rawRows: { data: string }[],
  mappingLookup: Record<string, string>,
  importId: string
) {
  for (const raw of rawRows) {
    const data = applyMapping(JSON.parse(raw.data), mappingLookup);
    if (!data.ticketId) continue;

    // Try to link people by name or ID
    const requester = data.requesterName || data.requesterId
      ? await findPersonByNameOrId(data.requesterName, data.requesterId)
      : null;
    const approver = data.approverName || data.approverId
      ? await findPersonByNameOrId(data.approverName, data.approverId)
      : null;
    const beneficiary = data.beneficiaryName || data.beneficiaryId
      ? await findPersonByNameOrId(data.beneficiaryName, data.beneficiaryId)
      : null;

    await prisma.ticket.create({
      data: {
        ticketId: data.ticketId,
        requesterId: requester?.id || null,
        approverId: approver?.id || null,
        beneficiaryId: beneficiary?.id || null,
        requestedRole: data.requestedRole || null,
        requestedAccess: data.requestedAccess || null,
        justification: data.justification || null,
        status: data.status || null,
        createdDate: parseDate(data.createdDate),
        resolvedDate: parseDate(data.resolvedDate),
        importId,
      },
    });
  }
}

async function materializeTerminations(
  rawRows: { data: string }[],
  mappingLookup: Record<string, string>,
  importId: string
) {
  for (const raw of rawRows) {
    const data = applyMapping(JSON.parse(raw.data), mappingLookup);
    const termDate = parseDate(data.terminationDate);
    if (!termDate) continue;

    const name = data.employeeName;
    const empId = data.employeeId;

    // Find existing person and update termination date
    const person = await findPersonByNameOrId(name, empId);
    if (person) {
      await prisma.person.update({
        where: { id: person.id },
        data: { terminationDate: termDate },
      });
    } else if (name || empId) {
      // Create person with termination date if not found
      await prisma.person.create({
        data: {
          employeeId: empId || name || "",
          name: name || empId || "",
          terminationDate: termDate,
          importId,
        },
      });
    }
  }
}

async function findOrCreatePerson(
  data: {
    employeeId: string;
    name: string;
    email: string | null;
    department: string | null;
    jobTitle: string | null;
    jobDescription: string | null;
    terminationDate: Date | null;
  },
  importId: string
) {
  // Try to match by employeeId first
  let person = await prisma.person.findFirst({
    where: { employeeId: data.employeeId },
  });

  if (!person && data.email) {
    person = await prisma.person.findFirst({
      where: { email: data.email },
    });
  }

  if (!person) {
    person = await prisma.person.findFirst({
      where: { name: data.name },
    });
  }

  if (person) {
    // Update with any new information
    return prisma.person.update({
      where: { id: person.id },
      data: {
        email: data.email || person.email,
        department: data.department || person.department,
        jobTitle: data.jobTitle || person.jobTitle,
        jobDescription: data.jobDescription || person.jobDescription,
        terminationDate: data.terminationDate || person.terminationDate,
      },
    });
  }

  return prisma.person.create({
    data: {
      employeeId: data.employeeId,
      name: data.name,
      email: data.email,
      department: data.department,
      jobTitle: data.jobTitle,
      jobDescription: data.jobDescription,
      terminationDate: data.terminationDate,
      importId,
    },
  });
}

async function findPersonByNameOrId(
  name?: string,
  employeeId?: string
) {
  if (employeeId) {
    const person = await prisma.person.findFirst({
      where: { employeeId },
    });
    if (person) return person;
  }
  if (name) {
    return prisma.person.findFirst({
      where: { name },
    });
  }
  return null;
}
