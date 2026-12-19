import { useState } from 'react';
import { tx } from '../i18n';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import * as authApi from '../api/auth';
import { useNotify } from '../context/NotifyContext.jsx';
import PasswordInput from '../components/PasswordInput.jsx';
import { confirmarAccion } from '../utils/confirmaciones.js';
import PaseLayout from '../components/login/PaseLayout.jsx';
import useLoginTheme from '../components/login/useLoginTheme.js';

export default function ResetPassword() {
  // Mismo pase de acceso y tema del mes que el Login.
  const theme = useLoginTheme();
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
    <PaseLayout theme={theme} titulo={tx('Restablecer contraseña')} subtitulo={tx('Escribe el código del correo y tu nueva contraseña.')}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="reset-token" className="mb-1.5 block text-sm font-medium text-gray-700">{tx('Código recibido por correo')}</label>
          <input id="reset-token" maxLength={255} className="input py-2.5" value={token} onChange={(e) => setToken(e.target.value)} />
        </div>
        <div>
          <label className="mb-1.5 block text-sm font-medium text-gray-700">{tx('Nueva contraseña')}</label>
          <PasswordInput autoComplete="new-password" inputClassName="py-2.5" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
        </div>
        <div>
          <label className="mb-1.5 block text-sm font-medium text-gray-700">{tx('Confirmar contraseña')}</label>
          <PasswordInput autoComplete="new-password" inputClassName="py-2.5" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} />
        </div>
        <button className="btn-primary w-full py-2.5 text-sm font-semibold" disabled={loading}>
          {loading ? tx('Guardando...') : tx('Restablecer')}
        </button>
      </form>
      <Link to="/login" className="btn-chip-neutro mx-auto mt-5 flex w-fit">
        {tx('Volver a iniciar sesión')}
      </Link>
    </PaseLayout>
  );
}
