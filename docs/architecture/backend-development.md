# Backend Development Guide

## Install

```bash
npm install
```

## Environment

Copy `.env.example` to `.env` and adjust database and service settings as needed.

## Development server

```bash
npm run server:dev
```

## Production build

```bash
npm run server:build
```

## Run the backend

```bash
npm run server:start
```

## Tests

```bash
npm run server:test
```

```bash
npm run server:test:watch
```

## Health endpoints

- `GET /api/v1/health`
- `GET /api/v1/health/readiness`

## Migrations

Migration infrastructure is prepared under `server/src/infrastructure/database/migrations/` and `server/src/infrastructure/database/seeders/` for future schema work. Business migrations are intentionally not created in this prompt.

## Docker

The backend is prepared for containerization with a production-oriented Dockerfile at the repository root.

## Notes

- Do not add business CRUD, authentication, or authorization enforcement yet.
- Keep environment access centralized through the config layer.