import { useEffect, useState } from 'react';
import * as membresiasApi from '../api/membresias';
import * as planesApi from '../api/membresiaPlanes';
import * as disciplinasApi from '../api/disciplinas';
import { useNotify } from '../context/NotifyContext.jsx';
import { describirPlan } from '../utils/planes.js';
import AvisoSinCorte, { useCorteAbierto } from './AvisoSinCorte.jsx';
import CamposCobro, { calcularCobro } from './CamposCobro.jsx';
import CampoDescuentoPlan, { errorDescuentoPlan } from './CampoDescuentoPlan.jsx';
import PanelCreditoPos, { errorCredito, interesCompra } from './PanelCreditoPos.jsx';
import MembresiaRegistradaPanel from './MembresiaRegistradaPanel.jsx';
import { tx } from '../i18n';

const CREDITO_VACIO = { qr: '', alumnoId: null, cuenta: null, abono: '', metodoAbono: 'EFECTIVO', recibido: '' };

/**
 * Renovacion de una membresia: el mismo cobro que el alta (corte abierto, recibido, cambio y
 * ticket), pero sin volver a registrar al alumno. Tambien a credito, con las reglas del POS.
 */
export default function RenovarMembresiaForm({ membresia, onSuccess, onCancel }) {
  const { notify, confirmDialog } = useNotify();
  const corte = useCorteAbierto();
  const [planes, setPlanes] = useState([]);
  const [disciplinas, setDisciplinas] = useState([]);
  const [planId, setPlanId] = useState(membresia.planId);
  const [disciplinaIds, setDisciplinaIds] = useState(membresia.disciplinaIds || []);
  const [descuento, setDescuento] = useState('0');
  const [cobroForm, setCobroForm] = useState({ monto: '', metodoPago: 'EFECTIVO' });
  const [enviando, setEnviando] = useState(false);
  const [credito, setCredito] = useState(CREDITO_VACIO);
  const [renovada, setRenovada] = useState(null); // { membresia, cambio }

  useEffect(() => {
    planesApi.listMembresiaPlanesActivos().then(({ data }) => setPlanes(data.data));
    disciplinasApi.listDisciplinasActivas().then(({ data }) => setDisciplinas(data.data));
  }, []);

  const plan = planes.find((p) => String(p.id) === String(planId));
  // Price lock: si el candado sigue vigente y se renueva el MISMO plan, se cobra el precio congelado
  // (igual que en el backend). Aproximamos la vigencia con la fecha de hoy.
  const candadoVigente = plan && membresia.precioCongelado != null && membresia.congeladoHasta
    && String(membresia.planId) === String(planId)
    && new Date(membresia.congeladoHasta) >= new Date(new Date().toISOString().slice(0, 10));
  const precioBase = plan ? (candadoVigente ? Number(membresia.precioCongelado) : Number(plan.precio)) : 0;
  const total = plan ? Math.max(0, precioBase - Number(descuento || 0)) : 0;
  const cobro = calcularCobro(total, cobroForm.monto, cobroForm.metodoPago);
  const aCredito = cobroForm.metodoPago === 'CREDITO';
  const deja = aCredito && credito.abono !== '' ? Number(credito.abono) : 0;
  // Sin corte solo se puede renovar a credito sin recibir dinero (errorCredito pide el corte si deja algo).
  const puedeCobrar = !!corte || aCredito;
  const maxDisciplinas = plan?.maxDisciplinasSeleccionables || 1;

  function toggleDisciplina(id) {
    setDisciplinaIds((ids) => {
      if (ids.includes(id)) return ids.filter((x) => x !== id);
      return ids.length >= maxDisciplinas ? ids : [...ids, id];
    });
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!puedeCobrar) { notify(tx('Debes abrir un corte de caja antes de renovar'), 'error'); return; }
    if (!plan) { notify(tx('Selecciona un plan'), 'error'); return; }
    const error = aCredito ? errorCredito(credito, total, !!corte) : cobro.error;
    if (error) { notify(error, 'error'); return; }
    const ok = await confirmDialog(aCredito
      ? tx('¿Renovar a crédito la membresía de {0} con el plan "{1}" por ${2}?', membresia.alumnoNombre, plan.nombre, total.toFixed(2)) +
        (deja > 0 ? ' ' + tx('Deja ${0}.', deja.toFixed(2)) : '') +
        ' ' + tx('Quedará debiendo ${0}.', (Number(credito.cuenta.saldo) + total + interesCompra(credito.cuenta, total, deja) - deja).toFixed(2))
      :
      tx('¿Renovar la membresía de {0} con el plan "{1}" por ${2}?', membresia.alumnoNombre, plan.nombre, total.toFixed(2)) +
      ' ' + (cobro.aplicado > 0 ? tx('Se cobran ${0} ahora.', cobro.aplicado.toFixed(2)) : tx('No se cobra nada ahora.')) +
      (cobro.cambio > 0 ? ' ' + tx('Cambio a entregar: ${0}.', cobro.cambio.toFixed(2)) : ''),
    );
    if (!ok) return;
    setEnviando(true);
    try {
      const { data } = await membresiasApi.renovarMembresia(membresia.id, {
        planId: plan.id,
        disciplinaIds,
        descuento: Number(descuento || 0),
        // Se manda lo RECIBIDO: en efectivo el backend cobra hasta el total y guarda el cambio.
        montoPagoInicial: aCredito
          ? (deja > 0 && credito.metodoAbono === 'EFECTIVO' ? Number(credito.recibido) : null)
          : cobro.recibido > 0 ? cobro.recibido : null,
        metodoPago: cobroForm.metodoPago,
        // Sin QR solo se llega aqui con la casilla de identificacion marcada (BuscarAlumnoCredito).
        creditoQr: aCredito && credito.qr ? credito.qr : null,
        creditoIdentificacionValidada: aCredito && !credito.qr ? true : null,
        creditoAbono: aCredito ? deja : null,
        creditoMetodoAbono: deja > 0 ? credito.metodoAbono : null,
      });
      setRenovada({
        membresia: data.data,
        cambio: aCredito ? (deja > 0 && credito.metodoAbono === 'EFECTIVO' ? Number(credito.recibido) - deja : 0) : cobro.cambio,
      });
    } catch (err) {
      const datos = err.response?.data?.data;
      const primerError = datos && typeof datos === 'object' && !Array.isArray(datos) ? Object.values(datos)[0] : null;
      notify(primerError || err.response?.data?.message || tx('No se pudo renovar la membresía'), 'error');
    } finally {
      setEnviando(false);
    }
  }

  if (renovada) {
    return (
      <MembresiaRegistradaPanel titulo="Membresía renovada" membresiaId={renovada.membresia.id} cambio={renovada.cambio}
        onListo={() => onSuccess(renovada.membresia)} />
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      {corte === null && !aCredito && <AvisoSinCorte accion={tx('renovar una membresía')} />}
      <div className="bg-gray-50 border border-gray-200 rounded-lg px-3 py-2 text-sm">
        <p className="font-medium text-gray-800">{membresia.alumnoNombre}</p>
        <p className="text-xs text-gray-500">{membresia.planNombre} · {membresia.fechaInicio} — {membresia.fechaFin || tx('sin fecha')}</p>
      </div>
      {membresia.renovada && (
        <p className="text-sm text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
          ⚠️ {tx('Esta membresía ya se renovó. Revisa el historial antes de cobrar otra vez.')}
        </p>
      )}
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">{tx('Plan')}</label>
        <select className="input" value={plan ? planId : ''} onChange={(e) => { setPlanId(e.target.value); setDisciplinaIds([]); setDescuento('0'); }}>
          <option value="" disabled>{tx('Selecciona...')}</option>
          {planes.map((p) => <option key={p.id} value={p.id}>{p.nombre} — ${Number(p.precio).toFixed(2)}</option>)}
        </select>
        {plan && <p className="text-xs text-gray-500 mt-1">{describirPlan(plan)}</p>}
      </div>
      {plan && !plan.accesoCompleto && plan.disciplinaIds?.length > 0 && (
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">{tx('Disciplinas (máx. {0})', maxDisciplinas)}</label>
          <div className="flex flex-wrap gap-2">
            {disciplinas.filter((d) => plan.disciplinaIds.includes(d.id)).map((d) => (
              <button type="button" key={d.id} onClick={() => toggleDisciplina(d.id)}
                className={'px-3 py-1 rounded-full text-xs border ' + (disciplinaIds.includes(d.id) ? 'bg-brand-600 text-white border-brand-600' : 'bg-white text-gray-600 border-gray-300')}>
                {d.icono} {d.nombre}
              </button>
            ))}
          </div>
        </div>
      )}
      <CampoDescuentoPlan plan={plan} value={descuento} onChange={setDescuento} />
      {plan && <p className="text-sm text-gray-600">{tx('Total contratado')}: <strong>${total.toFixed(2)}</strong></p>}
      {candadoVigente && (
        <p className="text-xs text-blue-600">🔒 {tx('Precio congelado hasta')} {membresia.congeladoHasta}
          {plan && Number(plan.precio) !== Number(membresia.precioCongelado)
            ? ' ' + tx('(precio actual del plan: ${0})', Number(plan.precio).toFixed(2)) : ''}</p>
      )}
      <CamposCobro total={total} {...cobroForm} opcional conCredito
        creditoAlumnoAutorizado={membresia.alumnoCreditoAutorizado}
        onChange={(v) => { if (v.metodoPago !== cobroForm.metodoPago) setCredito(CREDITO_VACIO); setCobroForm(v); }}>
        <PanelCreditoPos total={total} valor={credito} onChange={setCredito} corteAbierto={!!corte} deshabilitado={!plan}
          alumnoFijo={{ id: membresia.alumnoId, nombre: membresia.alumnoNombre }} concepto="renovación" />
      </CamposCobro>
      {plan && !plan.permiteAbonos && !aCredito && (
        <p className="text-xs text-gray-400">{tx('Este plan no permite abonos: deja el pago en 0 para cobrar después, o cubre el total.')}</p>
      )}
      <p className="text-xs text-gray-400">
        {tx('Si esta membresía aún no vence, la nueva arranca al día siguiente de su vencimiento (no se pierden días); si ya venció o ya no le quedan clases, arranca hoy.')}
      </p>
      <div className="flex gap-2 mt-2">
        {onCancel && <button type="button" className="btn-secondary flex-1" onClick={onCancel}>{tx('Cancelar')}</button>}
        <button className="btn-primary flex-1" disabled={enviando || !puedeCobrar || !plan || (aCredito ? !credito.cuenta || !!credito.cuenta.bloqueo : !!cobro.error) || !!errorDescuentoPlan(plan, descuento)}>
          {enviando ? tx('Renovando...') : corte === null && !aCredito ? tx('Abre un corte para cobrar') : aCredito ? tx('Renovar a crédito') : tx('Renovar')}
        </button>
      </div>
    </form>
  );
}
