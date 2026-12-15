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

  const hasUnitCostColumn = columns.some((column) => column.name === 'costo_unitario')
  if (!hasUnitCostColumn) {
    db.exec('ALTER TABLE productos ADD COLUMN costo_unitario INTEGER NOT NULL DEFAULT 0')
  }

  const hasCostModeColumn = columns.some((column) => column.name === 'modo_costo')
  if (!hasCostModeColumn) {
    db.exec("ALTER TABLE productos ADD COLUMN modo_costo TEXT NOT NULL DEFAULT 'unitario'")
  }

  const hasLastLotCostColumn = columns.some((column) => column.name === 'ultimo_costo_lote')
  if (!hasLastLotCostColumn) {
    db.exec('ALTER TABLE productos ADD COLUMN ultimo_costo_lote INTEGER NOT NULL DEFAULT 0')
  }

  const hasLastLotQuantityColumn = columns.some((column) => column.name === 'ultimo_cantidad_lote')
  if (!hasLastLotQuantityColumn) {
    db.exec('ALTER TABLE productos ADD COLUMN ultimo_cantidad_lote INTEGER NOT NULL DEFAULT 0')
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

  const migratedColumns = db.prepare('PRAGMA table_info(productos)').all()
  if (migratedColumns.some((column) => column.name === 'costo_unitario')) {
    const rowsToMigrate = db
      .prepare(
        `
      SELECT p.id, p.costo, COALESCE(s.stock, 0) AS stock
      FROM productos p
      LEFT JOIN stock_actual s ON s.producto_id = p.id
      WHERE p.costo_unitario = 0
    `
      )
      .all()
    const updateUnitCost = db.prepare('UPDATE productos SET costo_unitario = ? WHERE id = ?')

    for (const row of rowsToMigrate) {
      const stock = Number(row.stock || 0)
      const totalCost = Number(row.costo || 0)
      const unitCost = stock > 0 ? Math.round(totalCost / stock) : totalCost
      updateUnitCost.run(unitCost, row.id)
    }
  }

  const purchaseItemColumns = db.prepare('PRAGMA table_info(compra_items)').all()
  if (purchaseItemColumns.length > 0) {
    if (!purchaseItemColumns.some((column) => column.name === 'modo_costo')) {
      db.exec("ALTER TABLE compra_items ADD COLUMN modo_costo TEXT NOT NULL DEFAULT 'unitario'")
    }
    if (!purchaseItemColumns.some((column) => column.name === 'costo_lote')) {
      db.exec('ALTER TABLE compra_items ADD COLUMN costo_lote INTEGER NOT NULL DEFAULT 0')
    }
  }

  return db
}

export const getDb = () => db

export const getDbFile = () => join(app.getPath('userData'), 'inventario.db')

export const closeDb = () => {
  if (!db) return
  try {
    db.exec('PRAGMA wal_checkpoint(TRUNCATE)')
  } catch {
    // SQLite puede estar cerrándose durante el reemplazo de la base.
  }
  db.close()
  db = null
}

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
