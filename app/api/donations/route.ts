import { NextRequest, NextResponse } from "next/server";
import { prisma } from "../../../lib/prisma";

export async function GET(request: NextRequest) {
  const companyId = request.nextUrl.searchParams.get("companyId");
  const crewMemberId = request.nextUrl.searchParams.get("crewMemberId");

  if (!companyId) {
    return NextResponse.json({ error: "companyId is required" }, { status: 400 });
  }

  const where: any = { companyId: Number(companyId) };
  if (crewMemberId) {
    where.crewMemberId = Number(crewMemberId);
  }

  const donations = await prisma.donation.findMany({
    where,
    include: { crewMember: { select: { name: true } } },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json(donations);
}

export async function POST(request: NextRequest) {
  const body = await request.json();
  const { weight, job, notes, date, crewMemberId, companyId } = body;

  if (!weight || !date || !crewMemberId || !companyId) {
    return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
  }

  const donation = await prisma.donation.create({
    data: {
      weight: Number(weight),
      job: job || null,
      notes: notes || null,
      date,
      crewMemberId: Number(crewMemberId),
      companyId: Number(companyId),
    },
    include: { crewMember: { select: { name: true } } },
  });

  return NextResponse.json(donation, { status: 201 });
}
