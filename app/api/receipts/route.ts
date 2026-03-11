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

  const receipts = await prisma.receipt.findMany({
    where,
    include: { crewMember: { select: { name: true } } },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json(receipts);
}

export async function POST(request: NextRequest) {
  const body = await request.json();
  const { vendor, amount, date, category, description, confidence, imageData, crewMemberId, companyId } = body;

  if (!vendor || !date || !category || !crewMemberId || !companyId) {
    return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
  }

  const receipt = await prisma.receipt.create({
    data: {
      vendor,
      amount: Number(amount),
      date,
      category,
      description: description || null,
      confidence: confidence || "manual",
      imageData: imageData || null,
      crewMemberId: Number(crewMemberId),
      companyId: Number(companyId),
    },
    include: { crewMember: { select: { name: true } } },
  });

  return NextResponse.json(receipt, { status: 201 });
}
