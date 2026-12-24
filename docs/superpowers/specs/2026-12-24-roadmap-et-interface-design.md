# Roadmap et interface « dossier » : conception

## Pourquoi

DarijaConnect aide des citoyens à préparer une démarche administrative, souvent
depuis un téléphone. Deux choses l'en empêchent : des réponses peuvent s'appuyer
sur des sources trop faibles, et l'interface expose le fonctionnement interne
(codes de statut, latence, scores) au lieu d'aider à constituer un dossier.

## Périmètre

**Backend** : les six points de `further-improvement/README.md`, plus :

- l'option « Darija (Arabizi) », refusée par la validation dans Parcours et Expliquer ;
- le filtrage des données personnelles dans la recherche de Parcours ;
- la validation de `targetLang` et `question` sur l'envoi de fichier.

**Interface** : quatre pages citoyennes (Question, Dossier, Document, Sources) et une
page Admin séparée ; historique fonctionnel ; avis sur les réponses ; envoi de fichier.

**Hors périmètre** : assistant vocal, comptes utilisateurs, déploiement.

## Décisions backend

| Sujet | Décision |
|---|---|
| Seuil RAG | `similarity` (cosinus) est séparé de `score` (classement). Tout passage sous `RAG_MIN_SIMILARITY` est écarté avant d'atteindre le modèle. |
| Historique | Les 10 derniers messages, remis dans l'ordre chronologique. |
| Session | `x-session-id` obligatoire pour lire, écrire, supprimer et noter. Réponse 404 sinon, pour ne pas révéler qu'une conversation existe. L'identifiant n'est plus accepté dans l'URL, où il finirait dans les journaux. |
| Langue | Une seule fonction décide de la langue de réponse. La direction suit la langue ; pour l'arabizi et les textes mixtes, elle suit l'écriture réellement utilisée. |
| Seed | Portails officiels uniquement, sans contenu de procédure. Relancer le script n'écrase pas les modifications faites par un administrateur. |

Approches écartées : garder un score unique et relever le seuil (le problème reste,
déplacé) ; cookies de session (demandent HTTPS et `SameSite` entre deux origines pour
un gain faible sur un projet académique).

## Décisions d'interface

**Principe** : un formulaire administratif marocain est bilingue, français à gauche et
arabe en miroir à droite. Chaque titre de page reprend cette disposition.

| Jeton | Clair | Rôle |
|---|---|---|
| `papier` | `#e7ecf2` | fond |
| `feuille` | `#ffffff` | surface de travail |
| `encre` | `#17203a` | texte |
| `gris` | `#54607a` | texte secondaire |
| `cachet` | `#2b3d9b` | encre de tampon : actions, liens |
| `chemise` | `#f2c4cd` | chemise cartonnée, réservée au dossier |

- Une seule police, Readex Pro, dessinée pour l'arabe et le latin.
- L'audace est concentrée sur la chemise rose du dossier. Le reste est neutre.
- Pas de dégradé, de flou, de badge arrondi décoratif ni de grille de cartes identiques.
- Aucun code interne visible : un statut est une phrase.
- Sources à côté de la réponse sur grand écran, dessous sur mobile.
- Mobile : navigation en bas, cibles tactiles de 44 px minimum.

## Tests

- Tests unitaires : langue, données personnelles, sélection des passages, parcours, explication.
- Tests e2e : vraies requêtes SQL sur PostgreSQL embarqué (PGlite + pgvector), sans
  Docker. Seuls le LLM et les embeddings sont remplacés par des doublures.
- Frontend : Vitest pour la session, l'API et les textes de statut.

## Points de vigilance

1. Passage avec forte correspondance de mots mais faible cosinus : écarté.
2. Conversation d'une autre session : 404 en lecture, écriture, suppression et avis.
3. Langue `auto` : ne doit pas être traitée comme une langue forcée.
4. Réponse du modèle illisible pour un parcours : « sources insuffisantes », pas un dossier vide.
5. Avertissement de données personnelles : pas d'identifiant de message, donc pas d'avis possible.
