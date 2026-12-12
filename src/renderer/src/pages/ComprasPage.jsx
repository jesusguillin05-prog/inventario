import { useState } from 'react'
import PropTypes from 'prop-types'
import Panel from '../components/Panel'
import ProductCombo from '../components/ProductCombo'
import {
  formatMoney,
  formatMoneyInput,
  normalizeInputValue,
  parseMoneyInput
} from '../utils/format'

export default function ComprasPage({
  productosActivos,
  categorias,
  purchaseForm,
  setPurchaseForm,
  addToPurchaseCart,
  handlePurchaseSubmit,
  purchaseCart,
  removeFromPurchaseCart,
  purchaseCartTotal,
  adjustmentForm,
  setAdjustmentForm,
  handleAdjustmentSubmit,
  recentAdjustments
}) {
  const [productSearchText, setProductSearchText] = useState('')
  const [purchaseCategoryId, setPurchaseCategoryId] = useState('')
  const [adjustmentCategoryId, setAdjustmentCategoryId] = useState('')
  const [adjustmentSearchText, setAdjustmentSearchText] = useState('')

  const productosCompra = productosActivos.filter(
    (producto) =>
      !purchaseCategoryId || String(producto.categoria_id) === String(purchaseCategoryId)
  )
  const productosAjuste = productosActivos.filter(
    (producto) =>
      !adjustmentCategoryId || String(producto.categoria_id) === String(adjustmentCategoryId)
  )

  const selectedProduct = productosCompra.find(
    (producto) => String(producto.id) === String(purchaseForm.producto_id)
  )
  const productInputValue = selectedProduct ? selectedProduct.nombre : productSearchText

  const selectPurchaseProduct = (producto) => {
    const modoCosto = producto.modo_costo === 'lote' ? 'lote' : 'unitario'
    const costoUnitario = producto
      ? modoCosto === 'lote'
        ? Number(producto.ultimo_costo_lote || 0)
        : Number(producto.costo_unitario || 0) ||
          (Number(producto.stock || 0) > 0
            ? Math.round(Number(producto.costo || 0) / Number(producto.stock))
            : Number(producto.costo || 0))
      : ''

    setProductSearchText(producto.nombre)
    setPurchaseForm((current) => ({
      ...current,
      producto_id: String(producto.id),
      costo_modo: modoCosto,
      costo_unitario: costoUnitario
    }))
  }

  return (
    <section className="grid-2">
      <Panel>
        <div className="panel-header">
          <h2>Carrito de compras</h2>
        </div>

        <form
          className="stack-form"
          onSubmit={(event) => {
            handlePurchaseSubmit(event)
            setProductSearchText('')
          }}
        >
          <label>
            Categoría
            <select
              value={purchaseCategoryId}
              onChange={(event) => {
                setPurchaseCategoryId(event.target.value)
                setProductSearchText('')
                setPurchaseForm((current) => ({
                  ...current,
                  producto_id: '',
                  costo_unitario: ''
                }))
              }}
            >
              <option value="">Todas las categorías</option>
              {categorias.map((categoria) => (
                <option key={categoria.id} value={String(categoria.id)}>
                  {categoria.nombre}
                </option>
              ))}
            </select>
          </label>

          <label>
            Producto
            <ProductCombo
              productos={productosCompra}
              value={productInputValue}
              selectedId={purchaseForm.producto_id}
              onSearch={(nombre) => {
                setProductSearchText(nombre)
                if (!nombre) {
                  setPurchaseForm((current) => ({
                    ...current,
                    producto_id: '',
                    costo_unitario: ''
                  }))
                }
              }}
              onSelect={selectPurchaseProduct}
            />
          </label>

          {productosCompra.length === 0 && (
            <div className="empty-note">No hay productos activos en esta categoría.</div>
          )}

          <label>
            Forma de costo
            <select
              value={purchaseForm.costo_modo || 'unitario'}
              onChange={(event) =>
                setPurchaseForm((current) => ({
                  ...current,
                  costo_modo: event.target.value,
                  costo_unitario: ''
                }))
              }
            >
              <option value="unitario">Costo unitario</option>
              <option value="lote">Costo del lote</option>
            </select>
          </label>

          <div className="field-row two-col">
            <label>
              Cantidad
              <input
                type="number"
                min="1"
                value={normalizeInputValue(purchaseForm.cantidad)}
                onChange={(event) =>
                  setPurchaseForm((current) => ({
                    ...current,
                    cantidad: event.target.value
                  }))
                }
              />
            </label>
            <label>
              {purchaseForm.costo_modo === 'lote' ? 'Costo del lote' : 'Costo unitario'}
              <input
                type="text"
                inputMode="numeric"
                value={formatMoneyInput(purchaseForm.costo_unitario)}
                onChange={(event) =>
                  setPurchaseForm((current) => ({
                    ...current,
                    costo_unitario: parseMoneyInput(event.target.value)
                  }))
                }
              />
            </label>
          </div>

          <div className="inline-actions">
            <button
              type="button"
              className="secondary-btn"
              onClick={() => {
                addToPurchaseCart()
                setProductSearchText('')
              }}
            >
              Agregar al carrito
            </button>
            <button type="submit" className="primary-btn">
              Registrar compra
            </button>
          </div>
        </form>

        <div className="cart-summary">
          <div className="cart-header">
            <strong>Resumen</strong>
            <span>{purchaseCart.length} producto(s)</span>
          </div>

          {purchaseCart.length ? (
            <div className="cart-list">
              {purchaseCart.map((item) => (
                <div key={item.cartId ?? item.producto_id} className="cart-row">
                  <div>
                    <span>{item.nombre}</span>
                    <small>
                      {item.cantidad} unidad(es) ·{' '}
                      {item.modo_costo === 'lote'
                        ? `Lote ${formatMoney(item.costo_lote)}`
                        : formatMoney(item.costo_unitario)}
                    </small>
                  </div>
                  <div className="cart-row-actions">
                    <strong>
                      {formatMoney(
                        item.modo_costo === 'lote'
                          ? item.costo_lote
                          : item.cantidad * item.costo_unitario
                      )}
                    </strong>
                    <button
                      type="button"
                      className="text-btn"
                      onClick={() => removeFromPurchaseCart(item)}
                    >
                      Quitar
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="empty-note">El carrito de compras está vacío.</p>
          )}

          <div className="cart-total">
            <span>Total</span>
            <strong>{formatMoney(purchaseCartTotal)}</strong>
          </div>
        </div>
      </Panel>

      <Panel>
        <div className="panel-header">
          <h2>Ajuste de inventario</h2>
        </div>

        <p className="muted panel-note">
          Solo se usa para corregir stock por merma, daño, regalo o conteo manual.
        </p>

        <form onSubmit={handleAdjustmentSubmit} className="stack-form">
          <label>
            Categoría
            <select
              value={adjustmentCategoryId}
              onChange={(event) => {
                setAdjustmentCategoryId(event.target.value)
                setAdjustmentSearchText('')
                setAdjustmentForm((current) => ({
                  ...current,
                  producto_id: ''
                }))
              }}
            >
              <option value="">Todas las categorías</option>
              {categorias.map((categoria) => (
                <option key={categoria.id} value={String(categoria.id)}>
                  {categoria.nombre}
                </option>
              ))}
            </select>
          </label>

          <label>
            Producto
            <ProductCombo
              productos={productosAjuste}
              value={
                productosAjuste.find(
                  (producto) => String(producto.id) === String(adjustmentForm.producto_id)
                )?.nombre ?? adjustmentSearchText
              }
              selectedId={adjustmentForm.producto_id}
              onSearch={(nombre) => {
                setAdjustmentSearchText(nombre)
                if (!nombre) {
                  setAdjustmentForm((current) => ({ ...current, producto_id: '' }))
                }
              }}
              onSelect={(producto) => {
                setAdjustmentSearchText(producto.nombre)
                setAdjustmentForm((current) => ({
                  ...current,
                  producto_id: String(producto.id)
                }))
              }}
            />
          </label>

          {productosAjuste.length === 0 && (
            <div className="empty-note">No hay productos activos en esta categoría.</div>
          )}

          <div className="field-row two-col">
            <label>
              Cantidad (+ suma, - resta)
              <input
                type="number"
                value={normalizeInputValue(adjustmentForm.cantidad)}
                onChange={(event) =>
                  setAdjustmentForm((current) => ({
                    ...current,
                    cantidad: event.target.value
                  }))
                }
              />
            </label>
            <label>
              Motivo
              <input
                value={normalizeInputValue(adjustmentForm.nota)}
                onChange={(event) =>
                  setAdjustmentForm((current) => ({ ...current, nota: event.target.value }))
                }
                placeholder="Merma, daño, regalo..."
              />
            </label>
          </div>

          <button type="submit" className="secondary-btn">
            Aplicar ajuste
          </button>
        </form>

        {recentAdjustments.length > 0 && (
          <div className="recent-adjustments">
            <div className="panel-header compact">
              <h3>Últimos ajustes</h3>
            </div>
            <ul className="simple-list">
              {recentAdjustments.map((ajuste) => (
                <li key={ajuste.id}>
                  <div>
                    <span>{ajuste.producto}</span>
                    <small>{ajuste.nota}</small>
                  </div>
                  <strong>
                    {ajuste.cantidad > 0 ? '+' : ''}
                    {ajuste.cantidad}
                  </strong>
                </li>
              ))}
            </ul>
          </div>
        )}
      </Panel>
    </section>
  )
}

ComprasPage.propTypes = {
  productos: PropTypes.arrayOf(
    PropTypes.shape({
      id: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
      nombre: PropTypes.string,
      costo: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
      stock: PropTypes.oneOfType([PropTypes.number, PropTypes.string])
    })
  ).isRequired,
  productosActivos: PropTypes.arrayOf(
    PropTypes.shape({
      id: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
      nombre: PropTypes.string,
      costo: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
      categoria_id: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
      stock: PropTypes.oneOfType([PropTypes.number, PropTypes.string])
    })
  ).isRequired,
  purchaseForm: PropTypes.shape({
    producto_id: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
    cantidad: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
    costo_unitario: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
    nota: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
    costo_modo: PropTypes.oneOf(['unitario', 'lote'])
  }).isRequired,
  setPurchaseForm: PropTypes.func.isRequired,
  addToPurchaseCart: PropTypes.func.isRequired,
  handlePurchaseSubmit: PropTypes.func.isRequired,
  purchaseCart: PropTypes.arrayOf(
    PropTypes.shape({
      producto_id: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
      nombre: PropTypes.string,
      cantidad: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
      costo_unitario: PropTypes.oneOfType([PropTypes.number, PropTypes.string])
    })
  ).isRequired,
  removeFromPurchaseCart: PropTypes.func.isRequired,
  purchaseCartTotal: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
  adjustmentForm: PropTypes.shape({
    producto_id: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
    cantidad: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
    nota: PropTypes.oneOfType([PropTypes.number, PropTypes.string])
  }).isRequired,
  setAdjustmentForm: PropTypes.func.isRequired,
  handleAdjustmentSubmit: PropTypes.func.isRequired,
  recentAdjustments: PropTypes.arrayOf(
    PropTypes.shape({
      id: PropTypes.string,
      producto: PropTypes.string,
      cantidad: PropTypes.number,
      nota: PropTypes.string,
      fecha: PropTypes.string
    })
  ).isRequired,
  categorias: PropTypes.arrayOf(
    PropTypes.shape({
      id: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
      nombre: PropTypes.string
    })
  ).isRequired
}
