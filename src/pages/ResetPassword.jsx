import { useEffect, useState } from 'react';
import { applyDefaultBrand } from '../utils/theme';
import { tx } from '../i18n';
import { useNavigate, useSearchParams } from 'react-router-dom';
import * as authApi from '../api/auth';
import { useNotify } from '../context/NotifyContext.jsx';
import PasswordInput from '../components/PasswordInput.jsx';
import { confirmarAccion } from '../utils/confirmaciones.js';

export default function ResetPassword() {
  // Aun sin centro: color por defecto (igual que DemoPV).
  useEffect(() => { applyDefaultBrand(); }, []);
  const [searchParams] = useSearchParams();
  // Si llega desde el enlace del correo (?token=...) se precarga solo; si el usuario
  // prefirio copiar el codigo a mano, el campo sigue editable igual que antes.
  const [token, setToken] = useState(() => searchParams.get('token') || '');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const { notify, confirmDialog } = useNotify();
  const navigate = useNavigate();

  async function handleSubmit(e) {
    e.preventDefault();
    if (newPassword.length < 8) {
      notify(tx('La contraseña debe tener al menos 8 caracteres'), 'error');
      return;
    }
    if (newPassword !== confirmPassword) {
      notify(tx('Las contraseñas no coinciden'), 'error');
      return;
    }
    if (!(await confirmarAccion(confirmDialog, tx('¿Cambiar tu contraseña?'), { title: tx('Confirmar cambio'), confirmLabel: tx('Sí, cambiar') }))) return;
    setLoading(true);
    try {
      await authApi.resetPassword(token, newPassword);
      notify(tx('Contraseña actualizada, ya puedes iniciar sesión'), 'success');
      navigate('/login');
    } catch (err) {
      notify(err.response?.data?.message ? tx(err.response.data.message) : tx('El código es inválido o expiró'), 'error');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 px-4">
      <form onSubmit={handleSubmit} className="card w-full max-w-sm">
        <h1 className="text-lg font-bold text-gray-800 mb-4">{tx('Restablecer contraseña')}</h1>
        <label className="block text-sm font-medium text-gray-700 mb-1">{tx('Código recibido por correo')}</label>
        <input maxLength={255} className="input mb-4" value={token} onChange={(e) => setToken(e.target.value)} />
        <label className="block text-sm font-medium text-gray-700 mb-1">{tx('Nueva contraseña')}</label>
        <PasswordInput
          className="mb-4"
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
        />
        <label className="block text-sm font-medium text-gray-700 mb-1">{tx('Confirmar contraseña')}</label>
        <PasswordInput
          className="mb-4"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
        />
        <button className="btn-primary w-full" disabled={loading}>
          {loading ? tx('Guardando...') : tx('Restablecer')}
        </button>
      </form>
    </div>
  );
}
