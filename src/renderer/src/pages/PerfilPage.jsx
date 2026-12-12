import { useEffect, useState } from 'react'
import PropTypes from 'prop-types'
import Panel from '../components/Panel'

export default function PerfilPage({ usuarioActual, onLogout }) {
  const [perfil, setPerfil] = useState(null)
  const [passwordActual, setPasswordActual] = useState('')
  const [passwordNueva, setPasswordNueva] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [recoveryPassword, setRecoveryPassword] = useState('')
  const [recoveryKey, setRecoveryKey] = useState('')
  const [status, setStatus] = useState('')
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    window.api.auth
      .perfil()
      .then(setPerfil)
      .catch(() => setPerfil(null))
  }, [])

  return (
    <section className="profile-layout">
      <Panel>
        <div className="panel-header">
          <h2>Cuenta</h2>
        </div>

        <div className="profile-summary">
          <div className="profile-avatar">
            {perfil?.usuario?.slice(0, 2).toUpperCase() || usuarioActual.slice(0, 2).toUpperCase()}
          </div>
          <div>
            <strong>{perfil?.usuario || usuarioActual}</strong>
            <span>Usuario administrador</span>
            {perfil?.createdAt && <small>Cuenta creada: {perfil.createdAt}</small>}
          </div>
        </div>

        <div className="profile-security-status">
          <span>Clave de recuperación</span>
          <strong>{perfil?.tieneClaveRecuperacion ? 'Configurada' : 'No configurada'}</strong>
        </div>

        <button type="button" className="secondary-btn logout-btn" onClick={onLogout}>
          Cerrar sesión
        </button>
      </Panel>

      <Panel>
        <div className="panel-header">
          <h2>Seguridad</h2>
        </div>

        <form
          className="stack-form"
          onSubmit={async (event) => {
            event.preventDefault()
            setStatus('')

            if (!passwordActual || !passwordNueva) {
              setStatus('Completa las contraseñas')
              return
            }
            if (passwordNueva !== confirmPassword) {
              setStatus('Las contraseñas nuevas no coinciden')
              return
            }

            setLoading(true)
            try {
              await window.api.auth.cambiarPassword({
                usuarioActual,
                passwordActual,
                passwordNueva
              })
              setPasswordActual('')
              setPasswordNueva('')
              setConfirmPassword('')
              setStatus('Contraseña cambiada correctamente')
            } catch (error) {
              setStatus(error?.message || 'No se pudo cambiar la contraseña')
            } finally {
              setLoading(false)
            }
          }}
        >
          <label>
            Contraseña actual
            <input
              type="password"
              value={passwordActual}
              onChange={(event) => setPasswordActual(event.target.value)}
              autoComplete="current-password"
            />
          </label>
          <label>
            Nueva contraseña
            <input
              type="password"
              value={passwordNueva}
              onChange={(event) => setPasswordNueva(event.target.value)}
              autoComplete="new-password"
            />
          </label>
          <label>
            Confirmar nueva contraseña
            <input
              type="password"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              autoComplete="new-password"
            />
          </label>
          <button type="submit" className="primary-btn" disabled={loading}>
            Cambiar contraseña
          </button>
        </form>

        <div className="profile-divider" />

        <div className="recovery-management">
          <h3>Clave de recuperación</h3>
          <p>Genera una nueva clave. La clave anterior dejará de funcionar.</p>

          <form
            className="stack-form"
            onSubmit={async (event) => {
              event.preventDefault()
              setStatus('')
              if (!recoveryPassword) {
                setStatus('Confirma tu contraseña actual')
                return
              }

              setLoading(true)
              try {
                const result = await window.api.auth.nuevaClaveRecuperacion({
                  usuarioActual,
                  passwordActual: recoveryPassword
                })
                setRecoveryKey(result.recoveryKey)
                setRecoveryPassword('')
                setStatus('Nueva clave generada')
              } catch (error) {
                setStatus(error?.message || 'No se pudo generar la clave')
              } finally {
                setLoading(false)
              }
            }}
          >
            <label>
              Contraseña actual
              <input
                type="password"
                value={recoveryPassword}
                onChange={(event) => setRecoveryPassword(event.target.value)}
                autoComplete="current-password"
              />
            </label>
            <button type="submit" className="secondary-btn" disabled={loading}>
              Generar nueva clave
            </button>
          </form>

          {recoveryKey && (
            <div className="recovery-key-display">
              <span>Nueva clave de recuperación</span>
              <code>{recoveryKey}</code>
              <small>Guárdala ahora. No podrás volver a verla.</small>
            </div>
          )}
        </div>

        {status && (
          <div className="profile-status" role="status">
            {status}
          </div>
        )}
      </Panel>
    </section>
  )
}

PerfilPage.propTypes = {
  usuarioActual: PropTypes.string.isRequired,
  onLogout: PropTypes.func.isRequired
}
