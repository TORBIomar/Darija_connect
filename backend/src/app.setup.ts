import { type INestApplication, ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { GlobalExceptionFilter } from './common/filters/http-exception.filter';

/** Configuration HTTP commune au serveur et aux tests e2e. */
export function configureHttp(app: INestApplication): void {
  app.setGlobalPrefix('api/v1');
  app.useGlobalFilters(new GlobalExceptionFilter());
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
}

/**
 * Documentation Swagger, en developpement seulement. Si NODE_ENV est oublie sur
 * un serveur, elle reste absente.
 */
export function configureDocs(app: INestApplication): void {
  if (process.env.NODE_ENV !== 'development') return;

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
}
