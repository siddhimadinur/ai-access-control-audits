import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function POST() {
  try {
    // Delete in order to respect foreign key constraints
    await prisma.auditFinding.deleteMany();
    await prisma.auditRun.deleteMany();
    await prisma.llmCache.deleteMany();
    await prisma.ticket.deleteMany();
    await prisma.roleAssignment.deleteMany();
    await prisma.person.deleteMany();
    await prisma.columnMapping.deleteMany();
    await prisma.rawRow.deleteMany();
    await prisma.import.deleteMany();

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Reset error:", error);
    return NextResponse.json({ error: "Failed to reset" }, { status: 500 });
  }
}
