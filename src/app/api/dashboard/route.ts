import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function GET() {
  const [
    totalFindings,
    findingsBySeverity,
    findingsByType,
    recentRuns,
    topPeople,
    totalPeople,
    totalRoles,
    totalTickets,
  ] = await Promise.all([
    prisma.auditFinding.count({ where: { status: "OPEN" } }),
    prisma.auditFinding.groupBy({
      by: ["severity"],
      where: { status: "OPEN" },
      _count: true,
    }),
    prisma.auditFinding.groupBy({
      by: ["auditType"],
      where: { status: "OPEN" },
      _count: true,
    }),
    prisma.auditRun.findMany({
      take: 5,
      orderBy: { startedAt: "desc" },
      include: { _count: { select: { findings: true } } },
    }),
    prisma.auditFinding.groupBy({
      by: ["personId"],
      where: { status: "OPEN", personId: { not: null } },
      _count: true,
      orderBy: { _count: { personId: "desc" } },
      take: 10,
    }),
    prisma.person.count(),
    prisma.roleAssignment.count(),
    prisma.ticket.count(),
  ]);

  // Fetch person names for top people
  const personIds = topPeople
    .map((p) => p.personId)
    .filter((id): id is string => id !== null);
  const persons = await prisma.person.findMany({
    where: { id: { in: personIds } },
    select: { id: true, name: true, jobTitle: true },
  });
  const personMap = new Map(persons.map((p) => [p.id, p]));

  return NextResponse.json({
    totalFindings,
    severityCounts: Object.fromEntries(
      findingsBySeverity.map((s) => [s.severity, s._count])
    ),
    typeCounts: Object.fromEntries(
      findingsByType.map((t) => [t.auditType, t._count])
    ),
    recentRuns: recentRuns.map((r) => ({
      id: r.id,
      status: r.status,
      startedAt: r.startedAt,
      completedAt: r.completedAt,
      findingCount: r._count.findings,
    })),
    topPeople: topPeople.map((p) => ({
      personId: p.personId,
      name: personMap.get(p.personId!)?.name || "Unknown",
      jobTitle: personMap.get(p.personId!)?.jobTitle || "",
      findingCount: p._count,
    })),
    stats: {
      totalPeople,
      totalRoles,
      totalTickets,
    },
  });
}
