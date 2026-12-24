import { OFFICIAL_SOURCES, seedSources } from '../prisma/seed-sources';
import { startApp, type TestApp } from './support/app';

describe('Seed des sources (e2e)', () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await startApp();
    await t.reset();
  });
  afterAll(() => t.app.close());

  it('peut etre relance sans doublon ni ecrasement', async () => {
    await seedSources(t.prisma);
    const [first] = OFFICIAL_SOURCES;
    await t.prisma.officialSource.update({
      where: { officialUrl: first.officialUrl },
      data: { name: 'Nom corrige', verified: false },
    });

    await seedSources(t.prisma);

    expect(await t.prisma.officialSource.count()).toBe(OFFICIAL_SOURCES.length);
    const kept = await t.prisma.officialSource.findUniqueOrThrow({
      where: { officialUrl: first.officialUrl },
    });
    expect(kept).toMatchObject({ name: 'Nom corrige', verified: false });
  });
});
