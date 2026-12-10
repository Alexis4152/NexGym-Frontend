import { useEffect, useState } from 'react';
import * as membresiasApi from '../api/membresias';
import * as planesApi from '../api/membresiaPlanes';
import * as alumnosApi from '../api/alumnos';
import * as disciplinasApi from '../api/disciplinas';
import { useNotify } from '../context/NotifyContext.jsx';
import { describirPlan, planLleno, textoCupo } from '../utils/planes.js';
import InicioMembresiaSelector from './InicioMembresiaSelector.jsx';
import MembresiaRegistradaPanel from './MembresiaRegistradaPanel.jsx';
import AvisoMembresiasVigentes, { useMembresiasVigentes } from './AvisoMembresiasVigentes.jsx';
import AvisoSinCorte, { useCorteAbierto } from './AvisoSinCorte.jsx';
import CamposCobro, { calcularCobro } from './CamposCobro.jsx';
import RenovarMembresiaForm from './RenovarMembresiaForm.jsx';
import PanelCreditoPos, { errorCredito, interesCompra } from './PanelCreditoPos.jsx';
import CampoDescuentoPlan, { errorDescuentoPlan } from './CampoDescuentoPlan.jsx';
import CamaraScanner from './CamaraScanner.jsx';
import { tx } from '../i18n';

const CREDITO_VACIO = { qr: '', alumnoId: null, cuenta: null, abono: '', metodoAbono: 'EFECTIVO', recibido: '' };

const emptyForm = {
  alumnoId: '', planId: '', disciplinaIds: [],
  descuento: '0', montoPagoInicial: '', metodoPago: 'EFECTIVO',
};

// Un QR leido por un lector "escribe" el token completo + Enter; una busqueda a mano
// nunca llega a esta longitud (ver misma nota en Asistencia.jsx).
const LARGO_MINIMO_QR = 20;

/** Formulario de alta de membresia, reutilizado por Membresias.jsx y por la pestana
 * de Membresias/Planes del punto de venta. Con `planFijo` el selector de plan se
 * bloquea (ya viene elegido desde el POS); sin el, se comporta como el alta libre
 * de siempre (selecciona su propio plan de la lista de planes activos). */
export default function RegistrarMembresiaForm({ planFijo, onSuccess, onCancel }) {
  const [planes, setPlanes] = useState(planFijo ? [planFijo] : []);
  const [disciplinas, setDisciplinas] = useState([]);
  const [form, setForm] = useState(() => ({ ...emptyForm, planId: planFijo ? planFijo.id : '' }));
  // Alumno elegido completo (su sucursal es la "de preferencia" por defecto para la regla de inicio).
  const [alumnoSel, setAlumnoSel] = useState(null);
  // Inicio de vigencia: automatico por clases de hoy (default) o una fecha futura elegida.
  const [inicio, setInicio] = useState({ modo: 'auto', fecha: '', sucursalId: '' });
  const [alumnoQuery, setAlumnoQuery] = useState('');
  const [alumnoResultados, setAlumnoResultados] = useState([]);
  const [camara, setCamara] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  // Igual que en el POS: registrar cobra, asi que exige un corte de caja propio abierto.
  const corteAbierto = useCorteAbierto();
  // El alumno ya tiene este plan: en vez de registrarlo otra vez, se renueva aqui mismo.
  const [renovando, setRenovando] = useState(null);
  const { notify, confirmDialog } = useNotify();

  useEffect(() => {
    disciplinasApi.listDisciplinasActivas().then(({ data }) => setDisciplinas(data.data));
    if (!planFijo) {
      planesApi.listMembresiaPlanesActivos().then(({ data }) => setPlanes(data.data));
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!alumnoQuery) { setAlumnoResultados([]); return; }
    const t = setTimeout(() => {
      alumnosApi.listAlumnos(alumnoQuery, 0, 8).then(({ data }) => setAlumnoResultados(data.data.content));
    }, 250);
    return () => clearTimeout(t);
  }, [alumnoQuery]);

  const planSeleccionado = planFijo || planes.find((p) => String(p.id) === String(form.planId));
  const totalContratado = planSeleccionado ? Math.max(0, Number(planSeleccionado.precio) - Number(form.descuento || 0)) : 0;
  // Pago inicial = lo que entrega el cliente. En efectivo puede pasar del total: se abona hasta
  // el total y el resto es cambio (mismo calculo que el backend).
  const { recibido, esEfectivo, cambio } = calcularCobro(totalContratado, form.montoPagoInicial, form.metodoPago);
  // A credito: mismas reglas que el POS y la renovacion. Sin corte solo si no deja dinero.
  const [credito, setCredito] = useState(CREDITO_VACIO);
  useEffect(() => { setCredito(CREDITO_VACIO); }, [form.alumnoId]);
  const aCredito = form.metodoPago === 'CREDITO';
  const deja = aCredito && credito.abono !== '' ? Number(credito.abono) : 0;
  const puedeCobrar = !!corteAbierto || aCredito;
  // Despues de registrar: pantalla final con cambio y ticket.
  const [registrada, setRegistrada] = useState(null); // { membresia, cambio }
  // Mismo plan vigente: bloqueado (usar Renovar). Otro plan vigente: aviso de horarios con casilla.
  const vigentes = useMembresiasVigentes(form.alumnoId, form.planId);
  const [aceptaAvisoCruce, setAceptaAvisoCruce] = useState(false);
  useEffect(() => { setAceptaAvisoCruce(false); }, [form.alumnoId, form.planId]);

  function toggleDisciplina(id) {
    setForm((f) => {
      const max = planSeleccionado?.maxDisciplinasSeleccionables || 1;
      const yaEsta = f.disciplinaIds.includes(id);
      if (yaEsta) return { ...f, disciplinaIds: f.disciplinaIds.filter((x) => x !== id) };
      if (f.disciplinaIds.length >= max) return f;
      return { ...f, disciplinaIds: [...f.disciplinaIds, id] };
    });
  }

  function elegirAlumno(a) {
    setForm((f) => ({ ...f, alumnoId: a.id }));
    setAlumnoSel(a);
    setAlumnoQuery(a.nombre);
    setAlumnoResultados([]);
  }

  // Busca por QR (lector o camara). Devuelve { ok, mensaje } para el aviso de la camara.
  async function buscarAlumnoPorQrTexto(texto) {
    const qr = (texto || '').trim();
    if (!qr) return { ok: false, mensaje: tx('Código vacío') };
    try {
      const { data } = await alumnosApi.buscarAlumnoPorQr(qr);
      elegirAlumno(data.data);
      setCamara(false);
      return { ok: true, mensaje: tx('Alumno: {0}', data.data.nombre) };
    } catch {
      return { ok: false, mensaje: tx('Ningún alumno tiene ese código QR') };
    }
  }

  async function handleAlumnoKeyDown(e) {
    if (e.key !== 'Enter' || alumnoQuery.trim().length < LARGO_MINIMO_QR) return;
    e.preventDefault();
    const r = await buscarAlumnoPorQrTexto(alumnoQuery.trim());
    if (!r.ok) notify(r.mensaje, 'error');
  }

  function seleccionarPlan(p) {
    if (planLleno(p)) {
      notify(tx('Este plan ya alcanzó su cupo máximo de alumnos'), 'error');
      return;
    }
    setForm((f) => ({ ...f, planId: p.id, disciplinaIds: [] }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!puedeCobrar) {
      notify(tx('Debes abrir un corte de caja antes de registrar una membresía'), 'error');
      return;
    }
    if (!form.alumnoId || !form.planId) {
      notify(tx('Selecciona un alumno y un plan'), 'error');
      return;
    }
    if (planSeleccionado && planLleno(planSeleccionado)) {
      notify(tx('Este plan ya alcanzó su cupo máximo de alumnos'), 'error');
      return;
    }
    if (vigentes.bloqueado) {
      notify(tx('El alumno ya tiene este plan vigente; para extenderlo usa Renovar'), 'error');
      return;
    }
    if (vigentes.requiereAviso && !aceptaAvisoCruce) {
      notify(tx('Explícale al alumno lo de los horarios y marca la casilla'), 'error');
      return;
    }
    const errCredito = aCredito ? errorCredito(credito, totalContratado, !!corteAbierto) : null;
    if (errCredito) {
      notify(errCredito, 'error');
      return;
    }
    if (!aCredito && !esEfectivo && recibido > totalContratado) {
      notify(tx('Con {0} no hay cambio: el pago no puede pasar del total (${1})', tx(form.metodoPago).toLowerCase(), totalContratado.toFixed(2)), 'error');
      return;
    }
    const ok = await confirmDialog(aCredito
      ? tx('¿Registrar a crédito la membresía "{0}" de {1} por ${2}?', planSeleccionado.nombre, credito.cuenta.nombre, totalContratado.toFixed(2)) +
        (deja > 0 ? ' ' + tx('Deja ${0}.', deja.toFixed(2)) : '') +
        ' ' + tx('Quedará debiendo ${0}.', (Number(credito.cuenta.saldo) + totalContratado + interesCompra(credito.cuenta, totalContratado, deja) - deja).toFixed(2))
      :
      tx('¿Registrar membresía "{0}" para {1} por ${2}?', planSeleccionado.nombre, alumnoQuery, totalContratado.toFixed(2)) +
      (cambio > 0 ? ' ' + tx('Cambio a entregar: ${0}.', cambio.toFixed(2)) : '')
    );
    if (!ok) return;

    setSubmitting(true);
    try {
      const { data } = await membresiasApi.createMembresia({
        alumnoId: form.alumnoId,
        planId: form.planId,
        disciplinaIds: form.disciplinaIds,
        // null = automatico (plan por clases: el backend aplica la regla de clase disponible hoy).
        // 'hoy' / 'proximo' / 'fecha' mandan una fecha concreta (plan libre o fecha futura).
        fechaInicio: inicio.modo === 'auto' ? null : (inicio.fecha || null),
        sucursalPreferidaId: inicio.sucursalId || null,
        descuento: Number(form.descuento || 0),
        montoPagoInicial: aCredito
          ? (deja > 0 && credito.metodoAbono === 'EFECTIVO' ? Number(credito.recibido) : null)
          : form.montoPagoInicial ? Number(form.montoPagoInicial) : null,
        metodoPago: form.metodoPago,
        aceptaAvisoCruce: vigentes.requiereAviso ? aceptaAvisoCruce : null,
        creditoQr: aCredito && credito.qr ? credito.qr : null,
        creditoIdentificacionValidada: aCredito && !credito.qr ? true : null,
        creditoAbono: aCredito ? deja : null,
        creditoMetodoAbono: deja > 0 ? credito.metodoAbono : null,
      });
      setRegistrada({
        membresia: data.data,
        cambio: aCredito ? (deja > 0 && credito.metodoAbono === 'EFECTIVO' ? Number(credito.recibido) - deja : 0) : cambio,
      });
    } catch (err) {
      const datos = err.response?.data?.data;
      const primerError = datos && typeof datos === 'object' && !Array.isArray(datos) ? Object.values(datos)[0] : null;
      notify(primerError || err.response?.data?.message || tx('No se pudo registrar la membresía'), 'error');
    } finally {
      setSubmitting(false);
    }
  }

  if (registrada) {
    return (
      <MembresiaRegistradaPanel
        membresiaId={registrada.membresia.id}
        cambio={registrada.cambio}
        onListo={() => onSuccess(registrada.membresia)}
      />
    );
  }

  if (renovando) {
    return <RenovarMembresiaForm membresia={renovando} onSuccess={onSuccess} onCancel={() => setRenovando(null)} />;
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      {corteAbierto === null && !aCredito && <AvisoSinCorte accion={tx('registrar una membresía')} />}
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">{tx('Alumno (busca por nombre o teléfono, o escanea su QR)')}</label>
        <div className="flex gap-2">
          <input className="input flex-1" placeholder={tx('Buscar por nombre o teléfono, o escanea su QR...')} value={alumnoQuery}
            onChange={(e) => setAlumnoQuery(e.target.value)} onKeyDown={handleAlumnoKeyDown} />
          <button
            type="button"
            onClick={() => setCamara(true)}
            className="shrink-0 rounded-lg border border-brand-300 text-brand-700 hover:bg-brand-50 px-3 py-2 text-sm font-medium"
            title={tx('Escanear QR con la cámara')}
          >
            📷 {tx('Cámara')}
          </button>
        </div>
        {alumnoResultados.length > 0 && (
          <div className="border border-gray-200 rounded-lg mt-1 max-h-40 overflow-y-auto">
            {alumnoResultados.map((a) => (
              <button
                type="button"
                key={a.id}
                className={'block w-full text-left px-3 py-1.5 text-sm hover:bg-gray-50 ' + (form.alumnoId === a.id ? 'bg-brand-50 text-brand-700' : '')}
                onClick={() => elegirAlumno(a)}
              >
                <span className="font-medium">{a.nombre}</span>
                {a.telefono && <span className="text-gray-400"> · {a.telefono}</span>}
              </button>
            ))}
          </div>
        )}
      </div>

      {planFijo ? (
        <div className="bg-brand-50 border border-brand-200 rounded-lg px-3 py-2 text-sm">
          <span className="font-medium text-brand-800">{planFijo.nombre}</span>
          <span className="text-brand-600"> — ${Number(planFijo.precio).toFixed(2)}</span>
          <p className="text-xs text-brand-600 mt-1">{describirPlan(planFijo)}</p>
        </div>
      ) : (
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">{tx('Plan (selecciona uno para ver su información)')}</label>
          <div className="grid grid-cols-2 gap-2">
            {planes.map((p) => {
              const lleno = planLleno(p);
              const seleccionado = String(form.planId) === String(p.id);
              return (
                <button
                  type="button"
                  key={p.id}
                  onClick={() => seleccionarPlan(p)}
                  className={
                    'text-left rounded-lg border px-3 py-2 text-sm transition-colors ' +
                    (lleno ? 'opacity-50 cursor-not-allowed bg-gray-50 border-gray-200'
                      : seleccionado ? 'border-brand-500 ring-1 ring-brand-500 bg-brand-50' : 'border-gray-200 hover:border-brand-300')
                  }
                >
                  <p className="font-medium text-gray-800">{p.nombre}</p>
                  <p className="text-brand-700 font-bold">${Number(p.precio).toFixed(2)}</p>
                  {textoCupo(p) && (
                    <p className={'text-xs mt-0.5 ' + (lleno ? 'text-red-500' : 'text-gray-400')}>{textoCupo(p)}</p>
                  )}
                </button>
              );
            })}
            {planes.length === 0 && <p className="text-sm text-gray-400 col-span-2">{tx('No hay planes activos.')}</p>}
          </div>
          {planSeleccionado && (
            <div className="mt-2 bg-gray-50 border border-gray-200 rounded-lg px-3 py-2 text-xs text-gray-600">
              {describirPlan(planSeleccionado)}
            </div>
          )}
        </div>
      )}

      {planSeleccionado && !planSeleccionado.accesoCompleto && planSeleccionado.disciplinaIds?.length > 0 && (
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">
            {tx('Disciplinas (máx. {0})', planSeleccionado.maxDisciplinasSeleccionables || 1)}
          </label>
          <div className="flex flex-wrap gap-2">
            {disciplinas.filter((d) => planSeleccionado.disciplinaIds.includes(d.id)).map((d) => (
              <button type="button" key={d.id} onClick={() => toggleDisciplina(d.id)}
                className={'px-3 py-1 rounded-full text-xs border ' + (form.disciplinaIds.includes(d.id) ? 'bg-brand-600 text-white border-brand-600' : 'bg-white text-gray-600 border-gray-300')}>
                {d.icono} {d.nombre}
              </button>
            ))}
          </div>
        </div>
      )}

      {form.alumnoId && form.planId && (
        <AvisoMembresiasVigentes estado={vigentes} alumnoNombre={alumnoSel?.nombre || alumnoQuery}
          acepta={aceptaAvisoCruce} onAcepta={setAceptaAvisoCruce} onRenovar={setRenovando} />
      )}

      <InicioMembresiaSelector
        planId={form.planId}
        alumno={alumnoSel}
        disciplinaIds={form.disciplinaIds}
        value={inicio}
        onChange={setInicio}
      />
      <CampoDescuentoPlan plan={planSeleccionado} value={form.descuento} onChange={(v) => setForm({ ...form, descuento: v })} />
      {planSeleccionado && (
        <p className="text-sm text-gray-600">{tx('Total contratado')}: <strong>${totalContratado.toFixed(2)}</strong></p>
      )}
      {planSeleccionado?.precioCongelable && (
        <p className="text-xs text-blue-600">🔒 {tx('Este precio queda congelado {0} meses: el alumno lo conserva al renovar aunque luego suba el plan.', planSeleccionado.congelacionMeses || 12)}</p>
      )}
      <CamposCobro total={totalContratado} monto={form.montoPagoInicial} metodoPago={form.metodoPago} opcional conCredito
        creditoAlumnoAutorizado={alumnoSel ? !!alumnoSel.creditoAutorizado : undefined}
        onChange={({ monto, metodoPago }) => { if (metodoPago !== form.metodoPago) setCredito(CREDITO_VACIO); setForm((f) => ({ ...f, montoPagoInicial: monto, metodoPago })); }}>
        {alumnoSel && planSeleccionado
          ? <PanelCreditoPos key={alumnoSel.id} total={totalContratado} valor={credito} onChange={setCredito} corteAbierto={!!corteAbierto}
              alumnoFijo={{ id: alumnoSel.id, nombre: alumnoSel.nombre }} concepto={tx('membresía')} />
          : <p className="text-sm text-amber-700">{tx('Primero elige al alumno y el plan.')}</p>}
      </CamposCobro>
      {planSeleccionado && !planSeleccionado.permiteAbonos && !aCredito && (
        <p className="text-xs text-gray-400">{tx('Este plan no permite abonos: deja el pago inicial en 0 para cobrar después, o cubre el total.')}</p>
      )}
      <div className="flex gap-2 mt-2">
        {onCancel && <button type="button" className="btn-secondary flex-1" onClick={onCancel}>{tx('Cancelar')}</button>}
        <button className="btn-primary flex-1"
          disabled={submitting || !puedeCobrar || (aCredito && (!credito.cuenta || !!credito.cuenta.bloqueo)) || vigentes.bloqueado || !!errorDescuentoPlan(planSeleccionado, form.descuento) || (vigentes.requiereAviso && !aceptaAvisoCruce)}>
          {submitting ? tx('Registrando...') : aCredito ? tx('Registrar a crédito') : tx('Registrar')}
        </button>
      </div>

      {camara && (
        <CamaraScanner
          titulo={tx('Escanea el QR del alumno')}
          onCodigo={buscarAlumnoPorQrTexto}
          onClose={() => setCamara(false)}
        />
      )}
    </form>
  );
}
