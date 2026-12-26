import 'dotenv/config'
import { readFile } from 'node:fs/promises'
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
  return pool
}

export async function ensureDatabase() {
  if (!setupPromise) {
    setupPromise = (async () => {
      const database = getPool()
      const migration = await readFile(path.join(root, 'migrations/001_initial.sql'), 'utf8')
      const client = await database.connect()
      try {
        await client.query('BEGIN')
        await client.query('SELECT pg_advisory_xact_lock($1)', [1_942_026_12])
        await client.query(migration)
        await client.query('COMMIT')
      } catch (error) {
        await client.query('ROLLBACK')
        setupPromise = undefined
        throw error
      } finally {
        client.release()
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
