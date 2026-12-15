import { useEffect, useState } from 'react'
import PageHeader from './components/PageHeader'
import Toast from './components/Toast'
import { useInventoryData, emptyProductForm } from './hooks/useInventoryData'
import ComprasPage from './pages/ComprasPage'
import ConfiguracionPage from './pages/ConfiguracionPage'
import DashboardPage from './pages/DashboardPage'
import GastosPage from './pages/GastosPage'
import ProductosPage from './pages/ProductosPage'
import ReportesPage from './pages/ReportesPage'
import VentasPage from './pages/VentasPage'
import { monthLabel, thisMonth, today, looksLikeError } from './utils/format'
import LoginPage from './pages/LoginPage'
import PerfilPage from './pages/PerfilPage'
import PropTypes from 'prop-types'

const PAGE_TITLES = {
  dashboard: { title: 'Resumen', subtitle: 'Cómo va tu negocio' },
  productos: { title: 'Productos', subtitle: 'Catálogo, precios y stock' },
  ventas: { title: 'Ventas', subtitle: 'Registra y consulta tus ventas' },
  compras: { title: 'Compras', subtitle: 'Entradas de mercancía y ajustes de stock' },
  gastos: { title: 'Gastos', subtitle: 'Gastos operativos del negocio' },
  reportes: { title: 'Reportes', subtitle: 'Balance mensual y productos más vendidos' },
  configuracion: { title: 'Configuración', subtitle: 'Nombre, logo y colores' },
  perfil: { title: 'Perfil', subtitle: 'Cuenta y seguridad' }
}

const NAV_ITEMS = [
  ['dashboard', 'Resumen'],
  ['productos', 'Productos'],
  ['ventas', 'Ventas'],
  ['compras', 'Compras'],
  ['gastos', 'Gastos'],
  ['reportes', 'Reportes'],
  ['configuracion', 'Configuración'],
  ['perfil', 'Perfil']
]

const NAV_ICONS = {
  dashboard: 'M3 12a9 9 0 1 1 18 0v7H3v-7Zm4 7v-5m5 5v-8m5 8v-3',
  productos: 'M12 2l9 5-9 5-9-5 9-5Zm-9 5v10l9 5 9-5V7M12 12v10',
  ventas: 'M3 3h18l-2 13H6L3 3Zm3 18h12M8 9h8',
  compras: 'M3 6h18M5 6v12h14V6M8 10h8M9 14h6',
  gastos: 'M4 7h16v12H4V7Zm4-3h8v3H8V4Zm2 7h4',
  reportes: 'M4 20V10m5 10V4m5 16v-7m5 7V7',
  configuracion: 'M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Zm7-3.5 2-1-2-4-2 1-2-1-1-2h-4l-1 2-2 1-2-1-2 4 2 1v2l-2 1 2 4 2-1 2 1 1 2h4l1-2 2-1 2 1 2-4-2-1v-2Z',
  perfil: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 8a7 7 0 0 1 14 0'
}

function NavIcon({ name }) {
  return (
    <svg className="nav-icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d={NAV_ICONS[name]} />
    </svg>
  )
}

NavIcon.propTypes = { name: PropTypes.string.isRequired }

function App() {
  const [authChecked, setAuthChecked] = useState(false)
  const [isAuthenticated, setIsAuthenticated] = useState(false)
  const [authConfigured, setAuthConfigured] = useState(false)
  const [authenticatedUser, setAuthenticatedUser] = useState('')
  const {
    tab,
    setTab,
    categorias,
    productos,
    ventas,
    ventasCategoryId,
    setVentasCategoryId,
    report,
    reportCategoryId,
    setReportCategoryId,
    status,
    categoryName,
    setCategoryName,
    setSelectedCategoryId,
    productSearch,
    setProductSearch,
    productSortBy,
    setProductSortBy,
    showInactiveProducts,
    setShowInactiveProducts,
    reportMonth,
    setReportMonth,
    reportDate,
    setReportDate,
    reportPeriodType,
    setReportPeriodType,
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
    purchaseCart,
    branding,
    setBranding,
    selectedCategoryForProducts,
    categoriaActual,
    productosActivos,
    productosStockBajo,
    productosPorCategoria,
    saleCartTotal,
    purchaseCartTotal,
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
    parseMoneyInput
  } = useInventoryData()

  const stockAlerts = productosStockBajo.map((producto) => ({
    ...producto,
    estado: Number(producto.stock ?? 0) === 0 ? 'agotado' : 'bajo'
  }))

  const page = PAGE_TITLES[tab] || PAGE_TITLES.dashboard
  const pageSubtitle =
    tab === 'dashboard'
      ? `${page.subtitle} · ${monthLabel(reportMonth)}`
      : tab === 'reportes'
        ? reportPeriodType === 'day'
          ? `${page.subtitle} · ${reportDate}`
          : `${page.subtitle} · ${monthLabel(reportMonth)}`
        : page.subtitle
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    try {
      return window.localStorage.getItem('sidebarCollapsed') === 'true'
    } catch {
      return false
    }
  })

  useEffect(() => {
    const checkAuth = async () => {
      try {
        const estado = await window.api.auth.estado()
        setAuthConfigured(Boolean(estado.configured))
      } finally {
        setAuthChecked(true)
      }
    }
    checkAuth()
  }, [])

  useEffect(() => {
    try {
      window.localStorage.setItem('sidebarCollapsed', String(sidebarCollapsed))
    } catch {
      // Mantener el estado aunque no esté disponible el almacenamiento local.
    }
  }, [sidebarCollapsed])

  useEffect(() => {
    if (!notificationsOpen) return undefined

    const closeOnOutsideClick = (event) => {
      if (!event.target.closest('.notification-wrapper')) {
        setNotificationsOpen(false)
      }
    }

    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setNotificationsOpen(false)
    }

    document.addEventListener('mousedown', closeOnOutsideClick)
    document.addEventListener('keydown', closeOnEscape)

    return () => {
      document.removeEventListener('mousedown', closeOnOutsideClick)
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [notificationsOpen])

  if (!authChecked) {
    return (
      <main className="login-screen">
        <div className="login-loading">Cargando...</div>
      </main>
    )
  }

  if (!isAuthenticated) {
    return (
      <LoginPage
        branding={branding}
        initialMode={authConfigured ? 'login' : 'register'}
        onLogin={(usuario) => {
          setAuthenticatedUser(usuario)
          setIsAuthenticated(true)
        }}
      />
    )
  }

  return (
    <div className={`app-shell ${sidebarCollapsed ? 'sidebar-hidden' : ''}`}>
      <aside className={`sidebar ${sidebarCollapsed ? 'collapsed' : ''}`}>
        <div className="brand-block">
          {branding.logoDataUrl ? (
            <img className="brand-logo" src={branding.logoDataUrl} alt="Logo de la empresa" />
          ) : (
            <div className="brand-logo placeholder">
              {branding.nombreEmpresa?.slice(0, 2).toUpperCase() || 'IN'}
            </div>
          )}
          <h2>{branding.nombreEmpresa || 'Inventario'}</h2>
        </div>

        <nav className="nav-tabs" aria-label="Navegación principal">
          {NAV_ITEMS.map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={tab === id ? 'tab-button active' : 'tab-button'}
              title={label}
              onClick={() => {
                setTab(id)
                if (window.innerWidth <= 800) setSidebarCollapsed(true)
              }}
            >
              <NavIcon name={id} />
              <span className="nav-label">{label}</span>
            </button>
          ))}
        </nav>
      </aside>

      <main className="main-panel">
        <div className="content-inner">
          <div className="topbar-actions">
            <button
              type="button"
              className="sidebar-toggle"
              aria-label="Ocultar o mostrar el menú"
              title="Ocultar o mostrar el menú"
              onClick={() => setSidebarCollapsed((collapsed) => !collapsed)}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M3 6h18M3 12h18m-7 6h7" />
              </svg>
            </button>

            <div className="topbar-actions-right">
              <div className="notification-wrapper">
                <button
                  type="button"
                  className="notification-toggle"
                  aria-label="Notificaciones de stock"
                  onClick={() => setNotificationsOpen((open) => !open)}
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M15 17h5l-1.4-1.4A2 2 0 0 1 18 14.2V11a6 6 0 1 0-12 0v3.2a2 2 0 0 1-.6 1.4L4 17h5m6 0a3 3 0 1 1-6 0m6 0H9" />
                  </svg>
                  {stockAlerts.length > 0 && <span className="notification-dot" />}
                </button>

                {notificationsOpen && stockAlerts.length > 0 && (
                  <div className="notification-panel" aria-live="polite">
                    {stockAlerts.map((producto) => (
                      <div
                        key={producto.id}
                        className={`notification-item ${
                          producto.estado === 'agotado' ? 'is-alert' : ''
                        }`}
                      >
                        <div>
                          <strong>{producto.nombre}</strong>
                          <small>{producto.stock} unidades</small>
                        </div>
                        <span>{producto.estado === 'agotado' ? 'Agotado' : 'Stock bajo'}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <button
                type="button"
                className="topbar-profile"
                aria-label="Abrir perfil"
                title="Perfil"
                onClick={() => setTab('perfil')}
              >
                {String(authenticatedUser || 'AP')
                  .trim()
                  .split(/\s+/)
                  .slice(0, 2)
                  .map((part) => part[0])
                  .join('')
                  .toUpperCase()}
              </button>
            </div>
          </div>

          <PageHeader title={page.title} subtitle={pageSubtitle}>
            {tab === 'reportes' && (
              <div className="header-actions">
                <label>
                  Periodo
                  <select
                    value={reportPeriodType}
                    onChange={(event) => setReportPeriodType(event.target.value)}
                  >
                    <option value="month">Mes</option>
                    <option value="day">Día</option>
                  </select>
                </label>
                {reportPeriodType === 'day' ? (
                  <label>
                    Día
                    <input
                      type="date"
                      value={reportDate}
                      onChange={(event) => setReportDate(event.target.value || today())}
                    />
                  </label>
                ) : (
                  <label>
                    Mes
                    <input
                      type="month"
                      value={reportMonth}
                      onChange={(event) => setReportMonth(event.target.value || thisMonth())}
                    />
                  </label>
                )}
                <label>
                  Categoría
                  <select
                    value={reportCategoryId}
                    onChange={(event) => setReportCategoryId(event.target.value)}
                  >
                    <option value="">General</option>
                    {categorias.map((categoria) => (
                      <option key={categoria.id} value={String(categoria.id)}>
                        {categoria.nombre}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            )}
          </PageHeader>

          {tab === 'dashboard' && (
            <DashboardPage
              report={report}
              productosStockBajo={productosStockBajo}
              ventas={ventas}
              setTab={setTab}
            />
          )}

          {tab === 'productos' && (
            <ProductosPage
              categorias={categorias}
              selectedCategoryForProducts={selectedCategoryForProducts}
              setSelectedCategoryId={setSelectedCategoryId}
              categoryName={categoryName}
              setCategoryName={setCategoryName}
              handleCreateCategory={handleCreateCategory}
              productSearch={productSearch}
              setProductSearch={setProductSearch}
              productSortBy={productSortBy}
              setProductSortBy={setProductSortBy}
              showInactiveProducts={showInactiveProducts}
              setShowInactiveProducts={setShowInactiveProducts}
              categoriaActual={categoriaActual}
              productosPorCategoria={productosPorCategoria}
              pendingDelete={pendingDelete}
              setPendingDelete={setPendingDelete}
              handleDeleteCategory={handleDeleteCategory}
              handleEditProduct={handleEditProduct}
              handleProductImageUpload={handleProductImageUpload}
              handleToggleProduct={handleToggleProduct}
              handleDeleteProduct={handleDeleteProduct}
              productForm={productForm}
              setProductForm={setProductForm}
              emptyProductForm={emptyProductForm}
              handleProductSubmit={handleProductSubmit}
              formatMoneyInput={formatMoneyInput}
              parseMoneyInput={parseMoneyInput}
            />
          )}

          {tab === 'ventas' && (
            <VentasPage
              productos={productos}
              productosActivos={productosActivos}
              saleForm={saleForm}
              setSaleForm={setSaleForm}
              addToSaleCart={addToSaleCart}
              handleSaleSubmit={handleSaleSubmit}
              handleDeleteSale={handleDeleteSale}
              saleCart={saleCart}
              removeFromSaleCart={removeFromSaleCart}
              saleCartTotal={saleCartTotal}
              ventas={ventas}
              setVentasCategoryId={setVentasCategoryId}
              categorias={categorias}
              ventasCategoryId={ventasCategoryId}
            />
          )}

          {tab === 'compras' && (
            <ComprasPage
              productos={productos}
              productosActivos={productosActivos}
              categorias={categorias}
              purchaseForm={purchaseForm}
              setPurchaseForm={setPurchaseForm}
              addToPurchaseCart={addToPurchaseCart}
              handlePurchaseSubmit={handlePurchaseSubmit}
              purchaseCart={purchaseCart}
              removeFromPurchaseCart={removeFromPurchaseCart}
              purchaseCartTotal={purchaseCartTotal}
              adjustmentForm={adjustmentForm}
              setAdjustmentForm={setAdjustmentForm}
              handleAdjustmentSubmit={handleAdjustmentSubmit}
              recentAdjustments={recentAdjustments}
            />
          )}

          {tab === 'gastos' && (
            <GastosPage
              expenseForm={expenseForm}
              setExpenseForm={setExpenseForm}
              handleExpenseSubmit={handleExpenseSubmit}
              gastos={gastos}
            />
          )}

          {tab === 'reportes' && <ReportesPage report={report} periodType={reportPeriodType} />}

          {tab === 'configuracion' && (
            <ConfiguracionPage
              branding={branding}
              setBranding={setBranding}
              handleLogoUpload={handleLogoUpload}
              handleResetBranding={handleResetBranding}
            />
          )}

          {tab === 'perfil' && (
            <PerfilPage
              usuarioActual={authenticatedUser}
              onLogout={() => {
                setIsAuthenticated(false)
                setAuthenticatedUser('')
              }}
            />
          )}
        </div>
      </main>

      {confirmation ? (
        <div className="modal-overlay" onClick={() => setConfirmation(null)}>
          <div className="modal-card" onClick={(event) => event.stopPropagation()}>
            <div className="modal-header">
              <h3>{confirmation.title || 'Confirmación'}</h3>
              <button type="button" className="modal-close" onClick={() => setConfirmation(null)}>
                ×
              </button>
            </div>
            <p className="modal-message">{confirmation.message}</p>
            <div className="modal-actions">
              <button type="button" className="secondary-btn" onClick={() => setConfirmation(null)}>
                Cancelar
              </button>
              <button
                type="button"
                className="primary-btn"
                onClick={() => {
                  if (confirmation.onConfirm) confirmation.onConfirm()
                }}
              >
                Aceptar
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {status ? <Toast message={status} isError={looksLikeError(status)} /> : null}
    </div>
  )
}

export default App
