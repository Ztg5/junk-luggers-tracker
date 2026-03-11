import { NextRequest, NextResponse } from "next/server";
import { prisma } from "../../../../lib/prisma";

export async function POST(request: NextRequest) {
  const { code, name } = await request.json();

  if (!code || !name) {
    return NextResponse.json({ error: "Company code and name are required" }, { status: 400 });
  }

  const company = await prisma.company.findUnique({
    where: { code: code.toUpperCase() },
  });

  if (!company) {
    return NextResponse.json({ error: "Invalid company code" }, { status: 404 });
  }

  // Find existing crew member or create a new one
  let crewMember = await prisma.crewMember.findFirst({
    where: {
      companyId: company.id,
      name: { equals: name, mode: "insensitive" },
    },
  });

  if (!crewMember) {
    crewMember = await prisma.crewMember.create({
      data: {
        name,
        companyId: company.id,
      },
    });
  }

  return NextResponse.json({
    crewMember: {
      id: crewMember.id,
      name: crewMember.name,
      isAdmin: crewMember.isAdmin,
    },
    company: {
      id: company.id,
      name: company.name,
      code: company.code,
    },
  });
}
