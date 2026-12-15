import { useEffect, useState } from 'react';
import * as inventarioApi from '../api/inventario';
import { useNotify } from '../context/NotifyContext.jsx';
import { confirmarAccion } from '../utils/confirmaciones.js';

/**
 * Faltantes por ingresar: líneas de compras recibidas (informativas) pendientes de sumar al stock.
 * El encargado confirma la cantidad realmente recibida por sucursal; sólo ahí se afecta el inventario.
 */
export default function FaltantesPorIngresar({ sucursales = [], veTodasLasSucursales = false, puedeIngresar = false, onIngresado }) {
  const [faltantes, setFaltantes] = useState([]);
  const [cargando, setCargando] = useState(false);
  const [sucursalFiltro, setSucursalFiltro] = useState('');
  const [cantidades, setCantidades] = useState({}); // itemId -> cantidad a ingresar
  const [guardando, setGuardando] = useState(null); // itemId en curso
  const { notify, confirmDialog } = useNotify();

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sucursalFiltro]);

  function load() {
    setCargando(true);
    inventarioApi
      .listFaltantesPorIngresar(sucursalFiltro)
      .then(({ data }) => {
        setFaltantes(data.data);
        // Prellenar cada input con el pendiente.
        const init = {};
        data.data.forEach((f) => { init[f.itemId] = f.pendiente; });
        setCantidades(init);
      })
      .finally(() => setCargando(false));
  }

  async function ingresar(f) {
    const cantidad = Number(cantidades[f.itemId]);
    if (!cantidad || cantidad <= 0) { notify('Indica la cantidad recibida', 'error'); return; }
    const aviso = cantidad > f.pendiente
      ? `Vas a ingresar ${cantidad}, más que lo pendiente (${f.pendiente}). `
      : '';
    if (!(await confirmarAccion(confirmDialog,
      `${aviso}¿Ingresar ${cantidad} de "${f.descripcion}" a ${f.sucursalNombre || 'la sucursal'}? Se sumará al stock.`,
      { title: 'Ingresar al inventario', confirmLabel: 'Sí, ingresar' }))) return;
    setGuardando(f.itemId);
    try {
      await inventarioApi.ingresarFaltante(f.itemId, cantidad);
      notify('Ingreso registrado: stock actualizado', 'success');
      load();
      onIngresado?.();
    } catch (err) {
      notify(err.response?.data?.message || 'No se pudo ingresar al inventario', 'error');
    } finally {
      setGuardando(null);
    }
  }

  return (
    <div>
      <div className="flex flex-wrap gap-3 mb-4 items-end justify-between">
        <p className="text-sm text-gray-500 max-w-xl">
          Cantidades de compras recibidas que aún no entran al stock. Confirma lo realmente recibido
          por sucursal; puedes ingresar en varias tandas si llega incompleto.
        </p>
        {veTodasLasSucursales && (
          <div>
            <label className="block text-xs text-gray-500 mb-1">Sucursal</label>
            <select className="input w-48" value={sucursalFiltro} onChange={(e) => setSucursalFiltro(e.target.value)}>
              <option value="">Todas las sucursales</option>
              {sucursales.map((s) => <option key={s.id} value={s.id}>{s.nombre}</option>)}
            </select>
          </div>
        )}
      </div>

      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-gray-500 border-b border-gray-100">
              <th className="py-2">Artículo</th>
              <th>Proveedor</th>
              {veTodasLasSucursales && <th>Sucursal</th>}
              <th className="text-center">Comprado</th>
              <th className="text-center">Ingresado</th>
              <th className="text-center">Pendiente</th>
              <th className="text-center">Cantidad recibida</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {faltantes.map((f) => (
              <tr key={f.itemId} className="border-b border-gray-50">
                <td className="py-2 font-medium text-gray-800">
                  {f.descripcion}
                  {!f.articuloId && <span className="text-xs text-brand-600"> (nuevo)</span>}
                  <span className="block text-xs text-gray-400">Compra #{f.compraId}</span>
                </td>
                <td className="text-gray-600">{f.proveedorNombre}</td>
                {veTodasLasSucursales && <td className="text-gray-600">{f.sucursalNombre || '-'}</td>}
                <td className="text-center text-gray-600">{f.cantidad}</td>
                <td className="text-center text-gray-600">{f.cantidadIngresada}</td>
                <td className="text-center font-semibold text-amber-600">{f.pendiente}</td>
                <td className="text-center">
                  <input
                    type="number" min="1" max="2147483647"
                    className="input w-24 text-center"
                    value={cantidades[f.itemId] ?? ''}
                    disabled={!puedeIngresar}
                    onChange={(e) => setCantidades((prev) => ({ ...prev, [f.itemId]: e.target.value }))}
                  />
                </td>
                <td className="text-right">
                  {puedeIngresar && (
                    <button
                      type="button"
                      className="btn-primary text-sm"
                      disabled={guardando === f.itemId}
                      onClick={() => ingresar(f)}
                    >
                      {guardando === f.itemId ? 'Ingresando...' : 'Ingresar'}
                    </button>
                  )}
                </td>
              </tr>
            ))}
            {faltantes.length === 0 && (
              <tr>
                <td colSpan={veTodasLasSucursales ? 8 : 7} className="py-6 text-center text-gray-400">
                  {cargando ? 'Cargando...' : 'No hay faltantes por ingresar'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
