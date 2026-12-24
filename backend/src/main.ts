import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { configureHttp } from './app.setup';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  app.use(helmet());
  app.enableCors({
    origin: (process.env.ALLOWED_ORIGIN ?? 'http://localhost:3000').split(','),
    methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
    credentials: true,
  });

  configureHttp(app);

  const swaggerConfig = new DocumentBuilder()
    .setTitle('DarijaConnect API')
    .setDescription(
      "API REST d'orientation citoyenne multilingue (Darija, Arabizi, Arabe, Francais) avec pipeline RAG verifie.",
    )
    .setVersion('1.0.0')
    .addApiKey(
      { type: 'apiKey', name: 'x-admin-api-key', in: 'header' },
      'admin-key',
    )
    .build();

  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('api/docs', app, document);

  const port = Number(process.env.BACKEND_PORT ?? 4000);
  await app.listen(port);
}
void bootstrap();
