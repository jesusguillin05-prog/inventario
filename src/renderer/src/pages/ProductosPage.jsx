import { useEffect, useState } from 'react'
import PropTypes from 'prop-types'
import Panel from '../components/Panel'
import { formatMoney, normalizeInputValue } from '../utils/format'

export default function ProductosPage({
  categorias,
  selectedCategoryForProducts,
  setSelectedCategoryId,
  categoryName,
  setCategoryName,
  handleCreateCategory,
  productSearch,
  setProductSearch,
  productSortBy,
  setProductSortBy,
  showInactiveProducts,
  setShowInactiveProducts,
  categoriaActual,
  productosPorCategoria,
  pendingDelete,
  setPendingDelete,
  handleDeleteCategory,
  handleEditProduct,
  handleProductImageUpload,
  handleToggleProduct,
  handleDeleteProduct,
  productForm,
  setProductForm,
  emptyProductForm,
  handleProductSubmit,
  formatMoneyInput,
  parseMoneyInput
}) {
  const [isProductModalOpen, setIsProductModalOpen] = useState(false)
  const [productViewMode, setProductViewMode] = useState('grid')
  const [localImageSources, setLocalImageSources] = useState({})

  const getImageSource = (imagePath) => {
    if (!imagePath) return ''

    const value = String(imagePath).trim()
    if (!value) return ''

    if (value.startsWith('data:')) return value

    if (localImageSources[value]) return localImageSources[value]

    if (value.startsWith('app-image://')) {
      try {
        return localImageSources[decodeURIComponent(value.replace('app-image://', ''))] || ''
      } catch {
        return ''
      }
    }

    if (value.startsWith('file://')) {
      try {
        const normalized = decodeURI(value.replace(/^file:\/\/\/ ?/, ''))
        return localImageSources[normalized] || localImageSources[value] || ''
      } catch {
        return ''
      }
    }

    if (value.startsWith('http://') || value.startsWith('https://') || value.startsWith('blob:')) {
      return value
    }

    return localImageSources[value] || ''
  }

  const openCreateProductModal = () => {
    setProductForm(emptyProductForm)
    setIsProductModalOpen(true)
  }

  const openEditProductModal = (producto) => {
    handleEditProduct(producto)
    setIsProductModalOpen(true)
  }

  const closeProductModal = () => {
    setProductForm(emptyProductForm)
    setIsProductModalOpen(false)
  }

  const handleProductModalSubmit = async (event) => {
    const submitted = await handleProductSubmit(event)
    if (submitted) {
      closeProductModal()
    }
  }

  const renderProductForm = () => (
    <>
      <div className="product-image-upload-box">
        <label className="product-image-picker">
          {productForm.imagen ? (
            <img src={getImageSource(productForm.imagen)} alt="Preview del producto" />
          ) : (
            <span>Agregar foto</span>
          )}
          <input type="file" accept="image/*" onChange={handleProductImageUpload} />
        </label>
      </div>

      <label>
        Nombre
        <input
          value={normalizeInputValue(productForm.nombre)}
          onChange={(event) =>
            setProductForm((current) => ({ ...current, nombre: event.target.value }))
          }
          placeholder="Nombre"
        />
      </label>

      <label>
        Tipo de costo
        <select
          value={productForm.costo_modo || 'unit'}
          onChange={(event) =>
            setProductForm((current) => ({
              ...current,
              costo_modo: event.target.value
            }))
          }
        >
          <option value="unit">Costo unitario</option>
          <option value="lot">Costo del lote</option>
        </select>
      </label>

      <div className="field-row two-col">
        <label>
          {productForm.costo_modo === 'lot' ? 'Costo del lote' : 'Costo unitario'}
          <input
            type="text"
            inputMode="numeric"
            value={formatMoneyInput(productForm.costo)}
            onChange={(event) =>
              setProductForm((current) => ({
                ...current,
                costo: parseMoneyInput(event.target.value)
              }))
            }
          />
        </label>
        <label>
          Precio sugerido
          <input
            type="text"
            inputMode="numeric"
            value={formatMoneyInput(productForm.precio)}
            onChange={(event) =>
              setProductForm((current) => ({
                ...current,
                precio: parseMoneyInput(event.target.value)
              }))
            }
          />
        </label>
      </div>

      {!productForm.id && (
        <div className="field-row two-col">
          <label>
            Stock mínimo
            <input
              type="number"
              min="0"
              value={normalizeInputValue(productForm.stock_minimo)}
              onChange={(event) =>
                setProductForm((current) => ({
                  ...current,
                  stock_minimo: event.target.value
                }))
              }
            />
          </label>
          <label>
            Stock inicial
            <input
              type="number"
              min="0"
              value={normalizeInputValue(productForm.stock_inicial)}
              onChange={(event) =>
                setProductForm((current) => ({
                  ...current,
                  stock_inicial: event.target.value
                }))
              }
              placeholder="0"
            />
          </label>
        </div>
      )}

      {productForm.id && (
        <small className="muted">
          El stock real se actualiza con compras, ventas y ajustes de inventario, no desde la
          edición del producto.
        </small>
      )}

      <div className="inline-actions modal-actions">
        <button type="submit" className="primary-btn">
          {productForm.id ? 'Actualizar producto' : 'Guardar producto'}
        </button>
        {productForm.id ? (
          <button type="button" className="secondary-btn" onClick={closeProductModal}>
            Cancelar
          </button>
        ) : null}
      </div>
    </>
  )

  useEffect(() => {
    const localPaths = new Set()

    const resolvePhysicalPath = (imagePath) => {
      const value = String(imagePath || '').trim()
      if (!value) return ''
      if (value.startsWith('app-image://')) {
        return decodeURIComponent(value.replace('app-image://', ''))
      }
      if (value.startsWith('file:///')) {
        return decodeURI(value.replace(/^file:\/\/\//, '').replace(/\//g, '\\'))
      }
      if (value.startsWith('file://')) {
        return decodeURI(value.replace(/^file:\/\//, ''))
      }
      if (/^[A-Za-z]:[\\/]/.test(value)) return value
      return ''
    }

    const addPhysicalPath = (imagePath) => {
      const physicalPath = resolvePhysicalPath(imagePath)
      if (physicalPath) localPaths.add(physicalPath)
    }

    if (productForm.imagen) addPhysicalPath(productForm.imagen)
    productosPorCategoria.forEach((producto) => {
      if (producto.imagen) addPhysicalPath(producto.imagen)
    })

    localPaths.forEach(async (imagePath) => {
      if (localImageSources[imagePath]) return
      try {
        const dataUrl = await window.api.productos.imagen({ imagePath })
        if (dataUrl) {
          setLocalImageSources((current) => {
            const updated = { ...current, [imagePath]: dataUrl }
            if (productForm.imagen) {
              updated[String(productForm.imagen)] = dataUrl
            }
            productosPorCategoria.forEach((producto) => {
              if (producto.imagen && resolvePhysicalPath(producto.imagen) === imagePath) {
                updated[String(producto.imagen)] = dataUrl
              }
            })
            return updated
          })
        }
      } catch {
        // Mantener el placeholder si la imagen no existe
      }
    })
  }, [productForm.imagen, productosPorCategoria, localImageSources])

  return (
    <Panel>
      <div className="panel-header products-header">
        <div className="category-selector">
          {categorias.map((categoria) => (
            <button
              key={categoria.id}
              type="button"
              className={
                selectedCategoryForProducts === String(categoria.id) ? 'chip active' : 'chip'
              }
              onClick={() => setSelectedCategoryId(String(categoria.id))}
            >
              {categoria.nombre}
            </button>
          ))}
        </div>

        <form className="inline-form" onSubmit={handleCreateCategory}>
          <input
            value={normalizeInputValue(categoryName)}
            onChange={(event) => setCategoryName(event.target.value)}
            placeholder="Nueva categoría"
          />
          <button type="submit" className="primary-btn small-btn">
            + Categoría
          </button>
        </form>
      </div>

      {categoriaActual ? (
        <>
          <div className="toolbar">
            <label className="toolbar-grow">
              Buscar producto
              <input
                value={normalizeInputValue(productSearch)}
                onChange={(event) => setProductSearch(event.target.value)}
                placeholder="Nombre o categoría"
              />
            </label>
            <label className="toolbar-sort">
              Ordenar por
              <select
                value={productSortBy}
                onChange={(event) => setProductSortBy(event.target.value)}
              >
                <option value="nombre">Nombre</option>
                <option value="precio">Precio</option>
                <option value="stock">Stock</option>
                <option value="costo">Costo</option>
              </select>
            </label>
            <button
              type="button"
              className="secondary-btn"
              onClick={() => setShowInactiveProducts((actual) => !actual)}
            >
              {showInactiveProducts ? 'Ocultar inactivos' : 'Ver inactivos'}
            </button>
            <button
              type="button"
              className="primary-btn add-product-btn"
              onClick={openCreateProductModal}
            >
              + Agregar producto
            </button>
          </div>

          <div className="view-toggle" aria-label="Modo de vista">
            <span>Vista:</span>
            <button
              type="button"
              className={productViewMode === 'grid' ? 'view-toggle-btn active' : 'view-toggle-btn'}
              onClick={() => setProductViewMode('grid')}
              aria-label="Vista en cuadrícula"
              title="Cuadrícula"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <rect x="3" y="3" width="7" height="7" rx="1" />
                <rect x="14" y="3" width="7" height="7" rx="1" />
                <rect x="3" y="14" width="7" height="7" rx="1" />
                <rect x="14" y="14" width="7" height="7" rx="1" />
              </svg>
            </button>
            <button
              type="button"
              className={productViewMode === 'list' ? 'view-toggle-btn active' : 'view-toggle-btn'}
              onClick={() => setProductViewMode('list')}
              aria-label="Vista en lista"
              title="Lista"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M8 6h13M8 12h13M8 18h13" />
                <rect x="3" y="4" width="2" height="2" rx="0.5" />
                <rect x="3" y="10" width="2" height="2" rx="0.5" />
                <rect x="3" y="16" width="2" height="2" rx="0.5" />
              </svg>
            </button>
          </div>

          <div className="product-layout">
            <div className="list-panel">
              <div className="list-panel-header">
                <h3>{categoriaActual.nombre}</h3>
                {pendingDelete === `categoria:${categoriaActual.id}` ? (
                  <div className="inline-actions">
                    <button
                      type="button"
                      className="secondary-btn danger-btn small-btn"
                      onClick={handleDeleteCategory}
                    >
                      Confirmar
                    </button>
                    <button
                      type="button"
                      className="secondary-btn small-btn"
                      onClick={() => setPendingDelete(null)}
                    >
                      Cancelar
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    className="secondary-btn danger-btn small-btn"
                    onClick={handleDeleteCategory}
                  >
                    Eliminar categoría
                  </button>
                )}
              </div>

              <div
                className={
                  productViewMode === 'list'
                    ? 'product-card-grid product-list-view'
                    : 'product-card-grid'
                }
              >
                {productosPorCategoria.length ? (
                  productosPorCategoria.map((producto) => (
                    <article className="product-card" key={producto.id}>
                      <div className="product-card-image">
                        {producto.imagen ? (
                          <img src={getImageSource(producto.imagen)} alt={producto.nombre} />
                        ) : (
                          <div className="product-card-placeholder" aria-label="Sin imagen">
                            <span>Sin imagen</span>
                          </div>
                        )}
                        {Number(producto.activo) !== 1 && (
                          <span className="product-card-status">Inactivo</span>
                        )}
                      </div>

                      <div className="product-card-body">
                        <h4 className="product-card-title">{producto.nombre}</h4>

                        <div className="product-card-details">
                          <div>
                            <span>Stock</span>
                            <strong>{producto.stock}</strong>
                          </div>
                          <div>
                            <span>Costo</span>
                            <strong>
                              {formatMoney(
                                producto.modo_costo === 'lote'
                                  ? producto.ultimo_costo_lote || producto.costo_unitario || producto.costo
                                  : producto.costo_unitario ||
                                    (Number(producto.stock || 0) > 0
                                      ? Math.round(Number(producto.costo || 0) / Number(producto.stock))
                                      : producto.costo)
                              )}
                            </strong>
                          </div>
                        </div>

                        <div className="product-card-price">
                          <span>Precio</span>
                          <strong>{formatMoney(producto.precio)}</strong>
                        </div>

                        <div className="product-card-actions">
                          <button
                            type="button"
                            className="secondary-btn product-icon-btn product-edit-btn"
                            onClick={() => openEditProductModal(producto)}
                            aria-label={`Editar ${producto.nombre}`}
                            title="Editar producto"
                          >
                            <svg viewBox="0 0 24 24" aria-hidden="true">
                              <path d="M14.7 5.3l4 4M4 20l4.2-1 10.1-10.1a1.4 1.4 0 0 0 0-2l-1.2-1.2a1.4 1.4 0 0 0-2 0L5 15.8 4 20Z" />
                            </svg>
                          </button>
                          <button
                            type="button"
                            className="secondary-btn small-btn"
                            onClick={() =>
                              handleToggleProduct(
                                producto.id,
                                Number(producto.activo) === 1 ? 0 : 1
                              )
                            }
                          >
                            {Number(producto.activo) === 1 ? 'Desactivar' : 'Activar'}
                          </button>
                          <button
                            type="button"
                            className="secondary-btn danger-btn product-icon-btn product-delete-btn"
                            onClick={() => handleDeleteProduct(producto)}
                            aria-label={`Eliminar ${producto.nombre}`}
                            title="Eliminar producto"
                          >
                            <svg viewBox="0 0 24 24" aria-hidden="true">
                              <path d="M4 7h16M9 7V4h6v3m-8 0l1 13h8l1-13M10 11v5m4-5v5" />
                            </svg>
                          </button>
                        </div>
                      </div>
                    </article>
                  ))
                ) : (
                  <div className="product-grid-empty">
                    No hay productos para esta búsqueda o categoría.
                  </div>
                )}
              </div>
            </div>

            {isProductModalOpen && (
              <div className="modal-overlay" onClick={closeProductModal}>
                <div
                  className="modal-card product-modal-card"
                  onClick={(event) => event.stopPropagation()}
                >
                  <div className="modal-header">
                    <h3>{productForm.id ? 'Editar producto' : 'Agregar producto'}</h3>
                    <button
                      type="button"
                      className="modal-close"
                      onClick={closeProductModal}
                      aria-label="Cerrar"
                    >
                      ×
                    </button>
                  </div>
                  <form className="stack-form" onSubmit={handleProductModalSubmit}>
                    {renderProductForm()}
                  </form>
                </div>
              </div>
            )}
          </div>
        </>
      ) : (
        <p className="empty-note">Crea una categoría para empezar a registrar productos.</p>
      )}
    </Panel>
  )
}

ProductosPage.propTypes = {
  categorias: PropTypes.arrayOf(
    PropTypes.shape({
      id: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
      nombre: PropTypes.string
    })
  ).isRequired,
  selectedCategoryForProducts: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
  setSelectedCategoryId: PropTypes.func.isRequired,
  categoryName: PropTypes.string,
  setCategoryName: PropTypes.func.isRequired,
  handleCreateCategory: PropTypes.func.isRequired,
  productSearch: PropTypes.string,
  setProductSearch: PropTypes.func.isRequired,
  productSortBy: PropTypes.string,
  setProductSortBy: PropTypes.func.isRequired,
  showInactiveProducts: PropTypes.bool,
  setShowInactiveProducts: PropTypes.func.isRequired,
  categoriaActual: PropTypes.shape({
    id: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
    nombre: PropTypes.string
  }),
  productosPorCategoria: PropTypes.arrayOf(
    PropTypes.shape({
      id: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
      nombre: PropTypes.string,
      stock: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
      costo: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
      precio: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
      activo: PropTypes.oneOfType([PropTypes.number, PropTypes.string])
    })
  ).isRequired,
  pendingDelete: PropTypes.oneOfType([PropTypes.number, PropTypes.string, PropTypes.bool]),
  setPendingDelete: PropTypes.func.isRequired,
  handleDeleteCategory: PropTypes.func.isRequired,
  handleEditProduct: PropTypes.func.isRequired,
  handleProductImageUpload: PropTypes.func.isRequired,
  handleToggleProduct: PropTypes.func.isRequired,
  handleDeleteProduct: PropTypes.func.isRequired,
  productForm: PropTypes.shape({
    id: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
    nombre: PropTypes.string,
    costo: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
    precio: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
    stock_minimo: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
    stock_inicial: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
    imagen: PropTypes.string,
    costo_modo: PropTypes.oneOf(['unit', 'lot'])
  }).isRequired,
  setProductForm: PropTypes.func.isRequired,
  emptyProductForm: PropTypes.shape({
    nombre: PropTypes.string,
    costo: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
    precio: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
    stock_minimo: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
    stock_inicial: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
    imagen: PropTypes.string
  }).isRequired,
  handleProductSubmit: PropTypes.func.isRequired,
  formatMoneyInput: PropTypes.func.isRequired,
  parseMoneyInput: PropTypes.func.isRequired
}
