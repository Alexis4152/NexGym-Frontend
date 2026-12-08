import { useEffect, useState } from 'react';
import * as inventarioApi from '../api/inventario';
import Pagination from './Pagination.jsx';

const TIPOS = [
  { value: 'ENTRADA', label: 'Entrada', badge: 'bg-emerald-100 text-emerald-700' },
  { value: 'SALIDA', label: 'Salida', badge: 'bg-red-100 text-red-700' },
  { value: 'AJUSTE', label: 'Ajuste', badge: 'bg-amber-100 text-amber-700' },
  { value: 'COMPRA', label: 'Compra', badge: 'bg-blue-100 text-blue-700' },
];

function badgeTipo(tipo) {
  return TIPOS.find((t) => t.value === tipo) || { label: tipo, badge: 'bg-gray-100 text-gray-600' };
}

function formatFecha(iso) {
  if (!iso) return '-';
  try {
    return new Date(iso).toLocaleString('es-MX', {
      day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export default function MovimientosInventario({ sucursales = [], veTodasLasSucursales = false }) {
  const [pageData, setPageData] = useState({ content: [], totalPages: 0 });
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(20);
  const [q, setQ] = useState('');
  const [tipo, setTipo] = useState('');
  const [desde, setDesde] = useState('');
  const [hasta, setHasta] = useState('');
  const [sucursalFiltro, setSucursalFiltro] = useState('');
  const [cargando, setCargando] = useState(false);

  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, tipo, desde, hasta, sucursalFiltro, page, size]);

  function load() {
    setCargando(true);
    inventarioApi
      .listMovimientos({ q, tipo, desde, hasta, sucursalId: sucursalFiltro, page, size })
      .then(({ data }) => setPageData(data.data))
      .finally(() => setCargando(false));
  }

  const hayFiltros = q || tipo || desde || hasta || sucursalFiltro;

  return (
    <div>
      <div className="flex flex-wrap gap-3 mb-4 items-end">
        <div className="flex-1 min-w-[220px]">
          <label className="block text-xs text-gray-500 mb-1">Buscar producto</label>
          <input className="input" placeholder="Nombre o codigo de barras..." value={q}
            onChange={(e) => { setPage(0); setQ(e.target.value); }} />
        </div>
        <div>
          <label className="block text-xs text-gray-500 mb-1">Tipo</label>
          <select className="input w-40" value={tipo} onChange={(e) => { setPage(0); setTipo(e.target.value); }}>
            <option value="">Todos</option>
            {TIPOS.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
        </div>
        <div>
          <label className="block text-xs text-gray-500 mb-1">Desde</label>
          <input type="date" className="input w-40" value={desde} onChange={(e) => { setPage(0); setDesde(e.target.value); }} />
        </div>
        <div>
          <label className="block text-xs text-gray-500 mb-1">Hasta</label>
          <input type="date" className="input w-40" value={hasta} onChange={(e) => { setPage(0); setHasta(e.target.value); }} />
        </div>
        {veTodasLasSucursales && (
          <div>
            <label className="block text-xs text-gray-500 mb-1">Sucursal</label>
            <select className="input w-48" value={sucursalFiltro} onChange={(e) => { setPage(0); setSucursalFiltro(e.target.value); }}>
              <option value="">Todas las sucursales</option>
              {sucursales.map((s) => <option key={s.id} value={s.id}>{s.nombre}</option>)}
            </select>
          </div>
        )}
        {hayFiltros && (
          <button type="button" className="btn-secondary text-sm"
            onClick={() => { setPage(0); setQ(''); setTipo(''); setDesde(''); setHasta(''); setSucursalFiltro(''); }}>
            Limpiar filtros
          </button>
        )}
      </div>

      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-gray-500 border-b border-gray-100">
              <th className="py-2">Fecha</th>
              <th>Articulo</th>
              {veTodasLasSucursales && <th>Sucursal</th>}
              <th>Movimiento</th>
              <th className="text-center">Cambio</th>
              <th className="text-center">Stock</th>
              <th>Motivo</th>
              <th>Registro</th>
            </tr>
          </thead>
          <tbody>
            {pageData.content.map((m) => {
              const b = badgeTipo(m.tipo);
              return (
                <tr key={m.id} className="border-b border-gray-50">
                  <td className="py-2 text-gray-600 whitespace-nowrap">{formatFecha(m.createdAt)}</td>
                  <td className="font-medium text-gray-800">{m.articuloNombre || '-'}</td>
                  {veTodasLasSucursales && <td className="text-gray-600">{m.sucursalNombre || '-'}</td>}
                  <td>
                    <span className={'px-2 py-0.5 rounded-full text-xs font-medium ' + b.badge}>{b.label}</span>
                  </td>
                  <td className={'text-center font-medium ' + (m.delta > 0 ? 'text-emerald-600' : m.delta < 0 ? 'text-red-600' : 'text-gray-500')}>
                    {m.delta > 0 ? `+${m.delta}` : m.delta}
                  </td>
                  <td className="text-center text-gray-500 whitespace-nowrap">{m.stockAnterior} → <strong className="text-gray-700">{m.stockNuevo}</strong></td>
                  <td className="text-gray-600">{m.razon || '-'}</td>
                  <td className="text-gray-500">{m.usuarioNombre || 'Sistema'}</td>
                </tr>
              );
            })}
            {pageData.content.length === 0 && (
              <tr><td colSpan={veTodasLasSucursales ? 8 : 7} className="py-6 text-center text-gray-400">
                {cargando ? 'Cargando...' : 'Sin movimientos'}
              </td></tr>
            )}
          </tbody>
        </table>
        <Pagination
          page={page} totalPages={pageData.totalPages} onChange={setPage}
          size={size} onSizeChange={(n) => { setPage(0); setSize(n); }} totalElements={pageData.totalElements}
        />
      </div>
    </div>
  );
}
