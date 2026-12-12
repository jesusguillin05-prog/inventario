export function reconcilePurchaseTotal(dbRef, compraId) {
  const total = dbRef
    .prepare(
      `SELECT COALESCE(SUM(CASE WHEN modo_costo = 'lote' THEN costo_lote ELSE cantidad * costo_unitario END), 0) AS total
       FROM compra_items WHERE compra_id = ?`
    )
    .get(Number(compraId))?.total

  dbRef
    .prepare('UPDATE compras SET total = ? WHERE id = ?')
    .run(Number(total || 0), Number(compraId))

  return Number(total || 0)
}
