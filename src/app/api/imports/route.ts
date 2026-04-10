import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function GET() {
  const imports = await prisma.import.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      _count: {
        select: { rawRows: true },
      },
    },
  });

  return NextResponse.json(imports);
}
