import IconButton from '../components/IconButton.jsx';
import { XCircleIcon } from '../components/icons.jsx';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import * as asistenciasApi from '../api/asistencias';
import * as alumnosApi from '../api/alumnos';
import * as disciplinasApi from '../api/disciplinas';
import { useNotify } from '../context/NotifyContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import CamaraScanner from '../components/CamaraScanner.jsx';
import Pagination from '../components/Pagination.jsx';
import AvisoSinLugar from '../components/AvisoSinLugar.jsx';
import AnularAsistenciaModal from '../components/AnularAsistenciaModal.jsx';
import PasarListaClase from '../components/PasarListaClase.jsx';
import { useLectorQr } from '../hooks/useLectorQr.js';
import { hhmm, nombreDia } from '../utils/dias.js';

const claveOpcion = (o) => (o.claseId ? `c${o.claseId}` : `l${o.disciplinaId}`);

const ETIQUETA_LUGAR = {
  HORARIO_FIJO: { texto: 'Horario fijo', clase: 'bg-emerald-50 text-emerald-700' },
  NUEVO_HORARIO_FIJO: { texto: 'Nuevo horario fijo', clase: 'bg-emerald-50 text-emerald-700' },
  RESERVA: { texto: 'Reserva', clase: 'bg-sky-50 text-sky-700' },
  SOLO_HOY: { texto: 'Solo hoy', clase: 'bg-amber-50 text-amber-700' },
};

function describirMembresia(m) {
  if (!m) return '';
  const consumo = m.clasesRestantes == null ? 'sin límite de clases' : `quedan ${m.clasesRestantes} clase${m.clasesRestantes === 1 ? '' : 's'}`;
  return `${m.planNombre} · ${consumo}`;
}

function describirOpcion(o) {
  return o.accesoLibre ? `${o.disciplinaNombre} · acceso libre` : `${o.disciplinaNombre} ${hhmm(o.horaInicio)}–${hhmm(o.horaFin)}`;
}

export default function Asistencia() {
  const { user, hasPermiso } = useAuth();
  // El Entrenador ya no lo trae por defecto: sin el permiso solo ve los registros y sus listas.
  const puedeRegistrar = hasPermiso('ASISTENCIAS_REGISTRAR');
  // El entrenador trabaja por clase; recepcion, en mostrador.
  const [modo, setModo] = useState(user?.esInstructor ? 'clase' : 'recepcion');

  return (
    <div>
      <h1 className="text-xl font-bold text-gray-800 mb-4">Asistencia</h1>
      <div className="flex gap-1 mb-6 border-b border-gray-200">
        {[['recepcion', 'Recepción'], ['clase', 'Por clase']].map(([id, texto]) => (
          <button key={id} type="button" onClick={() => setModo(id)}
            className={'px-4 py-2 text-sm font-medium -mb-px border-b-2 ' + (modo === id ? 'border-brand-600 text-brand-700' : 'border-transparent text-gray-500 hover:text-gray-700')}>
            {texto}
          </button>
        ))}
      </div>
      {modo === 'recepcion' ? <PasarListaRecepcion puedeRegistrar={puedeRegistrar} /> : <PasarListaClase puedeRegistrar={puedeRegistrar} />}
    </div>
  );
}

/** Mostrador: escanea o busca al alumno y el sistema propone a que puede entrar ahora. */
function PasarListaRecepcion({ puedeRegistrar }) {
  const [resultados, setResultados] = useState([]);
  const [registros, setRegistros] = useState({ content: [], totalPages: 0, totalElements: 0 });
  // Filtros + paginado de "Últimos registros".
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(20);
  const [qReg, setQReg] = useState('');
  const [discReg, setDiscReg] = useState('');
  const [desdeReg, setDesdeReg] = useState('');
  const [hastaReg, setHastaReg] = useState('');
  const [disciplinas, setDisciplinas] = useState([]);
  // Opciones del alumno identificado cuando hay que elegir (varias, sin lugar apartado, o ninguna disponible).
  const [seleccion, setSeleccion] = useState(null);
  const [membresiaPorOpcion, setMembresiaPorOpcion] = useState({});
  // Clase sin lugar apartado en la que se le esta preguntando "¿siempre o solo hoy?".
  const [preguntandoClave, setPreguntandoClave] = useState(null);
  const [registrando, setRegistrando] = useState(false);
  const [anulando, setAnulando] = useState(null);
  const [camaraAbierta, setCamaraAbierta] = useState(false);
  const { notify } = useNotify();
  const lector = useLectorQr(procesarQr);
  const [searchParams, setSearchParams] = useSearchParams();

  useEffect(() => {
    disciplinasApi.listDisciplinasActivas().then(({ data }) => setDisciplinas(data.data)).catch(() => {});
  }, []);

  useEffect(() => {
    const t = setTimeout(loadHoy, 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qReg, discReg, desdeReg, hastaReg, page, size]);

  // Desde el aviso de la pantalla de acceso ("Registrar en recepción"): abre las opciones de ese alumno.
  useEffect(() => {
    const alumnoId = searchParams.get('alumno');
    if (!alumnoId || !puedeRegistrar) return;
    setSearchParams({}, { replace: true });
    identificar(Number(alumnoId));
  }, [searchParams]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!lector.esBusquedaPorNombre) { setResultados([]); return undefined; }
    const t = setTimeout(() => {
      alumnosApi.listAlumnos(lector.valor, 0, 8).then(({ data }) => setResultados(data.data.content));
    }, 250);
    return () => clearTimeout(t);
  }, [lector.valor]); // eslint-disable-line react-hooks/exhaustive-deps

  function loadHoy() {
    asistenciasApi.listAsistencias(page, size, { q: qReg, disciplinaId: discReg, desde: desdeReg, hasta: hastaReg })
      .then(({ data }) => setRegistros(data.data));
  }

  function listoParaElSiguiente() {
    setResultados([]);
    lector.limpiar();
  }

  async function registrarOpcion(alumno, opcion, membresiaId, modoInscripcion = null) {
    setRegistrando(true);
    try {
      const { data } = await asistenciasApi.registrarAsistencia({
        alumnoId: alumno.alumnoId,
        claseId: opcion.claseId,
        disciplinaId: opcion.disciplinaId,
        membresiaId,
        modoInscripcion,
      });
      const a = data.data;
      const restantes = a.clasesRestantes == null ? '' : ` · le quedan ${a.clasesRestantes} clase${a.clasesRestantes === 1 ? '' : 's'}`;
      const horario = modoInscripcion === 'SIEMPRE'
        ? ` · quedó inscrito cada ${nombreDia(opcion.diaSemana)} a las ${hhmm(opcion.horaInicio)}` : '';
      const mensaje = `Asistencia registrada: ${alumno.alumnoNombre} — ${describirOpcion(opcion)}${horario}${restantes}`;
      notify(mensaje, 'success');
      setSeleccion(null);
      setPreguntandoClave(null);
      listoParaElSiguiente();
      loadHoy();
      return { ok: true, mensaje };
    } catch (err) {
      const mensaje = err.response?.data?.message || `No se pudo registrar la asistencia de ${alumno.alumnoNombre}`;
      notify(mensaje, 'error');
      return { ok: false, mensaje };
    } finally {
      setRegistrando(false);
    }
  }

  /**
   * Pide al backend a que puede entrar el alumno ahora. Por QR (lector o camara), si hay una
   * sola opcion disponible y ya tiene su lugar (horario fijo, reserva o acceso libre) se
   * registra directo: el escaneo ya es la confirmacion y no frena la fila. Si hay varias, si
   * no tiene lugar apartado (hay que preguntarle) o si se eligio por nombre, se muestran.
   */
  async function identificar(alumnoId, { porQr = false } = {}) {
    let info;
    try {
      const { data } = await asistenciasApi.opcionesAsistencia(alumnoId);
      info = data.data;
    } catch (err) {
      const mensaje = err.response?.data?.message || 'No se pudieron consultar las membresías del alumno';
      notify(mensaje, 'error');
      return { ok: false, mensaje };
    }
    setPreguntandoClave(null);
    if (info.opciones.length === 0) {
      notify(info.motivo, 'error');
      setSeleccion(null);
      listoParaElSiguiente();
      return { ok: false, mensaje: info.motivo };
    }
    const disponibles = info.opciones.filter((o) => !o.bloqueo);
    if (porQr && disponibles.length === 1 && !disponibles[0].requiereInscripcion) {
      const o = disponibles[0];
      return registrarOpcion(info, o, o.membresias[0].membresiaId);
    }
    setMembresiaPorOpcion(Object.fromEntries(info.opciones.map((o) => [claveOpcion(o), o.membresias[0].membresiaId])));
    setSeleccion(info);
    setResultados([]);
    if (disponibles.length === 0) {
      notify(info.opciones[0].bloqueo, 'error');
      return { ok: false, mensaje: info.opciones[0].bloqueo };
    }
    // Una sola clase y sin lugar apartado: se abre directo la pregunta.
    if (disponibles.length === 1 && disponibles[0].requiereInscripcion) setPreguntandoClave(claveOpcion(disponibles[0]));
    return { ok: true, mensaje: `${info.alumnoNombre}: elige a qué entra`, elegir: true };
  }

  /** QR leido por lector fisico o por la camara. */
  async function procesarQr(codigo) {
    let alumno;
    try {
      const { data } = await alumnosApi.buscarAlumnoPorQr(codigo.trim());
      alumno = data.data;
    } catch (err) {
      const mensaje = err.response?.data?.message || 'Ningún alumno tiene ese código QR';
      notify(mensaje, 'error');
      listoParaElSiguiente();
      return { ok: false, mensaje };
    }
    return identificar(alumno.id, { porQr: true });
  }

  async function procesarQrDeCamara(codigo) {
    const r = await procesarQr(codigo);
    // Hay que escoger en pantalla: se cierra la camara para que se vean las opciones.
    if (r?.elegir) setCamaraAbierta(false);
    return r;
  }

  function cancelarSeleccion() {
    setSeleccion(null);
    setPreguntandoClave(null);
    listoParaElSiguiente();
  }

  return (
    <div>
      {puedeRegistrar && (
      <div className="card max-w-2xl mb-6">
        <label className="block text-sm font-medium text-gray-700 mb-1">Escanea el QR del alumno o búscalo por nombre</label>
        <div className="flex gap-2">
          <input className="input flex-1" placeholder="Escanea el QR o escribe el nombre..." {...lector.inputProps} autoFocus />
          <button type="button" className="btn-secondary shrink-0 px-3" onClick={() => setCamaraAbierta(true)}
            title="Escanear el QR con la cámara del celular o tablet">
            📷 <span className="hidden sm:inline">Cámara</span>
          </button>
        </div>
        <p className="text-xs text-gray-400 mt-1">
          El sistema detecta a qué clase o acceso libre puede entrar en este momento según sus membresías.
          Si tiene su lugar apartado y solo hay una opción, la registra al escanear.
        </p>

        {resultados.length > 0 && (
          <div className="mt-2 divide-y divide-gray-100 border border-gray-200 rounded-lg">
            {resultados.map((a) => (
              <button key={a.id} className="w-full text-left px-3 py-2 text-sm hover:bg-gray-50 flex justify-between" onClick={() => identificar(a.id)}>
                <span>{a.nombre}</span>
                <span className="text-brand-600">Pasar lista →</span>
              </button>
            ))}
          </div>
        )}

        {seleccion && (
          <div className="mt-4 border border-brand-200 rounded-xl p-4 bg-brand-50/40">
            <div className="flex items-center gap-3 mb-3">
              {seleccion.fotoUrl ? (
                <img src={seleccion.fotoUrl} alt="" className="w-12 h-12 rounded-full object-cover border border-gray-200" />
              ) : (
                <div className="w-12 h-12 rounded-full bg-gray-200 flex items-center justify-center text-gray-500 font-semibold">
                  {seleccion.alumnoNombre?.charAt(0)}
                </div>
              )}
              <div className="flex-1">
                <p className="font-semibold text-gray-800">{seleccion.alumnoNombre}</p>
                <p className="text-xs text-gray-500">¿A qué entra?</p>
              </div>
              <button type="button" className="text-gray-400 hover:text-gray-700 text-xl leading-none" onClick={cancelarSeleccion} aria-label="Cancelar">×</button>
            </div>
            <div className="space-y-2">
              {seleccion.opciones.map((o) => {
                const clave = claveOpcion(o);
                const membresiaId = membresiaPorOpcion[clave];
                const elegida = o.membresias.find((m) => m.membresiaId === membresiaId) || o.membresias[0];
                const preguntando = preguntandoClave === clave;
                return (
                  <div key={clave} className={'rounded-lg border bg-white p-3 border-gray-200 ' + (o.bloqueo ? 'opacity-70' : '')}>
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-medium text-gray-800 flex flex-wrap items-center gap-2">
                          {describirOpcion(o)}
                          {o.horarioFijo && <span className="badge bg-emerald-50 text-emerald-700">Horario fijo</span>}
                          {o.reservada && <span className="badge bg-sky-50 text-sky-700">Reservada</span>}
                          {o.requiereInscripcion && (
                            <span className="badge bg-amber-50 text-amber-700">
                              Sin lugar apartado · {o.lugaresDisponibles} de {o.capacidad} libres
                            </span>
                          )}
                        </p>
                        {(o.sucursalNombre || o.instructorNombre) && (
                          <p className="text-xs text-gray-500">{[o.sucursalNombre, o.instructorNombre].filter(Boolean).join(' · ')}</p>
                        )}
                      </div>
                      {!preguntando && (
                        <button type="button" className="btn-primary shrink-0 text-sm px-3 py-1.5" disabled={!!o.bloqueo || registrando}
                          onClick={() => (o.requiereInscripcion
                            ? setPreguntandoClave(clave)
                            : registrarOpcion(seleccion, o, elegida.membresiaId))}>
                          Registrar ✓
                        </button>
                      )}
                    </div>
                    {o.membresias.length > 1 ? (
                      <select className="input mt-2 text-xs py-1" value={elegida.membresiaId} disabled={!!o.bloqueo}
                        onChange={(e) => setMembresiaPorOpcion((p) => ({ ...p, [clave]: Number(e.target.value) }))}>
                        {o.membresias.map((m, i) => (
                          <option key={m.membresiaId} value={m.membresiaId}>
                            {describirMembresia(m)}{i === 0 ? ' (recomendada)' : ''}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <p className="text-xs text-gray-500 mt-1">Membresía: {describirMembresia(elegida)}</p>
                    )}
                    {o.bloqueo && <p className="text-xs text-red-600 mt-1">{o.bloqueo}</p>}

                    {preguntando && (
                      <div className="mt-3">
                        <AvisoSinLugar alumnoNombre={seleccion.alumnoNombre} opcion={o} registrando={registrando}
                          onSiempre={() => registrarOpcion(seleccion, o, elegida.membresiaId, 'SIEMPRE')}
                          onSoloHoy={() => registrarOpcion(seleccion, o, elegida.membresiaId, 'SOLO_HOY')}
                          onCancelar={() => setPreguntandoClave(null)} />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
      )}

      <div className="card">
        <h2 className="font-semibold text-gray-800 mb-3">Últimos registros</h2>
        <div className="flex flex-wrap gap-3 mb-4 items-end">
          <div className="flex-1 min-w-[200px]">
            <label className="block text-xs text-gray-500 mb-1">Buscar alumno</label>
            <input className="input" placeholder="Nombre del alumno..." value={qReg}
              onChange={(e) => { setPage(0); setQReg(e.target.value); }} />
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-1">Disciplina</label>
            <select className="input w-44" value={discReg} onChange={(e) => { setPage(0); setDiscReg(e.target.value); }}>
              <option value="">Todas</option>
              {disciplinas.map((d) => <option key={d.id} value={d.id}>{d.nombre}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-1">Desde</label>
            <input type="date" className="input w-40" value={desdeReg} onChange={(e) => { setPage(0); setDesdeReg(e.target.value); }} />
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-1">Hasta</label>
            <input type="date" className="input w-40" value={hastaReg} onChange={(e) => { setPage(0); setHastaReg(e.target.value); }} />
          </div>
          {(qReg || discReg || desdeReg || hastaReg) && (
            <button type="button" className="btn-secondary text-sm"
              onClick={() => { setPage(0); setQReg(''); setDiscReg(''); setDesdeReg(''); setHastaReg(''); }}>
              Limpiar filtros
            </button>
          )}
        </div>
        <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-gray-500 border-b border-gray-100">
              <th className="py-2">Alumno</th>
              <th>Entró a</th>
              <th>Membresía</th>
              <th>Fecha</th>
              <th>Hora</th>
              {puedeRegistrar && <th />}
            </tr>
          </thead>
          <tbody>
            {registros.content.map((a) => (
              <tr key={a.id} className="border-b border-gray-50">
                <td className="py-2 text-gray-800">{a.alumnoNombre}</td>
                <td className="text-gray-600">
                  {a.disciplinaNombre || 'General'}
                  {a.claseHorario && <span className="text-gray-400"> · {a.claseHorario.split('-').map(hhmm).join('–')}</span>}
                  {ETIQUETA_LUGAR[a.lugar] && (
                    <span className={'badge ml-2 ' + ETIQUETA_LUGAR[a.lugar].clase}>{ETIQUETA_LUGAR[a.lugar].texto}</span>
                  )}
                </td>
                <td className="text-gray-500">{a.membresiaNombre || '—'}</td>
                <td className="text-gray-500">{a.fecha}</td>
                <td className="text-gray-500">{hhmm(a.hora)}</td>
                {puedeRegistrar && (
                  <td className="text-right">
                    {a.anulable && (
                      <IconButton icon={XCircleIcon} label="Anular asistencia" variant="danger" onClick={() => setAnulando(a)} />
                    )}
                  </td>
                )}
              </tr>
            ))}
            {registros.content.length === 0 && (
              <tr><td colSpan={puedeRegistrar ? 6 : 5} className="py-6 text-center text-gray-400">
                {(qReg || discReg || desdeReg || hastaReg) ? 'Ningún registro coincide con el filtro' : 'Aún no hay asistencias registradas'}
              </td></tr>
            )}
          </tbody>
        </table>
        </div>
        <Pagination
          page={page} totalPages={registros.totalPages} onChange={setPage}
          size={size} onSizeChange={(n) => { setPage(0); setSize(n); }} totalElements={registros.totalElements}
        />
      </div>

      {anulando && <AnularAsistenciaModal asistencia={anulando} onClose={() => setAnulando(null)} onAnulada={loadHoy} />}

      {camaraAbierta && (
        <CamaraScanner
          titulo="Pasar lista con cámara"
          onCodigo={procesarQrDeCamara}
          onClose={() => { setCamaraAbierta(false); lector.enfocar(); }}
        />
      )}
    </div>
  );
}
