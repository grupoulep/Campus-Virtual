import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

const TRANSIENT_IDLE_CODES = new Set(['57P01', '57P02', '57P03', 'ECONNRESET', 'EPIPE', 'ETIMEDOUT']);

function isTransientIdleDisconnect(err: Error & { code?: string }): boolean {
  if (err.code && TRANSIENT_IDLE_CODES.has(err.code)) return true;
  const msg = (err.message || '').toLowerCase();
  return (
    msg.includes('connection terminated unexpectedly') ||
    msg.includes('connection ended unexpectedly') ||
    msg.includes('terminating connection due to administrator command')
  );
}

export const createPool = (): Pool => {
  if (!global._postgresPool) {
    global._postgresPool = new Pool({
      host: process.env['SQL_HOST'],
      user: process.env['SQL_USER'],
      password: process.env['SQL_PASSWORD'],
      database: process.env['SQL_DB_NAME'],
      max: 10,
      idleTimeoutMillis: 20000,
      connectionTimeoutMillis: 15000,
      keepAlive: true,
      keepAliveInitialDelayMillis: 10000,
      allowExitOnIdle: true,
    });

    global._postgresPool.on('error', (err: Error & { code?: string }) => {
      // Cloud SQL Developer scales to zero and closes idle TCP sockets; pg.Pool automatically
      // discards the dead idle client and opens a fresh connection on the next query.
      if (isTransientIdleDisconnect(err)) {
        return;
      }
      console.warn('Idle SQL pool client error:', err.message);
    });
  }
  return global._postgresPool;
};

export const pool = createPool();
export const db = drizzle(pool, { schema });
