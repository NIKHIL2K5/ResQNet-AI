import 'dotenv/config';
import * as argon2 from 'argon2';
import { PrismaClient, RoleName } from '@prisma/client';
import { seedRoles } from '../src/modules/demo/seed-scenario';

const prisma = new PrismaClient();

async function main() {
  const email = process.env.BOOTSTRAP_ADMIN_EMAIL?.trim().toLowerCase();
  const fullName = process.env.BOOTSTRAP_ADMIN_NAME?.trim();
  const password = process.env.BOOTSTRAP_ADMIN_PASSWORD;

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.endsWith('@resqnet.demo')) {
    throw new Error('Set BOOTSTRAP_ADMIN_EMAIL to a valid non-demo email address.');
  }
  if (!fullName || fullName.length < 2 || fullName.length > 120) {
    throw new Error('Set BOOTSTRAP_ADMIN_NAME to the administrator’s full name.');
  }
  if (!password || password.length < 14 || !/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/[0-9]/.test(password)) {
    throw new Error('Set BOOTSTRAP_ADMIN_PASSWORD to a unique password of at least 14 characters with upper, lower, and numeric characters.');
  }

  await seedRoles(prisma);

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) throw new Error(`An account already exists for ${email}; bootstrap will not change existing credentials.`);

  const activeAdminCount = await prisma.user.count({
    where: {
      deletedAt: null,
      isActive: true,
      email: { not: { endsWith: '@resqnet.demo' } },
      role: { name: RoleName.SUPER_ADMIN },
    },
  });
  if (activeAdminCount > 0) throw new Error('An active Super Admin already exists; bootstrap is only for an empty admin role.');

  const role = await prisma.role.findUnique({ where: { name: RoleName.SUPER_ADMIN } });
  if (!role) throw new Error('Super Admin role initialization failed.');

  const passwordHash = await argon2.hash(password, {
    type: argon2.argon2id,
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
  });
  await prisma.user.create({ data: { email, fullName, passwordHash, roleId: role.id, isActive: true } });
  console.log(`Initial Super Admin created for ${email}. Remove bootstrap environment variables now.`);
}

main()
  .catch((error) => {
    console.error('Admin bootstrap failed:', error instanceof Error ? error.message : 'unknown error');
    process.exitCode = 1;
  })
  .finally(async () => prisma.$disconnect());
