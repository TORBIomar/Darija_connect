import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
  PayloadTooLargeException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { Request, Response } from 'express';
import { AiUnavailableException } from '../../modules/ai-orchestration/ai-unavailable.exception';

@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(GlobalExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let message: string | string[] = 'Une erreur interne est survenue.';

    if (exception instanceof PayloadTooLargeException) {
      status = exception.getStatus();
      message = `Fichier trop lourd : ${process.env.MAX_UPLOAD_SIZE_MB ?? 8} Mo au plus.`;
    } else if (exception instanceof HttpException) {
      status = exception.getStatus();
      const body = exception.getResponse();
      if (typeof body === 'string') {
        message = body;
      } else if (
        typeof body === 'object' &&
        body !== null &&
        'message' in body
      ) {
        const msg = (body as { message: unknown }).message;
        message =
          typeof msg === 'string' || Array.isArray(msg)
            ? (msg as string | string[])
            : exception.message;
      } else {
        message = exception.message;
      }
    } else if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      if (exception.code === 'P2025') {
        status = HttpStatus.NOT_FOUND;
        message = 'Ressource introuvable.';
      } else if (exception.code === 'P2002') {
        status = HttpStatus.CONFLICT;
        message = 'Cette ressource existe déjà (doublon détecté).';
      } else if (exception.code === 'P2003') {
        status = HttpStatus.BAD_REQUEST;
        message = 'Référence relationnelle invalide.';
      }
    }

    if (exception instanceof AiUnavailableException) {
      this.logger.error(
        `Modèle indisponible sur ${request.method} ${request.url} : ${exception.detail}`,
      );
    }

    // Toute panne imprevue laisse une trace, y compris une erreur de base inconnue.
    if (
      status === HttpStatus.INTERNAL_SERVER_ERROR &&
      !(exception instanceof HttpException)
    ) {
      this.logger.error(
        `Erreur non gérée sur ${request.method} ${request.url}`,
        exception instanceof Error ? exception.stack : String(exception),
      );
    }

    response.status(status).json({
      statusCode: status,
      message,
      path: request.url,
      timestamp: new Date().toISOString(),
    });
  }
}
