import { NotFoundException } from '@nestjs/common';
import { isUUID } from 'class-validator';

export const SESSION_HEADER = 'x-session-id';

const SESSION_DAYS = 7;

/** Date limite d'une session utilisee maintenant : chaque usage la repousse. */
export function sessionExpiry(): Date {
  return new Date(Date.now() + SESSION_DAYS * 86_400_000);
}

/** Filtre Prisma : la session existe et n'a pas expire. */
export function activeSession(id: string) {
  return { id, expiresAt: { gt: new Date() } };
}

/**
 * L'identifiant de session tient lieu de preuve d'acces. Un identifiant absent,
 * malforme ou expire donne la meme reponse qu'une conversation inexistante, pour
 * ne pas reveler lesquelles existent.
 */
export function requireSession(header: string | undefined) {
  if (!header || !isUUID(header)) {
    throw new NotFoundException('Conversation introuvable.');
  }
  return activeSession(header);
}
