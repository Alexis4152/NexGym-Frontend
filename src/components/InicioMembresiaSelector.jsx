import { useEffect, useState } from 'react';
import * as membresiasApi from '../api/membresias';
import * as sucursalesApi from '../api/sucursales';
import { fechaLocalISO } from '../utils/fechas.js';
import { tx } from '../i18n';

// Inicio de vigencia de una membresia dada de alta en mostrador. El backend
// (InicioMembresiaService) distingue dos tipos de plan y el formulario se adapta:
//
//  - Plan POR CLASES con disciplina: la vigencia depende de que hoy quede una clase de SU
//    disciplina con lugares. Modo "auto": arranca hoy en cuanto registre asistencia; si ya no
//    hay clase hoy, arranca el proximo dia habil. El mensaje viene del backend tal cual se
//    aplicara. Opcionalmente el staff puede fijar una fecha FUTURA a proposito.
//
//  - Plan de ACCESO LIBRE o sin disciplina especifica (acceso completo): no depende de una
//    clase. El staff elige si arranca HOY o el proximo dia habil (o una fecha futura).
//
// value = { modo: 'auto' | 'hoy' | 'proximo' | 'fecha', fecha: 'YYYY-MM-DD', sucursalId: number | '' }
export default function InicioMembresiaSelector({ planId, alumno, disciplinaIds, value, onChange }) {
  const [sucursales, setSucursales] = useState([]);
  const [previo, setPrevio] = useState(null);
  const [cargando, setCargando] = useState(false);
  const hoy = fechaLocalISO(new Date());
  const manana = (() => { const d = new Date(); d.setDate(d.getDate() + 1); return fechaLocalISO(d); })();

  useEffect(() => {
    sucursalesApi.listSucursalesActivas().then(({ data }) => setSucursales(data.data)).catch(() => setSucursales([]));
  }, []);

  // Al elegir alumno, su sucursal es la "de preferencia" por defecto (editable).
  useEffect(() => {
    if (alumno?.sucursalId && !value.sucursalId) onChange({ ...value, sucursalId: alumno.sucursalId });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [alumno?.id]);

  const disciplinasKey = (disciplinaIds || []).join(',');
  const [error, setError] = useState(false);
  // Siempre consultamos la vista previa (aunque el modo sea 'fecha') para saber de que tipo es
  // el plan y mostrar las opciones correctas.
  useEffect(() => {
    if (!planId) { setPrevio(null); setCargando(false); return undefined; }
    let vigente = true; // ignora la respuesta si mientras tanto cambio algun dato
    setCargando(true);
    setError(false);
    const t = setTimeout(async () => {
      try {
        const { data } = await membresiasApi.getInicioPrevisto({ planId, alumnoId: alumno?.id, disciplinaIds, sucursalId: value.sucursalId });
        if (vigente) setPrevio(data.data);
      } catch {
        if (vigente) { setPrevio(null); setError(true); }
      } finally {
        if (vigente) setCargando(false);
      }
    }, 250);
    return () => { vigente = false; clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [planId, alumno?.id, disciplinasKey, value.sucursalId]);

  // Cuando llega la vista previa, normaliza el modo al tipo de plan (sin pisar una fecha futura
  // que el staff haya elegido a proposito).
  useEffect(() => {
    if (!previo) return;
    if (previo.dependeDeClase) {
      // Plan por clases: no aplican 'hoy' / 'proximo'.
      if (value.modo === 'hoy' || value.modo === 'proximo') onChange({ ...value, modo: 'auto', fecha: '' });
    } else {
      // Plan libre / acceso completo: no aplica 'auto'. Por defecto arranca hoy (si se puede).
      if (value.modo === 'auto') {
        const modo = previo.permiteInicioHoy ? 'hoy' : 'proximo';
        onChange({ ...value, modo, fecha: modo === 'hoy' ? hoy : previo.fechaProximoHabil });
      } else if (value.modo === 'hoy' && !previo.permiteInicioHoy) {
        onChange({ ...value, modo: 'proximo', fecha: previo.fechaProximoHabil });
      } else if (value.modo === 'hoy') {
        if (value.fecha !== hoy) onChange({ ...value, fecha: hoy });
      } else if (value.modo === 'proximo') {
        if (previo.fechaProximoHabil && value.fecha !== previo.fechaProximoHabil) onChange({ ...value, fecha: previo.fechaProximoHabil });
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [previo]);

  const esPlanLibre = previo && !previo.dependeDeClase;

  function cambiarModo(modo) {
    if (modo === 'hoy') onChange({ ...value, modo, fecha: hoy });
    else if (modo === 'proximo') onChange({ ...value, modo, fecha: previo?.fechaProximoHabil || '' });
    else if (modo === 'auto') onChange({ ...value, modo, fecha: '' });
    else onChange({ ...value, modo, fecha: value.fecha || manana });
  }

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">{tx('Inicio de la membresía')}</label>
          <select className="input" value={value.modo} onChange={(e) => cambiarModo(e.target.value)}>
            {esPlanLibre ? (
              <>
                {previo.permiteInicioHoy && <option value="hoy">{tx('Empieza hoy')}</option>}
                <option value="proximo">{tx('Próximo día hábil')}</option>
                <option value="fecha">{tx('Fecha futura específica')}</option>
              </>
            ) : (
              <>
                <option value="auto">{tx('Automático (según clases de hoy)')}</option>
                <option value="fecha">{tx('Fecha futura específica')}</option>
              </>
            )}
          </select>
        </div>
        {value.modo === 'fecha' ? (
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">{tx('Fecha de inicio')}</label>
            <input className="input" type="date" min={manana} value={value.fecha || manana}
              onChange={(e) => onChange({ ...value, fecha: e.target.value })} />
          </div>
        ) : (value.modo === 'auto' && sucursales.length > 1) && (
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">{tx('Sucursal de preferencia')}</label>
            <select className="input" value={value.sucursalId || ''} onChange={(e) => onChange({ ...value, sucursalId: e.target.value ? Number(e.target.value) : '' })}>
              <option value="">{tx('Cualquier sucursal')}</option>
              {sucursales.map((s) => <option key={s.id} value={s.id}>{s.nombre}</option>)}
            </select>
          </div>
        )}
      </div>

      {planId && (
        cargando ? (
          <p className="text-xs text-gray-400">{tx('Revisando cómo arranca la membresía...')}</p>
        ) : error ? (
          <p className="text-xs text-amber-700">{tx('No se pudo revisar el inicio; la regla se aplicará igual al guardar.')}</p>
        ) : previo && value.modo !== 'fecha' && (
          esPlanLibre ? (
            <div className="text-sm rounded-lg px-3 py-2 border bg-sky-50 border-sky-200 text-sky-800">
              {value.modo === 'hoy'
                ? '🟢 ' + tx('La membresía arranca hoy mismo.')
                : '📅 ' + tx('La membresía arranca el próximo día hábil.')}
            </div>
          ) : (
            <div className={'text-sm rounded-lg px-3 py-2 border ' + (previo.hayClaseHoy
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-amber-50 border-amber-200 text-amber-800')}>
              {previo.hayClaseHoy ? '✅ ' : '⏰ '}{previo.mensaje}
            </div>
          )
        )
      )}
    </div>
  );
}
