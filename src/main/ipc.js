import { app, dialog, ipcMain } from 'electron'
import { closeDb, getDb, getDbFile, transaction } from './db.js'
import { getProductList, normalizeSku, toggleProduct, updateProduct } from './inventoryQueries.js'
import { getMonthlyReport, getDailyReport } from './reportQueries.js'
import { reconcilePurchaseTotal } from './purchaseUtils.js'
import { reconcileSaleTotal } from './saleUtils.js'
import { saveProductImage, getProductImagesDirectory } from './productImageStorage.js'
import { scryptSync, randomBytes, timingSafeEqual } from 'node:crypto'
import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs'
import { extname, join } from 'node:path'

// Fecha LOCAL (toISOString usa UTC y en Colombia, después de las 7 pm, daría el día siguiente)
const hoy = () => {
  const d = new Date()
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

const validarItems = (items, campoPrecio) => {
  if (!Array.isArray(items) || !items.length) throw new Error('Agrega al menos un producto')
  for (const it of items) {
    if (!Number.isInteger(it.cantidad) || it.cantidad <= 0)
      throw new Error('La cantidad debe ser un número entero mayor a 0')
    if (!(it[campoPrecio] >= 0)) throw new Error('El precio no es válido')
  }
}

const generateRecoveryKey = () => {
  const bytes = randomBytes(6).toString('hex').toUpperCase()
  return `${bytes.slice(0, 4)}-${bytes.slice(4, 8)}-${bytes.slice(8, 12)}`
}

export function registerIpc() {
  const db = getDb()

  // ---------- Categorías ----------
  ipcMain.handle('categorias:listar', () =>
    db.prepare('SELECT * FROM categorias ORDER BY nombre ASC').all()
  )

  ipcMain.handle('categorias:crear', (_e, { nombre }) => {
    const cleanName = String(nombre || '').trim()
    if (!cleanName) throw new Error('La categoría requiere un nombre')

    const info = db.prepare('INSERT INTO categorias (nombre) VALUES (?)').run(cleanName)
    return info.lastInsertRowid
  })

  ipcMain.handle('categorias:eliminar', (_e, { id }) => {
    const catId = Number(id)
    const { n } = db
      .prepare('SELECT COUNT(*) AS n FROM productos WHERE categoria_id = ?')
      .get(catId)
    if (n > 0)
      throw new Error(`La categoría tiene ${n} producto(s). Elimínalos o desactívalos primero.`)
    const info = db.prepare('DELETE FROM categorias WHERE id = ?').run(catId)
    if (info.changes === 0) throw new Error('Categoría no encontrada')
    return catId
  })

  // ---------- Productos ----------
  ipcMain.handle('productos:listar', (_e, filters = {}) => getProductList(db, filters))

  ipcMain.handle('productos:guardarImagen', (_e, { dataUrl, nombre }) =>
    saveProductImage({ dataUrl, nombre })
  )

  const crearProducto = transaction((p) => {
    const payload = {
      sku: null,
      categoria_id: null,
      costo: 0,
      precio: 0,
      stock_minimo: 0,
      stock_inicial: 0,
      ...p
    }

    const nombre = String(payload.nombre ?? '').trim()
    if (!nombre) {
      throw new Error('El nombre del producto es obligatorio')
    }

    const skuNormalizado = normalizeSku(payload.sku)
    const imagen = payload.imagen ? String(payload.imagen) : null

    try {
      const info = db
        .prepare(
          `INSERT INTO productos (sku, nombre, categoria_id, costo, costo_unitario, modo_costo, ultimo_costo_lote, ultimo_cantidad_lote, precio, stock_minimo, imagen, activo)
         VALUES (@sku, @nombre, @categoria_id, @costo, @costo_unitario, @modo_costo, @ultimo_costo_lote, @ultimo_cantidad_lote, @precio, @stock_minimo, @imagen, 1)`
        )
        .run({
          sku: skuNormalizado,
          nombre,
          categoria_id: payload.categoria_id ?? null,
          costo: Number(payload.costo || 0),
          costo_unitario: Number(payload.costo_unitario ?? 0),
          modo_costo: payload.modo_costo === 'lote' ? 'lote' : 'unitario',
          ultimo_costo_lote: Number(payload.ultimo_costo_lote ?? 0),
          ultimo_cantidad_lote: Number(payload.ultimo_cantidad_lote ?? 0),
          precio: Number(payload.precio || 0),
          stock_minimo: Number(payload.stock_minimo || 0),
          imagen
        })

      const stockInicial = Number(payload.stock_inicial || 0)
      const costoUnitario = Number(payload.costo_unitario ?? payload.costo ?? 0)

      try {
        db.prepare(
          `
          INSERT INTO movimientos (producto_id, tipo, cantidad, costo_unitario, fecha, referencia, nota)
          VALUES (?, 'entrada', ?, ?, ?, 'stock_inicial', 'Inventario inicial')
        `
        ).run(info.lastInsertRowid, stockInicial, costoUnitario, hoy())
      } catch (error) {
        console.log('Error al insertar movimiento de stock inicial:', error)
      }

      return info.lastInsertRowid
    } catch (error) {
      if (String(error?.message || '').includes('UNIQUE constraint failed: productos.sku')) {
        throw new Error('Ya existe un producto con ese SKU', { cause: error })
      }
      throw new Error('No se pudo crear el producto', { cause: error })
    }
  })
  ipcMain.handle('productos:crear', (_e, p) => crearProducto(p))

  // Solo se puede eliminar un producto que nunca se vendió ni se compró.
  // Si ya tiene historial, hay que desactivarlo (así los reportes no se dañan).
  const eliminarProducto = transaction((id) => {
    const usos = db
      .prepare(
        `SELECT (SELECT COUNT(*) FROM venta_items WHERE producto_id = ?) AS ventas,
                (SELECT COUNT(*) FROM compra_items WHERE producto_id = ?) AS compras`
      )
      .get(id, id)
    if (usos.ventas || usos.compras)
      throw new Error(
        'Este producto tiene ventas o compras registradas. Desactívalo en lugar de eliminarlo.'
      )
    db.prepare('DELETE FROM movimientos WHERE producto_id = ?').run(id)
    const info = db.prepare('DELETE FROM productos WHERE id = ?').run(id)
    if (info.changes === 0) throw new Error('Producto no encontrado')
    return id
  })
  ipcMain.handle('productos:eliminar', (_e, { id }) => eliminarProducto(Number(id)))

  ipcMain.handle('productos:actualizar', (_e, payload) => updateProduct(db, payload))
  ipcMain.handle('productos:toggle', (_e, payload) =>
    toggleProduct(db, payload?.id, payload?.activo)
  )

  // ---------- Ventas (transacción: venta + items + movimientos) ----------
  const crearVenta = transaction(({ fecha = hoy(), metodo_pago = 'efectivo', items }) => {
    validarItems(items, 'precio_unitario')
    const getProd = db.prepare(`
      SELECT p.id, p.costo, s.stock
      FROM productos p
      LEFT JOIN stock_actual s ON s.producto_id = p.id
      WHERE p.id = ?
    `)
    const updCosto = db.prepare('UPDATE productos SET costo = ? WHERE id = ?')
    let total = 0

    for (const it of items) {
      const row = getProd.get(it.producto_id)
      if (!row) throw new Error('Producto no encontrado')
      if ((row.stock ?? 0) < it.cantidad)
        throw new Error(`Stock insuficiente (disponible: ${row.stock ?? 0})`)
      total += it.cantidad * it.precio_unitario
    }

    const ventaId = db
      .prepare('INSERT INTO ventas (fecha, metodo_pago, total) VALUES (?,?,?)')
      .run(fecha, metodo_pago, total).lastInsertRowid
    const insItem = db.prepare(`INSERT INTO venta_items
      (venta_id, producto_id, cantidad, precio_unitario, costo_unitario) VALUES (?,?,?,?,?)`)
    const insMov = db.prepare(`INSERT INTO movimientos
      (producto_id, tipo, cantidad, costo_unitario, fecha, referencia) VALUES (?,?,?,?,?,?)`)

    for (const it of items) {
      const row = getProd.get(it.producto_id)
      const stockActual = Number(row?.stock ?? 0)
      const costoActual = Number(row?.costo ?? 0)
      const costoUnitario = stockActual > 0 ? Math.round(costoActual / stockActual) : 0
      const costoVenta = costoUnitario * it.cantidad

      const itemInfo = insItem.run(
        ventaId,
        it.producto_id,
        it.cantidad,
        it.precio_unitario,
        costoUnitario
      )
      const itemId = itemInfo.lastInsertRowid
      insMov.run(
        it.producto_id,
        'salida',
        -it.cantidad,
        costoUnitario,
        fecha,
        `venta:${ventaId}:item:${itemId}`
      )
      updCosto.run(Math.max(0, costoActual - costoVenta), it.producto_id)
    }

    return ventaId
  })
  ipcMain.handle('ventas:crear', (_e, data) => crearVenta(data))

  const eliminarVentaItem = transaction((ventaItemId) => {
    const item = db
      .prepare(
        `SELECT vi.id AS item_id, vi.venta_id, vi.producto_id, vi.cantidad, vi.costo_unitario, v.fecha
         FROM venta_items vi
         JOIN ventas v ON v.id = vi.venta_id
         WHERE vi.id = ?`
      )
      .get(ventaItemId)

    if (!item) throw new Error('Producto de venta no encontrado')

    db.prepare(
      `UPDATE productos SET costo = MAX(0, costo + ?) WHERE id = ?`
    ).run(Number(item.cantidad || 0) * Number(item.costo_unitario || 0), item.producto_id)

    db.prepare(
      `INSERT INTO movimientos (producto_id, tipo, cantidad, costo_unitario, fecha, referencia, nota)
       VALUES (?, 'entrada', ?, ?, ?, ?, 'Anulación de venta')`
    ).run(
      item.producto_id,
      Number(item.cantidad || 0),
      Number(item.costo_unitario || 0),
      item.fecha,
      `venta:${item.venta_id}:item:${item.item_id}`
    )

    db.prepare('DELETE FROM movimientos WHERE referencia = ?').run(
      `venta:${item.venta_id}:item:${item.item_id}`
    )
    db.prepare('DELETE FROM venta_items WHERE id = ?').run(item.item_id)

    const remaining = db
      .prepare('SELECT COUNT(*) AS n FROM venta_items WHERE venta_id = ?')
      .get(item.venta_id)
    if ((remaining?.n ?? 0) === 0) {
      db.prepare('DELETE FROM ventas WHERE id = ?').run(item.venta_id)
    } else {
      reconcileSaleTotal(db, item.venta_id)
    }

    return item.item_id
  })
  ipcMain.handle('ventas:eliminarItem', (_e, { id }) => eliminarVentaItem(Number(id)))

  const anularVenta = transaction((ventaId) => {
    const venta = db
      .prepare(
        `SELECT vi.id AS item_id, vi.venta_id, vi.producto_id, vi.cantidad, vi.costo_unitario, v.fecha
         FROM venta_items vi
         JOIN ventas v ON v.id = vi.venta_id
         WHERE vi.venta_id = ?`
      )
      .all(ventaId)

    if (!venta.length) throw new Error('Venta no encontrada')

    for (const row of venta) {
      db.prepare('UPDATE productos SET costo = MAX(0, costo + ?) WHERE id = ?').run(
        Number(row.cantidad || 0) * Number(row.costo_unitario || 0),
        row.producto_id
      )

      db.prepare(
        `INSERT INTO movimientos (producto_id, tipo, cantidad, costo_unitario, fecha, referencia, nota)
         VALUES (?, 'entrada', ?, ?, ?, ?, 'Anulación de venta')`
      ).run(
        row.producto_id,
        Number(row.cantidad || 0),
        Number(row.costo_unitario || 0),
        row.fecha,
        `venta:${row.venta_id}:item:${row.item_id}`
      )
      db.prepare('DELETE FROM movimientos WHERE referencia = ?').run(
        `venta:${row.venta_id}:item:${row.item_id}`
      )
    }

    db.prepare('DELETE FROM venta_items WHERE venta_id = ?').run(ventaId)
    db.prepare('DELETE FROM ventas WHERE id = ?').run(ventaId)
    return ventaId
  })

  ipcMain.handle('ventas:anular', (_e, { id }) => anularVenta(Number(id)))

  ipcMain.handle('ventas:listar', (_e, categoriaId = null) => {
    let sql = `
      SELECT v.id, v.fecha,
             vi.id AS item_id, vi.producto_id, p.nombre AS producto,
             p.categoria_id, c.nombre AS categoria,
             vi.cantidad, vi.precio_unitario, vi.costo_unitario,
             (vi.cantidad * vi.precio_unitario) AS total
      FROM ventas v
      JOIN venta_items vi ON vi.venta_id = v.id
      JOIN productos p ON p.id = vi.producto_id
      LEFT JOIN categorias c ON c.id = p.categoria_id
    `
    const params = []

    if (categoriaId !== null && categoriaId !== '' && categoriaId !== undefined) {
      sql += ' WHERE p.categoria_id = ?'
      params.push(Number(categoriaId))
    }

    sql += ' ORDER BY v.fecha DESC, v.id DESC, vi.id DESC'
    return db.prepare(sql).all(...params)
  })

  // ---------- Compras (entra stock y actualiza el costo del producto) ----------
  const crearCompra = transaction(({ fecha = hoy(), proveedor_id = null, items }) => {
    validarItems(items, 'costo_unitario')

    const compraId = db
      .prepare('INSERT INTO compras (fecha, proveedor_id, total) VALUES (?,?,?)')
      .run(fecha, proveedor_id, 0).lastInsertRowid

    const insItem = db.prepare(`INSERT INTO compra_items
      (compra_id, producto_id, cantidad, costo_unitario, modo_costo, costo_lote)
      VALUES (?,?,?,?,?,?)`)
    const insMov = db.prepare(`INSERT INTO movimientos
      (producto_id, tipo, cantidad, costo_unitario, fecha, referencia) VALUES (?,?,?,?,?,?)`)
    const updCosto = db.prepare(`
      UPDATE productos
      SET costo = ?, costo_unitario = ?, modo_costo = ?, ultimo_costo_lote = ?, ultimo_cantidad_lote = ?
      WHERE id = ?
    `)
    const getProducto = db.prepare('SELECT costo, costo_unitario, modo_costo FROM productos WHERE id = ?')

    for (const it of items) {
      const productoActual = getProducto.get(it.producto_id)
      if (!productoActual) throw new Error('Producto no encontrado')

      const cantidad = Number(it.cantidad)
      const costoUnitario = Number(it.costo_unitario || 0)

      const modoCosto = it.modo_costo === 'lote' ? 'lote' : 'unitario'
      const costoLote = modoCosto === 'lote' ? Number(it.costo_lote || 0) : 0
      const itemInfo = insItem.run(
        compraId,
        it.producto_id,
        cantidad,
        costoUnitario,
        modoCosto,
        costoLote
      )
      const itemId = Number(itemInfo.lastInsertRowid)
      insMov.run(
        it.producto_id,
        'entrada',
        cantidad,
        costoUnitario,
        fecha,
        `compra:${compraId}:item:${itemId}`
      )

      const nuevoCosto = modoCosto === 'lote'
        ? Number(productoActual.costo || 0) + costoLote
        : Number(productoActual.costo || 0) + costoUnitario * cantidad
      const ultimoCostoLote = modoCosto === 'lote' ? costoLote : 0
      const ultimaCantidadLote = modoCosto === 'lote' ? cantidad : 0
      const costoUnitarioGuardado = modoCosto === 'lote' ? 0 : costoUnitario
      updCosto.run(
        nuevoCosto,
        costoUnitarioGuardado,
        modoCosto,
        ultimoCostoLote,
        ultimaCantidadLote,
        it.producto_id
      )
    }

    reconcilePurchaseTotal(db, compraId)
    return compraId
  })
  ipcMain.handle('compras:crear', (_e, data) => crearCompra(data))

  const eliminarCompraItem = transaction((compraItemId) => {
    const item = db.prepare(`
      SELECT ci.id AS item_id, ci.compra_id, ci.producto_id, ci.cantidad,
             ci.costo_unitario, ci.modo_costo, ci.costo_lote
      FROM compra_items ci
      WHERE ci.id = ?
    `).get(compraItemId)

    if (!item) throw new Error('Item de compra no encontrado')

    const stock = db.prepare('SELECT stock FROM stock_actual WHERE producto_id = ?')
      .get(item.producto_id)?.stock ?? 0
    if (stock < item.cantidad) {
      throw new Error('No se puede eliminar: parte de esta compra ya fue vendida o ajustada')
    }

    const costoARestar = item.modo_costo === 'lote'
      ? Number(item.costo_lote || 0)
      : Number(item.cantidad || 0) * Number(item.costo_unitario || 0)

    db.prepare('UPDATE productos SET costo = MAX(0, costo - ?) WHERE id = ?')
      .run(costoARestar, item.producto_id)
    db.prepare('DELETE FROM movimientos WHERE referencia = ?')
      .run(`compra:${item.compra_id}:item:${item.item_id}`)
    db.prepare('DELETE FROM compra_items WHERE id = ?').run(item.item_id)

    const remaining = db.prepare('SELECT COUNT(*) AS n FROM compra_items WHERE compra_id = ?')
      .get(item.compra_id)
    if ((remaining?.n ?? 0) === 0) {
      db.prepare('DELETE FROM compras WHERE id = ?').run(item.compra_id)
    } else {
      reconcilePurchaseTotal(db, item.compra_id)
    }

    return item.item_id
  })

  const eliminarCompra = transaction((compraId) => {
    const rows = db.prepare(`
      SELECT ci.id AS item_id, ci.compra_id, ci.producto_id, ci.cantidad,
             ci.costo_unitario, ci.modo_costo, ci.costo_lote
      FROM compra_items ci
      WHERE ci.compra_id = ?
    `).all(compraId)

    if (!rows.length) throw new Error('Compra no encontrada')

    for (const row of rows) {
      const stock = db.prepare('SELECT stock FROM stock_actual WHERE producto_id = ?')
        .get(row.producto_id)?.stock ?? 0
      if (stock < row.cantidad) {
        throw new Error('No se puede eliminar la compra: parte de la mercancía ya fue vendida o ajustada')
      }
    }

    for (const row of rows) {
      const costoARestar = row.modo_costo === 'lote'
        ? Number(row.costo_lote || 0)
        : Number(row.cantidad || 0) * Number(row.costo_unitario || 0)
      db.prepare('UPDATE productos SET costo = MAX(0, costo - ?) WHERE id = ?')
        .run(costoARestar, row.producto_id)
      db.prepare('DELETE FROM movimientos WHERE referencia = ?')
        .run(`compra:${row.compra_id}:item:${row.item_id}`)
    }

    db.prepare('DELETE FROM compra_items WHERE compra_id = ?').run(compraId)
    db.prepare('DELETE FROM compras WHERE id = ?').run(compraId)
    return compraId
  })

  ipcMain.handle('compras:eliminarItem', (_e, { id }) => eliminarCompraItem(Number(id)))
  ipcMain.handle('compras:eliminar', (_e, { id }) => eliminarCompra(Number(id)))

  // ---------- Ajustes (mermas, daños, regalos) ----------
  ipcMain.handle('inventario:ajustar', (_e, { producto_id, cantidad, nota, fecha = hoy() }) => {
    if (!Number.isInteger(cantidad) || cantidad === 0)
      throw new Error('La cantidad del ajuste debe ser un entero distinto de 0')
    const row = db.prepare('SELECT stock FROM stock_actual WHERE producto_id = ?').get(producto_id)
    if (!row) throw new Error('Producto no encontrado')
    if (row.stock + cantidad < 0)
      throw new Error(`El stock no puede quedar negativo (actual: ${row.stock})`)
    return db
      .prepare(
        `INSERT INTO movimientos (producto_id, tipo, cantidad, fecha, nota)
                VALUES (?, 'ajuste', ?, ?, ?)`
      )
      .run(producto_id, cantidad, fecha, nota ?? null).lastInsertRowid
  })

  // ---------- Gastos ----------
  ipcMain.handle(
    'gastos:crear',
    (_e, g) =>
      db
        .prepare('INSERT INTO gastos (fecha, categoria, descripcion, monto) VALUES (?,?,?,?)')
        .run(g.fecha || hoy(), g.categoria, g.descripcion || '', g.monto).lastInsertRowid
  )
  ipcMain.handle('gastos:listar', (_e, mes) =>
    db.prepare('SELECT * FROM gastos WHERE substr(fecha,1,7) = ? ORDER BY fecha DESC').all(mes)
  )

  // ---------- Reporte mensual (mes = 'YYYY-MM') ----------
  ipcMain.handle('reportes:mensual', (_e, mes, categoriaId = null) =>
    getMonthlyReport(db, mes, categoriaId)
  )
  ipcMain.handle('reportes:diario', (_e, dia, categoriaId = null) =>
    getDailyReport(db, dia, categoriaId)
  )

  // ---------- Registro e inicio de sesión ----------
  const hashPassword = (password, salt) => scryptSync(String(password), salt, 64).toString('hex')

  const passwordsMatch = (password, storedHash, salt) => {
    const calculated = Buffer.from(hashPassword(password, salt), 'hex')
    const stored = Buffer.from(storedHash, 'hex')
    return calculated.length === stored.length && timingSafeEqual(calculated, stored)
  }

  ipcMain.handle('auth:estado', () => {
    const usuario = db.prepare('SELECT usuario FROM usuarios ORDER BY id ASC LIMIT 1').get()
    return { configured: Boolean(usuario), usuario: usuario?.usuario || '' }
  })

  ipcMain.handle('auth:registrar', (_e, { usuario, password }) => {
    const cleanUser = String(usuario || '').trim()
    const cleanPassword = String(password || '')

    if (!cleanUser) throw new Error('Escribe un nombre de usuario')
    if (cleanPassword.length < 4) throw new Error('La contraseña debe tener al menos 4 caracteres')

    const existente = db.prepare('SELECT id FROM usuarios LIMIT 1').get()
    if (existente) throw new Error('Ya existe un usuario configurado')

    const salt = randomBytes(16).toString('hex')
    const passwordHash = hashPassword(cleanPassword, salt)
    const recoveryKey = generateRecoveryKey()
    const recoverySalt = randomBytes(16).toString('hex')
    const recoveryHash = hashPassword(recoveryKey, recoverySalt)

    db.prepare(
      'INSERT INTO usuarios (usuario, password_hash, password_salt, recovery_hash, recovery_salt, created_at) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(cleanUser, passwordHash, salt, recoveryHash, recoverySalt, hoy())

    return { success: true, usuario: cleanUser, recoveryKey }
  })

  ipcMain.handle('auth:login', (_e, { usuario, password }) => {
    const cleanUser = String(usuario || '').trim()
    const cleanPassword = String(password || '')
    const account = db
      .prepare('SELECT usuario, password_hash, password_salt FROM usuarios WHERE usuario = ?')
      .get(cleanUser)

    if (!account || !passwordsMatch(cleanPassword, account.password_hash, account.password_salt)) {
      throw new Error('Usuario o contraseña incorrectos')
    }

    return { success: true, usuario: account.usuario }
  })

  ipcMain.handle('auth:recuperar', (_e, { usuario, recoveryKey, password }) => {
    const cleanUser = String(usuario || '').trim()
    const cleanRecovery = String(recoveryKey || '')
      .trim()
      .toUpperCase()
    const cleanPassword = String(password || '')

    if (!cleanUser || !cleanRecovery) {
      throw new Error('Completa usuario y clave de recuperación')
    }
    if (cleanPassword.length < 4) {
      throw new Error('La nueva contraseña debe tener al menos 4 caracteres')
    }

    const account = db
      .prepare('SELECT id, recovery_hash, recovery_salt FROM usuarios WHERE usuario = ?')
      .get(cleanUser)

    if (
      !account?.recovery_hash ||
      !passwordsMatch(cleanRecovery, account.recovery_hash, account.recovery_salt)
    ) {
      throw new Error('Usuario o clave de recuperación incorrectos')
    }

    const passwordSalt = randomBytes(16).toString('hex')
    const passwordHash = hashPassword(cleanPassword, passwordSalt)
    const newRecoveryKey = generateRecoveryKey()
    const newRecoverySalt = randomBytes(16).toString('hex')
    const newRecoveryHash = hashPassword(newRecoveryKey, newRecoverySalt)

    db.prepare(
      'UPDATE usuarios SET password_hash = ?, password_salt = ?, recovery_hash = ?, recovery_salt = ? WHERE id = ?'
    ).run(passwordHash, passwordSalt, newRecoveryHash, newRecoverySalt, account.id)

    return { success: true, recoveryKey: newRecoveryKey }
  })

  ipcMain.handle('auth:perfil', () => {
    const account = db.prepare(
      'SELECT usuario, created_at FROM usuarios ORDER BY id ASC LIMIT 1'
    ).get()

    return account
      ? {
          usuario: account.usuario,
          createdAt: account.created_at,
          tieneClaveRecuperacion: Boolean(
            db.prepare('SELECT recovery_hash FROM usuarios WHERE id = (SELECT id FROM usuarios LIMIT 1)').get()?.recovery_hash
          )
        }
      : null
  })

  ipcMain.handle('auth:cambiarPassword', (_e, { usuarioActual, passwordActual, passwordNueva }) => {
    const account = db.prepare(
      'SELECT id, usuario, password_hash, password_salt FROM usuarios LIMIT 1'
    ).get()

    if (!account) throw new Error('Usuario no encontrado')

    if (String(usuarioActual || '') !== account.usuario) {
      throw new Error('La sesión no corresponde al usuario configurado')
    }

    if (!passwordsMatch(String(passwordActual || ''), account.password_hash, account.password_salt)) {
      throw new Error('La contraseña actual es incorrecta')
    }

    if (String(passwordNueva || '').length < 4) {
      throw new Error('La nueva contraseña debe tener al menos 4 caracteres')
    }

    const passwordSalt = randomBytes(16).toString('hex')
    const passwordHash = hashPassword(passwordNueva, passwordSalt)

    db.prepare('UPDATE usuarios SET password_hash = ?, password_salt = ? WHERE id = ?')
      .run(passwordHash, passwordSalt, account.id)

    return { success: true }
  })

  ipcMain.handle('auth:nuevaClaveRecuperacion', (_e, { usuarioActual, passwordActual }) => {
    const account = db.prepare(
      'SELECT id, usuario, password_hash, password_salt FROM usuarios LIMIT 1'
    ).get()

    if (!account) throw new Error('Usuario no encontrado')

    if (String(usuarioActual || '') !== account.usuario) {
      throw new Error('La sesión no corresponde al usuario configurado')
    }

    if (!passwordsMatch(String(passwordActual || ''), account.password_hash, account.password_salt)) {
      throw new Error('La contraseña actual es incorrecta')
    }

    const recoveryKey = generateRecoveryKey()
    const recoverySalt = randomBytes(16).toString('hex')
    const recoveryHash = hashPassword(recoveryKey, recoverySalt)

    db.prepare('UPDATE usuarios SET recovery_hash = ?, recovery_salt = ? WHERE id = ?')
      .run(recoveryHash, recoverySalt, account.id)

    return { recoveryKey }
  })

  ipcMain.handle('productos:imagen', (_e, { imagePath }) => {
    try {
      const buffer = readFileSync(String(imagePath || ''))
      const extension = extname(String(imagePath || '')).slice(1).toLowerCase()
      const mimeTypes = {
        png: 'image/png',
        jpg: 'image/jpeg',
        jpeg: 'image/jpeg',
        webp: 'image/webp',
        gif: 'image/gif'
      }
      return `data:${mimeTypes[extension] || 'application/octet-stream'};base64,${buffer.toString('base64')}`
    } catch {
      return ''
    }
  })

  // ---------- Copia de seguridad y restauración ----------
  ipcMain.handle('sistema:crearRespaldo', async () => {
    const selected = await dialog.showOpenDialog({
      title: 'Selecciona dónde guardar la copia de seguridad',
      properties: ['openDirectory', 'createDirectory']
    })
    if (selected.canceled || !selected.filePaths.length) return { canceled: true }

    const stamp = hoy().replace(/-/g, '')
    const time = new Date()
    const suffix = `${String(time.getHours()).padStart(2, '0')}${String(time.getMinutes()).padStart(2, '0')}`
    const backupDir = join(selected.filePaths[0], `inventario-respaldo-${stamp}-${suffix}`)
    mkdirSync(backupDir, { recursive: true })

    try {
      db.exec('PRAGMA wal_checkpoint(TRUNCATE)')
    } catch {
      // La copia también puede hacerse si WAL no requiere consolidación.
    }

    copyFileSync(getDbFile(), join(backupDir, 'inventario.db'))

    const imagesDir = getProductImagesDirectory()
    if (existsSync(imagesDir)) {
      cpSync(imagesDir, join(backupDir, 'product-images'), { recursive: true })
    }

    return { success: true, ruta: backupDir }
  })

  ipcMain.handle('sistema:restaurarRespaldo', async () => {
    const selected = await dialog.showOpenDialog({
      title: 'Selecciona la carpeta de respaldo',
      properties: ['openDirectory']
    })
    if (selected.canceled || !selected.filePaths.length) return { canceled: true }

    const backupDir = selected.filePaths[0]
    const backupDb = join(backupDir, 'inventario.db')
    if (!existsSync(backupDb)) {
      throw new Error('La carpeta seleccionada no contiene inventario.db')
    }

    const header = readFileSync(backupDb).subarray(0, 16).toString('ascii')
    if (header !== 'SQLite format 3\0') {
      throw new Error('El archivo de respaldo no es una base SQLite válida')
    }

    closeDb()
    copyFileSync(backupDb, getDbFile())

    const backupImages = join(backupDir, 'product-images')
    const imagesDir = getProductImagesDirectory()
    if (existsSync(backupImages)) {
      rmSync(imagesDir, { recursive: true, force: true })
      cpSync(backupImages, imagesDir, { recursive: true })
    }

    app.relaunch()
    app.exit(0)
    return { success: true }
  })
}
