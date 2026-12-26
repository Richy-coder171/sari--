import 'dotenv/config'
import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import pg from 'pg'

const { Pool } = pg
const root = path.dirname(fileURLToPath(import.meta.url))
let pool
let setupPromise

export function getPool() {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required. Copy .env.example to .env and start PostgreSQL.')
  if (!pool) pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 10, idleTimeoutMillis: 30_000 })
  if (pool.listenerCount('error') === 0) pool.on('error', (error) => console.error('Database error:', error))
  return pool
}

export async function ensureDatabase() {
  if (!setupPromise) {
    setupPromise = (async () => {
      let client
      try {
        const database = getPool()
        const migrationDirectory = path.join(root, 'migrations')
        const migrations = (await readdir(migrationDirectory))
          .filter((file) => /^\d{3,}_[-a-z0-9]+\.sql$/i.test(file))
          .sort()
        client = await database.connect()
        await client.query('BEGIN')
        await client.query('SELECT pg_advisory_xact_lock($1)', [1_942_026_12])
        await client.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
          version text PRIMARY KEY,
          applied_at timestamptz NOT NULL DEFAULT now()
        )`)
        for (const version of migrations) {
          const { rowCount } = await client.query('SELECT version FROM schema_migrations WHERE version = $1', [version])
          if (rowCount > 0) continue
          const migration = await readFile(path.join(migrationDirectory, version), 'utf8')
          await client.query(migration)
          await client.query('INSERT INTO schema_migrations (version) VALUES ($1)', [version])
        }
        await client.query('COMMIT')
      } catch (error) {
        if (client) await client.query('ROLLBACK').catch(() => {})
        setupPromise = undefined
        throw error
      } finally {
        client?.release()
      }
    })()
  }
  await setupPromise
  return getPool()
}

export async function closeDatabase() {
  setupPromise = undefined
  if (pool) await pool.end()
  pool = undefined
}
