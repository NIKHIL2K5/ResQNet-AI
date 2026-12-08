import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { seedDatabase } from '../src/modules/demo/seed-scenario';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding ResQNet AI Neon PostgreSQL database with simulated Hyderabad flood scenario...');
  const summary = await seedDatabase(prisma, { resetDemoOnly: false });
  console.log('Seed complete:', summary);
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
