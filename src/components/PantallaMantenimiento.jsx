import { LOCALE, tx } from '../i18n';

/**
 * Lo que muestra el Login en lugar del formulario mientras hay una ventana de mantenimiento EN
 * CURSO: ilustracion (engranes en SVG, sin imagenes externas) y la hora estimada de regreso.
 * Solo el SUPER_ADMIN puede entrar en ese tiempo, por /login?admin (ver Login.jsx).
 */
export default function PantallaMantenimiento({ fin }) {
  const f = new Date(fin);
  const mismoDia = f.toDateString() === new Date().toDateString();
  const hora = f.toLocaleTimeString(LOCALE, { hour: 'numeric', minute: '2-digit', hour12: true });
  const dia = f.toLocaleDateString(LOCALE, { weekday: 'long', day: 'numeric', month: 'long' });

  return (
    <div className="text-center">
      <Engranes />
      <h1 className="mt-4 text-2xl font-semibold tracking-tight text-gray-900">{tx('Estamos mejorando el sistema')}</h1>
      <p className="mt-2 text-sm text-gray-500">
        {tx('Realizamos un mantenimiento programado para que todo funcione mejor.')}
      </p>
      <div className="mt-5 rounded-xl border border-brand-100 bg-brand-50 px-4 py-3">
        <p className="text-xs font-semibold uppercase tracking-wide text-brand-700">{tx('Regresamos aproximadamente')}</p>
        <p className="mt-0.5 text-lg font-semibold text-gray-900">
          {mismoDia ? tx('a las {0}', hora) : tx('el {0} a las {1}', dia, hora)}
        </p>
      </div>
      <p className="mt-5 text-sm text-gray-500">🔒 {tx('Tu información está segura. No necesitas hacer nada.')}</p>
      <p className="mt-2 text-xs text-gray-400">{tx('Esta página se actualiza sola cuando el sistema vuelva a estar disponible.')}</p>
    </div>
  );
}

/** Dos engranes que giran en sentidos opuestos (quietos con "reducir movimiento"). */
function Engranes() {
  return (
    <svg viewBox="0 0 200 140" className="mx-auto h-auto w-44 text-brand-600" role="img" aria-label={tx('Engranes en mantenimiento')}>
      <g className="motion-safe:animate-[spin_8s_linear_infinite]" style={{ transformOrigin: '78px 70px' }}>
        <Engrane cx={78} cy={70} r={34} dientes={10} opacidad={1} />
      </g>
      <g className="motion-safe:animate-[spin_6s_linear_infinite_reverse]" style={{ transformOrigin: '140px 46px' }}>
        <Engrane cx={140} cy={46} r={22} dientes={8} opacidad={0.6} />
      </g>
    </svg>
  );
}

function Engrane({ cx, cy, r, dientes, opacidad }) {
  const anchoDiente = (2 * Math.PI * r) / dientes / 2;
  const altoDiente = r * 0.28;
  return (
    <g fill="currentColor" fillOpacity={opacidad}>
      {Array.from({ length: dientes }, (_, i) => (
        <rect
          key={i}
          x={cx - anchoDiente / 2}
          y={cy - r - altoDiente + 2}
          width={anchoDiente}
          height={altoDiente}
          rx={2}
          transform={`rotate(${(360 / dientes) * i} ${cx} ${cy})`}
        />
      ))}
      <circle cx={cx} cy={cy} r={r} />
      <circle cx={cx} cy={cy} r={r * 0.38} fill="white" fillOpacity={1} />
    </g>
  );
}
