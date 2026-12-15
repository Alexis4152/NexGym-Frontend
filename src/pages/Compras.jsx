import IconButton from '../components/IconButton.jsx';
import { CheckCircleIcon } from '../components/icons.jsx';
import { useEffect, useState } from 'react';
import * as proveedoresApi from '../api/proveedores';
import * as comprasApi from '../api/compras';
import * as inventarioApi from '../api/inventario';
import * as sucursalesApi from '../api/sucursales';
import { useNotify } from '../context/NotifyContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import Modal from '../components/Modal.jsx';
import Pagination from '../components/Pagination.jsx';
import BuscadorSelect from '../components/BuscadorSelect.jsx';
import { confirmarAccion } from '../utils/confirmaciones.js';

const emptyItem = { sucursalId: '', articuloId: '', descripcion: '', cantidad: 1, costoUnitario: '' };
const emptyForm = { proveedorId: '', fechaPlaneada: '', notas: '', metodoPago: 'EFECTIVO', efectivoDeCaja: 'CAJA', cajaId: '' };

const METODOS = [
  { value: 'EFECTIVO', label: 'Efectivo' },
  { value: 'TRANSFERENCIA', label: 'Transferencia' },
  { value: 'TARJETA', label: 'Tarjeta' },
];
const metodoLabel = (m) => METODOS.find((x) => x.value === m)?.label || m || '-';
const ESTADOS = {
  PENDIENTE: { label: 'Por recibir', clase: 'bg-amber-100 text-amber-700' },
  PLANEADA: { label: 'Planeada', clase: 'bg-slate-100 text-slate-700' },
  RECIBIDA: { label: 'Ingresada', clase: 'bg-emerald-100 text-emerald-700' },
  REALIZADA: { label: 'Recibida · por ingresar', clase: 'bg-sky-100 text-sky-700' },
  CANCELADA: { label: 'Cancelada', clase: 'bg-red-100 text-red-700' },
};
const recibida = (estado) => estado === 'RECIBIDA' || estado === 'REALIZADA';

export default function Compras() {
  const [proveedores, setProveedores] = useState([]);
  const [sucursales, setSucursales] = useState([]);
  const [articulos, setArticulos] = useState([]);
  const [cajas, setCajas] = useState([]);
  const [comprasPage, setComprasPage] = useState({ content: [], totalPages: 0, totalElements: 0 });
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(20);
  const compras = comprasPage.content;
  const [modalCompra, setModalCompra] = useState(false);
  const [modalDetalle, setModalDetalle] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [items, setItems] = useState([{ ...emptyItem }]);
  const { notify, confirmDialog } = useNotify();
  const { user, isAdmin } = useAuth();

  // Sucursales que el actor puede operar. El dueño/supervisor (isAdmin) opera todas; un
  // encargado solo la(s) suya(s). Solo el dueño o un admin con 2+ sucursales eligen sucursal/caja;
  // un encargado de una sola sucursal la tiene fija y no puede registrar para otra.
  const idsPropias = [user?.sucursalId, ...(user?.sucursalesAdicionalesIds || [])]
    .filter((x) => x != null)
    .map(String);
  const puedeElegirSucursal = isAdmin || idsPropias.length >= 2;
  const sucursalesDisponibles = isAdmin ? sucursales : sucursales.filter((s) => idsPropias.includes(String(s.id)));
  const sucursalFija = !puedeElegirSucursal && sucursalesDisponibles.length === 1
    ? String(sucursalesDisponibles[0].id) : '';
  const nuevoItem = () => ({ ...emptyItem, sucursalId: sucursalFija });

  useEffect(() => {
    proveedoresApi.listProveedores(0, 100).then(({ data }) => setProveedores(data.data.content));
    inventarioApi.listArticulos('', 0, 500).then(({ data }) => setArticulos(data.data.content));
    sucursalesApi.listSucursalesActivas().then(({ data }) => setSucursales(data.data));
  }, []);

  useEffect(() => {
    loadCompras();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, size]);

  function loadCompras() {
    comprasApi.listCompras(page, size).then(({ data }) => setComprasPage(data.data));
  }

  function abrirNueva() {
    setForm(emptyForm);
    setItems([nuevoItem()]);
    comprasApi.cajasConCorte().then(({ data }) => {
      setCajas(data.data);
      // Si solo hay una caja con corte abierto en su alcance, se preselecciona.
      if (data.data.length === 1) setForm((f) => ({ ...f, cajaId: String(data.data[0].cajaId) }));
    }).catch(() => setCajas([]));
    setModalCompra(true);
  }

  function updateItem(i, patch) {
    setItems((prev) => prev.map((it, idx) => (idx === i ? { ...it, ...patch } : it)));
  }
  const addItem = () => setItems((prev) => [...prev, nuevoItem()]);
  const removeItem = (i) => setItems((prev) => prev.filter((_, idx) => idx !== i));

  const total = items.reduce((s, it) => s + Number(it.cantidad || 0) * Number(it.costoUnitario || 0), 0);
  const efectivoDeCaja = form.metodoPago === 'EFECTIVO' && form.efectivoDeCaja === 'CAJA';

  async function handleCrear(e) {
    e.preventDefault();
    if (!form.proveedorId) { notify('Elige el proveedor', 'error'); return; }
    if (items.some((it) => !it.sucursalId)) { notify('Elige la sucursal de cada línea', 'error'); return; }
    if (items.some((it) => !it.descripcion || !it.costoUnitario)) { notify('Completa descripción y costo de cada artículo', 'error'); return; }
    if (efectivoDeCaja && !form.cajaId) { notify('Elige la caja de la que sale el efectivo', 'error'); return; }
    const proveedor = proveedores.find((p) => String(p.id) === String(form.proveedorId))?.nombre || '';
    const origen = form.metodoPago !== 'EFECTIVO' ? metodoLabel(form.metodoPago)
      : efectivoDeCaja ? `efectivo de ${cajas.find((c) => String(c.cajaId) === String(form.cajaId))?.cajaNombre || 'caja'}`
      : 'efectivo propio';
    if (!(await confirmarAccion(confirmDialog,
      `¿Registrar la compra a ${proveedor} por $${total.toFixed(2)} (${items.length} línea(s)), pagada con ${origen}?`,
      { title: 'Confirmar compra', confirmLabel: 'Sí, registrar' }))) return;
    try {
      await comprasApi.createCompra({
        proveedorId: form.proveedorId,
        fechaPlaneada: form.fechaPlaneada || null,
        notas: form.notas,
        metodoPago: form.metodoPago,
        efectivoDeCaja: form.metodoPago === 'EFECTIVO' ? efectivoDeCaja : null,
        cajaId: efectivoDeCaja ? Number(form.cajaId) : null,
        items: items.map((it) => ({
          articuloId: it.articuloId || null,
          sucursalId: Number(it.sucursalId),
          descripcion: it.descripcion,
          cantidad: Number(it.cantidad),
          costoUnitario: Number(it.costoUnitario),
        })),
      });
      notify('Compra registrada. El stock entra cuando el inventario la ingrese.', 'success');
      setModalCompra(false);
      loadCompras();
    } catch (err) {
      notify(err.response?.data?.message || 'No se pudo registrar la compra', 'error');
    }
  }

  async function handleRecibir(c) {
    if (!(await confirmarAccion(confirmDialog,
      '¿Marcar la compra como recibida? No suma stock: el encargado del inventario la ingresará por sucursal desde "Faltantes por ingresar".',
      { title: 'Recibir compra', confirmLabel: 'Sí, recibir' }))) return;
    try {
      await comprasApi.recibirCompra(c.id);
      notify('Compra marcada como recibida. Queda pendiente de ingresar al inventario.', 'success');
      loadCompras();
    } catch (err) {
      notify(err.response?.data?.message || 'No se pudo recibir la compra', 'error');
    }
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-xl font-bold text-gray-800">Compras</h1>
        <button className="btn-primary" onClick={abrirNueva}>+ Compra</button>
      </div>

      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-gray-500 border-b border-gray-100">
              <th className="py-2">Proveedor</th>
              <th>Estado</th>
              <th>Pago</th>
              <th>Fecha planeada</th>
              <th className="text-right">Total</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {compras.map((c) => (
              <tr key={c.id} className="border-b border-gray-50">
                <td className="py-2 text-gray-800">{c.proveedorNombre}</td>
                <td>
                  <span className={'inline-block px-2 py-0.5 rounded-full text-[11px] font-semibold ' + (ESTADOS[c.estado]?.clase || 'bg-slate-100 text-slate-700')}>
                    {ESTADOS[c.estado]?.label || c.estado}
                  </span>
                </td>
                <td className="text-gray-600">
                  {metodoLabel(c.metodoPago)}
                  {c.metodoPago === 'EFECTIVO' && (c.efectivoDeCaja ? ` · ${c.cajaNombre || 'caja'}` : ' · propio')}
                </td>
                <td className="text-gray-500">{c.fechaPlaneada || '-'}</td>
                <td className="text-right font-medium">${Number(c.total).toFixed(2)}</td>
                <td className="text-right">
                  <div className="inline-flex gap-1.5 justify-end">
                    <button className="btn-chip" onClick={() => setModalDetalle(c)}>Ver detalle</button>
                    {!recibida(c.estado) && c.estado !== 'CANCELADA' && (
                      <IconButton icon={CheckCircleIcon} label="Recibir" variant="success" onClick={() => handleRecibir(c)} />
                    )}
                  </div>
                </td>
              </tr>
            ))}
            {compras.length === 0 && <tr><td colSpan={6} className="py-6 text-center text-gray-400">Sin compras registradas</td></tr>}
          </tbody>
        </table>
        <Pagination
          page={page} totalPages={comprasPage.totalPages} onChange={setPage}
          size={size} onSizeChange={(n) => { setPage(0); setSize(n); }} totalElements={comprasPage.totalElements}
        />
      </div>

      {modalCompra && (
        <Modal title="Nueva compra" onClose={() => setModalCompra(false)} wide>
          <form onSubmit={handleCrear} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Proveedor</label>
                <BuscadorSelect
                  items={proveedores}
                  value={form.proveedorId}
                  onSelect={(id) => setForm({ ...form, proveedorId: id })}
                  placeholder="Busca el proveedor..."
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Fecha planeada (opcional)</label>
                <input type="date" className="input" value={form.fechaPlaneada} onChange={(e) => setForm({ ...form, fechaPlaneada: e.target.value })} />
              </div>
            </div>

            {/* Pago / origen del dinero */}
            <div className="rounded-lg border border-gray-200 p-3 space-y-2">
              <p className="text-sm font-medium text-gray-800">¿Cómo se pagó esta compra?</p>
              <div className="grid grid-cols-3 gap-2">
                {METODOS.map((m) => (
                  <button type="button" key={m.value}
                    onClick={() => setForm({ ...form, metodoPago: m.value })}
                    className={'rounded-lg border px-3 py-2 text-sm ' + (form.metodoPago === m.value ? 'border-brand-500 ring-1 ring-brand-500 bg-brand-50 text-brand-700' : 'border-gray-200 text-gray-600')}>
                    {m.label}
                  </button>
                ))}
              </div>
              {form.metodoPago === 'EFECTIVO' && (
                <div className="space-y-2 pt-1">
                  <div className="flex gap-4 text-sm">
                    <label className="flex items-center gap-2">
                      <input type="radio" name="origen" checked={form.efectivoDeCaja === 'CAJA'} onChange={() => setForm({ ...form, efectivoDeCaja: 'CAJA' })} />
                      Dinero de una caja
                    </label>
                    <label className="flex items-center gap-2">
                      <input type="radio" name="origen" checked={form.efectivoDeCaja === 'PROPIO'} onChange={() => setForm({ ...form, efectivoDeCaja: 'PROPIO', cajaId: '' })} />
                      Dinero propio (externo)
                    </label>
                  </div>
                  {efectivoDeCaja && (
                    cajas.length > 0 ? (
                      <select className="input" value={form.cajaId} onChange={(e) => setForm({ ...form, cajaId: e.target.value })}>
                        <option value="">Elige la caja...</option>
                        {cajas.map((c) => <option key={c.cajaId} value={c.cajaId}>{c.cajaNombre}{c.sucursalNombre ? ` · ${c.sucursalNombre}` : ''}</option>)}
                      </select>
                    ) : (
                      <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded px-2 py-1.5">
                        No hay cajas con corte abierto. Abre un corte o paga con dinero propio/transferencia.
                      </p>
                    )
                  )}
                  <p className="text-xs text-gray-400">
                    {efectivoDeCaja
                      ? 'Se registrará como gasto en el corte de esa caja (deberá cuadrar con el efectivo disponible).'
                      : 'No afecta ninguna caja, pero sí se cuenta como gasto del negocio en los reportes.'}
                  </p>
                </div>
              )}
              {form.metodoPago !== 'EFECTIVO' && (
                <p className="text-xs text-gray-400">No afecta ninguna caja; se registra como gasto del negocio en los reportes.</p>
              )}
            </div>

            {/* Líneas de la compra */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-sm font-medium text-gray-700">Artículos (define a qué sucursal va cada cantidad)</label>
                <button type="button" className="btn-chip" onClick={addItem}>+ Agregar línea</button>
              </div>
              <div className="grid grid-cols-12 gap-2 mb-1 px-0.5 text-[11px] font-medium text-gray-500">
                <span className="col-span-3">Sucursal</span>
                <span className="col-span-3">Artículo</span>
                <span className="col-span-2">Descripción</span>
                <span className="col-span-2">Cantidad</span>
                <span className="col-span-2">Costo unit.</span>
              </div>
              <div className="space-y-2">
                {items.map((it, i) => {
                  const articulosSuc = articulos.filter((a) => String(a.sucursalId) === String(it.sucursalId));
                  return (
                    <div key={i} className="grid grid-cols-12 gap-2 items-center">
                      <select className="input col-span-3" value={it.sucursalId}
                        disabled={!puedeElegirSucursal}
                        onChange={(e) => updateItem(i, { sucursalId: e.target.value, articuloId: '' })}>
                        <option value="">Sucursal...</option>
                        {sucursalesDisponibles.map((s) => <option key={s.id} value={s.id}>{s.nombre}</option>)}
                      </select>
                      <BuscadorSelect
                        className="col-span-3"
                        items={articulosSuc}
                        value={it.articuloId}
                        disabled={!it.sucursalId}
                        placeholder={it.sucursalId ? 'Busca o crea artículo...' : 'Elige sucursal primero'}
                        displayLabel={it.articuloId ? undefined : it.descripcion}
                        onSelect={(id, art) => updateItem(i, { articuloId: id, descripcion: art ? art.nombre : it.descripcion })}
                        onCrearNuevo={(texto) => updateItem(i, { articuloId: '', descripcion: texto })}
                        textoCrear="Nuevo artículo"
                      />
                      <input maxLength={200} className="input col-span-2" placeholder="Descripción" value={it.descripcion} onChange={(e) => updateItem(i, { descripcion: e.target.value })} />
                      <input max="2147483647" className="input col-span-2" type="number" min="1" placeholder="Cant." value={it.cantidad} onChange={(e) => updateItem(i, { cantidad: e.target.value })} />
                      <input min="0" max="99999999.99" className="input col-span-2" type="number" step="0.01" placeholder="Costo" value={it.costoUnitario} onChange={(e) => updateItem(i, { costoUnitario: e.target.value })} />
                      {items.length > 1 && (
                        <button type="button" className="btn-chip-peligro col-span-12 justify-self-start" onClick={() => removeItem(i)}>Quitar línea</button>
                      )}
                    </div>
                  );
                })}
              </div>
              <p className="text-right text-sm text-gray-700 mt-2">Total: <strong>${total.toFixed(2)}</strong></p>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Notas (opcional)</label>
              <textarea maxLength={500} rows={2} className="input" value={form.notas} onChange={(e) => setForm({ ...form, notas: e.target.value })} />
            </div>

            <button className="btn-primary w-full mt-1">Registrar compra</button>
          </form>
        </Modal>
      )}

      {modalDetalle && (
        <Modal title={`Compra #${modalDetalle.id}`} onClose={() => setModalDetalle(null)} wide>
          <div className="space-y-3 text-sm">
            <div className="grid grid-cols-2 gap-3">
              <div><p className="text-xs text-gray-500">Proveedor</p><p className="font-medium text-gray-800">{modalDetalle.proveedorNombre}</p></div>
              <div><p className="text-xs text-gray-500">Estado</p>
                <p><span className={'inline-block px-2 py-0.5 rounded-full text-[11px] font-semibold ' + (ESTADOS[modalDetalle.estado]?.clase || 'bg-slate-100 text-slate-700')}>{ESTADOS[modalDetalle.estado]?.label || modalDetalle.estado}</span></p>
              </div>
              <div><p className="text-xs text-gray-500">Pago</p>
                <p className="font-medium text-gray-800">{metodoLabel(modalDetalle.metodoPago)}{modalDetalle.metodoPago === 'EFECTIVO' && (modalDetalle.efectivoDeCaja ? ` · ${modalDetalle.cajaNombre || 'caja'}` : ' · propio')}</p>
              </div>
              <div><p className="text-xs text-gray-500">Fecha</p><p className="font-medium text-gray-800">{modalDetalle.fechaRealizada || modalDetalle.fechaPlaneada || '-'}</p></div>
            </div>
            {!recibida(modalDetalle.estado) && modalDetalle.estado !== 'CANCELADA' && (
              <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded px-3 py-2">
                Compras es informativo: el stock se aplica cuando Inventario ingresa las cantidades
                recibidas. Usa "Recibir" para enviarla a "Faltantes por ingresar".
              </p>
            )}
            {modalDetalle.estado === 'REALIZADA' && (
              <p className="text-xs text-sky-700 bg-sky-50 border border-sky-200 rounded px-3 py-2">
                Pendiente de ingresar al inventario (Inventario → Faltantes por ingresar).
              </p>
            )}
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-gray-500 border-b border-gray-100">
                    <th className="py-1">Artículo</th><th>Sucursal</th><th className="text-center">Cant.</th><th className="text-center">Ingresado</th><th className="text-right">Costo</th><th className="text-right">Subtotal</th>
                  </tr>
                </thead>
                <tbody>
                  {modalDetalle.items.map((it) => (
                    <tr key={it.id} className="border-b border-gray-50">
                      <td className="py-1 text-gray-800">{it.descripcion}{!it.articuloId && <span className="text-xs text-brand-600"> (nuevo)</span>}</td>
                      <td className="text-gray-600">{it.sucursalNombre || '-'}</td>
                      <td className="text-center">{it.cantidad}</td>
                      <td className={'text-center ' + ((it.cantidadIngresada || 0) >= it.cantidad ? 'text-emerald-600' : 'text-amber-600')}>{it.cantidadIngresada || 0}</td>
                      <td className="text-right">${Number(it.costoUnitario).toFixed(2)}</td>
                      <td className="text-right">${(it.cantidad * Number(it.costoUnitario)).toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-right text-base font-semibold text-gray-900">Total: ${Number(modalDetalle.total).toFixed(2)}</p>
            {modalDetalle.notas && <p className="text-xs text-gray-500">Notas: {modalDetalle.notas}</p>}
            <div className="flex justify-end gap-2 pt-1">
              {!recibida(modalDetalle.estado) && modalDetalle.estado !== 'CANCELADA' && (
                <button className="btn-primary" onClick={() => { const c = modalDetalle; setModalDetalle(null); handleRecibir(c); }}>Recibir</button>
              )}
              <button className="btn-secondary" onClick={() => setModalDetalle(null)}>Cerrar</button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
