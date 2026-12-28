import { ServiceUnavailableException } from '@nestjs/common';

/** Panne du modele : la cause technique va au journal, jamais a l'usager. */
export class AiUnavailableException extends ServiceUnavailableException {
  constructor(readonly detail: string) {
    super(
      "L'assistant ne répond pas pour le moment. Réessayez dans une minute.",
    );
  }
}
