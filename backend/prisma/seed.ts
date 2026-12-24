import { PrismaClient } from '@prisma/client';
import { OFFICIAL_SOURCES, seedSources } from './seed-sources';

const prisma = new PrismaClient();

seedSources(prisma)
  .then((added) => {
    console.log(
      `Sources ajoutées : ${added}. Déjà présentes : ${OFFICIAL_SOURCES.length - added}.`,
    );
  })
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
