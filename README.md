# DarijaConnect

Assistant d’orientation sur les démarches administratives marocaines, en darija, arabizi, arabe et français. Les réponses s’appuient sur des documents officiels indexés (RAG) et citent leurs sources.

> Projet académique. DarijaConnect ne représente aucune administration et ne prend aucune décision administrative.

## Fonctionnalités

- Questions-réponses avec les sources officielles affichées à côté de la réponse
- Préparation de plusieurs dossiers, gardés dans le navigateur : pièces à cocher, conditions, étapes et liens officiels
- Explication d’un document administratif (texte collé, PDF, HTML, TXT)
- Historique des discussions par navigateur, sans compte, et avis sur les réponses
- Gestion des sources et des documents (API protégée par clé)
- Filtrage des données personnelles et détection d’injections de prompt

L’assistant vocal n’est pas encore implémenté : les routes `/voice` renvoient une erreur 503.

## Stack

| Partie | Technologies |
|---|---|
| Backend | NestJS 12, Prisma 6 |
| Base de données | PostgreSQL 16, pgvector, recherche plein texte |
| Frontend | Next.js 16, React 19 |
| IA | API compatible OpenAI (OpenAI, OpenRouter, Ollama) |

## Installation

Prérequis : Node.js 20.19 ou plus (24.9 ou plus pour les tests du backend), npm, Docker et un fournisseur LLM + embeddings.

```bash
git clone https://github.com/The-Mezz/Darija_connect.git
cd Darija_connect

cp .env.example .env
cp .env.example backend/.env
```

Dans les deux fichiers `.env`, renseignez le mot de passe PostgreSQL (aussi dans `DATABASE_URL`). Dans `backend/.env`, renseignez aussi `ADMIN_API_KEY`, `LLM_API_KEY` et `EMBEDDING_API_KEY`.

```bash
# Base de données
docker compose up -d

# Backend : http://localhost:4000/api/v1
cd backend
npm install
npx prisma migrate deploy
npx prisma generate
npm run seed        # ajoute les portails officiels, sans contenu
npm run start:dev
```

Dans un second terminal :

```bash
# Frontend : http://localhost:3000
cd frontend
npm install
npm run dev
```

La documentation Swagger est disponible sur http://localhost:4000/api/docs. Elle n’existe que si `NODE_ENV=development` : mettez `NODE_ENV=production` sur un serveur public.

## Ajouter des sources

`npm run seed` ajoute quelques portails officiels. Il peut être relancé : il n’écrase pas vos modifications. Il n’ajoute aucun document, donc l’assistant ne répond à rien tant que vous n’en importez pas, depuis la page `/admin` ou par l’API. Seuls les documents indexés d’une source `verified: true` sont utilisés.

```bash
export ADMIN_API_KEY="votre-clé"

curl -X POST http://localhost:4000/api/v1/admin/sources \
  -H "x-admin-api-key: $ADMIN_API_KEY" -H "Content-Type: application/json" \
  -d '{"name":"Portail des procédures","organization":"Nom de l’organisme","officialUrl":"https://www.idarati.ma","domain":"etat_civil","verified":true}'

# Reprendre l’id renvoyé comme sourceId
curl -X POST http://localhost:4000/api/v1/admin/documents/ingest \
  -H "x-admin-api-key: $ADMIN_API_KEY" \
  -F "file=@document.pdf" -F "sourceId=<id>" -F "title=Titre du document" -F "language=fr"
```

Domaines acceptés : `etat_civil`, `documents_courants`, `orientation`.

## Configuration

| Variable | Rôle | Défaut |
|---|---|---|
| `LLM_BASE_URL`, `LLM_MODEL` | Modèle de génération, par une API compatible OpenAI | Google, `gemini-helium` |
| `LLM_FALLBACK_MODELS` | Modèles de secours, séparés par des virgules, lancés si le premier est saturé ou met plus de 6 s ; la première réponse est gardée | `gemini-3.1-flash-lite,gemini-3.5-flash-lite,gemini-3.6-flash` |
| `LLM_API_KEY` | Clé du fournisseur ([Google AI Studio](https://aistudio.google.com/apikey) pour Gemini) | vide |
| `LLM_REASONING_EFFORT` | Effort de raisonnement ; vide pour un modèle qui n’en a pas | `low` |
| `LLM_TEMPERATURE` | Température ; vide, le fournisseur décide | vide |
| `EMBEDDING_API_KEY` | Clé des embeddings ; vide, celle du modèle sert | vide |
| `EMBEDDING_MODEL` | Modèle d’embeddings | `gemini-embedding-001` |
| `EMBEDDING_DIMENSION` | Taille des vecteurs | `1536` |
| `RAG_MIN_SIMILARITY` | Similarité cosinus minimale d’un passage ; dépend du modèle d’embeddings | `0.60` |
| `RAG_TOP_K`, `RAG_RERANK_TOP_N` | Passages récupérés puis gardés | `8`, `5` |

Après un changement de `EMBEDDING_MODEL`, réindexez les documents depuis la page Administration : les anciens vecteurs ne sont pas comparables aux nouveaux.

Avec l’offre gratuite de Gemini, Google peut utiliser les questions pour améliorer ses produits. Elle limite aussi `gemini-helium` à 20 requêtes par jour (relevé en décembre 2026) : au-delà, le modèle de secours répond.

Changer la dimension des embeddings demande aussi de modifier le schéma Prisma et les migrations (`vector(1536)`).

## Tests

Depuis `backend/`, avec Node.js 24.9 ou plus (Jest ne charge pas NestJS 12 avec une version antérieure) :

```bash
npm test
npm run test:e2e   # vraies requêtes SQL sur un PostgreSQL embarqué, sans Docker
npm run lint
```

Depuis `frontend/` :

```bash
npm test
npm run lint
```

Les tests remplacent le modèle de langage et les embeddings : ils ne mesurent pas la qualité des réponses.

## Limites connues

- L’accès à une discussion repose sur un identifiant de session gardé dans le navigateur, sans compte. Il expire après 7 jours sans question. Les discussions expirées deviennent inaccessibles, mais restent en base : aucune purge n’est prévue.
- Un PDF scanné (images sans texte) est refusé : il n’y a pas de reconnaissance de caractères.
- Le seuil de pertinence dépend du modèle d’embeddings : vérifiez-le si vous en changez.
- La détection des données personnelles repose sur des expressions régulières et peut en manquer.
- La détection des injections de prompt aussi : elle laisse passer les formulations nouvelles. La protection principale reste l’obligation de citer un document indexé.
