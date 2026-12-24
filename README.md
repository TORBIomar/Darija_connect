# DarijaConnect

Assistant d’orientation sur les démarches administratives marocaines, en darija, arabizi, arabe et français. Les réponses s’appuient sur des documents officiels indexés (RAG) et citent leurs sources.

> Projet académique. DarijaConnect ne représente aucune administration et ne prend aucune décision administrative.

## Fonctionnalités

- Questions-réponses avec citations vérifiées
- Explication d’un document administratif (texte, PDF, HTML, TXT)
- Génération d’une checklist de démarche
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

Prérequis : Node.js 20.9 ou plus (version LTS), npm, Docker et un fournisseur LLM + embeddings.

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
npm run start:dev
```

Dans un second terminal :

```bash
# Frontend : http://localhost:3000
cd frontend
npm install
npm run dev
```

La documentation Swagger est disponible sur http://localhost:4000/api/docs.

## Ajouter des sources

La base est vide au départ. Seuls les documents indexés d’une source `verified: true` sont utilisés.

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
| `LLM_BASE_URL`, `LLM_MODEL` | Modèle de génération | OpenAI, `gpt-4o-mini` |
| `EMBEDDING_MODEL` | Modèle d’embeddings | `text-embedding-3-small` |
| `EMBEDDING_DIMENSION` | Taille des vecteurs | `1536` |
| `RAG_MIN_SIMILARITY` | Seuil de pertinence | `0.35` |
| `RAG_TOP_K`, `RAG_RERANK_TOP_N` | Passages récupérés puis gardés | `8`, `5` |

Changer la dimension des embeddings demande aussi de modifier le schéma Prisma et les migrations (`vector(1536)`).

## Tests

Depuis `backend/` :

```bash
npm test
npm run test:e2e
npm run lint
```

## Limites connues

- Les conversations sont accessibles à quiconque connaît leur identifiant : ne pas déployer publiquement en l’état.
- Le seuil de pertinence ne filtre pas correctement les résultats présents dans les deux recherches.
- La détection des données personnelles repose sur des expressions régulières et peut en manquer.
