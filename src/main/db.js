import { app } from 'electron'
import { join } from 'path'
import { schema } from './schema.js'

// getBuiltinModule evita que el empaquetador intente resolver 'node:sqlite'
const { DatabaseSync } = process.getBuiltinModule('node:sqlite')

let db

export function initDb() {
  const file = join(app.getPath('userData'), 'inventario.db')
  db = new DatabaseSync(file)
  db.exec('PRAGMA busy_timeout = 5000') // espera hasta 5 s si la BD está ocupada
  db.exec('PRAGMA journal_mode = WAL')
  db.exec('PRAGMA foreign_keys = ON')
  db.exec(schema)

  const columns = db.prepare('PRAGMA table_info(productos)').all()
  const hasImageColumn = columns.some((column) => column.name === 'imagen')
  if (!hasImageColumn) {
    db.exec('ALTER TABLE productos ADD COLUMN imagen TEXT')
  }

  const rows = db.prepare('SELECT id, sku FROM productos WHERE sku IS NOT NULL ORDER BY id').all()
  const seen = new Set()

  for (const row of rows) {
    const cleanSku = String(row.sku ?? '').trim()
    if (!cleanSku) {
      db.prepare('UPDATE productos SET sku = NULL WHERE id = ?').run(row.id)
      continue
    }

    if (seen.has(cleanSku)) {
      db.prepare('UPDATE productos SET sku = NULL WHERE id = ?').run(row.id)
      continue
    }

    seen.add(cleanSku)
  }

  const userColumns = db.prepare('PRAGMA table_info(usuarios)').all()
  if (userColumns.length > 0) {
    if (!userColumns.some((column) => column.name === 'recovery_hash')) {
      db.exec('ALTER TABLE usuarios ADD COLUMN recovery_hash TEXT')
    }
    if (!userColumns.some((column) => column.name === 'recovery_salt')) {
      db.exec('ALTER TABLE usuarios ADD COLUMN recovery_salt TEXT')
    }
  }

  return db
}

export const getDb = () => db

// Reemplazo de db.transaction(): si algo falla, se revierte todo
export function transaction(fn) {
  return (...args) => {
    db.exec('BEGIN')
    try {
      const result = fn(...args)
      db.exec('COMMIT')
      return result
    } catch (e) {
      db.exec('ROLLBACK')
      throw e
    }
  }
}
