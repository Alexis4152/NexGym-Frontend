import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  BarChart, Bar, LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend,
} from 'recharts';
import * as reportesApi from '../api/reportes';
import * as sucursalesApi from '../api/sucursales';
import { useNotify } from '../context/NotifyContext.jsx';
import { fechaLocalISO } from '../utils/fechas.js';
import { LOCALE, tx } from '../i18n';

// Reportes (catalogo estilo nexora-corporacion -> ReportsPage): a la izquierda el
// catalogo agrupado, a la derecha el reporte elegido con su BASE (que cuenta y que no), totales,
// grafica y la tabla completa; Excel/CSV/PDF exportan exactamente lo mismo que se ve. Sustituye a
// los 6 tableros anteriores (Resumen, Finanzas, Tienda, Membresias, Alumnos, Operacion).

const fmtDinero = (n) => `$${Number(n ?? 0).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

// Enums que llegan crudos (ACTIVA, EFECTIVO, MIERCOLES...) a su texto en español; luego tx() los
// pasa al idioma elegido. Mismo criterio que ReporteExportService#enumLegible en el backend.
const ENUMS = {
  MIERCOLES: 'Miércoles', SABADO: 'Sábado', RENOVACION: 'Renovación', TARDIA: 'Tardía', SI: 'Sí',
  CREDITO: 'Crédito', SIN_METODO: 'Sin método', NINGUNA: 'Sin diferencia', OK: 'Cuadró', DIFERENCIA: 'Con diferencia',
  INTERES: 'Interés',
};
function etiquetaEnum(v) {
  if (v == null || v === '') return '';
  const s = String(v);
  if (ENUMS[s]) return ENUMS[s];
  if (s !== s.toUpperCase()) return s;
  const t = s.replace(/_/g, ' ').toLowerCase();
  return t.charAt(0).toUpperCase() + t.slice(1);
}

function fechaDe(v) {
  // 'YYYY-MM-DD' como fecha LOCAL (new Date('2026-12-03') la tomaria en UTC y mostraria un dia antes).
  const [y, m, d] = String(v).slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d);
}

function formatear(v, formato) {
  if (v == null || v === '') return '—';
  switch (formato) {
    case 'date': return fechaDe(v).toLocaleDateString(LOCALE);
    case 'datetime': return new Date(v).toLocaleString(LOCALE, { dateStyle: 'short', timeStyle: 'short' });
    case 'money': return fmtDinero(v);
    case 'count': return Number(v).toLocaleString(LOCALE);
    case 'number': return Number(v).toLocaleString(LOCALE, { maximumFractionDigits: 1 });
    case 'percent': return `${Number(v).toLocaleString(LOCALE, { maximumFractionDigits: 1 })}%`;
    case 'enum': return tx(etiquetaEnum(v));
    default: return String(v);
  }
}

const formatoCelda = (col, fila) => (col.formato === 'auto' ? fila._formato || 'number' : col.formato);
const esNumerica = (f) => ['money', 'count', 'number', 'percent', 'auto'].includes(f);

function rango(preset) {
  const hoy = new Date();
  const d = (y, m, day) => new Date(y, m, day);
  const Y = hoy.getFullYear();
  const M = hoy.getMonth();
  switch (preset) {
    case 'mesAnterior': return [d(Y, M - 1, 1), d(Y, M, 0)];
    case '3meses': return [d(Y, M - 2, 1), hoy];
    case '12meses': return [d(Y, M - 11, 1), hoy];
    case 'anio': return [d(Y, 0, 1), hoy];
    case 'proximos30': return [hoy, d(Y, M, hoy.getDate() + 30)];
    case 'mes':
    default: return [d(Y, M, 1), hoy];
  }
}

const PRESETS = [
  { value: 'mes', label: 'Este mes' },
  { value: 'mesAnterior', label: 'Mes anterior' },
  { value: '3meses', label: 'Últimos 3 meses' },
  { value: '12meses', label: 'Últimos 12 meses' },
  { value: 'anio', label: 'Este año' },
  { value: 'proximos30', label: 'Próximos 30 días' },
  { value: 'personalizado', label: 'Personalizado' },
];

const COLORES = ['rgb(var(--brand-600))', '#f59e0b', '#10b981', '#6366f1'];

export default function Reportes() {
  const { notify } = useNotify();
  const [params, setParams] = useSearchParams();
  const [catalogo, setCatalogo] = useState(null);
  const [sucursales, setSucursales] = useState([]);
  const [preset, setPreset] = useState('mes');
  const [desde, setDesde] = useState(() => fechaLocalISO(rango('mes')[0]));
  const [hasta, setHasta] = useState(() => fechaLocalISO(rango('mes')[1]));
  const [sucursalId, setSucursalId] = useState('');
  const [reporte, setReporte] = useState(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState(null);
  const [exportando, setExportando] = useState(null);
  // Qué grupos del catálogo están desplegados (acordeón de la barra lateral).
  const [gruposAbiertos, setGruposAbiertos] = useState(null);

  const tipo = params.get('r') || '';

  useEffect(() => {
    reportesApi.catalogo()
      .then(({ data }) => setCatalogo(data.data))
      .catch((e) => { setCatalogo([]); setError(e.response?.data?.message || tx('No se pudo cargar el catálogo de reportes')); });
    sucursalesApi.listSucursalesActivas().then(({ data }) => setSucursales(data.data || [])).catch(() => {});
  }, []);

  // Sin reporte en la URL (o uno que este usuario no puede ver): el primero del catalogo.
  useEffect(() => {
    if (catalogo?.length && !catalogo.some((r) => r.tipo === tipo)) setParams({ r: catalogo[0].tipo }, { replace: true });
  }, [catalogo, tipo, setParams]);

  const def = catalogo?.find((r) => r.tipo === tipo);
  const filtroSucursal = def?.usaSucursal && sucursales.length > 1 ? sucursalId : '';

  useEffect(() => {
    if (!def) return undefined;
    let vivo = true;
    setCargando(true);
    setError(null);
    reportesApi.reporteDetallado(tipo, { from: desde, to: hasta, sucursalId: filtroSucursal || undefined })
      .then(({ data }) => { if (vivo) setReporte(data.data); })
      .catch((e) => { if (vivo) { setReporte(null); setError(e.response?.data?.message || tx('No se pudo generar el reporte')); } })
      .finally(() => { if (vivo) setCargando(false); });
    return () => { vivo = false; };
  }, [def, tipo, desde, hasta, filtroSucursal]);

  const grupos = useMemo(() => (catalogo || []).reduce((acc, r) => { (acc[r.grupo] ||= []).push(r); return acc; }, {}), [catalogo]);
  const grupoActivo = def?.grupo;

  // Acordeón de un solo panel abierto: deja abierto solo el grupo del reporte activo (y al navegar
  // a otro reporte, se abre su grupo y se cierran los demás).
  useEffect(() => {
    if (!catalogo || !grupoActivo) return;
    setGruposAbiertos({ [grupoActivo]: true });
  }, [catalogo, grupoActivo]);

  // Abrir un grupo cierra los demás; volver a tocar el abierto lo cierra.
  const toggleGrupo = (g) => setGruposAbiertos((prev) => (prev?.[g] ? {} : { [g]: true }));

  function cambiarPreset(p) {
    setPreset(p);
    if (p !== 'personalizado') {
      const [a, b] = rango(p);
      setDesde(fechaLocalISO(a));
      setHasta(fechaLocalISO(b));
    }
  }

  async function exportar(formato) {
    setExportando(formato);
    try {
      const { data, headers } = await reportesApi.exportarReporteDetallado(tipo, formato, { from: desde, to: hasta, sucursalId: filtroSucursal || undefined });
      const nombre = /filename="?([^";]+)"?/.exec(headers['content-disposition'] || '')?.[1] || `reporte-${tipo}.${formato}`;
      const url = URL.createObjectURL(data);
      const a = document.createElement('a');
      a.href = url;
      a.download = nombre;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) {
      let msg = tx('No se pudo generar el archivo');
      try { msg = JSON.parse(await e.response.data.text()).message || msg; } catch { /* respuesta no JSON */ }
      notify(msg, 'error');
    } finally {
      setExportando(null);
    }
  }

  const r = reporte && reporte.tipo === tipo ? reporte : null;

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">{tx('Reportes')}</h1>
        <p className="text-sm text-gray-500 mt-1">
          {tx('Cada reporte explica qué cuenta. Las exportaciones usan exactamente los mismos filtros y permisos que la pantalla.')}
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[250px_1fr]">
        <aside className="space-y-2 lg:sticky lg:top-4 lg:self-start lg:max-h-[calc(100vh-2rem)] lg:overflow-auto lg:pr-1">
          {catalogo == null ? (
            <div className="card h-96 animate-pulse" />
          ) : Object.entries(grupos).map(([grupo, items]) => {
            const abierto = !!gruposAbiertos?.[grupo];
            const tieneActivo = items.some((it) => it.tipo === tipo);
            return (
              <div key={grupo} className="rounded-xl border border-gray-200 overflow-hidden bg-white">
                <button
                  type="button" onClick={() => toggleGrupo(grupo)}
                  aria-expanded={abierto}
                  className="w-full flex items-center justify-between gap-2 px-3 py-2.5 bg-gray-50 hover:bg-gray-100 transition"
                >
                  <span className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[.14em] text-gray-500">
                    {tx(grupo)}
                    {!abierto && tieneActivo && <span className="w-1.5 h-1.5 rounded-full bg-brand-600" title={tx('Reporte seleccionado aquí')} />}
                  </span>
                  <span className="flex items-center gap-2">
                    <span className="text-[10px] font-semibold text-gray-400">{items.length}</span>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"
                      className={'w-3.5 h-3.5 text-gray-400 transition-transform ' + (abierto ? 'rotate-180' : '')} aria-hidden="true">
                      <path d="M6 9l6 6 6-6" />
                    </svg>
                  </span>
                </button>
                {abierto && (
                  <ul className="p-1.5 space-y-0.5">
                    {items.map((it) => (
                      <li key={it.tipo}>
                        <button
                          type="button" onClick={() => setParams({ r: it.tipo })}
                          className={'w-full rounded-lg px-3 py-2 text-left text-sm font-medium transition ' +
                            (it.tipo === tipo ? 'bg-brand-600 text-white shadow-sm' : 'text-gray-700 hover:bg-gray-100')}
                        >
                          {tx(it.titulo)}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </aside>

        <div className="min-w-0 space-y-5">
          <div className="card flex flex-wrap items-end gap-3">
            {def?.usaPeriodo !== false && (
              <>
                <div>
                  <label className="block text-xs font-medium text-gray-500 mb-1">{tx('Periodo')}</label>
                  <select className="input" value={preset} onChange={(e) => cambiarPreset(e.target.value)}>
                    {PRESETS.map((p) => <option key={p.value} value={p.value}>{tx(p.label)}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-500 mb-1">{tx('Desde')}</label>
                  <input type="date" className="input" value={desde} max={hasta}
                    onChange={(e) => { setPreset('personalizado'); setDesde(e.target.value); }} />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-500 mb-1">{tx('Hasta')}</label>
                  <input type="date" className="input" value={hasta} min={desde}
                    onChange={(e) => { setPreset('personalizado'); setHasta(e.target.value); }} />
                </div>
              </>
            )}
            {def?.usaSucursal && sucursales.length > 1 && (
              <div>
                <label className="block text-xs font-medium text-gray-500 mb-1">{tx('Sucursal')}</label>
                <select className="input" value={sucursalId} onChange={(e) => setSucursalId(e.target.value)}>
                  <option value="">{tx('Todas')}</option>
                  {sucursales.map((s) => <option key={s.id} value={s.id}>{s.nombre}</option>)}
                </select>
              </div>
            )}
            <div className="flex gap-1.5 sm:ml-auto">
              {[['xlsx', '📊 Excel'], ['csv', '📄 CSV'], ['pdf', '🧾 PDF']].map(([f, label]) => (
                <button key={f} type="button" className="btn-secondary text-sm" disabled={!r || !!exportando} onClick={() => exportar(f)}>
                  {exportando === f ? tx('Generando...') : label}
                </button>
              ))}
            </div>
          </div>

          {error ? (
            <div className="card text-center py-12">
              <p className="text-3xl mb-2">📊</p>
              <p className="font-semibold text-gray-800">{tx('No se pudo generar')}</p>
              <p className="text-sm text-gray-500 mt-1">{error}</p>
            </div>
          ) : !r ? (
            <div className="card h-[420px] animate-pulse" />
          ) : (
            <div className={cargando ? 'opacity-60 transition-opacity space-y-5' : 'space-y-5'}>
              <div className="card">
                <h2 className="text-xl font-bold text-gray-900">{tx(r.titulo)}</h2>
                <p className="mt-1 flex items-start gap-1.5 text-sm text-gray-500"><span>ℹ️</span><span>{tx(r.base)}</span></p>
                <p className="mt-1 text-xs text-gray-400">
                  {r.usaPeriodo
                    ? tx('Periodo {0} – {1}', formatear(r.from, 'date'), formatear(r.to, 'date'))
                    : tx('Al día de hoy')}
                  {r.sucursalNombre && ` · ${tx('Sucursal')} ${r.sucursalNombre}`}
                </p>

                {r.totales.length > 0 && (
                  <div className="mt-5 flex flex-wrap gap-3">
                    {r.totales.slice(0, 6).map((t) => (
                      <div key={t.key} className="rounded-xl bg-gray-50 px-4 py-3">
                        <p className="text-[11px] text-gray-500">{tx(t.label)}</p>
                        <p className="text-lg font-bold text-gray-900 tabular-nums">{formatear(t.value, t.formato)}</p>
                      </div>
                    ))}
                  </div>
                )}

                {r.grafica && r.grafica.points.length > 0 && <Grafica g={r.grafica} />}
              </div>

              <div className="card p-0 overflow-hidden">
                <div className="px-5 py-3 border-b border-gray-100 text-sm font-semibold text-gray-700">
                  {tx('{0} fila(s)', r.filas.length.toLocaleString(LOCALE))}
                </div>
                <div className="max-h-[560px] overflow-auto">
                  <table className="w-full min-w-[640px] text-sm">
                    <thead className="sticky top-0 bg-gray-50 z-10">
                      <tr className="text-left text-xs uppercase tracking-wide text-gray-500">
                        {r.columnas.map((c) => (
                          <th key={c.key} className={'px-4 py-2.5 font-semibold whitespace-nowrap ' + (esNumerica(c.formato) ? 'text-right' : '')}>{tx(c.label)}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {r.filas.map((fila, i) => (
                        <tr key={i} className="border-t border-gray-100 hover:bg-gray-50">
                          {r.columnas.map((c) => {
                            const f = formatoCelda(c, fila);
                            return (
                              <td key={c.key} className={'px-4 py-2 ' + (esNumerica(f) ? 'text-right tabular-nums whitespace-nowrap' : '')}>
                                {formatear(fila[c.key], f)}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {r.filas.length === 0 && <p className="py-10 text-center text-sm text-gray-400">{tx('Sin datos en el periodo')}</p>}
                </div>
                {r.notas.length > 0 && (
                  <div className="border-t border-gray-100 px-5 py-3 text-xs text-gray-500 space-y-0.5">
                    {r.notas.map((n) => <p key={n}>{n}</p>)}
                  </div>
                )}
              </div>
              <p className="text-xs text-gray-400">
                ⬇️ {tx('Las celdas que empiezan con = + − @ se neutralizan en CSV/Excel para evitar fórmulas maliciosas.')}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function Grafica({ g }) {
  const datos = g.points.map((p) => {
    const fila = { label: /^\d{4}-\d{2}-\d{2}$/.test(p.label) ? formatear(p.label, 'date') : tx(etiquetaEnum(p.label)) };
    g.series.forEach((s, i) => { fila[s] = Number(p.values[i] ?? 0); });
    return fila;
  });
  const fmtValor = (v) => formatear(v, g.formato);
  const fmtEje = (v) => (g.formato === 'money' ? `$${Number(v).toLocaleString(LOCALE, { notation: 'compact' })}` : Number(v).toLocaleString(LOCALE, { notation: 'compact' }));
  const series = g.series.map((s, i) => ({ key: s, nombre: tx(s), color: COLORES[i % COLORES.length] }));

  if (g.kind === 'hbar') {
    return (
      <div className="mt-6" style={{ height: Math.max(160, datos.length * 34 + 40) }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={datos} layout="vertical" margin={{ left: 8, right: 24 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" horizontal={false} />
            <XAxis type="number" tickFormatter={fmtEje} fontSize={11} />
            <YAxis type="category" dataKey="label" width={150} fontSize={11} tick={{ width: 145 }} />
            <Tooltip formatter={(v, n) => [fmtValor(v), n]} />
            {series.map((s) => <Bar key={s.key} dataKey={s.key} name={s.nombre} fill={s.color} radius={[0, 4, 4, 0]} />)}
          </BarChart>
        </ResponsiveContainer>
      </div>
    );
  }
  const Grafico = g.kind === 'line' ? LineChart : BarChart;
  return (
    <div className="mt-6 h-[260px]">
      <ResponsiveContainer width="100%" height="100%">
        <Grafico data={datos}>
          <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
          <XAxis dataKey="label" fontSize={11} minTickGap={12} />
          <YAxis tickFormatter={fmtEje} fontSize={11} width={60} />
          <Tooltip formatter={(v, n) => [fmtValor(v), n]} />
          {series.length > 1 && <Legend wrapperStyle={{ fontSize: 12 }} />}
          {series.map((s) => (g.kind === 'line'
            ? <Line key={s.key} type="monotone" dataKey={s.key} name={s.nombre} stroke={s.color} strokeWidth={2} dot={false} />
            : <Bar key={s.key} dataKey={s.key} name={s.nombre} fill={s.color} radius={[4, 4, 0, 0]} />))}
        </Grafico>
      </ResponsiveContainer>
    </div>
  );
}
