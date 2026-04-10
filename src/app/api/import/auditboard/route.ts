import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import {
  AuditBoardClient,
  mapAuditBoardTicket,
} from "@/lib/auditboard-client";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { baseUrl, apiKey } = body as {
      baseUrl: string;
      apiKey: string;
    };

    if (!baseUrl || !apiKey) {
      return NextResponse.json(
        { error: "baseUrl and apiKey are required" },
        { status: 400 }
      );
    }

    const client = new AuditBoardClient({ baseUrl, apiKey });

    // Test connection first
    const connected = await client.testConnection();
    if (!connected) {
      return NextResponse.json(
        { error: "Failed to connect to AuditBoard. Check your URL and API key." },
        { status: 400 }
      );
    }

    // Fetch all tickets
    const tickets = await client.fetchAllTickets();

    if (tickets.length === 0) {
      return NextResponse.json(
        { error: "No tickets found in AuditBoard" },
        { status: 404 }
      );
    }

    // Create import record
    const importRecord = await prisma.import.create({
      data: {
        name: `AuditBoard Import (${tickets.length} tickets)`,
        source: "AUDITBOARD",
        type: "TICKETS",
        status: "PENDING_MAPPING",
      },
    });

    // Store raw rows
    await prisma.rawRow.createMany({
      data: tickets.map((ticket, index) => ({
        importId: importRecord.id,
        data: JSON.stringify(ticket),
        rowIndex: index,
      })),
    });

    // Auto-map since AuditBoard has a known schema
    const mapped = tickets.map((t) => mapAuditBoardTicket(t));
    const headers = mapped.length > 0 ? Object.keys(mapped[0]) : [];

    // Create auto-mappings (1:1 since we control the field names)
    const mappings = headers.map((h) => ({
      importId: importRecord.id,
      sourceColumn: h,
      targetField: h,
    }));

    await prisma.columnMapping.createMany({ data: mappings });

    // Materialize tickets directly
    for (const ticketData of mapped) {
      if (!ticketData.ticketId) continue;

      // Try to find linked people
      const requester = ticketData.requesterName
        ? await prisma.person.findFirst({
            where: {
              OR: [
                { name: ticketData.requesterName },
                { employeeId: ticketData.requesterId || "__none__" },
              ],
            },
          })
        : null;

      const approver = ticketData.approverName
        ? await prisma.person.findFirst({
            where: {
              OR: [
                { name: ticketData.approverName },
                { employeeId: ticketData.approverId || "__none__" },
              ],
            },
          })
        : null;

      const beneficiary = ticketData.beneficiaryName
        ? await prisma.person.findFirst({
            where: {
              OR: [
                { name: ticketData.beneficiaryName },
                { employeeId: ticketData.beneficiaryId || "__none__" },
              ],
            },
          })
        : null;

      await prisma.ticket.create({
        data: {
          ticketId: ticketData.ticketId,
          requesterId: requester?.id || null,
          approverId: approver?.id || null,
          beneficiaryId: beneficiary?.id || null,
          requestedRole: ticketData.requestedRole || null,
          requestedAccess: ticketData.requestedAccess || null,
          justification: ticketData.justification || null,
          status: ticketData.status || null,
          createdDate: ticketData.createdDate
            ? new Date(ticketData.createdDate)
            : null,
          resolvedDate: ticketData.resolvedDate
            ? new Date(ticketData.resolvedDate)
            : null,
          importId: importRecord.id,
        },
      });
    }

    // Mark as mapped since AuditBoard skips manual mapping
    await prisma.import.update({
      where: { id: importRecord.id },
      data: { status: "MAPPED" },
    });

    return NextResponse.json({
      importId: importRecord.id,
      totalTickets: tickets.length,
    });
  } catch (error) {
    console.error("AuditBoard import error:", error);
    const message =
      error instanceof Error ? error.message : "Failed to import from AuditBoard";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
