import { PrismaClient, Role } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  const adminPasswordHash = await bcrypt.hash('Admin@1234', 10);
  const fanPasswordHash = await bcrypt.hash('Fan@1234', 10);

  await prisma.user.upsert({
    where: { email: 'admin@krikbuzz.live' },
    update: {},
    create: {
      email: 'admin@krikbuzz.live',
      name: 'Match Admin',
      passwordHash: adminPasswordHash,
      role: Role.admin,
    },
  });

  await prisma.user.upsert({
    where: { email: 'fan@krikbuzz.live' },
    update: {},
    create: {
      email: 'fan@krikbuzz.live',
      name: 'Demo Fan',
      passwordHash: fanPasswordHash,
      role: Role.fan,
    },
  });

  await prisma.match.upsert({
    where: { id: 'demo' },
    update: {},
    create: {
      id: 'demo',
      title: 'India vs Australia · T20 Live',
      teamA: 'IND',
      teamB: 'AUS',
      status: 'live',
      currentInnings: 1,
      oversLimit: 20,
    },
  });

  console.log('Seeded admin, fan, and demo match.');
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
