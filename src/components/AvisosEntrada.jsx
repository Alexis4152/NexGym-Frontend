import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import * as kioscoApi from '../api/kiosco';

// Recepcion necesita enterarse rapido de quien entra o de quien se quedo afuera.
const POLL_VISIBLE_MS = 5000;
const POLL_OCULTO_MS = 30000;
// Cuanto se queda cada aviso emergente. Los que hay que atender duran mas, pero tambien se
// van solos: siguen en la lista "Por atender" del boton Entrada (con su contador) hasta marcarlos.
const AVISO_INFORMATIVO_MS = 8000;
const AVISO_ATENCION_MS = 20000;

const ESTILO = {
  ENTRADA: { borde: 'border-emerald-500', texto: 'Entró', icono: '✓', color: 'text-emerald-700' },
  ENTRADA_FUERA_HORARIO: { borde: 'border-amber-500', texto: 'Entró fuera de su horario', icono: '⚠', color: 'text-amber-700' },
  YA_REGISTRADO: { borde: 'border-sky-500', texto: 'Ya había entrado', icono: 'ℹ', color: 'text-sky-700' },
  RECHAZADO: { borde: 'border-red-500', texto: 'No pudo entrar', icono: '✕', color: 'text-red-700' },
};

const hora = (iso) => new Date(iso).toLocaleTimeString('es-MX', { hour: 'numeric', minute: '2-digit' });

function sonarAviso() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = 660;
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.4);
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.4);
  } catch { /* sin audio */ }
}

/**
 * Avisos de la pantalla de acceso (modo kiosco) para recepcion: cada entrada aparece unos
 * segundos y se cierra sola (o con su ✕); los que hay que atender (rechazos y entradas fuera de
 * horario) duran mas y quedan en "Por atender" hasta marcarlos. El boton flotante abre la lista
 * del dia.
 */
export default function AvisosEntrada() {
  const [eventos, setEventos] = useState([]);
  const [emergentes, setEmergentes] = useState([]);
  const [abierto, setAbierto] = useState(false);
  const ultimoIdRef = useRef(null);
  const timersRef = useRef(new Map());
  const navigate = useNavigate();

  function quitarEmergente(id) {
    clearTimeout(timersRef.current.get(id));
    timersRef.current.delete(id);
    setEmergentes((prev) => prev.filter((x) => x.id !== id));
  }

  // Al desmontar, ningun temporizador queda vivo.
  useEffect(() => () => { timersRef.current.forEach(clearTimeout); timersRef.current.clear(); }, []);

  useEffect(() => {
    let vivo = true;
    let timer = null;
    async function consultar() {
      try {
        const desde = ultimoIdRef.current ?? 0;
        const { data } = await kioscoApi.eventosAcceso(desde);
        const nuevos = data.data;
        if (!vivo) return;
        if (nuevos.length) {
          const primeraCarga = ultimoIdRef.current === null;
          ultimoIdRef.current = Math.max(...nuevos.map((e) => e.id), ultimoIdRef.current ?? 0);
          setEventos((prev) => [...nuevos, ...prev].slice(0, 100));
          if (!primeraCarga) {
            setEmergentes((prev) => [...nuevos.slice().reverse(), ...prev].slice(0, 5));
            if (nuevos.some((e) => e.requiereAtencion)) sonarAviso();
            nuevos.forEach((e) => {
              const ms = e.requiereAtencion ? AVISO_ATENCION_MS : AVISO_INFORMATIVO_MS;
              timersRef.current.set(e.id, setTimeout(() => quitarEmergente(e.id), ms));
            });
          }
        } else if (ultimoIdRef.current === null) {
          ultimoIdRef.current = 0;
        }
      } catch { /* sin conexion: se reintenta en el siguiente ciclo */ }
      if (vivo) timer = setTimeout(consultar, document.visibilityState === 'visible' ? POLL_VISIBLE_MS : POLL_OCULTO_MS);
    }
    consultar();
    return () => { vivo = false; clearTimeout(timer); };
  }, []);

  // Al abrir la lista se recarga completa: otra persona de recepcion pudo atender avisos.
  useEffect(() => {
    if (!abierto) return;
    kioscoApi.eventosAcceso(0).then(({ data }) => {
      setEventos(data.data);
      if (data.data.length) ultimoIdRef.current = Math.max(ultimoIdRef.current ?? 0, ...data.data.map((e) => e.id));
    }).catch(() => {});
  }, [abierto]);

  async function atender(e) {
    try {
      const { data } = await kioscoApi.atenderEvento(e.id);
      setEventos((prev) => prev.map((x) => (x.id === e.id ? data.data : x)));
    } catch { /* se puede reintentar */ }
    quitarEmergente(e.id);
  }

  function registrarEnRecepcion(e) {
    atender(e);
    setAbierto(false);
    navigate(`/asistencia?alumno=${e.alumnoId}`);
  }

  const pendientes = eventos.filter((e) => e.requiereAtencion && !e.atendido);
  if (eventos.length === 0 && emergentes.length === 0) return null;

  const Tarjeta = ({ e, compacta }) => {
    const est = ESTILO[e.resultado] || ESTILO.ENTRADA;
    return (
      <div className={`relative overflow-hidden bg-white rounded-xl shadow-lg border-l-4 ${est.borde} p-3 text-sm ${e.atendido ? 'opacity-60' : ''}`}>
        {compacta && (
          <>
            <button type="button" aria-label="Cerrar aviso" title="Cerrar"
              className="absolute top-1.5 right-1.5 w-7 h-7 rounded-full text-gray-400 hover:bg-gray-100 hover:text-gray-700 text-lg leading-none"
              onClick={() => quitarEmergente(e.id)}>×</button>
            {/* Cuanto le queda al aviso antes de cerrarse solo. */}
            <span className="kiosco-progreso absolute left-0 right-0 bottom-0 h-1 bg-gray-200"
              style={{ animationDuration: `${e.requiereAtencion ? AVISO_ATENCION_MS : AVISO_INFORMATIVO_MS}ms` }} />
          </>
        )}
        <div className={'flex items-start gap-3 ' + (compacta ? 'pr-6' : '')}>
          {e.fotoUrl
            ? <img src={e.fotoUrl} alt="" className="w-10 h-10 rounded-full object-cover shrink-0" />
            : <div className={`w-10 h-10 rounded-full bg-gray-100 flex items-center justify-center shrink-0 ${est.color}`}>{est.icono}</div>}
          <div className="min-w-0 flex-1">
            <p className="font-semibold text-gray-800 truncate">{e.alumnoNombre || 'Código desconocido'}</p>
            <p className={`text-xs font-medium ${est.color}`}>{est.texto} · {hora(e.fechaHora)} · {e.dispositivoNombre}</p>
            <p className="text-gray-600 mt-1">{e.detallePersonal}</p>
            {e.atendido && <p className="text-xs text-gray-400 mt-1">Atendido{e.atendidoPorNombre ? ` por ${e.atendidoPorNombre}` : ''}</p>}
            {!e.atendido && (e.requiereAtencion || compacta) && (
              <div className="flex flex-wrap gap-x-3 gap-y-1 mt-2 text-xs">
                {e.alumnoId && (
                  <Link to={`/alumnos/${e.alumnoId}`} className="text-brand-600 hover:underline" onClick={() => setAbierto(false)}>Ver alumno</Link>
                )}
                {e.alumnoId && e.resultado === 'RECHAZADO' && (
                  <button type="button" className="text-brand-600 hover:underline" onClick={() => registrarEnRecepcion(e)}>Registrar en recepción</button>
                )}
                {e.requiereAtencion && (
                  <button type="button" className="text-gray-600 hover:underline" onClick={() => atender(e)}>Marcar atendido</button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <>
      {!abierto && emergentes.length > 0 && (
        <div className="fixed bottom-20 right-4 z-40 w-80 space-y-2">
          {emergentes.map((e) => <Tarjeta key={e.id} e={e} compacta />)}
        </div>
      )}

      <button type="button" onClick={() => setAbierto((a) => !a)}
        className="fixed bottom-4 right-4 z-40 flex items-center gap-2 rounded-full bg-slate-800 text-white px-4 py-3 shadow-lg hover:bg-slate-700">
        <span aria-hidden>🚪</span>
        <span className="text-sm font-medium">Entrada</span>
        {pendientes.length > 0 && (
          <span className="min-w-5 h-5 px-1.5 rounded-full bg-red-500 text-[11px] font-bold flex items-center justify-center">{pendientes.length}</span>
        )}
      </button>

      {abierto && (
        <div className="fixed bottom-20 right-4 z-40 w-96 max-w-[calc(100vw-2rem)] max-h-[70vh] bg-gray-50 rounded-2xl shadow-2xl border border-gray-200 flex flex-col">
          <div className="flex items-center justify-between px-4 py-3 border-b border-gray-200">
            <p className="font-semibold text-gray-800">Pantalla de acceso · hoy</p>
            <button type="button" className="text-gray-400 hover:text-gray-700 text-xl leading-none" onClick={() => setAbierto(false)} aria-label="Cerrar">×</button>
          </div>
          <div className="overflow-y-auto p-3 space-y-2">
            {pendientes.length > 0 && <p className="text-xs font-semibold text-red-700 uppercase">Por atender ({pendientes.length})</p>}
            {pendientes.map((e) => <Tarjeta key={e.id} e={e} />)}
            <p className="text-xs font-semibold text-gray-500 uppercase pt-2">Todas las entradas</p>
            {eventos.filter((e) => !(e.requiereAtencion && !e.atendido)).map((e) => <Tarjeta key={e.id} e={e} />)}
          </div>
        </div>
      )}
    </>
  );
}
