import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types';
import { configureDocs } from '../src/app.setup';

describe('Documentation Swagger', () => {
  const initialEnv = process.env.NODE_ENV;
  let app: INestApplication<App>;

  const start = async (nodeEnv?: string) => {
    if (nodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = nodeEnv;
    const moduleRef = await Test.createTestingModule({}).compile();
    app = moduleRef.createNestApplication();
    configureDocs(app);
    await app.init();
  };

  afterEach(async () => {
    await app.close();
    process.env.NODE_ENV = initialEnv;
  });

  it('est disponible en developpement', async () => {
    await start('development');
    await request(app.getHttpServer()).get('/api/docs').expect(200);
    await request(app.getHttpServer()).get('/api/docs-json').expect(200);
  });

  it.each(['production', undefined])(
    'est absente quand NODE_ENV vaut %s',
    async (nodeEnv) => {
      await start(nodeEnv);
      for (const path of ['/api/docs', '/api/docs-json', '/api/docs-yaml']) {
        await request(app.getHttpServer()).get(path).expect(404);
      }
    },
  );
});
