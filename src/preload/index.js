import { contextBridge, ipcRenderer } from 'electron'

const invoke =
  (canal) =>
  (...args) =>
    ipcRenderer.invoke(canal, ...args)

contextBridge.exposeInMainWorld('electron', {
  process: { versions: process.versions },
  ipcRenderer: {
    send: (...args) => ipcRenderer.send(...args),
    on: (...args) => ipcRenderer.on(...args),
    removeListener: (...args) => ipcRenderer.removeListener(...args)
  }
})

contextBridge.exposeInMainWorld('api', {
  auth: {
    estado: invoke('auth:estado'),
    registrar: invoke('auth:registrar'),
    login: invoke('auth:login'),
    recuperar: invoke('auth:recuperar'),
    perfil: invoke('auth:perfil'),
    cambiarPassword: invoke('auth:cambiarPassword'),
    nuevaClaveRecuperacion: invoke('auth:nuevaClaveRecuperacion')
  },
  categorias: {
    listar: invoke('categorias:listar'),
    crear: invoke('categorias:crear'),
    eliminar: invoke('categorias:eliminar')
  },
  productos: {
    listar: invoke('productos:listar'),
    guardarImagen: invoke('productos:guardarImagen'),
    imagen: invoke('productos:imagen'),
    crear: invoke('productos:crear'),
    actualizar: invoke('productos:actualizar'),
    toggle: invoke('productos:toggle'),
    eliminar: invoke('productos:eliminar')
  },
  ventas: {
    crear: invoke('ventas:crear'),
    listar: invoke('ventas:listar'),
    eliminar: invoke('ventas:eliminarItem'),
    eliminarItem: invoke('ventas:eliminarItem'),
    anular: invoke('ventas:anular')
  },
  compras: {
    crear: invoke('compras:crear'),
    eliminar: invoke('compras:eliminar'),
    eliminarItem: invoke('compras:eliminarItem')
  },
  inventario: { ajustar: invoke('inventario:ajustar') },
  gastos: { crear: invoke('gastos:crear'), listar: invoke('gastos:listar') },
  reportes: {
    mensual: invoke('reportes:mensual'),
    diario: invoke('reportes:diario')
  },
  sistema: {
    crearRespaldo: invoke('sistema:crearRespaldo'),
    restaurarRespaldo: invoke('sistema:restaurarRespaldo')
  }
})
