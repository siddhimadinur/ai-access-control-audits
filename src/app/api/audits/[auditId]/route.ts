import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ auditId: string }> }
) {
  const { auditId } = await params;

  const auditRun = await prisma.auditRun.findUnique({
    where: { id: auditId },
    include: {
      findings: {
        include: {
          person: { select: { id: true, name: true, jobTitle: true } },
          roleAssignment: { select: { id: true, roleName: true, roleLevel: true } },
          ticket: { select: { id: true, ticketId: true } },
        },
        orderBy: [{ severity: "asc" }, { createdAt: "desc" }],
      },
    },
  });

  if (!auditRun) {
    return NextResponse.json({ error: "Audit run not found" }, { status: 404 });
  }

  return NextResponse.json(auditRun);
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ auditId: string }> }
) {
  const { auditId } = await params;
  const body = await req.json();
  const { findingId, status } = body;

  if (!findingId || !status) {
    return NextResponse.json({ error: "findingId and status required" }, { status: 400 });
  }

  const finding = await prisma.auditFinding.update({
    where: { id: findingId, auditRunId: auditId },
    data: { status },
  });

  return NextResponse.json(finding);
}
