import IconButton from '../components/IconButton.jsx';
import { CheckCircleIcon, XCircleIcon } from '../components/icons.jsx';
import { useEffect, useState } from 'react';
import * as cajaApi from '../api/caja';
import * as cortesCajaApi from '../api/cortesCaja';
import * as sucursalesApi from '../api/sucursales';
import { useNotify } from '../context/NotifyContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import Modal from '../components/Modal.jsx';
import Pagination from '../components/Pagination.jsx';
import { confirmarAccion } from '../utils/confirmaciones.js';
import { comprobanteSeguro } from '../utils/comprobantes.js';
import { LOCALE, tx } from '../i18n';

const ESTADO_BADGE = {
  PENDIENTE: 'bg-amber-100 text-amber-700',
  APROBADO: 'bg-emerald-100 text-emerald-700',
  RECHAZADO: 'bg-red-100 text-red-700',
};
const ESTADO_LABEL = {
  PENDIENTE: tx('Pendiente de aprobación'),
  APROBADO: tx('Aprobado'),
  RECHAZADO: tx('Rechazado'),
};
const METODO = {
  EFECTIVO: { icono: '💵', label: tx('Efectivo') },
  TRANSFERENCIA: { icono: '🏦', label: tx('Transferencia') },
  TARJETA: { icono: '💳', label: tx('Tarjeta') },
  CREDITO: { icono: '📒', label: tx('Crédito') },
  OTRO: { icono: '•', label: tx('Otro') },
};

const formatoMoneda = new Intl.NumberFormat(LOCALE, { style: 'currency', currency: 'MXN' });
const moneda = (n) => formatoMoneda.format(Number(n) || 0);

/** "2026-12-04" -> { dia: "04 dic", anio: "2026" } en el idioma activo (sin corrimiento de zona horaria). */
function partesFecha(iso) {
  if (!iso) return { dia: '—', anio: '' };
  const [a, m, d] = String(iso).slice(0, 10).split('-').map(Number);
  const fecha = new Date(a, m - 1, d);
  return {
    dia: fecha.toLocaleDateString(LOCALE, { day: '2-digit', month: 'short' }).replace(/[.-]/g, ' ').replace(/\s+/g, ' ').trim(),
    anio: String(a),
  };
}

const emptyForm = { categoriaId: '', monto: '', metodoPago: 'EFECTIVO', descripcion: '' };
const emptyFiltros = { desde: '', hasta: '', usuarioId: '', sucursalId: '' };

export default function Caja() {
  const [pageData, setPageData] = useState({ content: [], totalPages: 0 });
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(20);
  const [filtros, setFiltros] = useState(emptyFiltros);
  const [vendedores, setVendedores] = useState([]);
  const [sucursales, setSucursales] = useState([]);
  const [categoriasEgreso, setCategoriasEgreso] = useState([]);
  const [modalEgreso, setModalEgreso] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [comprobante, setComprobante] = useState(null);
  const [pendientes, setPendientes] = useState({ content: [], totalPages: 0 });
  const [modalRechazar, setModalRechazar] = useState(null); // { id, motivo }
  const { notify, confirmDialog } = useNotify();
  const { isEncargadoOSuperior, isSupervisor, isSuperAdmin } = useAuth();
  const hayFiltros = Object.values(filtros).some(Boolean);
  // Solo el Dueno/SUPER_ADMIN busca libremente por sucursal/vendedor (seccion 37 del
  // encargo, mismo patron que Ventas/Cortes de caja): el resto ya ve una lista fija.
  const puedeFiltrar = isSupervisor || isSuperAdmin;

  useEffect(() => {
    cajaApi.listCategoriasMovimiento('EGRESO').then(({ data }) => setCategoriasEgreso(data.data));
  }, []);

  useEffect(() => {
    if (!puedeFiltrar) return;
    cortesCajaApi.listCajeros().then(({ data }) => setVendedores(data.data));
    sucursalesApi.listSucursalesActivas().then(({ data }) => setSucursales(data.data));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, filtros, size]);

  useEffect(() => {
    if (isEncargadoOSuperior) cargarPendientes();
  }, [isEncargadoOSuperior]);

  function actualizarFiltro(campo, valor) {
    setPage(0);
    setFiltros((f) => ({ ...f, [campo]: valor }));
  }

  function load() {
    cajaApi.listMovimientos(filtros.desde || undefined, filtros.hasta || undefined, page, size, filtros.usuarioId, filtros.sucursalId)
      .then(({ data }) => setPageData(data.data));
  }

  function cargarPendientes() {
    cajaApi.listEgresosPendientes(0, 20).then(({ data }) => setPendientes(data.data));
  }

  function openModalEgreso() {
    setForm(emptyForm);
    setComprobante(null);
    setModalEgreso(true);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!form.categoriaId || !form.monto) {
      notify(tx('Selecciona una categoría e indica el monto'), 'error');
      return;
    }
    if (!(await confirmarAccion(confirmDialog,
      tx('¿Registrar un egreso por ${0}?', Number(form.monto).toFixed(2)) + (comprobante ? '' : '\n' + tx('Sin comprobante quedará pendiente de aprobación.')),
      { title: tx('Confirmar egreso'), confirmLabel: tx('Sí, registrar') }))) return;
    try {
      await cajaApi.registrarEgreso(form, comprobante);
      notify(comprobante ? tx('Egreso registrado') : tx('Egreso registrado, queda pendiente de aprobación (sin comprobante)'), 'success');
      setModalEgreso(false);
      load();
      if (isEncargadoOSuperior) cargarPendientes();
    } catch (err) {
      notify(err.response?.data?.message || tx('No se pudo registrar el egreso'), 'error');
    }
  }

  async function handleAprobar(m) {
    const ok = await confirmDialog(tx('¿Aprobar el egreso "{0}" por ${1}?', m.categoriaNombre, Number(m.monto).toFixed(2)));
    if (!ok) return;
    try {
      await cajaApi.aprobarMovimiento(m.id);
      notify(tx('Egreso aprobado'), 'success');
      cargarPendientes();
      load();
    } catch (err) {
      notify(err.response?.data?.message || tx('No se pudo aprobar'), 'error');
    }
  }

  async function handleRechazarSubmit(e) {
    e.preventDefault();
    if (!modalRechazar.motivo.trim()) {
      notify(tx('El motivo es obligatorio'), 'error');
      return;
    }
    if (!(await confirmarAccion(confirmDialog, tx('¿Rechazar este egreso?'),
      { title: tx('Confirmar rechazo'), confirmLabel: tx('Sí, rechazar'), danger: true }))) return;
    try {
      await cajaApi.rechazarMovimiento(modalRechazar.id, modalRechazar.motivo);
      notify(tx('Egreso rechazado'), 'success');
      setModalRechazar(null);
      cargarPendientes();
      load();
    } catch (err) {
      notify(err.response?.data?.message || tx('No se pudo rechazar'), 'error');
    }
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-xl font-bold text-gray-800">{tx('Caja')}</h1>
          <p className="text-sm text-gray-500">{tx('Ingresos y egresos registrados en el centro')}</p>
        </div>
        <button className="btn-primary" onClick={openModalEgreso}>+ {tx('Egreso')}</button>
      </div>

      {puedeFiltrar && (
        <div className="card mb-4 flex flex-wrap gap-3 items-end">
          <div>
            <label className="text-xs font-medium text-gray-600 block mb-1">{tx('Desde')}</label>
            <input type="date" className="input" value={filtros.desde} onChange={(e) => actualizarFiltro('desde', e.target.value)} />
          </div>
          <div>
            <label className="text-xs font-medium text-gray-600 block mb-1">{tx('Hasta')}</label>
            <input type="date" className="input" value={filtros.hasta} onChange={(e) => actualizarFiltro('hasta', e.target.value)} />
          </div>
          <div>
            <label className="text-xs font-medium text-gray-600 block mb-1">{tx('Sucursal')}</label>
            <select className="input" value={filtros.sucursalId} onChange={(e) => actualizarFiltro('sucursalId', e.target.value)}>
              <option value="">{tx('Todas')}</option>
              {sucursales.map((s) => <option key={s.id} value={s.id}>{s.nombre}</option>)}
            </select>
          </div>
          <div>
            <label className="text-xs font-medium text-gray-600 block mb-1">{tx('Vendedor')}</label>
            <select className="input" value={filtros.usuarioId} onChange={(e) => actualizarFiltro('usuarioId', e.target.value)}>
              <option value="">{tx('Todos')}</option>
              {vendedores.map((u) => <option key={u.id} value={u.id}>{u.nombre}</option>)}
            </select>
          </div>
          {hayFiltros && (
            <button type="button" className="btn-secondary text-sm" onClick={() => { setPage(0); setFiltros(emptyFiltros); }}>
              {tx('Limpiar filtros')}
            </button>
          )}
        </div>
      )}

      {isEncargadoOSuperior && pendientes.content.length > 0 && (
        <div className="card mb-4 border-amber-200 bg-amber-50/50">
          <h3 className="font-semibold text-amber-800 mb-2">⏳ {tx('Egresos pendientes de aprobación')}</h3>
          <div className="divide-y divide-amber-100">
            {pendientes.content.map((m) => (
              <div key={m.id} className="flex items-center justify-between py-2 text-sm">
                <div>
                  <span className="font-medium text-gray-800">{m.categoriaNombre}</span>
                  <span className="text-gray-500"> · ${Number(m.monto).toFixed(2)} · {m.fecha}</span>
                  {m.registradoPorNombre && <span className="text-gray-400"> · {tx('registró')} {m.registradoPorNombre}</span>}
                  {m.sucursalNombre && <span className="text-gray-400"> · {m.sucursalNombre}</span>}
                  {m.descripcion && <div className="text-xs text-gray-400">{m.descripcion}</div>}
                </div>
                <div className="flex items-center gap-2">
                  <IconButton icon={CheckCircleIcon} label={tx('Aprobar')} variant="success" onClick={() => handleAprobar(m)} />
                  <IconButton icon={XCircleIcon} label={tx('Rechazar')} variant="danger" onClick={() => setModalRechazar({ id: m.id, motivo: '' })} />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="card p-0 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr className="text-left text-[11px] font-semibold uppercase tracking-wide text-gray-500">
                <th className="px-5 py-3 w-28">{tx('Fecha')}</th>
                <th className="px-3 py-3">{tx('Concepto')}</th>
                <th className="px-3 py-3 w-40">{tx('Método')}</th>
                {puedeFiltrar && <th className="px-3 py-3 w-48">{tx('Registró')}</th>}
                <th className="px-5 py-3 w-36 text-right">{tx('Monto')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {pageData.content.map((m) => {
                const ingreso = m.tipo === 'INGRESO';
                const rechazado = m.estadoAprobacion === 'RECHAZADO';
                const detalle = m.descripcion || m.alumnoNombre || m.proveedorNombre;
                const comprobante = comprobanteSeguro(m.comprobanteUrl);
                const metodo = METODO[m.metodoPago] || { icono: '•', label: tx(m.metodoPago) };
                const fecha = partesFecha(m.fecha);
                return (
                  <tr key={m.id} className="align-top hover:bg-gray-50 transition-colors">
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <p className="font-medium text-gray-800">{fecha.dia}</p>
                      <p className="text-xs text-gray-400">{fecha.anio}</p>
                    </td>
                    <td className="px-3 py-3.5">
                      <div className="flex items-start gap-3">
                        <span title={tx(m.tipo)} aria-label={tx(m.tipo)}
                          className={'mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-bold ' +
                            (ingreso ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700')}>
                          {ingreso ? '↓' : '↑'}
                        </span>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                            <span className="font-medium text-gray-800">{m.categoriaNombre}</span>
                            {!ingreso && m.estadoAprobacion && (
                              <span className={'badge ' + ESTADO_BADGE[m.estadoAprobacion]}>{ESTADO_LABEL[m.estadoAprobacion]}</span>
                            )}
                          </div>
                          {detalle && <p className="text-xs text-gray-500 mt-0.5 break-words">{detalle}</p>}
                          {rechazado && m.rechazadoMotivo && (
                            <p className="text-xs text-red-600 mt-0.5">{tx('Motivo')}: {m.rechazadoMotivo}</p>
                          )}
                          {comprobante && (
                            <a href={comprobante} target="_blank" rel="noopener noreferrer" className="btn-chip mt-1.5">📎 {tx('Ver comprobante')}</a>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-3.5">
                      <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-gray-200 bg-gray-50 px-2.5 py-1 text-xs font-medium text-gray-700">
                        <span aria-hidden="true">{metodo.icono}</span>{metodo.label}
                      </span>
                    </td>
                    {puedeFiltrar && (
                      <td className="px-3 py-3.5">
                        <p className="text-gray-800">{m.registradoPorNombre || '—'}</p>
                        <p className="text-xs text-gray-400">{m.sucursalNombre || tx('Sin sucursal')}</p>
                      </td>
                    )}
                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                      <span className={'text-base font-semibold tabular-nums ' +
                        (rechazado ? 'text-gray-400 line-through' : ingreso ? 'text-emerald-600' : 'text-red-600')}>
                        {ingreso ? '+' : '−'}{moneda(m.monto)}
                      </span>
                    </td>
                  </tr>
                );
              })}
              {pageData.content.length === 0 && (
                <tr>
                  <td colSpan={puedeFiltrar ? 5 : 4} className="px-5 py-12 text-center">
                    <p className="text-2xl mb-1" aria-hidden="true">🧾</p>
                    <p className="text-gray-500">{hayFiltros ? tx('No hay movimientos con estos filtros') : tx('Sin movimientos registrados')}</p>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="px-5 pb-4">
          <Pagination
            page={page} totalPages={pageData.totalPages} onChange={setPage}
            size={size} onSizeChange={(n) => { setPage(0); setSize(n); }} totalElements={pageData.totalElements}
          />
        </div>
      </div>

      {modalEgreso && (
        <Modal title={tx('Registrar egreso')} onClose={() => setModalEgreso(false)}>
          <form onSubmit={handleSubmit} className="space-y-3">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">{tx('Categoría')}</label>
              <select className="input" value={form.categoriaId} onChange={(e) => setForm({ ...form, categoriaId: e.target.value })}>
                <option value="">{tx('Selecciona...')}</option>
                {categoriasEgreso.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">{tx('Monto')}</label>
              <input min="0" max="99999999.99" type="number" step="0.01" className="input" value={form.monto} onChange={(e) => setForm({ ...form, monto: e.target.value })} />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">{tx('Método de pago')}</label>
              <select className="input" value={form.metodoPago} onChange={(e) => setForm({ ...form, metodoPago: e.target.value })}>
                <option value="EFECTIVO">{tx('Efectivo')}</option>
                <option value="TARJETA">{tx('Tarjeta')}</option>
                <option value="TRANSFERENCIA">{tx('Transferencia')}</option>
                <option value="OTRO">{tx('Otro')}</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">{tx('Descripción')}</label>
              <input maxLength={300} className="input" value={form.descripcion} onChange={(e) => setForm({ ...form, descripcion: e.target.value })} />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">{tx('Comprobante (PDF o imagen, opcional)')}</label>
              <input type="file" accept="application/pdf,image/png,image/jpeg,image/webp" className="input"
                onChange={(e) => setComprobante(e.target.files?.[0] || null)} />
              <p className="text-xs text-gray-400 mt-1">
                {comprobante
                  ? tx('Con comprobante, el egreso queda aprobado de inmediato.')
                  : tx('Sin comprobante, el egreso queda pendiente hasta que el Dueño o el Encargado lo aprueben.')}
              </p>
            </div>
            <button className="btn-primary w-full mt-2">{tx('Registrar')}</button>
          </form>
        </Modal>
      )}

      {modalRechazar && (
        <Modal title={tx('Rechazar egreso')} onClose={() => setModalRechazar(null)}>
          <form onSubmit={handleRechazarSubmit} className="space-y-3">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">{tx('Motivo (obligatorio)')}</label>
              <textarea maxLength={300} className="input" rows={3} value={modalRechazar.motivo} onChange={(e) => setModalRechazar({ ...modalRechazar, motivo: e.target.value })} />
            </div>
            <button className="btn-danger w-full mt-2">{tx('Rechazar egreso')}</button>
          </form>
        </Modal>
      )}
    </div>
  );
}
