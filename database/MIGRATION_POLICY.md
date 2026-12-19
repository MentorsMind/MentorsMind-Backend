# Migration policy

`database/migrations/` is the only directory executed by `node-pg-migrate`.
Every runtime migration must use a unique three-digit prefix (`001_name.sql`,
`002_name.sql`, and so on). `pnpm run migrate:validate` is the required
preflight check and rejects duplicate or malformed prefixes before a migration
run.

The legacy TypeORM files under `src/database/migrations/` are not loaded by
the runtime migration command. Before removing one, its schema change must be
represented by an idempotent SQL migration and verified against a clean
database and an existing production-shaped database.
