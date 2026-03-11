import { config } from "dotenv";
config({ path: ".env.local" });

import { PrismaClient } from "../app/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL! });
const prisma = new PrismaClient({ adapter });

async function main() {
  const company = await prisma.company.create({
    data: {
      name: "Junk Luggers",
      code: "LUGGERS",
    },
  });

  await prisma.crewMember.createMany({
    data: [
      { name: "Admin", companyId: company.id, isAdmin: true },
      { name: "Mike", companyId: company.id },
      { name: "Dave", companyId: company.id },
    ],
  });

  console.log(`Seeded company "${company.name}" (code: ${company.code}) with 3 crew members.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
