import { useEffect, useState } from 'react';
import * as reembolsosApi from '../../api/reembolsos';
import * as cajasApi from '../../api/cajasRegistradoras';
import { useAuth } from '../../context/AuthContext.jsx';
import { useNotify } from '../../context/NotifyContext.jsx';
import Modal from '../../components/Modal.jsx';
import Pagination from '../../components/Pagination.jsx';
import { fmt, fmtFecha, OpcionRadio, SubirComprobante, METODO_PAGO_EXTERNO, cortesAbiertosDe } from './comun.jsx';
import { confirmarAccion } from '../../utils/confirmaciones.js';
import { comprobanteSeguro } from '../../utils/comprobantes.js';

const vacio = { content: [], totalPages: 0, totalElements: 0 };

// Pestaña "Reembolsos" (Encargado/Dueño), homologada con DemoPV#ReimbursementsTab: lo que el
// centro le debe a quien puso efectivo de su bolsa (un aporte). Pagar siempre pregunta de dónde
// sale el dinero: de una caja abierta (queda como salida en ese corte) o por fuera.
export default function ReembolsosTab({ onCambio }) {
  const [estado, setEstado] = useState('PENDIENTE');
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(20);
  const [datos, setDatos] = useState(vacio);
  const [total, setTotal] = useState(0);
  const [pagando, setPagando] = useState(null);

  function cargar() {
    reembolsosApi.listReembolsos(estado, page, size).then(({ data }) => setDatos(data.data)).catch(() => setDatos(vacio));
    reembolsosApi.totalReembolsosPendiente().then(({ data }) => setTotal(Number(data.data ?? 0))).catch(() => {});
  }
  useEffect(() => { cargar(); }, [estado, page, size]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex gap-2">
          {[['PENDIENTE', 'Pendientes'], ['PAGADO', 'Pagados']].map(([v, l]) => (
            <button key={v} type="button" onClick={() => { setEstado(v); setPage(0); }}
              className={'px-4 py-1.5 rounded-full text-sm font-medium ' + (estado === v ? 'bg-brand-600 text-white' : 'bg-white border border-gray-300 text-gray-700')}>
              {l}
            </button>
          ))}
        </div>
        <div className="card !py-2 !px-4">
          <p className="text-xs text-gray-500">Total pendiente</p>
          <p className="text-xl font-bold text-amber-700">{fmt(total)}</p>
        </div>
      </div>

      <div className="card overflow-x-auto">
        <table className="w-full text-sm min-w-[760px]">
          <thead>
            <tr className="text-left text-gray-500 border-b border-gray-100">
              <th className="py-2">Persona</th>
              <th>Motivo</th>
              <th>Corte</th>
              <th>Fecha</th>
              <th className="text-right">Monto</th>
              <th>{estado === 'PENDIENTE' ? '' : 'Pago'}</th>
            </tr>
          </thead>
          <tbody>
            {datos.content.map((r) => (
              <tr key={r.id} className="border-b border-gray-50 align-top">
                <td className="py-2 font-medium text-gray-800">{r.personaNombre}</td>
                <td className="text-gray-600">{r.motivo || '—'}</td>
                <td className="text-gray-600">{r.corteOrigenId ? `#${r.corteOrigenId}` : '—'}</td>
                <td className="text-gray-500">{fmtFecha(r.createdAt)}</td>
                <td className="text-right font-semibold">{fmt(r.monto)}</td>
                <td className="pl-3">
                  {r.estado === 'PENDIENTE' ? (
                    <button type="button" className="btn-secondary text-xs !py-1 whitespace-nowrap" onClick={() => setPagando(r)}>Marcar como pagado</button>
                  ) : (
                    <div className="text-xs text-gray-600 space-y-0.5">
                      <p className="font-medium text-gray-800">
                        {r.origenPago === 'CORTE' ? `De la caja · corte #${r.cortePagoId}` : `${METODO_PAGO_EXTERNO[r.metodoExterno] || 'Por fuera'} · pagó ${r.pagadoExternoPorNombre || '—'}`}
                      </p>
                      <p>{fmtFecha(r.pagadoEn)} · registró {r.pagoRegistradoPorNombre || '—'}</p>
                      {r.referencia && <p>Ref. {r.referencia}</p>}
                      {comprobanteSeguro(r.comprobanteUrl) && <a className="text-brand-600 hover:underline" href={comprobanteSeguro(r.comprobanteUrl)} target="_blank" rel="noopener noreferrer">Ver comprobante</a>}
                    </div>
                  )}
                </td>
              </tr>
            ))}
            {datos.content.length === 0 && (
              <tr><td colSpan={6} className="py-6 text-center text-gray-400">{estado === 'PENDIENTE' ? 'No hay reembolsos pendientes' : 'Sin reembolsos pagados'}</td></tr>
            )}
          </tbody>
        </table>
        <Pagination page={page} totalPages={datos.totalPages} onChange={setPage} size={size}
          onSizeChange={(n) => { setSize(n); setPage(0); }} totalElements={datos.totalElements} />
      </div>
      <p className="text-xs text-gray-500">
        Un reembolso nace cuando alguien registra un aporte en su caja. También se puede pagar desde la caja en "Mi caja" → Salida → Pagar un reembolso.
      </p>

      {pagando && (
        <PagarReembolsoModal reembolso={pagando} onClose={() => setPagando(null)}
          onPagado={() => { setPagando(null); cargar(); onCambio?.(); }} />
      )}
    </div>
  );
}

/** De una caja abierta (deshabilitado si no hay) o por fuera (método, quién pagó, referencia y comprobante). */
function PagarReembolsoModal({ reembolso, onClose, onPagado }) {
  const { user } = useAuth();
  const { notify, confirmDialog } = useNotify();
  const [cortes, setCortes] = useState(null);
  const [personas, setPersonas] = useState([]);
  const [origen, setOrigen] = useState(null);
  const [corteId, setCorteId] = useState('');
  const [metodo, setMetodo] = useState('TRANSFERENCIA');
  const [pagadoPorId, setPagadoPorId] = useState(user?.id ?? '');
  const [referencia, setReferencia] = useState('');
  const [comprobanteUrl, setComprobanteUrl] = useState(null);
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    cajasApi.listCajasRegistradoras().then(({ data }) => {
      const abiertos = cortesAbiertosDe(data.data);
      setCortes(abiertos);
      setCorteId(abiertos[0]?.corteId ?? '');
      setOrigen(abiertos.length > 0 ? 'CORTE' : 'EXTERNO');
    }).catch(() => { setCortes([]); setOrigen('EXTERNO'); });
    cajasApi.listPersonasCaja().then(({ data }) => setPersonas(data.data)).catch(() => {});
  }, []);

  const corte = (cortes || []).find((c) => String(c.corteId) === String(corteId));

  async function enviar(e) {
    e.preventDefault();
    if (origen === 'CORTE' && !corte) { notify('Elige la caja de la que sale el dinero', 'error'); return; }
    const msg = origen === 'CORTE'
      ? `¿Pagar ${fmt(reembolso.monto)} a ${reembolso.personaNombre} con efectivo de ${corte.cajaNombre} (corte #${corte.corteId})?`
      : `¿Registrar que se le pagaron ${fmt(reembolso.monto)} a ${reembolso.personaNombre} por ${METODO_PAGO_EXTERNO[metodo].toLowerCase()}?`;
    if (!(await confirmarAccion(confirmDialog, msg, { title: 'Confirmar pago de reembolso', confirmLabel: 'Sí, pagar' }))) return;
    setEnviando(true);
    try {
      await reembolsosApi.pagarReembolso(reembolso.id, origen === 'CORTE'
        ? { origen, corteId: corte.corteId, comprobanteUrl }
        : { origen, metodo, pagadoPorId: pagadoPorId ? Number(pagadoPorId) : null, referencia: referencia.trim() || null, comprobanteUrl });
      notify('Reembolso pagado', 'success');
      onPagado();
    } catch (err) {
      notify(err.response?.data?.message || 'No se pudo pagar el reembolso', 'error');
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Modal title={`Pagar reembolso · ${reembolso.personaNombre}`} onClose={onClose}>
      <form onSubmit={enviar} className="space-y-3">
        <p className="text-sm text-gray-700">Monto: <strong>{fmt(reembolso.monto)}</strong>{reembolso.motivo ? ` · ${reembolso.motivo}` : ''}</p>
        {origen == null ? <p className="text-sm text-gray-400">Cargando...</p> : (
          <>
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium text-gray-700 mb-1">¿De dónde sale el dinero?</legend>
              <OpcionRadio name="origen-reembolso" checked={origen === 'CORTE'} onChange={() => cortes.length > 0 && setOrigen('CORTE')}
                titulo="De una caja abierta" descripcion={cortes.length > 0 ? 'Se registra como salida en ese corte.' : 'No hay cajas abiertas ahora.'} />
              <OpcionRadio name="origen-reembolso" checked={origen === 'EXTERNO'} onChange={() => setOrigen('EXTERNO')}
                titulo="Por fuera de la caja" descripcion="Transferencia o efectivo externo: solo queda la constancia de quién lo pagó y cuándo." />
            </fieldset>
            {origen === 'CORTE' ? (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Caja</label>
                <select className="input" value={corteId} onChange={(e) => setCorteId(e.target.value)}>
                  {cortes.map((c) => <option key={c.corteId} value={c.corteId}>{c.cajaNombre} · corte #{c.corteId} de {c.usuarioNombre}</option>)}
                </select>
              </div>
            ) : (
              <>
                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Método</label>
                    <select className="input" value={metodo} onChange={(e) => setMetodo(e.target.value)}>
                      {Object.entries(METODO_PAGO_EXTERNO).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">¿Quién pagó?</label>
                    <select className="input" value={pagadoPorId} onChange={(e) => setPagadoPorId(e.target.value)}>
                      {personas.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Referencia (opcional)</label>
                  <input className="input" maxLength={100} value={referencia} onChange={(e) => setReferencia(e.target.value)} />
                </div>
              </>
            )}
            <SubirComprobante url={comprobanteUrl} onSubido={setComprobanteUrl} />
            <button className="btn-primary w-full" disabled={enviando}>{enviando ? 'Pagando...' : 'Registrar pago'}</button>
          </>
        )}
      </form>
    </Modal>
  );
}
