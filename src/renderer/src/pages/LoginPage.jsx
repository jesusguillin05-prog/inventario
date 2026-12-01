import { useState } from 'react'
import PropTypes from 'prop-types'

export default function LoginPage({ branding = {}, onLogin, initialMode = 'login' }) {
  const [mode, setMode] = useState(initialMode)
  const [usuario, setUsuario] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [recoveryKey, setRecoveryKey] = useState('')
  const [showRecoveryKey, setShowRecoveryKey] = useState(false)

  const handleSubmit = async (event) => {
    event.preventDefault()
    setError('')

    if (!usuario.trim() || !password) {
      setError('Completa usuario y contraseña')
      return
    }

    if (mode === 'register' && password !== confirmPassword) {
      setError('Las contraseñas no coinciden')
      return
    }

    if (mode === 'recover' && password !== confirmPassword) {
      setError('Las contraseñas no coinciden')
      return
    }

    setLoading(true)
    try {
      const result =
        mode === 'register'
          ? await window.api.auth.registrar({ usuario: usuario.trim(), password })
          : mode === 'recover'
            ? await window.api.auth.recuperar({
                usuario: usuario.trim(),
                recoveryKey,
                password
              })
            : await window.api.auth.login({ usuario: usuario.trim(), password })

      if (mode === 'register' && result.recoveryKey) {
        setRecoveryKey(result.recoveryKey)
        setShowRecoveryKey(true)
        setError('')
        setLoading(false)
        return
      }

      if (mode === 'recover' && result.recoveryKey) {
        setRecoveryKey(result.recoveryKey)
        setShowRecoveryKey(true)
        setError('Contraseña restablecida. Guarda tu nueva clave de recuperación.')
        setLoading(false)
        return
      }

      onLogin(result.usuario)
    } catch (loginError) {
      setError(
        loginError?.message?.replace(/^Error invoking remote method '[^']+': (Error: )?/, '') ||
          'No se pudo iniciar sesión'
      )
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="login-screen">
      <form
        className="login-card"
        onSubmit={handleSubmit}
        style={showRecoveryKey ? { visibility: 'hidden' } : undefined}
      >
        {branding.logoDataUrl ? (
          <img className="login-logo" src={branding.logoDataUrl} alt="Logo" />
        ) : (
          <div className="login-logo placeholder">
            {branding.nombreEmpresa?.slice(0, 2).toUpperCase() || 'IN'}
          </div>
        )}

        <div className="login-heading">
          <h1>{branding.nombreEmpresa || 'Inventario'}</h1>
          <p>
            {mode === 'register'
              ? 'Crear cuenta de acceso'
              : mode === 'recover'
                ? 'Restablecer contraseña'
                : 'Iniciar sesión'}
          </p>
        </div>

        <label>
          Usuario
          <input
            value={usuario}
            onChange={(event) => setUsuario(event.target.value)}
            autoComplete="username"
            placeholder="Nombre de usuario"
          />
        </label>

        <label>
          Contraseña
          <input
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
            placeholder={mode === 'recover' ? 'Nueva contraseña' : 'Contraseña'}
          />
        </label>

        {mode === 'register' && (
          <label>
            Confirmar contraseña
            <input
              type="password"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              autoComplete="new-password"
              placeholder="Repite la contraseña"
            />
          </label>
        )}

        {mode === 'recover' && (
          <>
            <label>
              Clave de recuperación
              <input
                value={recoveryKey}
                onChange={(event) => setRecoveryKey(event.target.value.toUpperCase())}
                placeholder="XXXX-XXXX-XXXX"
                autoComplete="off"
              />
            </label>

            <label>
              Confirmar nueva contraseña
              <input
                type="password"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                autoComplete="new-password"
                placeholder="Repite la nueva contraseña"
              />
            </label>
          </>
        )}

        {error && (
          <div className="login-error" role="alert">
            {error}
          </div>
        )}

        <button type="submit" className="primary-btn" disabled={loading}>
          {loading
            ? 'Procesando...'
            : mode === 'register'
              ? 'Crear cuenta'
              : mode === 'recover'
                ? 'Restablecer contraseña'
                : 'Ingresar'}
        </button>

        {mode === 'login' && (
          <>
            <button
              type="button"
              className="login-register-link"
              onClick={() => {
                setMode('register')
                setError('')
              }}
            >
              Crear usuario
            </button>
            <button
              type="button"
              className="login-register-link"
              onClick={() => {
                setMode('recover')
                setPassword('')
                setConfirmPassword('')
                setError('')
              }}
            >
              Olvidé mi contraseña
            </button>
          </>
        )}

        {mode === 'recover' && (
          <button
            type="button"
            className="login-register-link"
            onClick={() => {
              setMode('login')
              setRecoveryKey('')
              setError('')
            }}
          >
            Volver al inicio de sesión
          </button>
        )}

        {mode === 'register' && (
          <button
            type="button"
            className="login-register-link"
            onClick={() => {
              setMode('login')
              setPassword('')
              setConfirmPassword('')
              setError('')
            }}
          >
            Volver al inicio de sesión
          </button>
        )}
      </form>

      {showRecoveryKey && (
        <div className="recovery-key-box">
          <strong>Clave de recuperación</strong>
          <code>{recoveryKey}</code>
          <small>Guárdala en un lugar seguro. No podrás volver a verla desde el sistema.</small>
          <button
            type="button"
            className="secondary-btn"
            onClick={() => {
              setShowRecoveryKey(false)
              setMode('login')
              if (mode === 'recover') {
                onLogin(usuario)
              } else {
                onLogin(usuario)
              }
            }}
          >
            {mode === 'recover' ? 'Guardar clave y continuar' : 'Guardar y continuar'}
          </button>
        </div>
      )}
    </main>
  )
}

LoginPage.propTypes = {
  branding: PropTypes.shape({
    nombreEmpresa: PropTypes.string,
    logoDataUrl: PropTypes.string
  }).isRequired,
  onLogin: PropTypes.func.isRequired,
  initialMode: PropTypes.oneOf(['login', 'register'])
}
