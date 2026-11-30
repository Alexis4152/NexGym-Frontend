import { useEffect, useState } from 'react';
import * as asistenciasApi from '../api/asistencias';
import * as alumnosApi from '../api/alumnos';
import { useNotify } from '../context/NotifyContext.jsx';
import { useLectorQr } from '../hooks/useLectorQr.js';
import { hhmm } from '../utils/dias.js';
import AvisoSinLugar from './AvisoSinLugar.jsx';
import AnularAsistenciaModal from './AnularAsistenciaModal.jsx';
import CamaraScanner from './CamaraScanner.jsx';
import Modal from './Modal.jsx';

const ESTADO_CLASE = {
  PROXIMA: { texto: 'Próxima', clase: 'bg-sky-50 text-sky-700' },
  EN_CURSO: { texto: 'En curso', clase: 'bg-emerald-50 text-emerald-700' },
  TERMINADA: { texto: 'Terminada', clase: 'bg-gray-100 text-gray-500' },
};
const LUGAR = {
  HORARIO_FIJO: 'Horario fijo', NUEVO_HORARIO_FIJO: 'Nuevo horario fijo', RESERVA: 'Reserva', SOLO_HOY: 'Solo hoy',
};

/**
 * Modo clase: el entrenador (o recepcion) elige una clase de hoy y ve su lista: horarios fijos,
 * reservas, avisos de ausencia y quien ya llego. Marca con un toque o escaneando el QR; tambien
 * a quien llego tarde (la clase se incluye aunque ya este fuera de horario).
 */
export default function PasarListaClase({ puedeRegistrar }) {
  const [clases, setClases] = useState(null);
  const [claseId, setClaseId] = useState(null);
  const [lista, setLista] = useState(null);
  const [resultados, setResultados] = useState([]);
  const [preguntando, setPreguntando] = useState(null); // { info, opcion } sin lugar apartado
  const [anulando, setAnulando] = useState(null);
  const [registrando, setRegistrando] = useState(false);
  const [camaraAbierta, setCamaraAbierta] = useState(false);
  const { notify } = useNotify();
  const lector = useLectorQr(procesarQr);

  useEffect(() => {
    asistenciasApi.listClasesHoy().then(({ data }) => {
      setClases(data.data);
      const enCurso = data.data.find((c) => c.estado === 'EN_CURSO') || data.data.find((c) => c.estado === 'PROXIMA') || data.data[0];
      if (enCurso) setClaseId(enCurso.claseId);
    });
  }, []);

  useEffect(() => { if (claseId) cargarLista(); }, [claseId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!lector.esBusquedaPorNombre) { setResultados([]); return undefined; }
    const t = setTimeout(() => alumnosApi.listAlumnos(lector.valor, 0, 6).then(({ data }) => setResultados(data.data.content)), 250);
    return () => clearTimeout(t);
  }, [lector.valor]); // eslint-disable-line react-hooks/exhaustive-deps

  function cargarLista() {
    asistenciasApi.listaDeClase(claseId)
      .then(({ data }) => setLista(data.data))
      .catch((err) => notify(err.response?.data?.message || 'No se pudo cargar la lista', 'error'));
  }

  async function registrar(info, opcion, modoInscripcion = null) {
    setRegistrando(true);
    try {
      await asistenciasApi.registrarAsistencia({
        alumnoId: info.alumnoId, claseId: opcion.claseId, disciplinaId: opcion.disciplinaId,
        membresiaId: opcion.membresias[0].membresiaId, modoInscripcion,
      });
      const mensaje = `Asistencia registrada: ${info.alumnoNombre}`;
      notify(mensaje, 'success');
      setPreguntando(null);
      cargarLista();
      return { ok: true, mensaje };
    } catch (err) {
      const mensaje = err.response?.data?.message || `No se pudo registrar a ${info.alumnoNombre}`;
      notify(mensaje, 'error');
      return { ok: false, mensaje };
    } finally {
      setRegistrando(false);
      lector.limpiar();
      setResultados([]);
    }
  }

  /** Pasa lista a ESTA clase: si no tiene lugar apartado pregunta "siempre o solo hoy". */
  async function marcar(alumnoId) {
    let info;
    try {
      ({ data: { data: info } } = await asistenciasApi.opcionesAsistencia(alumnoId, claseId));
    } catch (err) {
      const mensaje = err.response?.data?.message || 'No se pudieron consultar sus membresías';
      notify(mensaje, 'error');
      return { ok: false, mensaje };
    }
    const opcion = info.opciones.find((o) => o.claseId === claseId);
    if (!opcion) {
      const mensaje = info.motivo || `${info.alumnoNombre} no tiene una membresía que cubra esta clase`;
      notify(mensaje, 'error');
      lector.limpiar();
      return { ok: false, mensaje };
    }
    if (opcion.bloqueo) {
      notify(opcion.bloqueo, 'error');
      lector.limpiar();
      return { ok: false, mensaje: opcion.bloqueo };
    }
    if (opcion.requiereInscripcion) {
      setCamaraAbierta(false);
      setPreguntando({ info, opcion });
      return { ok: true, mensaje: `${info.alumnoNombre}: confirma su lugar`, elegir: true };
    }
    return registrar(info, opcion);
  }

  async function procesarQr(codigo) {
    try {
      const { data } = await alumnosApi.buscarAlumnoPorQr(codigo);
      return await marcar(data.data.id);
    } catch (err) {
      const mensaje = err.response?.data?.message || 'Ningún alumno tiene ese código QR';
      notify(mensaje, 'error');
      lector.limpiar();
      return { ok: false, mensaje };
    }
  }

  if (clases === null) return <p className="text-gray-400">Cargando clases de hoy...</p>;
  if (clases.length === 0) return <div className="card text-sm text-gray-500">Hoy no hay clases {puedeRegistrar ? '' : 'tuyas '}programadas.</div>;

  const c = lista?.clase;
  return (
    <div className="space-y-4">
      <div className="flex gap-2 overflow-x-auto pb-1">
        {clases.map((cl) => (
          <button key={cl.claseId} type="button" onClick={() => setClaseId(cl.claseId)}
            className={'shrink-0 text-left rounded-lg border px-3 py-2 text-sm ' + (cl.claseId === claseId ? 'border-brand-500 bg-brand-50' : 'border-gray-200 bg-white hover:bg-gray-50')}>
            <p className="font-medium text-gray-800">{cl.disciplinaNombre} {hhmm(cl.horaInicio)}</p>
            <p className="text-xs text-gray-500">{cl.asistieron}/{cl.apartados} llegaron · {cl.sucursalNombre}</p>
            <span className={'badge mt-1 inline-block ' + ESTADO_CLASE[cl.estado].clase}>{ESTADO_CLASE[cl.estado].texto}</span>
          </button>
        ))}
      </div>

      {c && (
        <div className="card">
          <div className="flex flex-wrap items-start justify-between gap-2 mb-3">
            <div>
              <h2 className="font-semibold text-gray-800">{c.disciplinaNombre} · {hhmm(c.horaInicio)}–{hhmm(c.horaFin)}</h2>
              <p className="text-xs text-gray-500">
                {[c.sucursalNombre, c.instructorNombre].filter(Boolean).join(' · ')} · {c.apartados} de {c.capacidad} lugares apartados
                {c.avisos > 0 && ` · ${c.avisos} avisaron que no vienen`}
              </p>
              {c.diaInhabil && <p className="text-xs text-amber-700">Hoy está registrado como día inhábil del centro.</p>}
            </div>
            <button type="button" className="text-xs text-brand-600 hover:underline" onClick={cargarLista}>Actualizar</button>
          </div>

          {puedeRegistrar && (
            <div className="mb-4">
              <div className="flex gap-2">
                <input className="input flex-1" placeholder="Escanea el QR o escribe el nombre para pasar lista a esta clase..." {...lector.inputProps} autoFocus />
                <button type="button" className="btn-secondary shrink-0 px-3" onClick={() => setCamaraAbierta(true)}>
                  📷 <span className="hidden sm:inline">Cámara</span>
                </button>
              </div>
              {resultados.length > 0 && (
                <div className="mt-2 divide-y divide-gray-100 border border-gray-200 rounded-lg">
                  {resultados.map((a) => (
                    <button key={a.id} type="button" className="w-full text-left px-3 py-2 text-sm hover:bg-gray-50 flex justify-between" onClick={() => marcar(a.id)}>
                      <span>{a.nombre}</span>
                      <span className="text-brand-600">Pasar lista ✓</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {lista.alumnos.length === 0 ? (
            <p className="text-sm text-gray-400">Nadie tiene horario fijo ni reserva en esta clase hoy.</p>
          ) : (
            <ul className="divide-y divide-gray-100">
              {lista.alumnos.map((a) => (
                <li key={a.alumnoId} className="py-2 flex items-center gap-3 text-sm">
                  {a.fotoUrl ? (
                    <img src={a.fotoUrl} alt="" className="w-9 h-9 rounded-full object-cover border border-gray-200" />
                  ) : (
                    <div className="w-9 h-9 rounded-full bg-gray-200 flex items-center justify-center text-gray-500 font-semibold">{a.nombre.charAt(0)}</div>
                  )}
                  <div className="flex-1 min-w-0">
                    <p className="text-gray-800">
                      {a.nombre}
                      <span className="badge ml-2 bg-gray-100 text-gray-600">{LUGAR[a.lugar] || a.lugar}</span>
                      {a.faltasUltimos30Dias > 0 && <span className="badge ml-1 bg-red-50 text-red-700">{a.faltasUltimos30Dias} falta{a.faltasUltimos30Dias === 1 ? '' : 's'}</span>}
                    </p>
                    {a.estado === 'AVISO' && <p className="text-xs text-sky-700">Avisó que hoy no viene{a.avisoMotivo ? `: ${a.avisoMotivo}` : ''}</p>}
                    {!a.lugarApartado && <p className="text-xs text-amber-700">Su membresía ya no cubre esta clase</p>}
                  </div>
                  {a.estado === 'ASISTIO' ? (
                    <div className="text-right shrink-0">
                      <span className="badge bg-emerald-50 text-emerald-700">✓ Llegó {hhmm(a.horaAsistencia)}</span>
                      {puedeRegistrar && (
                        <button type="button" className="block ml-auto text-xs text-red-600 hover:underline mt-1"
                          onClick={() => setAnulando({ id: a.asistenciaId, alumnoNombre: a.nombre, disciplinaNombre: c.disciplinaNombre, hora: a.horaAsistencia })}>
                          Anular
                        </button>
                      )}
                    </div>
                  ) : puedeRegistrar ? (
                    <button type="button" className={(a.estado === 'AVISO' ? 'btn-secondary' : 'btn-primary') + ' text-sm px-3 py-1.5 shrink-0'}
                      disabled={registrando} onClick={() => marcar(a.alumnoId)}>
                      {a.estado === 'AVISO' ? 'Llegó de todos modos' : 'Marcar ✓'}
                    </button>
                  ) : (
                    <span className="badge bg-gray-100 text-gray-500 shrink-0">{a.estado === 'AVISO' ? 'Avisó' : 'Pendiente'}</span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {preguntando && (
        <Modal title={`${preguntando.info.alumnoNombre} · ${preguntando.opcion.disciplinaNombre}`} onClose={() => setPreguntando(null)}>
          <AvisoSinLugar alumnoNombre={preguntando.info.alumnoNombre} opcion={preguntando.opcion} registrando={registrando}
            onSiempre={() => registrar(preguntando.info, preguntando.opcion, 'SIEMPRE')}
            onSoloHoy={() => registrar(preguntando.info, preguntando.opcion, 'SOLO_HOY')}
            onCancelar={() => { setPreguntando(null); lector.limpiar(); }} />
        </Modal>
      )}

      {anulando && <AnularAsistenciaModal asistencia={anulando} onClose={() => setAnulando(null)} onAnulada={cargarLista} />}

      {camaraAbierta && (
        <CamaraScanner titulo={`Pasar lista · ${c?.disciplinaNombre || ''}`} onCodigo={procesarQr}
          onClose={() => { setCamaraAbierta(false); lector.enfocar(); }} />
      )}
    </div>
  );
}
