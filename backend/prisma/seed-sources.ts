import type { PrismaClient } from '@prisma/client';

/**
 * Portails officiels, sans contenu de procedure : les documents doivent etre
 * importes depuis ces sites, jamais rediges ici.
 */
export const OFFICIAL_SOURCES = [
  {
    name: 'Portail national des procédures et formalités administratives',
    organization:
      'Ministère de la Transition Numérique et de la Réforme de l’Administration',
    officialUrl: 'https://www.idarati.ma',
    domain: 'orientation',
  },
  {
    name: 'Portail national des réclamations (Chikaya)',
    organization:
      'Ministère de la Transition Numérique et de la Réforme de l’Administration',
    officialUrl: 'https://www.chikaya.ma',
    domain: 'orientation',
  },
  {
    name: 'Portail de la carte nationale d’identité électronique',
    organization: 'Direction Générale de la Sûreté Nationale',
    officialUrl: 'https://www.cnie.ma',
    domain: 'documents_courants',
  },
] as const;

/** Ajoute les sources manquantes sans toucher a celles deja presentes. */
export async function seedSources(prisma: PrismaClient): Promise<number> {
  const { count } = await prisma.officialSource.createMany({
    data: OFFICIAL_SOURCES.map((source) => ({
      ...source,
      verified: true,
      lastReviewedAt: new Date(),
    })),
    skipDuplicates: true,
  });
  return count;
}
