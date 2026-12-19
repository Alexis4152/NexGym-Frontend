import { useState } from 'react';
import { tx } from '../i18n';
import { Link } from 'react-router-dom';
import * as authApi from '../api/auth';
import PaseLayout from '../components/login/PaseLayout.jsx';
import useLoginTheme from '../components/login/useLoginTheme.js';

export default function ForgotPassword() {
  // Mismo pase de acceso y tema del mes que el Login.
  const theme = useLoginTheme();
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
    <PaseLayout
      theme={theme}
      titulo={tx('Recuperar contraseña')}
      subtitulo={sent ? tx('Revisa tu correo.') : tx('Te enviaremos un enlace para crear una nueva.')}
    >
      {sent ? (
        <div className="space-y-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-3 text-sm text-emerald-800" role="status">
          <p>{tx('Si el correo existe en el sistema, te llegará un mensaje con un enlace para restablecer tu contraseña.')}</p>
          <p>
            {tx('Da clic en ese enlace; si no abre, copia el código que viene en el correo y pégalo en la')}{' '}
            <Link to="/reset-password" className="font-medium text-brand-700 hover:underline">{tx('pantalla de restablecer contraseña')}</Link>.
          </p>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label htmlFor="olvide-email" className="mb-1.5 block text-sm font-medium text-gray-700">{tx('Correo electrónico')}</label>
            <input id="olvide-email" type="email" autoComplete="email" autoFocus maxLength={150} placeholder={tx('tu@correo.com')}
              className="input py-2.5" value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <button className="btn-primary w-full py-2.5 text-sm font-semibold" disabled={loading || !email.trim()}>
            {loading ? tx('Enviando...') : tx('Enviar instrucciones')}
          </button>
        </form>
      )}
      <Link to="/login" className="btn-chip-neutro mx-auto mt-5 flex w-fit">
        {tx('Volver a iniciar sesión')}
      </Link>
    </PaseLayout>
  );
}
