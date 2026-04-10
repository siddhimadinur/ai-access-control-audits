import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { parseCSV, autoDetectMappings, detectImportType } from "@/lib/csv-parser";

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const file = formData.get("file") as File | null;
    const importType = formData.get("type") as string | null;
    const name = formData.get("name") as string | null;

    if (!file) {
      return NextResponse.json({ error: "No file provided" }, { status: 400 });
    }
    const content = await file.text();
    const { headers, rows } = parseCSV(content);

    if (headers.length === 0 || rows.length === 0) {
      return NextResponse.json({ error: "CSV file is empty or invalid" }, { status: 400 });
    }

    // Auto-detect type from headers, use provided type as fallback
    const detectedType = detectImportType(headers);
    const finalType = detectedType || importType;

    if (!finalType || !["ROLES", "TICKETS", "TERMINATIONS"].includes(finalType)) {
      return NextResponse.json(
        { error: "Could not detect import type. Please select one manually." },
        { status: 400 }
      );
    }

    // Create import record
    const importRecord = await prisma.import.create({
      data: {
        name: name || file.name,
        source: "CSV",
        type: finalType,
        rawFileName: file.name,
        status: "PENDING_MAPPING",
      },
    });

    // Store all rows as RawRows
    await prisma.rawRow.createMany({
      data: rows.map((row, index) => ({
        importId: importRecord.id,
        data: JSON.stringify(row),
        rowIndex: index,
      })),
    });

    // Auto-detect column mappings
    const suggestions = autoDetectMappings(
      headers,
      finalType as "ROLES" | "TICKETS" | "TERMINATIONS"
    );

    return NextResponse.json({
      importId: importRecord.id,
      importType: finalType,
      detectedType: detectedType,
      headers,
      sampleRows: rows.slice(0, 5),
      suggestions,
      totalRows: rows.length,
    });
  } catch (error) {
    console.error("CSV import error:", error);
    return NextResponse.json(
      { error: "Failed to process CSV file" },
      { status: 500 }
    );
  }
}
