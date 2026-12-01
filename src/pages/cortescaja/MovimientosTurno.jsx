import { Fragment, useEffect, useState } from 'react';
import * as cortesCajaApi from '../../api/cortesCaja';
import { comprobanteSeguro } from '../../utils/comprobantes.js';
import { fmt, fmtFecha, TIPO_MOVIMIENTO, destinoLabel } from './comun.jsx';

// Tabla "Movimientos del turno" (homologada con DemoPV#CutMovementsTable): los movimientos de
// efectivo del corte, sus ventas y pagos de membresia cancelados (con quien los cancelo) y lo
// registrado con la caja cerrada antes de abrir. Lo que no cambia el efectivo esperado va en
// gris. La usan "Mi caja", el detalle del Historial y "Ver movimientos" de una caja en uso.

const METODO = { EFECTIVO: 'Efectivo', TARJETA: 'Tarjeta', TRANSFERENCIA: 'Transferencia', OTRO: 'Otro' };
const ETIQUETA = { ...TIPO_MOVIMIENTO, CANCELADA: 'Cancelada', ANTES_DE_ABRIR: 'Antes de abrir' };
const ORDEN = {
  hora: (m) => m.fecha ?? '',
  tipo: (m) => ETIQUETA[m.tipo] ?? m.tipo,
  concepto: (m) => (m.concepto ?? '').toLowerCase(),
  registro: (m) => (m.registradoPor ?? '').toLowerCase(),
  monto: (m) => m.efecto,
};

function deMovimiento(m) {
  const detalle = [];
  if (m.destino) detalle.push(`Destino: ${destinoLabel(m)}`);
  if (m.personaNombre && m.tipo !== 'REEMBOLSO') detalle.push(`${m.tipo === 'APORTE' ? 'Puso' : 'Persona'}: ${m.personaNombre}`);
  if (m.cajaContraparteNombre) detalle.push(m.cajaContraparteNombre);
  if (m.registradoDespues) detalle.push('Registrado después');
  return {
    id: `m-${m.id}`, tipo: m.tipo, fecha: m.ocurridoEn || m.createdAt,
    concepto: m.concepto || TIPO_MOVIMIENTO[m.tipo], detalle: detalle.join(' · '),
    registradoPor: m.registradoPorNombre, comprobante: comprobanteSeguro(m.comprobanteUrl),
    monto: Number(m.monto), efecto: m.salida ? -Number(m.monto) : Number(m.monto), ventaId: m.ventaId,
  };
}

function deCancelacion(c) {
  const efectivo = c.metodoPago === 'EFECTIVO';
  return {
    id: `c-${c.tipo}-${c.id}`, tipo: 'CANCELADA', fecha: c.canceladaEn,
    concepto: `${c.tipo === 'VENTA' ? 'Venta cancelada' : 'Pago de membresía cancelado'} · ${c.descripcion} · ${METODO[c.metodoPago] ?? c.metodoPago}`,
    detalle: c.deOtroTurno
      ? `Era de otro turno (corte #${c.corteOrigenId}) y no era efectivo: no sale de la caja`
      : efectivo ? 'Ya no cuenta en el efectivo del turno' : 'No era efectivo: no cambia el efectivo esperado',
    registradoPor: c.canceladaPorNombre, monto: Number(c.total),
    efecto: efectivo && !c.deOtroTurno ? -Number(c.total) : 0, porOtro: c.porOtro,
    ventaId: c.tipo === 'VENTA' ? c.id : null,
  };
}

// Ya estan descontados del fondo inicial: no cambian el esperado del turno.
function deAntesDeAbrir(m) {
  const base = deMovimiento(m);
  return {
    ...base, id: `a-${m.id}`, tipo: 'ANTES_DE_ABRIR',
    concepto: `${TIPO_MOVIMIENTO[m.tipo]} · ${m.tipo === 'RETIRO' ? destinoLabel(m) : (m.concepto || '—')}`,
    detalle: ['Con la caja cerrada: ya está descontado del fondo inicial', m.personaNombre && `Persona: ${m.personaNombre}`].filter(Boolean).join(' · '),
    efecto: 0, signo: m.salida ? '−' : '+',
  };
}

function Monto({ fila }) {
  if (fila.efecto === 0) return <span className="font-medium text-gray-400">{fila.signo ?? ''}{fmt(fila.monto)}</span>;
  const sale = fila.efecto < 0;
  return <span className={'font-medium ' + (sale ? 'text-red-600' : 'text-emerald-700')}>{sale ? '−' : '+'}{fmt(Math.abs(fila.efecto))}</span>;
}

function Etiqueta({ fila }) {
  const color = fila.tipo === 'CANCELADA' || fila.tipo === 'ANTES_DE_ABRIR' ? 'bg-gray-100 text-gray-600'
    : fila.efecto < 0 ? 'bg-red-100 text-red-700' : 'bg-emerald-100 text-emerald-700';
  return <span className={'px-2 py-0.5 rounded-full text-xs whitespace-nowrap ' + color}>{ETIQUETA[fila.tipo] ?? fila.tipo}</span>;
}

function ProductosVenta({ corteId, ventaId }) {
  const [items, setItems] = useState(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    cortesCajaApi.listProductosCancelados(corteId, ventaId).then(({ data }) => setItems(data.data)).catch(() => setError(true));
  }, [corteId, ventaId]);
  if (error) return <p className="text-xs text-red-600 px-3 py-2">No se pudieron cargar los productos.</p>;
  if (items === null) return <p className="text-xs text-gray-400 px-3 py-2">Cargando productos…</p>;
  return (
    <table className="w-full text-xs bg-white border border-gray-100 rounded">
      <thead className="bg-gray-50 text-gray-500">
        <tr><th className="text-left px-3 py-1">Producto</th><th className="text-right px-3 py-1">Cant.</th><th className="text-right px-3 py-1">Importe</th><th className="text-left px-3 py-1">Qué pasó</th></tr>
      </thead>
      <tbody>
        {items.map((i, idx) => (
          <tr key={idx} className="border-t border-gray-50">
            <td className="px-3 py-1 [overflow-wrap:anywhere]">{i.articuloNombre}</td>
            <td className="px-3 py-1 text-right">{i.cantidad}</td>
            <td className="px-3 py-1 text-right">{fmt(i.subtotal)}</td>
            <td className="px-3 py-1 text-emerald-700">Regresó al inventario</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export default function MovimientosTurno({ corteId, movimientos, recibidos, recargar }) {
  const [cancelaciones, setCancelaciones] = useState([]);
  const [antes, setAntes] = useState(recibidos ?? []);
  const [orden, setOrden] = useState(null); // { campo, desc }
  const [pagina, setPagina] = useState(0);
  const [abiertas, setAbiertas] = useState(() => new Set());
  const porPagina = 10;

  useEffect(() => {
    if (!corteId) return;
    cortesCajaApi.listCancelacionesCorte(corteId).then(({ data }) => setCancelaciones(data.data)).catch(() => setCancelaciones([]));
    if (recibidos === undefined) {
      cortesCajaApi.listMovimientosRecibidos(corteId).then(({ data }) => setAntes(data.data)).catch(() => setAntes([]));
    }
  }, [corteId, recargar]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (recibidos !== undefined) setAntes(recibidos); }, [recibidos]);

  const filas = [...(movimientos ?? []).map(deMovimiento), ...cancelaciones.map(deCancelacion), ...antes.map(deAntesDeAbrir)];
  const valor = orden && ORDEN[orden.campo];
  filas.sort((a, b) => {
    const va = valor ? valor(a) : a.fecha ?? '';
    const vb = valor ? valor(b) : b.fecha ?? '';
    const r = va < vb ? -1 : va > vb ? 1 : 0;
    return valor && !orden.desc ? r : -r; // sin orden elegido: lo mas reciente primero
  });
  const paginas = Math.max(1, Math.ceil(filas.length / porPagina));
  const actual = Math.min(pagina, paginas - 1);
  const visibles = filas.slice(actual * porPagina, (actual + 1) * porPagina);

  const porOtro = cancelaciones.filter((c) => c.porOtro);
  const quienes = {};
  porOtro.forEach((c) => { const n = c.canceladaPorNombre || 'Alguien más'; quienes[n] = (quienes[n] || 0) + 1; });

  function ordenar(campo) {
    setOrden((o) => (o?.campo === campo ? (o.desc ? null : { campo, desc: true }) : { campo, desc: false }));
    setPagina(0);
  }
  function alternar(id) {
    setAbiertas((prev) => { const s = new Set(prev); if (s.has(id)) s.delete(id); else s.add(id); return s; });
  }
  const Th = ({ campo, children, derecha }) => (
    <th className={'py-2 px-3 font-medium cursor-pointer select-none ' + (derecha ? 'text-right' : 'text-left')} onClick={() => ordenar(campo)}>
      {children}{orden?.campo === campo ? (orden.desc ? ' ▾' : ' ▴') : ''}
    </th>
  );

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap justify-between gap-2">
        <h3 className="font-semibold text-gray-800">Movimientos del turno</h3>
        <span className="text-xs text-gray-500">Esperado = fondo + cobros en efectivo + entradas − salidas</span>
      </div>
      {porOtro.length > 0 && (
        <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
          {Object.entries(quienes).map(([n, k]) => `${n} canceló ${k === 1 ? 'un cobro' : `${k} cobros`}`).join('; ')} de este turno: aparecen resaltados como «Cancelada».
        </p>
      )}
      <div className="overflow-x-auto border border-gray-100 rounded-lg">
        <table className="w-full text-sm min-w-[720px]">
          <thead className="bg-gray-50 text-gray-600">
            <tr>
              <Th campo="hora">Hora</Th>
              <Th campo="tipo">Tipo</Th>
              <Th campo="concepto">Concepto</Th>
              <Th campo="registro">Registró</Th>
              <th className="py-2 px-3 font-medium text-left">Comprobante</th>
              <Th campo="monto" derecha>Monto</Th>
            </tr>
          </thead>
          <tbody>
            {visibles.map((f) => (
              <Fragment key={f.id}>
                <tr className={'border-t border-gray-50 align-top ' + (f.porOtro ? 'bg-amber-50/60' : '')}>
                  <td className="py-2 px-3 text-gray-500 whitespace-nowrap">{fmtFecha(f.fecha)}</td>
                  <td className="py-2 px-3"><Etiqueta fila={f} /></td>
                  <td className="py-2 px-3">
                    <div className="[overflow-wrap:anywhere] text-gray-800">{f.concepto}</div>
                    {f.detalle && <div className="text-xs text-gray-500">{f.detalle}</div>}
                    {f.ventaId && (
                      <button type="button" className="text-xs text-brand-600 hover:underline mt-0.5" onClick={() => alternar(f.id)}>
                        {abiertas.has(f.id) ? '▴ Ocultar productos' : '▾ Ver productos'}
                      </button>
                    )}
                  </td>
                  <td className="py-2 px-3 text-gray-700">{f.registradoPor || '—'}</td>
                  <td className="py-2 px-3">
                    {f.comprobante ? <a href={f.comprobante} target="_blank" rel="noopener noreferrer" className="text-brand-600 hover:underline">Ver</a> : <span className="text-gray-300">—</span>}
                  </td>
                  <td className="py-2 px-3 text-right whitespace-nowrap"><Monto fila={f} /></td>
                </tr>
                {f.ventaId && abiertas.has(f.id) && (
                  <tr className="bg-gray-50/70"><td colSpan={6} className="px-3 py-2"><ProductosVenta corteId={corteId} ventaId={f.ventaId} /></td></tr>
                )}
              </Fragment>
            ))}
            {filas.length === 0 && (
              <tr><td colSpan={6} className="py-6 text-center text-gray-400">Sin movimientos en este turno</td></tr>
            )}
          </tbody>
        </table>
      </div>
      {paginas > 1 && (
        <div className="flex items-center justify-end gap-2 text-xs text-gray-600">
          <button type="button" className="btn-secondary !py-1 text-xs" disabled={actual === 0} onClick={() => setPagina(actual - 1)}>Anterior</button>
          <span>{actual + 1} de {paginas}</span>
          <button type="button" className="btn-secondary !py-1 text-xs" disabled={actual >= paginas - 1} onClick={() => setPagina(actual + 1)}>Siguiente</button>
        </div>
      )}
    </div>
  );
}
