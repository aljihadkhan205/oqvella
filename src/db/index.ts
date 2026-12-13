import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

export const createPool = () => {
  if (!global._postgresPool) {
    const sqlHost = process.env['SQL_HOST']?.trim();
    const databaseUrl = process.env['DATABASE_URL']?.trim();

    if (sqlHost) {
      global._postgresPool = new Pool({
        host: sqlHost,
        user: process.env['SQL_USER'],
        password: process.env['SQL_PASSWORD'],
        database: process.env['SQL_DB_NAME'],
        max: 10,
        connectionTimeoutMillis: 15000,
      });
    } else if (databaseUrl) {
      const isLocal =
        databaseUrl.includes('127.0.0.1') ||
        databaseUrl.includes('localhost') ||
        databaseUrl.includes('sslmode=disable');
      global._postgresPool = new Pool({
        connectionString: databaseUrl,
        ssl: isLocal ? false : { rejectUnauthorized: false },
        max: 5,
        connectionTimeoutMillis: 15000,
      });
    } else {
      throw new Error(
        'PostgreSQL configuration missing: set DATABASE_URL (Neon) or SQL_HOST/SQL_DB_NAME (Cloud SQL).',
      );
    }

    global._postgresPool.on('error', (err) => {
      console.error('Unexpected error on idle SQL pool client:', err);
    });
  }
  return global._postgresPool;
};

const pool = createPool();
export const db = drizzle(pool, { schema });
