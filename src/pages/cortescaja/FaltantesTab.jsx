import IconButton from '../../components/IconButton.jsx';
import { DollarIcon } from '../../components/icons.jsx';
import { useEffect, useState } from 'react';
import * as faltantesApi from '../../api/faltantes';
import * as cajasApi from '../../api/cajasRegistradoras';
import { useNotify } from '../../context/NotifyContext.jsx';
import Modal from '../../components/Modal.jsx';
import Pagination from '../../components/Pagination.jsx';
import { fmt, fmtFecha, Fila, SubirComprobante, METODO_PAGO_FALTANTE, cortesAbiertosDe } from './comun.jsx';
import { confirmarAccion } from '../../utils/confirmaciones.js';
import { comprobanteSeguro } from '../../utils/comprobantes.js';

const vacio = { content: [], totalPages: 0, totalElements: 0 };

// Pestaña "Faltantes" (Encargado/Dueño), homologada con DemoPV#ShortagesTab: lo que una persona
// debe cubrir porque faltó dinero en una entrega o en un arqueo (se generan al resolver la
// diferencia como faltante confirmado). Se salda con "Pagar faltante" (lo que resta) o "Abonar";
// el dinero puede entrar a una caja abierta o cubrirse por fuera.
export default function FaltantesTab({ onCambio }) {
  const [pagados, setPagados] = useState(false);
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(20);
  const [datos, setDatos] = useState(vacio);
  const [total, setTotal] = useState(0);
  const [pagando, setPagando] = useState(null); // { faltante, completo }
  const [historial, setHistorial] = useState(null);

  function cargar() {
    faltantesApi.listFaltantes(pagados, page, size).then(({ data }) => setDatos(data.data)).catch(() => setDatos(vacio));
    faltantesApi.totalFaltantesPendiente().then(({ data }) => setTotal(Number(data.data ?? 0))).catch(() => {});
  }
  useEffect(() => { cargar(); }, [pagados, page, size]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex gap-2">
          {[[false, 'Pendientes'], [true, 'Pagados']].map(([v, l]) => (
            <button key={l} type="button" onClick={() => { setPagados(v); setPage(0); }}
              className={'px-4 py-1.5 rounded-full text-sm font-medium ' + (pagados === v ? 'bg-brand-600 text-white' : 'bg-white border border-gray-300 text-gray-700')}>
              {l}
            </button>
          ))}
        </div>
        <div className="card !py-2 !px-4">
          <p className="text-xs text-gray-500">Total por cubrir</p>
          <p className="text-xl font-bold text-red-700">{fmt(total)}</p>
        </div>
      </div>

      <div className="card overflow-x-auto">
        <table className="w-full text-sm min-w-[860px]">
          <thead>
            <tr className="text-left text-gray-500 border-b border-gray-100">
              <th className="py-2">Responsable</th>
              <th>Origen</th>
              <th>Motivo</th>
              <th className="text-right">Faltante</th>
              <th className="text-right">Abonado</th>
              <th className="text-right">Resta</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {datos.content.map((f) => (
              <tr key={f.id} className="border-b border-gray-50 align-top">
                <td className="py-2 font-medium text-gray-800">
                  {f.personaNombre}
                  {f.estado === 'PARCIAL' && <span className="ml-2 px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-xs">Con abonos</span>}
                </td>
                <td className="text-gray-600">
                  <span className="block text-xs font-medium text-gray-500">{f.origen === 'CIERRE' ? 'Arqueo al cerrar' : 'Al recibir la caja'}</span>
                  {f.cajaNombre || 'Caja'}{f.corteOrigenId ? ` · corte #${f.corteOrigenId}` : ''}
                  <span className="block text-[11px] text-gray-400">{fmtFecha(f.createdAt)} · registró {f.creadoPorNombre || '—'}</span>
                </td>
                <td className="text-gray-600 max-w-[220px]">{f.motivo || '—'}</td>
                <td className="text-right">{fmt(f.monto)}</td>
                <td className="text-right text-emerald-700">{fmt(f.abonado)}</td>
                <td className="text-right font-semibold text-red-700">{fmt(f.restante)}</td>
                <td className="text-right">
                  <div className="flex flex-wrap justify-end gap-2">
                    {f.estado !== 'PAGADO' && (
                      <>
                        <button type="button" className="btn-primary text-xs !py-1" onClick={() => setPagando({ faltante: f, completo: true })}>Pagar faltante</button>
                        <button type="button" className="btn-secondary text-xs !py-1" onClick={() => setPagando({ faltante: f, completo: false })}>Abonar</button>
                      </>
                    )}
                    {Number(f.abonado) > 0 && (
                      <IconButton icon={DollarIcon} label="Ver pagos" variant="primary" onClick={() => setHistorial(f)} />
                    )}
                  </div>
                </td>
              </tr>
            ))}
            {datos.content.length === 0 && (
              <tr><td colSpan={7} className="py-6 text-center text-gray-400">{pagados ? 'Sin faltantes pagados' : 'No hay faltantes pendientes'}</td></tr>
            )}
          </tbody>
        </table>
        <Pagination page={page} totalPages={datos.totalPages} onChange={setPage} size={size}
          onSizeChange={(n) => { setSize(n); setPage(0); }} totalElements={datos.totalElements} />
      </div>
      <p className="text-xs text-gray-500">
        Los faltantes se generan al resolver una diferencia de entrega (pestaña Cajas) o de arqueo (Historial) como «faltante confirmado».
      </p>

      {pagando && (
        <PagarFaltanteModal faltante={pagando.faltante} completo={pagando.completo} onClose={() => setPagando(null)}
          onPagado={() => { setPagando(null); cargar(); onCambio?.(); }} />
      )}
      {historial && <PagosFaltanteModal faltante={historial} onClose={() => setHistorial(null)} />}
    </div>
  );
}

/** Pagar lo que resta (completo) o abonar una parte. El dinero entra a una caja abierta o se cubre por fuera. */
function PagarFaltanteModal({ faltante, completo, onClose, onPagado }) {
  const { notify, confirmDialog } = useNotify();
  const restante = Number(faltante.restante);
  const [monto, setMonto] = useState(completo ? String(restante) : '');
  const [metodo, setMetodo] = useState('CAJA');
  const [cortes, setCortes] = useState(null);
  const [corteId, setCorteId] = useState('');
  const [referencia, setReferencia] = useState('');
  const [comprobanteUrl, setComprobanteUrl] = useState(null);
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    cajasApi.listCajasRegistradoras().then(({ data }) => {
      const abiertos = cortesAbiertosDe(data.data);
      setCortes(abiertos);
      setCorteId(abiertos[0]?.corteId ?? '');
      if (abiertos.length === 0) setMetodo('TRANSFERENCIA');
    }).catch(() => { setCortes([]); setMetodo('TRANSFERENCIA'); });
  }, []);

  const corte = (cortes || []).find((c) => String(c.corteId) === String(corteId));
  const sinCortes = cortes != null && cortes.length === 0;

  async function enviar(e) {
    e.preventDefault();
    const n = Number(monto);
    if (!monto || n <= 0) { notify('Captura un monto mayor a cero', 'error'); return; }
    if (n > restante) { notify(`No puede ser mayor a lo que resta (${fmt(restante)})`, 'error'); return; }
    if (metodo === 'CAJA' && !corte) { notify('Elige la caja a la que entra el dinero', 'error'); return; }
    const que = n === restante ? `el pago de ${fmt(n)} (salda el faltante)` : `un abono de ${fmt(n)}`;
    const donde = metodo === 'CAJA' ? ` que entra a ${corte.cajaNombre} (corte #${corte.corteId})` : ` por ${METODO_PAGO_FALTANTE[metodo].toLowerCase()}`;
    if (!(await confirmarAccion(confirmDialog, `¿Registrar ${que} de ${faltante.personaNombre}${donde}?`,
      { title: 'Confirmar pago de faltante', confirmLabel: 'Sí, registrar' }))) return;
    setEnviando(true);
    try {
      await faltantesApi.pagarFaltante(faltante.id, {
        monto: n, metodo, corteId: metodo === 'CAJA' ? corte.corteId : null,
        referencia: referencia.trim() || null, comprobanteUrl,
      });
      notify(n === restante ? 'Faltante pagado' : 'Abono registrado', 'success');
      onPagado();
    } catch (err) {
      notify(err.response?.data?.message || 'No se pudo registrar el pago', 'error');
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Modal title={completo ? 'Pagar faltante' : 'Abonar al faltante'} onClose={onClose}>
      <form onSubmit={enviar} className="space-y-3">
        <p className="text-xs text-gray-500">{faltante.personaNombre} · {faltante.cajaNombre || 'Caja'}{faltante.corteOrigenId ? ` · corte #${faltante.corteOrigenId}` : ''}</p>
        <div className="bg-gray-50 border border-gray-200 rounded-lg px-3 py-2 text-sm space-y-1">
          <Fila label="Faltante">{fmt(faltante.monto)}</Fila>
          <Fila label="Ya abonado" tono="text-emerald-700">{fmt(faltante.abonado)}</Fila>
          <Fila label="Resta" fuerte tono="text-red-700">{fmt(restante)}</Fila>
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">{completo ? 'Monto a pagar' : 'Monto del abono'} *</label>
          <input max="9999999999.99" type="number" step="0.01" min="0" className="input" value={monto} readOnly={completo} autoFocus={!completo}
            onChange={(e) => setMonto(e.target.value)} />
          {!completo && Number(monto) > 0 && Number(monto) <= restante && (
            <p className="text-xs text-gray-500 mt-1">Después de este abono restarán {fmt(restante - Number(monto))}.</p>
          )}
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">¿Cómo paga?</label>
          <select className="input" value={metodo} onChange={(e) => setMetodo(e.target.value)}>
            {Object.entries(METODO_PAGO_FALTANTE).map(([k, v]) => (
              <option key={k} value={k} disabled={k === 'CAJA' && sinCortes}>{v}{k === 'CAJA' && sinCortes ? ' (no hay cajas abiertas)' : ''}</option>
            ))}
          </select>
        </div>
        {metodo === 'CAJA' ? (
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Caja a la que entra el dinero</label>
            <select className="input" value={corteId} onChange={(e) => setCorteId(e.target.value)}>
              {(cortes || []).map((c) => <option key={c.corteId} value={c.corteId}>{c.cajaNombre} · corte #{c.corteId} de {c.usuarioNombre}</option>)}
            </select>
            <p className="text-xs text-gray-400 mt-1">Se registra como entrada en ese corte y sube su efectivo esperado.</p>
          </div>
        ) : (
          <>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Referencia (opcional)</label>
              <input className="input" maxLength={100} value={referencia} onChange={(e) => setReferencia(e.target.value)}
                placeholder={metodo === 'NOMINA' ? 'Ej. nómina 2ª quincena de octubre' : 'Folio, clave de rastreo, etc.'} />
            </div>
            <SubirComprobante url={comprobanteUrl} onSubido={setComprobanteUrl} />
          </>
        )}
        <button className="btn-primary w-full" disabled={enviando || cortes == null}>{enviando ? 'Registrando...' : 'Registrar pago'}</button>
      </form>
    </Modal>
  );
}

function PagosFaltanteModal({ faltante, onClose }) {
  const [pagos, setPagos] = useState(null);
  useEffect(() => {
    faltantesApi.listPagosFaltante(faltante.id).then(({ data }) => setPagos(data.data)).catch(() => setPagos([]));
  }, [faltante.id]);
  return (
    <Modal title={`Pagos del faltante · ${faltante.personaNombre}`} onClose={onClose}>
      {pagos == null ? <p className="text-sm text-gray-400">Cargando...</p> : (
        <ul className="divide-y divide-gray-100 text-sm">
          {pagos.map((p) => (
            <li key={p.id} className="py-2 flex justify-between gap-3">
              <span>
                <span className="block font-medium text-gray-800">{METODO_PAGO_FALTANTE[p.metodo]}{p.corteId ? ` · corte #${p.corteId}` : ''}</span>
                <span className="block text-xs text-gray-500">{fmtFecha(p.createdAt)} · registró {p.registradoPorNombre || '—'}{p.referencia ? ` · ref. ${p.referencia}` : ''}</span>
                {comprobanteSeguro(p.comprobanteUrl) && <a className="text-xs text-brand-600 hover:underline" href={comprobanteSeguro(p.comprobanteUrl)} target="_blank" rel="noopener noreferrer">Ver comprobante</a>}
              </span>
              <span className="font-semibold text-emerald-700">{fmt(p.monto)}</span>
            </li>
          ))}
          {pagos.length === 0 && <li className="py-2 text-gray-400">Sin pagos</li>}
        </ul>
      )}
    </Modal>
  );
}
