import { useCallback, useEffect, useMemo, useState } from 'react'
import { useBranding } from './useBranding'
import { useProductCatalog } from './useProductCatalog'
import {
  errorMessage,
  formatMoney,
  formatMoneyInput,
  normalizeInputValue,
  parseMoneyInput,
  thisMonth,
  today
} from '../utils/format'

export const emptyProductForm = {
  nombre: '',
  costo: '',
  costo_modo: 'unit',
  precio: '',
  stock_minimo: '',
  stock_inicial: '',
  imagen: ''
}

export const emptySaleForm = {
  producto_id: '',
  cantidad: 1,
  precio_unitario: ''
}

export const emptyPurchaseForm = {
  producto_id: '',
  cantidad: 1,
  costo_unitario: '',
  costo_modo: 'unitario'
}

export const emptyExpenseForm = {
  fecha: today(),
  categoria: 'otro',
  descripcion: '',
  monto: ''
}

export const emptyAdjustmentForm = {
  producto_id: '',
  cantidad: 1,
  nota: ''
}

export const defaultReport = {
  ingresos: 0,
  costoVendido: 0,
  utilidadBruta: 0,
  gastosOperativos: 0,
  utilidadNeta: 0,
  comprasDelMes: 0,
  valorInventario: 0,
  masVendidos: []
}

const makeCartItemId = () => `${Date.now()}-${Math.random().toString(16).slice(2)}`

export function useInventoryData() {
  const [tab, setTab] = useState('dashboard')
  const [categorias, setCategorias] = useState([])
  const [productos, setProductos] = useState([])
  const [ventas, setVentas] = useState([])
  const [ventasCategoryId, setVentasCategoryId] = useState('')
  const [report, setReport] = useState(defaultReport)
  const [reportCategoryId, setReportCategoryId] = useState('')
  const [reportPeriodType, setReportPeriodType] = useState('month')
  const [reportDate, setReportDate] = useState(today())
  const [status, setStatus] = useState('')
  const [categoryName, setCategoryName] = useState('')
  const [selectedCategoryId, setSelectedCategoryId] = useState('')
  const [productSearch, setProductSearch] = useState('')
  const [productSortBy, setProductSortBy] = useState('nombre')
  const [showInactiveProducts, setShowInactiveProducts] = useState(false)
  const [reportMonth, setReportMonth] = useState(thisMonth())
  const [productForm, setProductForm] = useState(emptyProductForm)
  const [saleForm, setSaleForm] = useState(emptySaleForm)
  const [purchaseForm, setPurchaseForm] = useState(emptyPurchaseForm)
  const [expenseForm, setExpenseForm] = useState(emptyExpenseForm)
  const [gastos, setGastos] = useState([])
  const [adjustmentForm, setAdjustmentForm] = useState(emptyAdjustmentForm)
  const [pendingDelete, setPendingDelete] = useState(null)
  const [confirmation, setConfirmation] = useState(null)
  const [saleCart, setSaleCart] = useState([])
  const [purchaseCart, setPurchaseCart] = useState([])
  const [recentAdjustments, setRecentAdjustments] = useState([])
  const { branding, setBranding, handleLogoUpload, handleResetBranding } = useBranding()
  const {
    selectedCategoryForProducts,
    categoriaActual,
    productosActivos,
    productosStockBajo,
    productosPorCategoria
  } = useProductCatalog({
    categorias,
    productos,
    selectedCategoryId,
    productSearch,
    productSortBy,
    showInactiveProducts
  })

  const loadData = useCallback(async () => {
    if (typeof window === 'undefined' || !window.api) {
      return
    }

    try {
      const [categoriasData, productosData, ventasData, resumenData, gastosData] =
        await Promise.all([
          window.api.categorias.listar(),
          window.api.productos.listar({ includeInactive: true }),
          window.api.ventas.listar(ventasCategoryId || null),
          window.api.reportes[reportPeriodType === 'day' ? 'diario' : 'mensual'](
            reportPeriodType === 'day' ? reportDate : reportMonth,
            reportCategoryId || null
          ),
          window.api.gastos.listar(reportMonth)
        ])

      setCategorias(Array.isArray(categoriasData) ? categoriasData : [])
      setProductos(Array.isArray(productosData) ? productosData : [])
      setVentas(Array.isArray(ventasData) ? ventasData : [])
      setReport(resumenData && typeof resumenData === 'object' ? resumenData : defaultReport)
      setGastos(Array.isArray(gastosData) ? gastosData : [])
    } catch (error) {
      setStatus(errorMessage(error, 'Error al cargar los datos'))
    }
  }, [reportCategoryId, reportMonth, reportDate, reportPeriodType, ventasCategoryId])

  useEffect(() => {
    if (!status) return undefined
    const timeoutId = setTimeout(() => setStatus(''), 4000)
    return () => clearTimeout(timeoutId)
  }, [status])

  useEffect(() => {
    const timeoutId = setTimeout(() => {
      void loadData()
    }, 0)

    return () => clearTimeout(timeoutId)
  }, [loadData])

  const handleCreateCategory = async (event) => {
    event.preventDefault()

    if (!categoryName.trim()) {
      setStatus('Escribe un nombre para la categoría')
      return
    }

    try {
      const categoriaId = await window.api.categorias.crear({ nombre: categoryName.trim() })
      setCategoryName('')
      setStatus('Categoría creada correctamente')
      const categoriasActualizadas = await window.api.categorias.listar()
      setCategorias(categoriasActualizadas)
      setSelectedCategoryId(String(categoriaId))
      setTab('productos')
    } catch (error) {
      setStatus(errorMessage(error, 'No se pudo crear la categoría'))
    }
  }

  const handleEditProduct = (producto) => {
    const modoCosto = producto.modo_costo === 'lote' ? 'lot' : 'unit'
    const costoUnitarioPrevio = Number(producto.costo_unitario || 0)
    const costo =
      modoCosto === 'lote'
        ? Number(producto.ultimo_costo_lote ?? 0) || costoUnitarioPrevio
        : costoUnitarioPrevio ||
          (Number(producto.stock ?? 0) > 0
            ? Math.round(Number(producto.costo ?? 0) / Number(producto.stock))
            : Number(producto.costo ?? 0))

    setProductForm({
      id: String(producto.id),
      nombre: producto.nombre || '',
      costo,
      costo_modo: modoCosto,
      costo_unitario: costoUnitarioPrevio,
      costo_total: Number(producto.costo ?? 0),
      ultimo_cantidad_lote: Number(producto.ultimo_cantidad_lote ?? 0),
      precio: producto.precio ?? '',
      stock_minimo: producto.stock_minimo ?? '',
      stock_inicial: '',
      stock_actual: Number(producto.stock ?? 0),
      imagen: producto.imagen || ''
    })
    setSelectedCategoryId(String(producto.categoria_id ?? selectedCategoryForProducts))
  }

  const handleProductImageUpload = async (event) => {
    const file = event.target.files?.[0]
    if (!file) return

    const dataUrl = await new Promise((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(String(reader.result || ''))
      reader.onerror = () => reject(new Error('No se pudo leer la imagen'))
      reader.readAsDataURL(file)
    })

    const savedPath = await window.api.productos.guardarImagen({
      dataUrl,
      nombre: productForm.nombre || file.name || 'producto'
    })

    setProductForm((current) => ({
      ...current,
      imagen: savedPath
    }))
    event.target.value = ''
  }

  const handleToggleProduct = async (productoId, activo) => {
    try {
      await window.api.productos.toggle({ id: Number(productoId), activo: Number(activo) })
      setStatus(activo ? 'Producto reactivado' : 'Producto desactivado')
      setProductForm(emptyProductForm)
      await loadData()
    } catch (error) {
      setStatus(errorMessage(error, 'No se pudo cambiar el estado del producto'))
    }
  }

  const askToDelete = (key) => {
    setPendingDelete(key)
    setTimeout(() => setPendingDelete((actual) => (actual === key ? null : actual)), 4000)
  }

  const handleDeleteProduct = (producto) => {
    setConfirmation({
      title: 'Eliminar producto',
      message: `¿Seguro que deseas eliminar “${producto.nombre}”? Esta acción no se puede deshacer.`,
      onConfirm: async () => {
        try {
          await window.api.productos.eliminar({ id: producto.id })
          setStatus('Producto eliminado')
          if (String(productForm.id) === String(producto.id)) setProductForm(emptyProductForm)
          await loadData()
        } catch (error) {
          setStatus(errorMessage(error, 'No se pudo eliminar el producto'))
        }
        setConfirmation(null)
        setPendingDelete(null)
      },
      onCancel: () => {
        setConfirmation(null)
        setPendingDelete(null)
      }
    })
  }

  const handleDeleteCategory = async () => {
    if (!categoriaActual) return
    const key = `categoria:${categoriaActual.id}`
    if (pendingDelete !== key) {
      askToDelete(key)
      return
    }

    try {
      await window.api.categorias.eliminar({ id: categoriaActual.id })
      setStatus('Categoría eliminada')
    } catch (error) {
      setStatus(errorMessage(error, 'No se pudo eliminar la categoría'))
    }
    setPendingDelete(null)
    await loadData()
  }

  const handleProductSubmit = async (event) => {
    event.preventDefault()

    if (!selectedCategoryId) {
      setStatus('Primero crea o selecciona una categoría')
      return false
    }

    const stockInicial = Number(productForm.stock_inicial || 0)
    const stockActual = Number(productForm.stock_actual || 0)
    const costoIngresado = Number(productForm.costo || 0)
    const modoCosto = productForm.costo_modo === 'lot' ? 'lote' : 'unitario'
    const costoUnitario = modoCosto === 'lote' ? 0 : costoIngresado
    const costoAlmacenado = productForm.id
      ? modoCosto === 'lote'
        ? Number(productForm.costo_total ?? 0)
        : costoIngresado * stockActual
      : modoCosto === 'lote'
        ? costoIngresado
        : costoIngresado * stockInicial
    const precioUnitario = Number(productForm.precio || 0)

    const payload = {
      id: productForm.id ? Number(productForm.id) : null,
      nombre: productForm.nombre.trim(),
      categoria_id: Number(selectedCategoryId),
      costo: costoAlmacenado,
      costo_unitario: costoUnitario,
      modo_costo: modoCosto,
      ultimo_costo_lote: modoCosto === 'lote' ? costoIngresado : 0,
      ultimo_cantidad_lote:
        modoCosto === 'lote'
          ? productForm.id
            ? Number(productForm.ultimo_cantidad_lote ?? 0)
            : stockInicial
          : 0,
      precio: precioUnitario,
      stock_minimo: Number(productForm.stock_minimo || 0),
      stock_inicial: productForm.id ? 0 : stockInicial,
      imagen: productForm.imagen || null
    }

    if (!payload.nombre) {
      setStatus('El nombre del producto es obligatorio')
      return false
    }

    try {
      if (payload.id) {
        await window.api.productos.actualizar(payload)
        setStatus('Producto actualizado correctamente')
      } else {
        await window.api.productos.crear(payload)
        setStatus('Producto agregado correctamente')
      }

      setProductForm(emptyProductForm)
      await loadData()
      return true
    } catch (error) {
      setStatus(errorMessage(error, 'No se pudo guardar el producto'))
      return false
    }
  }

  const addToSaleCart = () => {
    if (!saleForm.producto_id || !saleForm.cantidad || !saleForm.precio_unitario) {
      setStatus('Completa producto, cantidad y precio de venta')
      return
    }

    const producto = productosActivos.find(
      (item) => String(item.id) === String(saleForm.producto_id)
    )
    if (!producto) {
      setStatus('Selecciona un producto válido')
      return
    }

    const cantidad = Number(saleForm.cantidad)
    const precio = Number(saleForm.precio_unitario)
    if (!Number.isInteger(cantidad) || cantidad <= 0) {
      setStatus('La cantidad debe ser un número entero mayor a 0')
      return
    }
    if (precio <= 0) {
      setStatus('El precio de venta debe ser mayor a 0')
      return
    }

    setSaleCart((current) => {
      const existing = current.find((item) => String(item.producto_id) === String(producto.id))
      if (existing) {
        return current.map((item) =>
          String(item.producto_id) === String(producto.id)
            ? { ...item, cantidad: item.cantidad + cantidad, precio_unitario: precio }
            : item
        )
      }
      return [
        ...current,
        {
          cartId: makeCartItemId(),
          producto_id: Number(producto.id),
          nombre: producto.nombre,
          cantidad,
          precio_unitario: precio,
          stock: Number(producto.stock ?? 0)
        }
      ]
    })

    setStatus('Producto agregado al carrito')
    setSaleForm(emptySaleForm)
  }

  const removeFromSaleCart = (itemToRemove) => {
    setSaleCart((current) => current.filter((item) => item !== itemToRemove))
  }

  const saleCartTotal = useMemo(
    () =>
      saleCart.reduce(
        (sum, item) => sum + Number(item.cantidad || 0) * Number(item.precio_unitario || 0),
        0
      ),
    [saleCart]
  )

  const handleSaleSubmit = async (event) => {
    event.preventDefault()

    const itemsForSale = saleCart.length
      ? saleCart
      : saleForm.producto_id
        ? [
            {
              producto_id: Number(saleForm.producto_id),
              cantidad: Number(saleForm.cantidad || 0),
              precio_unitario: Number(saleForm.precio_unitario || 0),
              nombre:
                productosActivos.find((item) => String(item.id) === String(saleForm.producto_id))
                  ?.nombre || 'Producto'
            }
          ]
        : []

    if (!itemsForSale.length) {
      setStatus('Agrega un producto o selecciona uno para vender')
      return
    }

    const totalDirecto = itemsForSale.reduce(
      (sum, item) => sum + Number(item.cantidad || 0) * Number(item.precio_unitario || 0),
      0
    )

    setConfirmation({
      title: 'Confirmar venta',
      message: `¿Seguro que deseas registrar esta venta por ${formatMoney(totalDirecto)}?`,
      onConfirm: async () => {
        try {
          const payloadItems = itemsForSale.map((item) => ({
            producto_id: Number(item.producto_id),
            cantidad: Number(item.cantidad),
            precio_unitario: Number(item.precio_unitario)
          }))

          await window.api.ventas.crear({
            fecha: today(),
            metodo_pago: 'efectivo',
            items: payloadItems
          })

          setStatus('Venta registrada con éxito')
          setSaleCart([])
          setSaleForm(emptySaleForm)
          setConfirmation(null)
          await loadData()
        } catch (error) {
          setStatus(errorMessage(error, 'No se pudo registrar la venta'))
          setConfirmation(null)
        }
      },
      onCancel: () => setConfirmation(null)
    })
  }

  const handleDeleteSale = async (itemId) => {
    setConfirmation({
      title: 'Eliminar venta',
      message: '¿Seguro que quieres eliminar esta venta? El stock se devolverá.',
      onConfirm: async () => {
        try {
          await window.api.ventas.eliminar({ id: itemId })
          setStatus('Venta eliminada. El stock ha sido devuelto.')
          setConfirmation(null)
          await loadData()
        } catch (error) {
          setStatus(errorMessage(error, 'No se pudo eliminar la venta'))
          setConfirmation(null)
        }
      },
      onCancel: () => setConfirmation(null)
    })
  }

  const addToPurchaseCart = () => {
    if (!purchaseForm.producto_id || !purchaseForm.cantidad || !purchaseForm.costo_unitario) {
      setStatus('Completa producto, cantidad y costo del lote')
      return
    }

    const producto = productosActivos.find(
      (item) => String(item.id) === String(purchaseForm.producto_id)
    )
    if (!producto) {
      setStatus('Selecciona un producto válido')
      return
    }

    const cantidad = Number(purchaseForm.cantidad)
    const costoIngresado = Number(purchaseForm.costo_unitario || 0)
    if (!Number.isInteger(cantidad) || cantidad <= 0) {
      setStatus('La cantidad debe ser un número entero mayor a 0')
      return
    }

    const modoCosto = purchaseForm.costo_modo === 'lote' ? 'lote' : 'unitario'
    const costoUnitario = modoCosto === 'unitario' ? costoIngresado : 0
    if (costoIngresado <= 0) {
      setStatus(modoCosto === 'lote'
        ? 'El costo del lote debe ser mayor a cero'
        : 'El costo unitario debe ser mayor a cero')
      return
    }

    setPurchaseCart((current) => {
      const existing = current.find((item) => String(item.producto_id) === String(producto.id))
      if (existing) {
        return current.map((item) =>
          String(item.producto_id) === String(producto.id)
            ? {
                ...item,
                cantidad: item.cantidad + cantidad,
                costo_unitario: costoUnitario,
                modo_costo: modoCosto,
                costo_lote: modoCosto === 'lote' ? costoIngresado : 0,
                cantidad_lote: modoCosto === 'lote' ? cantidad : 0
              }
            : item
        )
      }
      return [
        ...current,
        {
          cartId: makeCartItemId(),
          producto_id: Number(producto.id),
          nombre: producto.nombre,
          cantidad,
          costo_unitario: costoUnitario,
          modo_costo: modoCosto,
          costo_lote: modoCosto === 'lote' ? costoIngresado : 0,
          cantidad_lote: modoCosto === 'lote' ? cantidad : 0
        }
      ]
    })

    setStatus('Producto agregado al carrito de compras')
    setPurchaseForm(emptyPurchaseForm)
  }

  const removeFromPurchaseCart = (itemToRemove) => {
    setPurchaseCart((current) => current.filter((item) => item !== itemToRemove))
  }

  const purchaseCartTotal = useMemo(
    () =>
      purchaseCart.reduce(
        (sum, item) =>
          sum +
          (item.modo_costo === 'lote'
            ? Number(item.costo_lote || 0)
            : Number(item.cantidad || 0) * Number(item.costo_unitario || 0)),
        0
      ),
    [purchaseCart]
  )

  const handlePurchaseSubmit = async (event) => {
    event.preventDefault()

    const directQuantity = Number(purchaseForm.cantidad || 0)
    const directInputCost = Number(purchaseForm.costo_unitario || 0)
    const directMode = purchaseForm.costo_modo === 'lote' ? 'lote' : 'unitario'
    const directUnitCost = directMode === 'unitario' ? directInputCost : 0

    const items = purchaseCart.length
      ? purchaseCart.map((item) => ({
          producto_id: Number(item.producto_id),
          cantidad: Number(item.cantidad),
          costo_unitario: Number(item.costo_unitario),
          modo_costo: item.modo_costo === 'lote' ? 'lote' : 'unitario',
          costo_lote: Number(item.costo_lote || 0),
          cantidad_lote: Number(item.cantidad_lote || 0)
        }))
      : [
          {
            producto_id: Number(purchaseForm.producto_id),
            cantidad: directQuantity,
            costo_unitario: directUnitCost,
            modo_costo: directMode,
            costo_lote: directMode === 'lote' ? directInputCost : 0,
            cantidad_lote: directMode === 'lote' ? directQuantity : 0
          }
        ]

    if (
      !items.length ||
      !items[0]?.producto_id ||
      !items[0]?.cantidad ||
      (items[0]?.modo_costo === 'lote'
        ? !items[0]?.costo_lote
        : !items[0]?.costo_unitario)
    ) {
      setStatus('Completa producto, cantidad y costo del lote')
      return
    }

    try {
      await window.api.compras.crear({
        fecha: today(),
        proveedor_id: null,
        items
      })

      setStatus('Compra registrada correctamente')
      setPurchaseCart([])
      setPurchaseForm(emptyPurchaseForm)
      await loadData()
    } catch (error) {
      setStatus(errorMessage(error, 'No se pudo registrar la compra'))
    }
  }

  const handleExpenseSubmit = async (event) => {
    event.preventDefault()

    try {
      await window.api.gastos.crear({
        fecha: expenseForm.fecha,
        categoria: expenseForm.categoria || 'otro',
        descripcion: expenseForm.descripcion,
        monto: Number(expenseForm.monto || 0)
      })

      setStatus('Gasto guardado')
      setExpenseForm({ ...emptyExpenseForm, fecha: today() })
      await loadData()
    } catch (error) {
      setStatus(errorMessage(error, 'No se pudo guardar el gasto'))
    }
  }

  const handleAdjustmentSubmit = async (event) => {
    event.preventDefault()

    if (!adjustmentForm.producto_id) {
      setStatus('Selecciona un producto para ajustar stock')
      return
    }

    const currentProduct = productosActivos.find(
      (producto) => String(producto.id) === String(adjustmentForm.producto_id)
    )

    try {
      await window.api.inventario.ajustar({
        producto_id: Number(adjustmentForm.producto_id),
        cantidad: Number(adjustmentForm.cantidad),
        nota: adjustmentForm.nota || 'Ajuste manual',
        fecha: today()
      })

      const nota = adjustmentForm.nota || 'Ajuste manual'
      const cantidad = Number(adjustmentForm.cantidad || 0)

      setRecentAdjustments((current) =>
        [
          {
            id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
            producto: currentProduct?.nombre || 'Producto',
            cantidad,
            nota,
            fecha: today()
          },
          ...current
        ].slice(0, 6)
      )

      setStatus('Ajuste de inventario aplicado')
      setAdjustmentForm(emptyAdjustmentForm)
      await loadData()
    } catch (error) {
      setStatus(errorMessage(error, 'No se pudo ajustar el inventario'))
    }
  }

  return {
    tab,
    setTab,
    categorias,
    setCategorias,
    productos,
    setProductos,
    ventas,
    setVentas,
    ventasCategoryId,
    setVentasCategoryId,
    report,
    setReport,
    reportCategoryId,
    setReportCategoryId,
    reportPeriodType,
    setReportPeriodType,
    reportDate,
    setReportDate,
    status,
    setStatus,
    categoryName,
    setCategoryName,
    selectedCategoryId,
    setSelectedCategoryId,
    productSearch,
    setProductSearch,
    productSortBy,
    setProductSortBy,
    showInactiveProducts,
    setShowInactiveProducts,
    reportMonth,
    setReportMonth,
    productForm,
    setProductForm,
    saleForm,
    setSaleForm,
    purchaseForm,
    setPurchaseForm,
    expenseForm,
    setExpenseForm,
    gastos,
    adjustmentForm,
    setAdjustmentForm,
    recentAdjustments,
    pendingDelete,
    setPendingDelete,
    confirmation,
    setConfirmation,
    saleCart,
    setSaleCart,
    purchaseCart,
    setPurchaseCart,
    branding,
    setBranding,
    selectedCategoryForProducts,
    categoriaActual,
    productosActivos,
    productosStockBajo,
    productosPorCategoria,
    saleCartTotal,
    purchaseCartTotal,
    loadData,
    handleLogoUpload,
    handleResetBranding,
    handleCreateCategory,
    handleEditProduct,
    handleProductImageUpload,
    handleToggleProduct,
    handleDeleteProduct,
    handleDeleteCategory,
    handleProductSubmit,
    addToSaleCart,
    removeFromSaleCart,
    handleSaleSubmit,
    handleDeleteSale,
    addToPurchaseCart,
    removeFromPurchaseCart,
    handlePurchaseSubmit,
    handleExpenseSubmit,
    handleAdjustmentSubmit,
    formatMoneyInput,
    normalizeInputValue,
    parseMoneyInput
  }
}
