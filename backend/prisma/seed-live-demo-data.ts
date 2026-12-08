import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { seedAdditionalDemoIncidents } from '../src/modules/demo/seed-scenario';

// Add only the labeled synthetic incident exercise data. This is intentionally
// separate from the full seed so it never resets inventory or operational records.
const prisma = new PrismaClient();

async function main() {
  const coordinator = await prisma.user.findUnique({ where: { email: 'coordinator@resqnet.demo' }, select: { id: true } });
  const summary = await seedAdditionalDemoIncidents(prisma, coordinator?.id);
  console.log('Synthetic demo activity loaded:', summary);
}

main()
  .catch((err) => {
    console.error('Demo activity seed failed:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
