import { type ArgumentsHost, Logger, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AiUnavailableException } from '../src/modules/ai-orchestration/ai-unavailable.exception';
import { GlobalExceptionFilter } from '../src/common/filters/http-exception.filter';

describe('Filtre des erreurs', () => {
  function handle(exception: unknown) {
    const sent: { status?: number; body?: { message: string } } = {};
    const response = {
      status(code: number) {
        sent.status = code;
        return this;
      },
      json(body: { message: string }) {
        sent.body = body;
      },
    };
    const http = {
      getResponse: () => response,
      getRequest: () => ({ method: 'GET', url: '/test' }),
    };
    const logged: unknown[] = [];
    const spy = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation((...args: unknown[]) => void logged.push(args));
    try {
      new GlobalExceptionFilter().catch(exception, {
        switchToHttp: () => http,
      } as unknown as ArgumentsHost);
    } finally {
      spy.mockRestore();
    }
    return { ...sent, logged };
  }

  const prismaError = (code: string) =>
    new Prisma.PrismaClientKnownRequestError('Connexion fermee', {
      code,
      clientVersion: 'test',
    });

  it('laisse une trace de toute erreur 500, sans la montrer a l’usager', () => {
    for (const error of [prismaError('P1017'), new Error('Panne')]) {
      const { status, body, logged } = handle(error);
      expect(status).toBe(500);
      expect(body?.message).toBe('Une erreur interne est survenue.');
      expect(logged).toHaveLength(1);
    }
  });

  it('garde pour le journal la cause technique d’une panne du modele', () => {
    const { status, body, logged } = handle(
      new AiUnavailableException('Erreur fournisseur LLM (429) : quota'),
    );
    expect(status).toBe(503);
    expect(body?.message).toContain('Réessayez');
    expect(body?.message).not.toContain('429');
    expect(JSON.stringify(logged)).toContain('429');
  });

  it('ne journalise pas les refus attendus', () => {
    expect(handle(new NotFoundException()).logged).toHaveLength(0);
    expect(handle(prismaError('P2025'))).toMatchObject({
      status: 404,
      logged: [],
    });
  });
});
