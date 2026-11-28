import { SCHEMA_SQL } from "./schema";

/**
 * Camada fina de acesso a dados: o mesmo SQL (Postgres) roda em dois motores.
 * - Produção: Postgres de verdade (DATABASE_URL, ex.: Railway).
 * - Local/testes: PGlite (Postgres compilado em WASM), sem instalar nada.
 */
export interface Db {
  kind: "postgres" | "pglite";
  query<T = Record<string, unknown>>(text: string, params?: unknown[]): Promise<T[]>;
}

type GlobalWithDb = typeof globalThis & { __donaMariaDb?: Promise<Db> };
const g = globalThis as GlobalWithDb;

async function createDb(): Promise<Db> {
  const url = process.env.DATABASE_URL;
  if (url) {
    const { default: postgres } = await import("postgres");
    const sql = postgres(url, {
      max: 5,
      idle_timeout: 30,
      ssl: /sslmode=require/.test(url) ? "require" : undefined,
      onnotice: () => {},
    });
    await sql.unsafe(SCHEMA_SQL);
    return {
      kind: "postgres",
      async query<T>(text: string, params: unknown[] = []) {
        const rows = await sql.unsafe(text, params as never[]);
        return rows as unknown as T[];
      },
    };
  }
  const { PGlite } = await import("@electric-sql/pglite");
  const pg = process.env.PGLITE_DIR ? new PGlite(process.env.PGLITE_DIR) : new PGlite();
  await pg.exec(SCHEMA_SQL);
  return {
    kind: "pglite",
    async query<T>(text: string, params: unknown[] = []) {
      const res = await pg.query<T>(text, params as unknown[]);
      return res.rows;
    },
  };
}

export function getDb(): Promise<Db> {
  if (!g.__donaMariaDb) {
    g.__donaMariaDb = createDb().catch((err) => {
      g.__donaMariaDb = undefined;
      throw err;
    });
  }
  return g.__donaMariaDb;
}
