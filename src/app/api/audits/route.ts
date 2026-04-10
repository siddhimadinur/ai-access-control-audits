import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auditFunctions, ALL_AUDIT_TYPES } from "@/lib/audits";
import type { AuditType } from "@/lib/audits";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const auditTypes: AuditType[] = body.auditTypes?.length
      ? body.auditTypes
      : ALL_AUDIT_TYPES;

    const auditRun = await prisma.auditRun.create({
      data: { status: "RUNNING" },
    });

    try {
      for (const type of auditTypes) {
        const auditFn = auditFunctions[type];
        if (!auditFn) continue;

        const findings = await auditFn.run(auditRun.id);

        if (findings.length > 0) {
          await prisma.auditFinding.createMany({
            data: findings.map((f) => ({
              auditRunId: f.auditRunId,
              auditType: f.auditType,
              severity: f.severity,
              personId: f.personId || null,
              roleAssignmentId: f.roleAssignmentId || null,
              ticketId: f.ticketId || null,
              summary: f.summary,
              detail: f.detail,
            })),
          });
        }
      }

      await prisma.auditRun.update({
        where: { id: auditRun.id },
        data: { status: "COMPLETED", completedAt: new Date() },
      });
    } catch (error) {
      console.error("Audit run error:", error);
      await prisma.auditRun.update({
        where: { id: auditRun.id },
        data: { status: "FAILED", completedAt: new Date() },
      });
      return NextResponse.json(
        { error: "Audit run failed", auditRunId: auditRun.id },
        { status: 500 }
      );
    }

    const result = await prisma.auditRun.findUnique({
      where: { id: auditRun.id },
      include: {
        _count: { select: { findings: true } },
      },
    });

    return NextResponse.json(result);
  } catch (error) {
    console.error("Audit error:", error);
    return NextResponse.json({ error: "Failed to start audit" }, { status: 500 });
  }
}

export async function GET() {
  const runs = await prisma.auditRun.findMany({
    orderBy: { startedAt: "desc" },
    include: {
      _count: { select: { findings: true } },
      findings: {
        select: { severity: true, auditType: true },
      },
    },
  });

  const result = runs.map((run) => {
    const severityCounts = { HIGH: 0, MEDIUM: 0, LOW: 0, INFO: 0 };
    for (const f of run.findings) {
      if (f.severity in severityCounts) {
        severityCounts[f.severity as keyof typeof severityCounts]++;
      }
    }
    return {
      id: run.id,
      status: run.status,
      startedAt: run.startedAt,
      completedAt: run.completedAt,
      totalFindings: run._count.findings,
      severityCounts,
    };
  });

  return NextResponse.json(result);
}
