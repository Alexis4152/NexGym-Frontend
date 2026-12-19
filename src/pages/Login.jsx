import { useCallback, useEffect, useState } from 'react';
import { tx } from '../i18n';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import PasswordInput from '../components/PasswordInput.jsx';
import PaseLayout from '../components/login/PaseLayout.jsx';
import AvisoMantenimiento from '../components/login/AvisoMantenimiento.jsx';
import useLoginTheme from '../components/login/useLoginTheme.js';
import PantallaMantenimiento from '../components/PantallaMantenimiento.jsx';
import { getMantenimientoPublico } from '../api/mantenimiento';

// Cada cuanto se vuelve a revisar la ventana de mantenimiento, por si alguien se queda en esta
// pantalla mientras empieza o termina (la pantalla de mantenimiento "se actualiza sola").
const MANTENIMIENTO_POLL_MS = 60000;

function IconoCampo({ children }) {
  return (
    <span className="pointer-events-none absolute inset-y-0 left-0 z-10 flex items-center pl-3 text-gray-400">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        {children}
      </svg>
    </span>
  );
}

export default function Login() {
  // Tema del mes (cambia solo el 1 de cada mes, hora de Mexico) o pase sin adornos.
  const theme = useLoginTheme();
  const { login } = useAuth();
  const navigate = useNavigate();
  // El correo de bienvenida trae ?email=... para que solo falte la contraseña temporal.
  const [searchParams] = useSearchParams();
  const [email, setEmail] = useState(() => searchParams.get('email') || '');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  // Aviso de mantenimiento (de la plataforma, ver pages/Mantenimiento.jsx). Con la ventana EN
  // CURSO solo se ve la pantalla de mantenimiento; /login?admin muestra el formulario para el
  // SUPER_ADMIN (el backend rechaza a cualquier otro rol).
  const [ventana, setVentana] = useState(null);
  const modoAdmin = searchParams.has('admin');
  const mantenimientoEnCurso = ventana?.fase === 'EN_CURSO';
  const mostrarPantallaMantenimiento = mantenimientoEnCurso && !modoAdmin;

  const cargarVentana = useCallback(() => {
    getMantenimientoPublico()
      .then(({ data }) => setVentana(data.data ?? null))
      .catch(() => {});
  }, []);

  useEffect(() => {
    cargarVentana();
    const intervalo = setInterval(cargarVentana, MANTENIMIENTO_POLL_MS);
    return () => clearInterval(intervalo);
  }, [cargarVentana]);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    if (!email || !password) {
      setError(tx('Ingresa tu correo y contraseña'));
      return;
    }
    setLoading(true);
    try {
      await login(email.trim(), password.trim());
      navigate('/');
    } catch (err) {
      if (err.response) {
        setError(err.response.data?.message ? tx(err.response.data.message) : tx('Credenciales inválidas'));
        // La ventana pudo empezar despues de la ultima revision: se actualiza el aviso ya.
        if (err.response.status === 503) cargarVentana();
      } else {
        setError(tx('No se pudo conectar con el servidor. Verifica tu conexión e intenta de nuevo.'));
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <PaseLayout
      theme={theme}
      titulo={mostrarPantallaMantenimiento ? tx('Volvemos pronto') : tx('Bienvenido de nuevo')}
      subtitulo={mostrarPantallaMantenimiento ? null : tx('Inicia sesión para continuar con tu centro.')}
    >
      {mostrarPantallaMantenimiento ? <PantallaMantenimiento fin={ventana.fin} /> : (
        <>
          {ventana && <AvisoMantenimiento ventana={ventana} enCurso={mantenimientoEnCurso} theme={theme} />}
          <form onSubmit={handleSubmit} className="space-y-5" noValidate>
            {error && (
              <div role="alert" className="flex gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700">
                <svg className="mt-0.5 flex-none" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="10" /><path d="M12 8v4M12 16h.01" />
                </svg>
                <span>{error}</span>
              </div>
            )}
  
            <div>
              <label htmlFor="login-email" className="mb-1.5 block text-sm font-medium text-gray-700">{tx('Correo electrónico')}</label>
              <div className="relative">
                <IconoCampo>
                  <rect x="2" y="4" width="20" height="16" rx="2" /><path d="m22 7-10 6L2 7" />
                </IconoCampo>
                <input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  autoFocus
                  maxLength={150}
                  placeholder={tx('tu@correo.com')}
                  className="input py-2.5 pl-10"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
            </div>
  
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label htmlFor="login-password" className="block text-sm font-medium text-gray-700">{tx('Contraseña')}</label>
                <Link to="/forgot-password" className="text-xs font-medium text-brand-600 hover:text-brand-700 hover:underline">
                  {tx('¿Olvidaste tu contraseña?')}
                </Link>
              </div>
              <div className="relative">
                <IconoCampo>
                  <rect x="3" y="11" width="18" height="11" rx="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" />
                </IconoCampo>
                <PasswordInput
                  id="login-password"
                  autoComplete="current-password"
                  placeholder="••••••••"
                  inputClassName="py-2.5 pl-10"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
            </div>
  
            <button
              className="btn-primary flex w-full items-center justify-center gap-2 py-2.5 text-sm font-semibold shadow-sm"
              disabled={loading}
            >
              {loading && (
                <svg className="animate-spin" width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <circle cx="12" cy="12" r="10" stroke="currentColor" strokeOpacity="0.3" strokeWidth="3" />
                  <path d="M22 12a10 10 0 0 0-10-10" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
                </svg>
              )}
              {loading ? tx('Entrando...') : tx('Iniciar sesión')}
            </button>
          </form>
        </>
      )}
    </PaseLayout>
  );
}
