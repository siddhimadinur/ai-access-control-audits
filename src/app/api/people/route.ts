import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function GET() {
  const people = await prisma.person.findMany({
    orderBy: { name: "asc" },
    include: {
      _count: {
        select: {
          roleAssignments: true,
          findings: true,
        },
      },
      roleAssignments: {
        select: {
          id: true,
          roleName: true,
          roleLevel: true,
          assignedDate: true,
          removedDate: true,
        },
      },
    },
  });

  return NextResponse.json(people);
}
