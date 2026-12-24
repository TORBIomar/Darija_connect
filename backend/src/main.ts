import { NestFactory } from '@nestjs/core';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { configureDocs, configureHttp } from './app.setup';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  app.use(helmet());
  app.enableCors({
    origin: (process.env.ALLOWED_ORIGIN ?? 'http://localhost:3000').split(','),
    methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
    credentials: true,
  });

  configureHttp(app);
  configureDocs(app);

  const port = Number(process.env.BACKEND_PORT ?? 4000);
  await app.listen(port);
}
void bootstrap();
