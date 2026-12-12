import { useMemo, useState } from 'react'
import PropTypes from 'prop-types'

export default function ProductCombo({
  productos,
  value,
  selectedId,
  onSearch,
  onSelect,
  placeholder = 'Escribe el nombre del producto'
}) {
  const [open, setOpen] = useState(false)

  const filteredProducts = useMemo(() => {
    const query = String(value || '')
      .trim()
      .toLowerCase()
    if (!query) return productos
    return productos.filter((producto) =>
      String(producto.nombre || '')
        .toLowerCase()
        .includes(query)
    )
  }, [productos, value])

  return (
    <div className="product-combo">
      <input
        value={value}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 120)}
        onChange={(event) => {
          onSearch(event.target.value)
          setOpen(true)
        }}
        placeholder={placeholder}
        aria-expanded={open}
        role="combobox"
      />

      {open && (
        <div className="product-combo-menu">
          {filteredProducts.length ? (
            filteredProducts.map((producto) => (
              <button
                type="button"
                key={producto.id}
                className={`product-combo-option${String(selectedId) === String(producto.id) ? ' active' : ''}`}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => {
                  onSelect(producto)
                  setOpen(false)
                }}
              >
                <span>{producto.nombre}</span>
                <small>Stock: {producto.stock}</small>
              </button>
            ))
          ) : (
            <div className="product-combo-empty">Sin coincidencias</div>
          )}
        </div>
      )}
    </div>
  )
}

ProductCombo.propTypes = {
  productos: PropTypes.arrayOf(
    PropTypes.shape({
      id: PropTypes.oneOfType([PropTypes.number, PropTypes.string]).isRequired,
      nombre: PropTypes.string,
      stock: PropTypes.oneOfType([PropTypes.number, PropTypes.string])
    })
  ).isRequired,
  value: PropTypes.string.isRequired,
  selectedId: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
  onSearch: PropTypes.func.isRequired,
  onSelect: PropTypes.func.isRequired,
  placeholder: PropTypes.string
}
