import { useEffect, useState } from 'react';
import {
  getMantenimientoActual,
  programarMantenimiento,
  extenderMantenimiento,
  cancelarMantenimiento,
} from '../api/mantenimiento';
import { useNotify } from '../context/NotifyContext.jsx';
import { mensajeMantenimientoProgramado, mensajeMantenimientoEnCurso } from '../utils/mensajesMantenimiento';
import SelectorFechaHora, { aValorLocal, redondear5, fechaHoraLegible } from '../components/SelectorFechaHora.jsx';

const DURACIONES = [
  { min: 30, label: '30 min' },
  { min: 60, label: '1 h' },
  { min: 120, label: '2 h' },
  { min: 180, label: '3 h' },
  { min: 240, label: '4 h' },
];

const PROLONGAR = [
  { min: 15, label: '+15 min' },
  { min: 30, label: '+30 min' },
  { min: 60, label: '+1 h' },
  { min: 120, label: '+2 h' },
];

/** valor 'YYYY-MM-DDTHH:mm' + minutos -> mismo formato. */
function sumarMinutos(valor, minutos) {
  const d = new Date(valor);
  d.setMinutes(d.getMinutes() + minutos);
  return aValorLocal(d);
}

/** 90 -> '1 h 30 min' */
function duracionLegible(inicio, fin) {
  const total = Math.round((new Date(fin) - new Date(inicio)) / 60000);
  if (!(total > 0)) return null;
  const h = Math.floor(total / 60);
  const m = total % 60;
  return [h && `${h} h`, m && `${m} min`].filter(Boolean).join(' ');
}

/** Atajos de inicio, calculados al momento de mostrarse. */
function atajosInicio() {
  const ahora = new Date();
  const en15 = redondear5(new Date(ahora.getTime() + 15 * 60000));
  const en60 = redondear5(new Date(ahora.getTime() + 60 * 60000));
  const noche = new Date(ahora);
  noche.setHours(23, 0, 0, 0);
  const esManana = noche <= en15;
  if (esManana) noche.setDate(noche.getDate() + 1);
  return [
    { label: 'En 15 min', valor: aValorLocal(en15) },
    { label: 'En 1 hora', valor: aValorLocal(en60) },
    { label: esManana ? 'Mañana 11:00 p. m.' : 'Hoy 11:00 p. m.', valor: aValorLocal(noche) },
  ];
}

const chip = (activo) =>
  'rounded-full border px-3 py-1.5 text-sm font-medium transition-colors ' +
  (activo ? 'border-brand-600 bg-brand-600 text-white' : 'border-gray-300 bg-white text-gray-700 hover:border-brand-400 hover:text-brand-700');

/**
 * Mantenimiento (SUPER_ADMIN, replica DemoPV): programa el aviso que sale en el Login de TODOS
 * los centros. Solo se eligen fechas/horas; el texto es una plantilla fija (utils/mensajesMantenimiento).
 * Mientras la ventana esta en curso nadie mas puede entrar ni operar (las sesiones abiertas se
 * cierran). Solo hay UNA ventana relevante a la vez: si existe, se muestra con sus acciones
 * (prolongar, y cancelar si todavia no empieza) en lugar del formulario.
 */
export default function Mantenimiento() {
  const { notify, confirmDialog } = useNotify();
  const [actual, setActual] = useState(undefined); // undefined = cargando, null = ninguna
  const [inicio, setInicio] = useState('');
  // Duracion elegida en minutos, o 'otra' para capturar la hora de fin a mano.
  const [duracion, setDuracion] = useState(60);
  const [finManual, setFinManual] = useState('');
  const [nuevoFin, setNuevoFin] = useState('');
  const [prolongarSel, setProlongarSel] = useState(null); // minutos del atajo elegido, o 'otra'
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');

  const enlaceAdmin = `${window.location.origin}/login?admin`;
  const fin = duracion === 'otra' ? finManual : (inicio ? sumarMinutos(inicio, duracion) : '');
  const hoy = aValorLocal(new Date()).slice(0, 10);

  // `?? null`: si el backend omite `data` cuando es null, sin esto se quedaria en "Cargando...".
  function cargar() {
    getMantenimientoActual()
      .then(({ data }) => setActual(data.data ?? null))
      .catch(() => setActual(null));
  }

  useEffect(() => { cargar(); }, []);

  async function handleProgramar(e) {
    e.preventDefault();
    setError('');
    if (!inicio || !fin) {
      setError('Elige cuándo empieza y cuánto dura');
      return;
    }
    if (new Date(inicio) <= new Date()) {
      setError('La hora de inicio ya pasó: elige una hora en el futuro');
      return;
    }
    if (new Date(fin) <= new Date(inicio)) {
      setError('La hora de fin debe ser posterior a la de inicio');
      return;
    }
    const ok = await confirmDialog(
      `Empieza el ${fechaHoraLegible(inicio)} y termina el ${fechaHoraLegible(fin)}. El aviso saldrá en el inicio de sesión de TODOS los centros y, mientras esté en curso, solo el super admin podrá entrar. ¿Programar?`,
      { title: 'Programar mantenimiento', confirmLabel: 'Programar' }
    );
    if (!ok) return;
    setGuardando(true);
    try {
      await programarMantenimiento({ inicio, fin });
      notify('Ventana de mantenimiento programada', 'success');
      setInicio('');
      setFinManual('');
      setDuracion(60);
      cargar();
    } catch (err) {
      setError(err.response?.data?.message || 'No se pudo programar la ventana');
    } finally {
      setGuardando(false);
    }
  }

  async function handleExtender(e) {
    e.preventDefault();
    setError('');
    if (!nuevoFin) {
      setError('Elige cuánto tiempo más o la nueva hora de fin');
      return;
    }
    const ok = await confirmDialog(`¿Prolongar el mantenimiento hasta el ${fechaHoraLegible(nuevoFin)}?`, { confirmLabel: 'Prolongar' });
    if (!ok) return;
    setGuardando(true);
    try {
      await extenderMantenimiento(actual.id, nuevoFin);
      notify('Ventana de mantenimiento prolongada', 'success');
      setNuevoFin('');
      setProlongarSel(null);
      cargar();
    } catch (err) {
      setError(err.response?.data?.message || 'No se pudo prolongar la ventana');
    } finally {
      setGuardando(false);
    }
  }

  async function handleCancelar() {
    const ok = await confirmDialog('¿Cancelar esta ventana de mantenimiento programada? El aviso desaparecerá del inicio de sesión.', {
      confirmLabel: 'Cancelar ventana', cancelLabel: 'Volver', danger: true,
    });
    if (!ok) return;
    setGuardando(true);
    setError('');
    try {
      await cancelarMantenimiento(actual.id);
      notify('Ventana de mantenimiento cancelada', 'success');
      cargar();
    } catch (err) {
      setError(err.response?.data?.message || 'No se pudo cancelar la ventana');
    } finally {
      setGuardando(false);
    }
  }

  if (actual === undefined) return <p className="text-sm text-gray-400">Cargando...</p>;

  const enCurso = actual?.fase === 'EN_CURSO';
  const atajos = atajosInicio();

  return (
    <div className="max-w-2xl">
      <h1 className="mb-1 text-2xl font-bold text-gray-900">Mantenimiento</h1>
      <p className="mb-6 text-sm text-gray-500">
        Programa un aviso de mantenimiento que se muestra en la pantalla de inicio de sesión de{' '}
        <span className="font-medium">todos los centros</span>. El texto es una plantilla fija: solo eliges cuándo.
        Mientras la ventana está en curso nadie puede entrar ni operar (las sesiones abiertas se cierran), solo el super admin.
        El kiosco de acceso, la tienda en línea y las páginas públicas siguen funcionando.
      </p>

      {/* Con la ventana en curso el login normal solo muestra la pantalla de mantenimiento;
          con ?admin aparece el formulario (el backend rechaza cualquier otro rol). */}
      <div className="card mb-4">
        <p className="text-sm font-semibold text-gray-900">🔑 Tu acceso durante el mantenimiento</p>
        <p className="mb-2 mt-1 text-xs text-gray-500">
          Guárdala: es la única forma de ver el formulario de inicio de sesión mientras la ventana está en curso.
        </p>
        <div className="flex gap-2">
          <input className="input font-mono text-sm" readOnly value={enlaceAdmin} onFocus={(e) => e.target.select()} />
          <button
            type="button"
            className="btn-secondary shrink-0 text-sm"
            onClick={() => navigator.clipboard.writeText(enlaceAdmin)
              .then(() => notify('Dirección copiada', 'success'))
              .catch(() => notify('No se pudo copiar; selecciónala y cópiala a mano', 'error'))}
          >
            Copiar
          </button>
        </div>
      </div>

      {error && (
        <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
      )}

      {actual ? (
        <div className="card space-y-5">
          <div className="flex items-center justify-between gap-3">
            <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${enCurso ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-700'}`}>
              {enCurso ? 'En curso' : 'Programada'}
            </span>
            <span className="text-sm text-gray-500">Dura {duracionLegible(actual.inicio, actual.fin)}</span>
          </div>

          <ResumenHorario inicio={actual.inicio} fin={actual.fin} />

          <div className="rounded-lg border border-gray-200 bg-gray-50 px-4 py-3 text-sm text-gray-600">
            <p className="mb-1 text-xs font-semibold uppercase text-gray-400">Así se ve en el inicio de sesión</p>
            {enCurso ? mensajeMantenimientoEnCurso(actual.fin) : mensajeMantenimientoProgramado(actual.inicio, actual.fin)}
          </div>

          <form onSubmit={handleExtender} className="space-y-3 border-t border-gray-100 pt-4">
            <p className="text-sm font-medium text-gray-700">Prolongar</p>
            <div className="flex flex-wrap gap-2">
              {PROLONGAR.map((p) => (
                <button key={p.min} type="button" className={chip(prolongarSel === p.min)}
                  onClick={() => { setProlongarSel(p.min); setNuevoFin(sumarMinutos(actual.fin, p.min)); }}>
                  {p.label}
                </button>
              ))}
              <button type="button" className={chip(prolongarSel === 'otra')}
                onClick={() => { setProlongarSel('otra'); setNuevoFin(''); }}>
                Otra hora
              </button>
            </div>
            {prolongarSel === 'otra' && (
              <SelectorFechaHora value={nuevoFin} onChange={setNuevoFin} minFecha={actual.fin.slice(0, 10)} />
            )}
            {nuevoFin && (
              <p className="text-sm text-gray-600">
                Nuevo fin: <span className="font-medium text-gray-900">{fechaHoraLegible(nuevoFin)}</span>
              </p>
            )}
            <button className="btn-primary" disabled={guardando || !nuevoFin}>Prolongar</button>
          </form>

          {!enCurso && (
            <div className="border-t border-gray-100 pt-4">
              <button type="button" className="btn-secondary text-red-600" onClick={handleCancelar} disabled={guardando}>
                Cancelar ventana
              </button>
            </div>
          )}
        </div>
      ) : (
        <form onSubmit={handleProgramar} className="card space-y-6">
          <div className="space-y-3">
            <label htmlFor="mant-inicio" className="block text-sm font-medium text-gray-700">¿Cuándo empieza?</label>
            <div className="flex flex-wrap gap-2">
              {atajos.map((a) => (
                <button key={a.label} type="button" className={chip(inicio === a.valor)} onClick={() => setInicio(a.valor)}>
                  {a.label}
                </button>
              ))}
            </div>
            <SelectorFechaHora id="mant-inicio" value={inicio} onChange={setInicio} minFecha={hoy} />
          </div>

          <div className="space-y-3">
            <p className="text-sm font-medium text-gray-700">¿Cuánto dura?</p>
            <div className="flex flex-wrap gap-2">
              {DURACIONES.map((d) => (
                <button key={d.min} type="button" className={chip(duracion === d.min)} onClick={() => setDuracion(d.min)}>
                  {d.label}
                </button>
              ))}
              <button type="button" className={chip(duracion === 'otra')}
                onClick={() => { setDuracion('otra'); if (!finManual && fin) setFinManual(fin); }}>
                Otra hora de fin
              </button>
            </div>
            {duracion === 'otra' && (
              <SelectorFechaHora value={finManual} onChange={setFinManual} minFecha={inicio ? inicio.slice(0, 10) : hoy} />
            )}
          </div>

          {inicio && fin && (
            <>
              <ResumenHorario inicio={inicio} fin={fin} />
              <div className="rounded-lg border border-gray-200 bg-gray-50 px-4 py-3 text-sm text-gray-600">
                <p className="mb-1 text-xs font-semibold uppercase text-gray-400">Vista previa del aviso</p>
                {mensajeMantenimientoProgramado(inicio, fin)}
              </div>
            </>
          )}

          <button className="btn-primary" disabled={guardando}>
            {guardando ? 'Programando...' : 'Programar mantenimiento'}
          </button>
        </form>
      )}
    </div>
  );
}

/** Inicio -> fin en tarjetas legibles, con la duracion al centro. */
function ResumenHorario({ inicio, fin }) {
  const duracion = duracionLegible(inicio, fin);
  return (
    <div className="grid grid-cols-1 items-center gap-2 sm:grid-cols-[1fr_auto_1fr]">
      <BloqueHora titulo="Empieza" valor={inicio} />
      <div className="text-center text-xs font-medium text-gray-400">
        {duracion ? <>→<br />{duracion}</> : <span className="text-red-600">El fin debe ser después del inicio</span>}
      </div>
      <BloqueHora titulo="Termina" valor={fin} />
    </div>
  );
}

function BloqueHora({ titulo, valor }) {
  const d = new Date(valor);
  return (
    <div className="rounded-lg border border-gray-200 px-4 py-3">
      <p className="text-xs font-semibold uppercase tracking-wide text-gray-400">{titulo}</p>
      <p className="mt-0.5 text-lg font-semibold text-gray-900">
        {d.toLocaleTimeString('es-MX', { hour: 'numeric', minute: '2-digit', hour12: true })}
      </p>
      <p className="text-sm capitalize text-gray-500">
        {d.toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' })}
      </p>
    </div>
  );
}
