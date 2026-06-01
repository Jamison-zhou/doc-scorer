# Testing Matrix

This project has three test lanes. Use the fast lane by default, and run DB/LLM lanes explicitly when changing auth, DB-backed API routes, detection persistence, or end-to-end LLM behavior.

## TypeScript Gate

```bash
npx tsc --noEmit
```

Run before opening a PR or landing refactor work. Vitest does not typecheck every test file.

## Fast Default Suite

```bash
npm test
```

What it covers:

- Pure domain logic.
- Mocked LLM contracts.
- Report helper/view-model logic.
- Platform code that can run without a real database.

Current baseline after the refactor pass:

- 144 passed test files.
- 6 true-DB suites skipped by default.
- 940 passed tests.
- 69 skipped tests.

## True DB Integration Suite

```bash
npm run db:up
npm run db:migrate
npm run db:seed
npm run test:db
```

Requirements:

- Docker is available for the local PostgreSQL container.
- `.env.local` or `.env` contains a valid `DATABASE_URL`.
- `LLM_KEY_ENCRYPTION_KEY` is set because seeded LLM configs are encrypted.

What it covers:

- Auth flow.
- Quota and usage persistence.
- Registration flow.
- Admin user APIs.
- Password-change route backed by Prisma.

If the local DB schema/data is inconsistent, reset the local development database before retrying:

```bash
npm run db:reset
npm run db:seed
npm run test:db
```

Only use `db:reset` against the local development database defined by `docker-compose.dev.yml`.

## True DB + True LLM E2E

```bash
npm run db:up
npm run db:migrate
npm run db:seed
npm run test:e2e
```

Additional requirements:

- `XIAOMI_API_KEY` or the configured provider key is present.
- `LLM_KEY_ENCRYPTION_KEY` is present.
- The configured provider/base URL/model is reachable.

What it covers:

- The upload/detection API path against real DB state.
- The real LLM-backed end-to-end path in `tests/integration/p3_api.test.ts`.

This lane consumes LLM quota and should not be part of the default local loop.

## Production Build Gate

```bash
npm run build
```

Expected current behavior:

- Build exits successfully.
- Existing warnings may appear:
  - optional `pg-native` dependency warning from `pg`;
  - custom font warning from `app/layout.tsx`;
  - Prisma `$queryRaw` warning during static generation.

Those warnings are tracked as known non-blocking build warnings in the refactor progress notes.
