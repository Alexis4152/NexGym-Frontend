import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import * as authApi from '../api/auth';
import { useAuth } from '../context/AuthContext.jsx';
import { useNotify } from '../context/NotifyContext.jsx';
import PasswordInput from '../components/PasswordInput.jsx';
import { tx } from '../i18n';

/**
 * Pantalla obligatoria "Cambia tu contraseña" (homologada con DemoPV): la ve un usuario YA
 * AUTENTICADO al que un admin dio de alta (o le reseteó la contraseña) con una temporal
 * (`user.mustChangePassword`, ver PrivateRoute). Exige la contraseña temporal como comprobante
 * de identidad, una nueva distinta y su confirmación; cada campo valida por separado y en rojo.
 */
export default function ChangePasswordRequired() {
  const { user, setUser, logout } = useAuth();
  const { notify } = useNotify();
  const navigate = useNavigate();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});

  async function handleSubmit(e) {
    e.preventDefault();
    const errors = {};
    if (!currentPassword) errors.currentPassword = tx('La contraseña temporal es obligatoria');
    if (!newPassword) errors.newPassword = tx('La contraseña es obligatoria');
    else if (newPassword.length < 8) errors.newPassword = tx('La contrasena debe tener al menos 8 caracteres');
    else if (newPassword.length > 100) errors.newPassword = tx('La contraseña no puede tener más de 100 caracteres');
    else if (newPassword === currentPassword) errors.newPassword = tx('La nueva contraseña debe ser distinta de la temporal');
    if (!confirmPassword) errors.confirmPassword = tx('Confirma la contraseña');
    else if (newPassword && !errors.newPassword && confirmPassword !== newPassword) errors.confirmPassword = tx('Las contrasenas no coinciden');
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setError('');
      notify(tx('Revisa los campos marcados en rojo'), 'error');
      return;
    }
    setFieldErrors({});
    setError('');
    setLoading(true);
    try {
      await authApi.changePassword(currentPassword, newPassword);
      setUser({ ...user, mustChangePassword: false });
      notify(tx('Contrasena actualizada'), 'success');
      navigate('/');
    } catch (err) {
      setError(err.response?.data?.message ? tx(err.response.data.message) : tx('No se pudo cambiar la contraseña'));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-6 flex justify-center">
          <div className="flex items-center gap-2.5 rounded-2xl bg-gradient-to-br from-brand-700 to-brand-900 px-4 py-3 text-white shadow-lg">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/25">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M6.5 6.5v11M17.5 6.5v11M3 9v6M21 9v6M6.5 12h11" />
              </svg>
            </span>
            <span className="text-lg font-semibold tracking-tight">NexoraSport</span>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="card">
          <h1 className="text-lg font-bold text-gray-800 mb-1">{tx('Cambia tu contraseña')}</h1>
          <p className="text-sm text-gray-500 mb-5">
            {user?.nombre ? tx('Hola {0}, por seguridad elige una contraseña propia distinta a la temporal que recibiste por correo.', user.nombre.split(' ')[0])
              : tx('Por seguridad elige una contraseña propia distinta a la temporal que recibiste por correo.')}
          </p>

          <label className="block text-sm font-medium text-gray-700 mb-1">{tx('Contraseña temporal')}</label>
          <PasswordInput
            className="mb-1"
            placeholder={tx('La que recibiste por correo')}
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
          />
          {fieldErrors.currentPassword && <p className="text-red-600 text-xs mb-3">{fieldErrors.currentPassword}</p>}
          {!fieldErrors.currentPassword && <div className="mb-3" />}

          <label className="block text-sm font-medium text-gray-700 mb-1">{tx('Nueva contrasena')}</label>
          <PasswordInput
            className="mb-1"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
          />
          {fieldErrors.newPassword && <p className="text-red-600 text-xs mb-3">{fieldErrors.newPassword}</p>}
          {!fieldErrors.newPassword && <div className="mb-3" />}

          <label className="block text-sm font-medium text-gray-700 mb-1">{tx('Confirmar contrasena')}</label>
          <PasswordInput
            className="mb-1"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
          />
          {fieldErrors.confirmPassword && <p className="text-red-600 text-xs mb-3">{fieldErrors.confirmPassword}</p>}
          {!fieldErrors.confirmPassword && <div className="mb-3" />}

          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg px-4 py-3 mb-3">
              {error}
            </div>
          )}

          <button className="btn-primary w-full" disabled={loading}>
            {loading ? tx('Guardando...') : tx('Cambiar contraseña y continuar')}
          </button>
          <button type="button" className="w-full text-sm text-gray-400 hover:text-gray-600 mt-3" onClick={logout}>
            {tx('Cerrar sesión')}
          </button>
        </form>
      </div>
    </div>
  );
}
