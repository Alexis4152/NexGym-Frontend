import { useEffect } from 'react';
import { applyDefaultBrand } from '../../utils/theme';
import { tx, LANG, LOCALE, setLang } from '../../i18n';
import { fondoCordon, MEXICO_TZ } from '../../utils/loginThemes';
import PublicFooter from '../PublicFooter.jsx';
import SeasonalDecor from './SeasonalDecor.jsx';
import FotoPase from './FotoPase.jsx';
import logoNexora from '../../assets/logo.png';

const BENEFICIOS = [
  { titulo: tx('Membresías y alumnos'), texto: tx('Altas, renovaciones, pagos y asistencia en un solo lugar.') },
  { titulo: tx('Caja y punto de venta'), texto: tx('Cortes de caja, ventas de tienda y apartados en línea.') },
  { titulo: tx('Clases e instalaciones'), texto: tx('Horarios, cupos, instructores y varias sucursales.') },
];

/** Acebo del broche en diciembre: dos hojas y tres frutos. */
function Acebo() {
  return (
    <svg aria-hidden="true" width="54" height="30" viewBox="0 0 54 30" className="absolute left-1/2 top-[-14px] z-[3] -translate-x-1/2">
      <path d="M27 15C20 6 9 5 2 9c4 1 5 4 4 7 4-1 7 1 8 4 3-3 8-4 13-5z" fill="#15803d" />
      <path d="M27 15c7-9 18-10 25-6-4 1-5 4-4 7-4-1-7 1-8 4-3-3-8-4-13-5z" fill="#166534" />
      <circle cx="23" cy="17" r="4" fill="#dc2626" /><circle cx="31" cy="17" r="4" fill="#dc2626" /><circle cx="27" cy="11" r="4" fill="#b91c1c" />
    </svg>
  );
}

/**
 * Pantallas de acceso de NexoraSport (Login, Olvide mi contrasena, Restablecer) con el diseno
 * "pase de acceso": un pase que cuelga de un cordon, con la banda, el cordon y la "foto" del
 * tema del mes (utils/loginThemes, cambia solo el 1 de cada mes en la hora de Mexico) y los
 * adornos de temporada alrededor. Con los temas apagados se ve con los colores de NexoraSport.
 *
 * @param {object} props
 * @param {object} props.theme tema de `useLoginTheme`.
 * @param {string} props.titulo titular de la banda del pase (p. ej. "Bienvenido de nuevo").
 * @param {string} props.subtitulo texto bajo el titular.
 * @param {React.ReactNode} props.children cuerpo del pase (formulario o aviso).
 */
export default function PaseLayout({ theme, titulo, subtitulo, children }) {
  // Aun sin centro: color por defecto (igual que DemoPV).
  useEffect(() => { applyDefaultBrand(); }, []);

  const festivo = !theme.plain;
  const hoy = new Date().toLocaleDateString(LOCALE, { timeZone: MEXICO_TZ, day: 'numeric', month: 'short', year: 'numeric' }).replace('.', '').toUpperCase();

  return (
    <div className="pase-fondo relative flex min-h-screen flex-col overflow-hidden text-white" style={{ '--pase-glow': theme.glow }}>
      <div className="pase-cancha" aria-hidden="true" />
      {festivo && <SeasonalDecor theme={theme} />}

      <header className="relative z-10 flex items-center justify-between px-5 pt-5 sm:px-8">
        <div className="flex items-center gap-3">
          <img src={logoNexora} alt="" className="h-11 w-11 rounded-full bg-white object-contain p-0.5 shadow-lg ring-2 ring-white/30" />
          <div className="leading-tight">
            <p className="text-lg font-semibold tracking-tight">NexoraSport</p>
            <p className="text-[11px] text-slate-300">{tx('por Nexora Systems')}</p>
          </div>
        </div>
        {/* Idioma (nexora-hotel): preferencia de este navegador, se conserva al entrar al portal. */}
        <div className="flex rounded-lg bg-white/10 p-0.5 text-xs font-semibold ring-1 ring-white/20">
          {[['es', 'ES'], ['en', 'EN']].map(([codigo, etiqueta]) => (
            <button key={codigo} type="button" onClick={() => setLang(codigo)} aria-pressed={LANG === codigo}
              className={'rounded-md px-2.5 py-1 ' + (LANG === codigo ? 'bg-white text-slate-900' : 'text-slate-300 hover:text-white')}>
              {etiqueta}
            </button>
          ))}
        </div>
      </header>

      <main className="relative z-10 mx-auto flex w-full max-w-6xl flex-1 items-center gap-12 px-4 py-8 sm:px-8 lg:py-4">
        {/* Texto de marca: solo en pantallas grandes */}
        <section className="hidden max-w-md flex-1 lg:block">
          {festivo && (
            <span className="mb-5 inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold ring-1 ring-white/20">
              {theme.icon && (
                <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={theme.accent} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={theme.icon} /></svg>
              )}
              {tx(theme.title)} · {tx(theme.sub)}
            </span>
          )}
          <h2 className="text-4xl font-semibold leading-tight tracking-tight">
            {tx('Todo tu centro deportivo,')} <span style={{ color: theme.accent }}>{tx('en orden.')}</span>
          </h2>
          <p className="mt-4 leading-relaxed text-slate-300">
            {tx('La plataforma para administrar gimnasios, academias y clubes: desde la recepción hasta el corte de caja.')}
          </p>
          <ul className="mt-9 space-y-5">
            {BENEFICIOS.map((b) => (
              <li key={b.titulo} className="flex gap-3">
                <span className="mt-0.5 flex h-6 w-6 flex-none items-center justify-center rounded-full bg-white/10 ring-1 ring-white/25">
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke={theme.accent} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6 9 17l-5-5" /></svg>
                </span>
                <div>
                  <p className="font-medium">{b.titulo}</p>
                  <p className="text-sm text-slate-300">{b.texto}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>

        {/* El pase colgado */}
        <div className="mx-auto w-full max-w-[430px] lg:mx-0 lg:ml-auto">
          <div className="pase-colgado relative md:pt-[150px]">
            <div className="relative mx-auto w-16" aria-hidden="true">
              <span className="pase-cordon" style={{ left: 2, transform: 'rotate(8deg)', transformOrigin: 'bottom', background: fondoCordon(theme.strap) }} />
              <span className="pase-cordon" style={{ right: 2, transform: 'rotate(-8deg)', transformOrigin: 'bottom', background: fondoCordon(theme.strap) }} />
              <div className="pase-broche">{theme.nieve && <Acebo />}</div>
            </div>

            <div className="relative mt-2 overflow-hidden rounded-[22px] bg-white text-slate-900 shadow-[0_30px_60px_-20px_rgba(0,0,0,.7)]">
              <div className="pase-ranura hidden md:block" aria-hidden="true" />
              {/* Banda del pase */}
              <div className="relative flex items-center gap-4 px-6 pb-6 pt-9 text-white" style={{ background: `linear-gradient(135deg, ${theme.band[0]}, ${theme.band[1]})` }}>
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-bold tracking-[.18em] text-white/80">{tx('PASE DE ACCESO')}</p>
                  <h1 className="mt-1 text-2xl font-semibold leading-tight tracking-tight">{titulo}</h1>
                  {subtitulo && <p className="mt-1.5 text-sm text-white/80">{subtitulo}</p>}
                  {festivo && (
                    <span className="mt-3 inline-block rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-semibold ring-1 ring-white/25">{tx(theme.tag)}</span>
                  )}
                </div>
                <FotoPase month={theme.month} />
                {theme.nieve && <div className="pase-nieve" aria-hidden="true" />}
              </div>

              <div className="px-6 pb-6 pt-7">{children}</div>

              {/* Talon */}
              <div className="pase-talon mx-0 flex items-center justify-between gap-4 px-6 py-4">
                <div>
                  <p className="text-[10px] font-bold tracking-[.16em]" style={{ color: theme.ink }}>{tx('VÁLIDO HOY')}</p>
                  <p className="text-sm font-semibold text-slate-700">{hoy}</p>
                </div>
                <div className="pase-barras w-32 opacity-80" aria-hidden="true" />
              </div>
              <p className="flex items-center justify-center gap-1.5 bg-slate-50 py-2.5 text-xs text-slate-500">
                <svg aria-hidden="true" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z" />
                </svg>
                {tx('Conexión segura · Tu sesión está protegida')}
              </p>
            </div>
          </div>
        </div>
      </main>

      <div className="relative z-10"><PublicFooter oscuro /></div>
    </div>
  );
}
