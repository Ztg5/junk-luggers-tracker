import { NextRequest, NextResponse } from "next/server";
import { prisma } from "../../../../lib/prisma";

export async function GET(request: NextRequest) {
  const companyId = request.nextUrl.searchParams.get("companyId");
  const type = request.nextUrl.searchParams.get("type") || "receipts";
  const dateFrom = request.nextUrl.searchParams.get("dateFrom");
  const dateTo = request.nextUrl.searchParams.get("dateTo");

  if (!companyId) {
    return NextResponse.json({ error: "companyId is required" }, { status: 400 });
  }

  const where: any = { companyId: Number(companyId) };
  if (dateFrom || dateTo) {
    where.date = {};
    if (dateFrom) where.date.gte = dateFrom;
    if (dateTo) where.date.lte = dateTo;
  }

  let csv = "";

  if (type === "receipts") {
    const receipts = await prisma.receipt.findMany({
      where,
      include: { crewMember: { select: { name: true } } },
      orderBy: { date: "desc" },
    });

    csv = "Date,Vendor,Amount,Category,Description,Crew Member\n";
    for (const r of receipts) {
      csv += `"${r.date}","${r.vendor}","${r.amount}","${r.category}","${r.description || ""}","${r.crewMember.name}"\n`;
    }
  } else {
    const donations = await prisma.donation.findMany({
      where,
      include: { crewMember: { select: { name: true } } },
      orderBy: { date: "desc" },
    });

    csv = "Date,Weight (lbs),Job/Tag,Notes,Crew Member\n";
    for (const d of donations) {
      csv += `"${d.date}","${d.weight}","${d.job || ""}","${d.notes || ""}","${d.crewMember.name}"\n`;
    }
  }

  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv",
      "Content-Disposition": `attachment; filename="${type}-export-${new Date().toISOString().slice(0, 10)}.csv"`,
    },
  });
}
