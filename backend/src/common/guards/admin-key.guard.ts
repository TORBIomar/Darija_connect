import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, timingSafeEqual } from 'node:crypto';
import type { Request } from 'express';

@Injectable()
export class AdminKeyGuard implements CanActivate {
  constructor(private readonly config: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const expectedKey = this.config.get<string>('ADMIN_API_KEY') ?? '';
    if (expectedKey.length < 16) {
      throw new UnauthorizedException(
        'ADMIN_API_KEY non configurée ou trop courte côté serveur.',
      );
    }

    const req = context.switchToHttp().getRequest<Request>();
    const providedKey = req.header('x-admin-api-key');
    if (!providedKey) {
      throw new UnauthorizedException('En-tête x-admin-api-key manquant.');
    }

    const expectedDigest = createHash('sha256').update(expectedKey).digest();
    const providedDigest = createHash('sha256').update(providedKey).digest();

    if (!timingSafeEqual(expectedDigest, providedDigest)) {
      throw new UnauthorizedException('Clé administrateur invalide.');
    }
    return true;
  }
}