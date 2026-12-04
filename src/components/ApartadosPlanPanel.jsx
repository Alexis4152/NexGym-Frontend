import IconButton from './IconButton.jsx';
import { CheckCircleIcon, EyeIcon, UserPlusIcon, XCircleIcon } from './icons.jsx';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import * as apartadosPlanApi from '../api/apartadosPlan';
import { useAuth } from '../context/AuthContext.jsx';
import { useNotify } from '../context/NotifyContext.jsx';
import Modal from './Modal.jsx';
import Pagination from './Pagination.jsx';
import ConvertirApartadoPlanModal from './ConvertirApartadoPlanModal.jsx';
import { comprobanteSeguro } from '../utils/comprobantes.js';
import { confirmarAccion } from '../utils/confirmaciones.js';
import { LOCALE, tx } from '../i18n';

const ESTADOS_PLAN = ['PENDIENTE', 'CONVERTIDO', 'CANCELADO'];
const ESTADO_PLAN_COLOR = {
  PENDIENTE: 'bg-amber-100 text-amber-700',
  CONVERTIDO: 'bg-emerald-100 text-emerald-700',
  CANCELADO: 'bg-gray-100 text-gray-600',
};
const fmt = (n) => `$${Number(n || 0).toFixed(2)}`;

// Apartados de planes de membresia hechos desde la tienda en linea. Vive en dos lugares:
// la pestana "Planes" de Apartados y la pestana "Apartados en línea" de Membresias -- por
// eso es un componente aparte. Ver la lista lo puede quien tenga Tienda o Membresias;
// convertir/cancelar solo quien tenga Membresias (mismo criterio que el backend).
export default function ApartadosPlanPanel({ estadoInicial = '', recargarToken, onCambio }) {
  const { hasSection, hasPermiso, isSuperAdmin } = useAuth();
  const puedeProcesar = isSuperAdmin || hasSection('MEMBRESIAS');
  const puedeConvertir = isSuperAdmin || (hasSection('MEMBRESIAS') && hasPermiso('MEMBRESIAS_CREAR'));
  const vacios = { estado: estadoInicial, desde: '', hasta: '', q: '' };
  const [filtros, setFiltros] = useState(vacios);
  const [pageData, setPageData] = useState({ content: [], totalPages: 0, totalElements: 0 });
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(20);
  const [modalDetalle, setModalDetalle] = useState(null);
  const [modalCancelar, setModalCancelar] = useState(null);
  const [motivo, setMotivo] = useState('');
  const [modalConvertir, setModalConvertir] = useState(null);
  const { notify, confirmDialog } = useNotify();
  const hayFiltros = filtros.estado !== estadoInicial || filtros.desde || filtros.hasta || filtros.q;

  useEffect(() => {
    const t = setTimeout(cargar, 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filtros, page, size, recargarToken]);

  function cargar() {
    apartadosPlanApi.listApartadosPlan(filtros, page, size).then(({ data }) => setPageData(data.data));
  }

  function actualizarFiltro(campo, valor) {
    setPage(0);
    setFiltros((f) => ({ ...f, [campo]: valor }));
  }

  function despuesDeCambio() {
    cargar();
    onCambio?.();
  }

  async function verDetalle(a) {
    const { data } = await apartadosPlanApi.getApartadoPlan(a.id);
    setModalDetalle(data.data);
  }

  async function handleValidar(a) {
    if (!(await confirmarAccion(confirmDialog,
      tx('¿Ya revisaste en tu banco que llegó la transferencia de {0} de {1}? Se registrará como ingreso.', fmt(a.montoAnticipo), a.clienteNombre),
      { title: tx('Validar depósito'), confirmLabel: tx('Sí, ya llegó') }))) return;
    try {
      await apartadosPlanApi.validarAnticipoApartadoPlan(a.id);
      notify(tx('Depósito validado'), 'success');
      if (modalDetalle) verDetalle(a);
      despuesDeCambio();
    } catch (err) {
      notify(err.response?.data?.message || tx('No se pudo validar el depósito'), 'error');
    }
  }

  async function handleCancelar(e) {
    e.preventDefault();
    if (!(await confirmarAccion(confirmDialog,
      tx('¿Cancelar el apartado del plan {0} de {1}?', modalCancelar.planNombre || '', modalCancelar.clienteNombre || tx('este cliente')),
      { title: tx('Confirmar cancelación'), confirmLabel: tx('Sí, cancelar'), danger: true }))) return;
    try {
      await apartadosPlanApi.cancelarApartadoPlan(modalCancelar.id, { motivo: motivo || null });
      notify(tx('Apartado cancelado'), 'success');
      setModalCancelar(null);
      setMotivo('');
      despuesDeCambio();
    } catch (err) {
      notify(err.response?.data?.message || tx('No se pudo cancelar'), 'error');
    }
  }

  return (
    <>
      <div className="flex flex-wrap gap-3 items-end mb-4">
        <div>
          <label className="text-xs font-medium text-gray-600 block mb-1">{tx('Estado')}</label>
          <select className="input" value={filtros.estado} onChange={(e) => actualizarFiltro('estado', e.target.value)}>
            <option value="">{tx('Todos')}</option>
            {ESTADOS_PLAN.map((e) => <option key={e} value={e}>{tx(e)}</option>)}
          </select>
        </div>
        <div>
          <label className="text-xs font-medium text-gray-600 block mb-1">{tx('Desde')}</label>
          <input type="date" className="input" value={filtros.desde} onChange={(e) => actualizarFiltro('desde', e.target.value)} />
        </div>
        <div>
          <label className="text-xs font-medium text-gray-600 block mb-1">{tx('Hasta')}</label>
          <input type="date" className="input" value={filtros.hasta} onChange={(e) => actualizarFiltro('hasta', e.target.value)} />
        </div>
        <div className="flex-1 min-w-[220px]">
          <label className="text-xs font-medium text-gray-600 block mb-1">{tx('Cliente o plan')}</label>
          <input className="input" placeholder={'🔍 ' + tx('Buscar por nombre, teléfono o plan...')} value={filtros.q} onChange={(e) => actualizarFiltro('q', e.target.value)} />
        </div>
        {hayFiltros && (
          <button type="button" className="btn-secondary text-sm" onClick={() => { setPage(0); setFiltros(vacios); }}>
            {tx('Limpiar filtros')}
          </button>
        )}
      </div>

      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-gray-500 border-b border-gray-100">
              <th className="py-2">{tx('Folio')}</th>
              <th>{tx('Cliente')}</th>
              <th>{tx('Plan')}</th>
              <th>{tx('Anticipo')}</th>
              <th>{tx('Solicitado')}</th>
              <th>{tx('Estado')}</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {pageData.content.map((a) => (
              <tr key={a.id} className="border-b border-gray-50">
                <td className="py-2 font-medium text-gray-800">#{a.id}</td>
                <td className="text-gray-600">
                  {a.clienteNombre}<br /><span className="text-xs text-gray-400">{a.clienteTelefono}</span>
                  {a.alumnoId && (
                    <Link to={`/alumnos/${a.alumnoId}`} className="block text-xs text-brand-600 hover:underline">→ {a.alumnoNombre}</Link>
                  )}
                </td>
                <td className="text-gray-600">{a.planNombre}</td>
                <td className="text-gray-600">
                  {fmt(a.montoAnticipo)} <span className="text-xs text-gray-400">{a.metodoAnticipo === 'TRANSFERENCIA' ? tx('transferencia') : tx('tarjeta')}</span>
                  {a.metodoAnticipo === 'TRANSFERENCIA' && a.estado !== 'CANCELADO' && (
                    <span className={'block w-fit mt-0.5 px-2 py-0.5 rounded-full text-[10px] ' + (a.anticipoValidado ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700')}>
                      {a.anticipoValidado ? tx('Depósito validado') : tx('Depósito por validar')}
                    </span>
                  )}
                  {comprobanteSeguro(a.comprobanteUrl) && (
                    <a href={comprobanteSeguro(a.comprobanteUrl)} target="_blank" rel="noopener noreferrer" className="block text-xs text-brand-600 hover:underline">📎 {tx('Ver comprobante')}</a>
                  )}
                </td>
                <td className="text-gray-500">{new Date(a.solicitadoEn).toLocaleString(LOCALE)}</td>
                <td><span className={'px-2 py-0.5 rounded-full text-xs ' + ESTADO_PLAN_COLOR[a.estado]}>{tx(a.estado)}</span></td>
                <td className="text-right">
                  <div className="inline-flex gap-1.5 justify-end">
                    <IconButton icon={EyeIcon} label={tx('Ver detalle')} variant="primary" onClick={() => verDetalle(a)} />
                    {a.estado === 'PENDIENTE' && puedeConvertir && !a.anticipoValidado && (
                      <IconButton icon={CheckCircleIcon} label={tx('Validar depósito')} variant="warning" onClick={() => handleValidar(a)} />
                    )}
                    {a.estado === 'PENDIENTE' && puedeConvertir && a.anticipoValidado && (
                      <IconButton icon={UserPlusIcon} label={tx('Dar de alta')} variant="success" onClick={() => setModalConvertir(a)} />
                    )}
                    {a.estado === 'PENDIENTE' && puedeProcesar && (
                      <IconButton icon={XCircleIcon} label={tx('Cancelar')} variant="danger" onClick={() => setModalCancelar(a)} />
                    )}
                  </div>
                </td>
              </tr>
            ))}
            {pageData.content.length === 0 && (
              <tr><td colSpan={7} className="py-6 text-center text-gray-400">{tx('Sin apartados de plan')}</td></tr>
            )}
          </tbody>
        </table>
        <Pagination
          page={page} totalPages={pageData.totalPages} onChange={setPage}
          size={size} onSizeChange={(s) => { setPage(0); setSize(s); }} totalElements={pageData.totalElements}
          pageSizes={[10, 20, 50]} countMode="total"
        />
      </div>

      {modalDetalle && (
        <Modal title={tx('Apartado de plan #{0}', modalDetalle.id)} onClose={() => setModalDetalle(null)}>
          <div className="text-sm space-y-1">
            <div className="flex justify-between gap-3"><span>{tx('Cliente')}</span><span className="text-right">{modalDetalle.clienteNombre} · {modalDetalle.clienteTelefono}</span></div>
            <div className="flex justify-between gap-3"><span>{tx('Correo')}</span><span className="text-right break-all">{modalDetalle.clienteEmail}</span></div>
            <div className="flex justify-between"><span>{tx('Plan')}</span><span>{modalDetalle.planNombre}</span></div>
            <div className="flex justify-between"><span>{tx('Precio del plan')}</span><span>{fmt(modalDetalle.precioPlan)}</span></div>
            <div className="flex justify-between"><span>{tx('Anticipo')} ({modalDetalle.metodoAnticipo === 'TRANSFERENCIA' ? tx('transferencia') : tx('tarjeta')})</span><span>{fmt(modalDetalle.montoAnticipo)}</span></div>
            <div className="flex justify-between"><span>{tx('Estado')}</span><span className={'px-2 py-0.5 rounded-full text-xs ' + ESTADO_PLAN_COLOR[modalDetalle.estado]}>{tx(modalDetalle.estado)}</span></div>
            {modalDetalle.metodoAnticipo === 'TRANSFERENCIA' && (
              <>
                <div className="flex justify-between gap-3"><span>{tx('Comprobante del cliente')}</span>
                  {comprobanteSeguro(modalDetalle.comprobanteUrl)
                    ? <a href={comprobanteSeguro(modalDetalle.comprobanteUrl)} target="_blank" rel="noopener noreferrer" className="text-brand-600 hover:underline">📎 {tx('Ver')}</a>
                    : <span className="text-gray-400">{tx('No subió')}</span>}
                </div>
                <div className="flex justify-between gap-3"><span>{tx('Depósito')}</span><span className="text-right">
                  {modalDetalle.anticipoValidado ? tx('Validado por {0} · {1}', modalDetalle.anticipoValidadoPorNombre, new Date(modalDetalle.anticipoValidadoEn).toLocaleString(LOCALE)) : tx('Por validar')}
                </span></div>
                {modalDetalle.comprobanteMostrado && <div className="flex justify-between gap-3"><span>{tx('Comprobante mostrado')}</span><span className="text-right">{tx('Sí, a {0}', modalDetalle.convertidoPorNombre)}</span></div>}
              </>
            )}
            {modalDetalle.notas && <p className="italic text-gray-500">{modalDetalle.notas}</p>}
            {modalDetalle.alumnoId && (
              <div className="flex justify-between"><span>{tx('Alumno')}</span>
                <Link to={`/alumnos/${modalDetalle.alumnoId}`} className="text-brand-600 hover:underline">{modalDetalle.alumnoNombre}</Link>
              </div>
            )}
            {modalDetalle.canceladoEn && (
              <div className="flex justify-between gap-3"><span>{tx('Cancelado por')}</span><span className="text-right">{modalDetalle.canceladoPorNombre} · {new Date(modalDetalle.canceladoEn).toLocaleString(LOCALE)}</span></div>
            )}
            {modalDetalle.motivoCancelacion && <p className="italic text-gray-500">{tx('Motivo')}: {modalDetalle.motivoCancelacion}</p>}
            {modalDetalle.convertidoEn && (
              <div className="flex justify-between gap-3"><span>{tx('Alta por')}</span><span className="text-right">{modalDetalle.convertidoPorNombre} · {new Date(modalDetalle.convertidoEn).toLocaleString(LOCALE)}</span></div>
            )}
          </div>
          {modalDetalle.estado === 'PENDIENTE' && puedeConvertir && !modalDetalle.anticipoValidado && (
            <button type="button" className="btn-primary w-full mt-4" onClick={() => handleValidar(modalDetalle)}>{tx('Validar depósito')}</button>
          )}
          {modalDetalle.estado === 'PENDIENTE' && puedeConvertir && modalDetalle.anticipoValidado && (
            <button type="button" className="btn-primary w-full mt-4" onClick={() => { const a = modalDetalle; setModalDetalle(null); setModalConvertir(a); }}>
              {tx('Dar de alta membresía')}
            </button>
          )}
        </Modal>
      )}

      {modalCancelar && (
        <Modal title={tx('Cancelar apartado de plan #{0}', modalCancelar.id)} onClose={() => setModalCancelar(null)}>
          <form onSubmit={handleCancelar} className="space-y-3">
            <p className="text-sm text-gray-600">
              {modalCancelar.anticipoValidado
                ? tx('El anticipo de {0} quedará anulado en Caja. El reembolso al cliente se maneja fuera del sistema.', fmt(modalCancelar.montoAnticipo))
                : tx('El depósito no se ha validado, así que no hay ningún ingreso que anular. Si el cliente sí transfirió, devuélvele su dinero por fuera del sistema.')}
            </p>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">{tx('Motivo (opcional)')}</label>
              <textarea maxLength={500} className="input" rows={3} value={motivo} onChange={(e) => setMotivo(e.target.value)} />
            </div>
            <button className="btn-danger w-full mt-2">{tx('Cancelar apartado')}</button>
          </form>
        </Modal>
      )}

      {modalConvertir && (
        <ConvertirApartadoPlanModal
          apartado={modalConvertir}
          onClose={() => setModalConvertir(null)}
          onConvertido={() => { setModalConvertir(null); despuesDeCambio(); }}
        />
      )}
    </>
  );
}
