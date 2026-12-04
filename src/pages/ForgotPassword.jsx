import { useEffect, useState } from 'react';
import { applyDefaultBrand } from '../utils/theme';
import { tx } from '../i18n';
import { Link } from 'react-router-dom';
import * as authApi from '../api/auth';

export default function ForgotPassword() {
  // Aun sin centro: color por defecto (igual que DemoPV).
  useEffect(() => { applyDefaultBrand(); }, []);
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setLoading(true);
    try {
      await authApi.forgotPassword(email);
      setSent(true);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 px-4">
      <div className="card w-full max-w-sm">
        <h1 className="text-lg font-bold text-gray-800 mb-4">{tx('Recuperar contraseña')}</h1>
        {sent ? (
          <div className="text-sm text-gray-600 space-y-2">
            <p>{tx('Si el correo existe en el sistema, te llegará un mensaje con un enlace para restablecer tu contraseña.')}</p>
            <p>
              {tx('Da clic en ese enlace; si no abre, copia el código que viene en el correo y pégalo en la')}{' '}
              <Link to="/reset-password" className="text-brand-600 hover:underline">{tx('pantalla de restablecer contraseña')}</Link>.
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit}>
            <label className="block text-sm font-medium text-gray-700 mb-1">{tx('Correo')}</label>
            <input maxLength={150} className="input mb-4" value={email} onChange={(e) => setEmail(e.target.value)} />
            <button className="btn-primary w-full" disabled={loading}>
              {loading ? tx('Enviando...') : tx('Enviar instrucciones')}
            </button>
          </form>
        )}
        <Link to="/login" className="block text-center text-xs text-brand-600 hover:underline mt-4">
          {tx('Volver a iniciar sesión')}
        </Link>
      </div>
    </div>
  );
}
