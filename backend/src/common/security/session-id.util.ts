import { NotFoundException } from '@nestjs/common';
import { isUUID } from 'class-validator';

export const SESSION_HEADER = 'x-session-id';

/**
 * L'identifiant de session tient lieu de preuve d'acces. Un identifiant absent
 * ou malforme donne la meme reponse qu'une conversation inexistante, pour ne
 * pas reveler lesquelles existent.
 */
export function requireSessionId(header: string | undefined): string {
  if (!header || !isUUID(header)) {
    throw new NotFoundException('Conversation introuvable.');
  }
  return header;
}
