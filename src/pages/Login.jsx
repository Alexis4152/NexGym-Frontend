import { useCallback, useEffect, useState } from 'react';
import { applyDefaultBrand } from '../utils/theme';
import { tx, LANG, setLang } from '../i18n';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import PasswordInput from '../components/PasswordInput.jsx';
import PublicFooter from '../components/PublicFooter.jsx';
import PantallaMantenimiento from '../components/PantallaMantenimiento.jsx';
import { getMantenimientoPublico } from '../api/mantenimiento';
import { mensajeMantenimientoProgramado, mensajeMantenimientoEnCurso } from '../utils/mensajesMantenimiento';

// Cada cuanto se vuelve a revisar la ventana de mantenimiento, por si alguien se queda en esta
// pantalla mientras empieza o termina (la pantalla de mantenimiento "se actualiza sola").
const MANTENIMIENTO_POLL_MS = 60000;

const BENEFICIOS = [
  { titulo: tx('Membresías y alumnos'), texto: tx('Altas, renovaciones, pagos y asistencia en un solo lugar.') },
  { titulo: tx('Caja y punto de venta'), texto: tx('Cortes de caja, ventas de tienda y apartados en línea.') },
  { titulo: tx('Clases e instalaciones'), texto: tx('Horarios, cupos, instructores y varias sucursales.') },
];

function Logo({ className = '' }) {
  return (
    <div className={'flex items-center gap-2.5 ' + className}>
      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/25">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M6.5 6.5v11M17.5 6.5v11M3 9v6M21 9v6M6.5 12h11" />
        </svg>
      </span>
      <span className="text-lg font-semibold tracking-tight">NexoraSport</span>
    </div>
  );
}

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
  // Aun sin centro: color por defecto (igual que DemoPV).
  useEffect(() => { applyDefaultBrand(); }, []);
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
    <div className="min-h-screen flex bg-white">
      {/* Panel de marca: solo en pantallas medianas en adelante */}
      <aside className="relative hidden lg:flex lg:w-[46%] xl:w-1/2 flex-col justify-between overflow-hidden bg-gradient-to-br from-brand-700 via-brand-800 to-brand-900 p-12 text-white">
        <svg className="absolute inset-0 h-full w-full opacity-[0.07]" aria-hidden="true">
          <defs>
            <pattern id="login-grid" width="32" height="32" patternUnits="userSpaceOnUse">
              <path d="M32 0H0V32" fill="none" stroke="white" strokeWidth="1" />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#login-grid)" />
        </svg>
        <div className="absolute -right-24 -top-24 h-80 w-80 rounded-full bg-brand-400/20 blur-3xl" aria-hidden="true" />
        <div className="absolute -bottom-32 -left-20 h-96 w-96 rounded-full bg-brand-300/10 blur-3xl" aria-hidden="true" />

        <Logo className="relative" />

        <div className="relative max-w-md">
          <h2 className="text-3xl xl:text-4xl font-semibold leading-tight tracking-tight">
            {tx('Todo tu centro deportivo, en orden.')}
          </h2>
          <p className="mt-4 text-brand-100/90 leading-relaxed">
            {tx('La plataforma para administrar gimnasios, academias y clubes: desde la recepción hasta el corte de caja.')}
          </p>
          <ul className="mt-10 space-y-5">
            {BENEFICIOS.map((b) => (
              <li key={b.titulo} className="flex gap-3">
                <span className="mt-0.5 flex h-6 w-6 flex-none items-center justify-center rounded-full bg-white/15 ring-1 ring-white/25">
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M20 6 9 17l-5-5" />
                  </svg>
                </span>
                <div>
                  <p className="font-medium">{b.titulo}</p>
                  <p className="text-sm text-brand-100/80">{b.texto}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <p className="relative text-xs text-brand-100/60">© {new Date().getFullYear()} NexoraSport</p>
      </aside>

      {/* Formulario */}
      <main className="relative flex flex-1 flex-col bg-gray-50 lg:bg-white">
        {/* Idioma (nexora-hotel): preferencia de este navegador, se conserva al entrar al portal. */}
        <div className="absolute right-4 top-4 flex rounded-lg bg-white p-0.5 text-xs font-semibold ring-1 ring-gray-200">
          {[['es', 'ES'], ['en', 'EN']].map(([codigo, etiqueta]) => (
            <button key={codigo} type="button" onClick={() => setLang(codigo)} aria-pressed={LANG === codigo}
              className={'rounded-md px-2.5 py-1 ' + (LANG === codigo ? 'bg-brand-600 text-white' : 'text-gray-500 hover:text-gray-800')}>
              {etiqueta}
            </button>
          ))}
        </div>
        <div className="flex flex-1 items-center justify-center px-4 py-10 sm:px-6">
          <div className="w-full max-w-sm">
            <div className="mb-8 flex justify-center lg:hidden">
              <Logo className="rounded-2xl bg-gradient-to-br from-brand-700 to-brand-900 px-4 py-3 text-white shadow-lg" />
            </div>

            <div className="rounded-2xl bg-white p-6 shadow-xl shadow-gray-200/60 ring-1 ring-gray-100 sm:p-8 lg:p-0 lg:shadow-none lg:ring-0">
              {mostrarPantallaMantenimiento ? <PantallaMantenimiento fin={ventana.fin} /> : (
              <>
              {ventana && (
                <div
                  role="status"
                  className={'mb-6 rounded-lg border px-3 py-2.5 text-sm ' + (mantenimientoEnCurso
                    ? 'border-red-200 bg-red-50 text-red-700'
                    : 'border-amber-200 bg-amber-50 text-amber-800')}
                >
                  {mantenimientoEnCurso
                    ? tx('Acceso de administrador: {0} Solo el super admin puede entrar.', mensajeMantenimientoEnCurso(ventana.fin))
                    : mensajeMantenimientoProgramado(ventana.inicio, ventana.fin)}
                </div>
              )}
              <h1 className="text-2xl font-semibold tracking-tight text-gray-900">{tx('Bienvenido de nuevo')}</h1>
              <p className="mt-1.5 text-sm text-gray-500">{tx('Inicia sesión para continuar con tu centro.')}</p>

              <form onSubmit={handleSubmit} className="mt-8 space-y-5" noValidate>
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

              <p className="mt-8 flex items-center justify-center gap-1.5 text-xs text-gray-400">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z" />
                </svg>
                {tx('Conexión segura · Tu sesión está protegida')}
              </p>
              </>
              )}
            </div>
          </div>
        </div>
        <PublicFooter />
      </main>
    </div>
  );
}
