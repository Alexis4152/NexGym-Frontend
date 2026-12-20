import IconButton from '../../components/IconButton.jsx';
import { EyeIcon, ScaleIcon, DownloadIcon, MailIcon } from '../../components/icons.jsx';
import { useNotify } from '../../context/NotifyContext.jsx';
import { useEffect, useState } from 'react';
import * as cortesCajaApi from '../../api/cortesCaja';
import * as sucursalesApi from '../../api/sucursales';
import * as cajasApi from '../../api/cajasRegistradoras';
import { useAuth } from '../../context/AuthContext.jsx';
import Modal from '../../components/Modal.jsx';
import Pagination from '../../components/Pagination.jsx';
import {
  fmt, fmtFecha, Fila, EstadoBadge, Diferencia, METODO_CONTEO_LABEL, RESOLUCION_ENTREGA, RESOLUCION_ARQUEO,
} from './comun.jsx';
import { ResolverArqueoModal } from './resoluciones.jsx';
import MovimientosTurno from './MovimientosTurno.jsx';

const ESTADO_COLOR = { ABIERTO: 'bg-emerald-100 text-emerald-700', CERRADO: 'bg-gray-100 text-gray-600' };
const emptyFiltros = { desde: '', hasta: '', estado: '', usuarioId: '', sucursalId: '' };

// Un corte CERRADO sin cerradoPorNombre lo cerro el job automatico (CorteCajaService#autoCerrar).
function cerradoPorLabel(c) {
  if (c.estado !== 'CERRADO') return '—';
  return c.cerradoPorNombre || 'Sistema';
}

// Estado del reporte de fin de dia (el Excel que se manda por correo al cerrar el dia de la caja).
function finDiaBadge(c) {
  if (!c.finDiaDisponible) return null;
  if (c.finDiaEstado === 'ENVIADO') {
    if (c.finDiaReenviadoEn) return { label: 'Reenviado', clase: 'bg-sky-100 text-sky-700', title: `Reenviado el ${fmtFecha(c.finDiaReenviadoEn)}` };
    return c.finDiaDisparo === 'PROGRAMADO'
      ? { label: 'Enviado automático', clase: 'bg-emerald-100 text-emerald-700', title: `Fin de día programado · ${fmtFecha(c.finDiaEnviadoEn)}` }
      : { label: 'Enviado', clase: 'bg-emerald-100 text-emerald-700', title: `Enviado el ${fmtFecha(c.finDiaEnviadoEn)}` };
  }
  if (c.finDiaEstado === 'PENDIENTE') return { label: 'Reintentando', clase: 'bg-amber-100 text-amber-700', title: c.finDiaError || 'Se reintenta cada 5 minutos hasta las 8 a. m. (mínimo 3 horas)' };
  if (c.finDiaEstado === 'FALLIDO') return { label: 'No enviado', clase: 'bg-red-100 text-red-700', title: c.finDiaError || 'No se pudo enviar' };
  // Cortes de antes de guardar el reporte: se pueden descargar o reenviar, pero no hay registro del envio.
  return { label: 'Sin registro', clase: 'bg-gray-100 text-gray-500', title: 'Corte anterior al registro de envíos' };
}

// Pestaña "Historial": cortes con filtros (Dueño/SUPER_ADMIN filtra libre; Encargado ve los de
// su sucursal; el resto, los propios) y detalle con entrega, arqueo, membresias y movimientos.
// Los administradores resuelven aqui las diferencias de arqueo ("Resolver").
export default function HistorialTab({ onCambio }) {
  const { isSupervisor, isSuperAdmin, isEncargadoOSuperior } = useAuth();
  const puedeFiltrar = isSupervisor || isSuperAdmin;
  const esAdmin = isSuperAdmin || isEncargadoOSuperior;
  // Reporte de fin de dia: descargar el Excel solo el dueño (SUPERVISOR) y el super admin (son
  // los ingresos del dia); reenviarlo por correo, del encargado en adelante.
  const puedeDescargarFinDia = isSuperAdmin || isSupervisor;
  const { notify, confirmDialog } = useNotify();
  const [enviando, setEnviando] = useState(null);
  const [historial, setHistorial] = useState({ content: [], totalPages: 0 });
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(20);
  const [filtros, setFiltros] = useState(emptyFiltros);
  const [cajeros, setCajeros] = useState([]);
  const [sucursales, setSucursales] = useState([]);
  const [personas, setPersonas] = useState([]);
  const [detalle, setDetalle] = useState(null);
  const [resolver, setResolver] = useState(null);
  const hayFiltros = Object.values(filtros).some(Boolean);

  useEffect(() => {
    if (esAdmin) cajasApi.listPersonasCaja().then(({ data }) => setPersonas(data.data)).catch(() => {});
    if (!puedeFiltrar) return;
    cortesCajaApi.listCajeros().then(({ data }) => setCajeros(data.data));
    sucursalesApi.listSucursalesActivas().then(({ data }) => setSucursales(data.data)).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { cargar(); }, [page, filtros, size]); // eslint-disable-line react-hooks/exhaustive-deps

  function cargar() {
    cortesCajaApi.listCortesCaja(filtros, page, size).then(({ data }) => setHistorial(data.data));
  }

  async function abrirResolver(c) {
    const { data } = await cortesCajaApi.getCorteCaja(c.id);
    setResolver(data.data);
  }

  async function descargarFinDia(c) {
    try {
      const { data, headers } = await cortesCajaApi.descargarReporteFinDia(c.id);
      const nombre = /filename="?([^";]+)"?/.exec(headers['content-disposition'] || '')?.[1] || `fin-de-dia-${c.id}.xlsx`;
      const url = URL.createObjectURL(data);
      const a = document.createElement('a');
      a.href = url;
      a.download = nombre;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      let mensaje = 'No se pudo descargar el reporte';
      // Con responseType blob el error tambien llega como Blob.
      try { mensaje = JSON.parse(await err.response.data.text()).message || mensaje; } catch { /* sin detalle */ }
      notify(mensaje, 'error');
    }
  }

  async function reenviarFinDia(c) {
    const ok = await confirmDialog(`¿Reenviar por correo el reporte de fin de día de ${c.cajaNombre || 'la caja'}? Se manda a los destinatarios configurados del centro.`, {
      title: 'Reenviar reporte de fin de día', confirmLabel: 'Reenviar',
    });
    if (!ok) return;
    setEnviando(c.id);
    try {
      const { data } = await cortesCajaApi.reenviarReporteFinDia(c.id);
      notify(data.message || 'Reporte de fin de día reenviado', data.data?.finDiaEstado === 'ENVIADO' ? 'success' : 'error');
      cargar();
    } catch (err) {
      notify(err.response?.data?.message || 'No se pudo reenviar el reporte', 'error');
    } finally {
      setEnviando(null);
    }
  }

  function actualizarFiltro(campo, valor) {
    setPage(0);
    setFiltros((f) => ({ ...f, [campo]: valor }));
  }

  async function verDetalle(c) {
    const [{ data: d }, { data: m }, { data: r }] = await Promise.all([
      cortesCajaApi.getCorteCaja(c.id), cortesCajaApi.listMovimientosCorte(c.id), cortesCajaApi.listMovimientosRecibidos(c.id),
    ]);
    setDetalle({ ...d.data, movimientos: m.data, recibidos: r.data });
  }

  return (
    <div>
      {puedeFiltrar && (
        <div className="card mb-4 flex flex-wrap gap-3 items-end">
          <div className="w-36">
            <label className="text-xs font-medium text-gray-600 block mb-1">Desde</label>
            <input type="date" className="input" value={filtros.desde} onChange={(e) => actualizarFiltro('desde', e.target.value)} />
          </div>
          <div className="w-36">
            <label className="text-xs font-medium text-gray-600 block mb-1">Hasta</label>
            <input type="date" className="input" value={filtros.hasta} onChange={(e) => actualizarFiltro('hasta', e.target.value)} />
          </div>
          <div className="w-40">
            <label className="text-xs font-medium text-gray-600 block mb-1">Estado</label>
            <select className="input" value={filtros.estado} onChange={(e) => actualizarFiltro('estado', e.target.value)}>
              <option value="">Todos</option>
              <option value="ABIERTO">Abierto</option>
              <option value="CERRADO">Cerrado</option>
            </select>
          </div>
          <div className="w-48">
            <label className="text-xs font-medium text-gray-600 block mb-1">Cajero</label>
            <select className="input" value={filtros.usuarioId} onChange={(e) => actualizarFiltro('usuarioId', e.target.value)}>
              <option value="">Todos</option>
              {cajeros.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
            </select>
          </div>
          <div className="w-48">
            <label className="text-xs font-medium text-gray-600 block mb-1">Sucursal</label>
            <select className="input" value={filtros.sucursalId} onChange={(e) => actualizarFiltro('sucursalId', e.target.value)}>
              <option value="">Todas</option>
              {sucursales.map((s) => <option key={s.id} value={s.id}>{s.nombre}</option>)}
            </select>
          </div>
          {hayFiltros && (
            <button type="button" className="btn-secondary text-sm" onClick={() => { setPage(0); setFiltros(emptyFiltros); }}>Limpiar filtros</button>
          )}
        </div>
      )}

      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-gray-500 border-b border-gray-100">
              <th className="py-2">Cajero</th>
              <th>Caja</th>
              <th>Abierto</th>
              <th>Cerrado</th>
              <th>Esperado</th>
              <th>Contado</th>
              <th>Arqueo</th>
              <th>Estado</th>
              <th>Fin de día</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {historial.content.map((c) => (
              <tr key={c.id} className="border-b border-gray-50">
                <td className="py-2 font-medium text-gray-800">{c.usuarioNombre}</td>
                <td className="text-gray-600">{c.cajaNombre || '—'}{c.sucursalNombre && <span className="block text-[11px] text-gray-400">{c.sucursalNombre}</span>}</td>
                <td className="text-gray-600">{fmtFecha(c.abiertoEn)}</td>
                <td className="text-gray-600">{fmtFecha(c.cerradoEn)}<span className="block text-[11px] text-gray-400">{cerradoPorLabel(c)}</span></td>
                <td className="text-gray-600">{fmt(c.montoFinal)}</td>
                <td className="text-gray-600">{fmt(c.montoContado)}</td>
                <td>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {c.estadoArqueo ? <EstadoBadge estado={c.estadoArqueo} /> : <span className="text-gray-300">—</span>}
                    {esAdmin && c.estadoArqueo === 'DIFERENCIA' && (
                      <IconButton icon={ScaleIcon} label="Resolver diferencia" variant="warning" onClick={() => abrirResolver(c)} />
                    )}
                  </div>
                </td>
                <td><span className={'px-2 py-0.5 rounded-full text-xs ' + ESTADO_COLOR[c.estado]}>{c.estado}</span></td>
                <td>
                  {(() => {
                    const b = finDiaBadge(c);
                    return b ? <span title={b.title} className={'whitespace-nowrap px-2 py-0.5 rounded-full text-xs ' + b.clase}>{b.label}</span> : <span className="text-gray-300">—</span>;
                  })()}
                </td>
                <td className="text-right">
                  <div className="flex justify-end gap-1.5">
                    {c.finDiaDisponible && puedeDescargarFinDia && (
                      <IconButton icon={DownloadIcon} label="Descargar reporte de fin de día" onClick={() => descargarFinDia(c)} />
                    )}
                    {c.finDiaDisponible && esAdmin && (
                      <IconButton icon={MailIcon} label="Reenviar reporte de fin de día" disabled={enviando === c.id} onClick={() => reenviarFinDia(c)} />
                    )}
                    <IconButton icon={EyeIcon} label="Ver detalle" variant="primary" onClick={() => verDetalle(c)} />
                  </div>
                </td>
              </tr>
            ))}
            {historial.content.length === 0 && (
              <tr><td colSpan={10} className="py-6 text-center text-gray-400">Sin cortes registrados</td></tr>
            )}
          </tbody>
        </table>
        <Pagination
          page={page} totalPages={historial.totalPages} onChange={setPage}
          size={size} onSizeChange={(n) => { setPage(0); setSize(n); }} totalElements={historial.totalElements}
        />
      </div>

      {detalle && (
        <Modal title={`Corte #${detalle.id}`} onClose={() => setDetalle(null)} wide="xl">
          <div className="grid md:grid-cols-2 gap-4 text-sm">
            <div className="space-y-1">
              <Fila label="Cajero">{detalle.usuarioNombre}</Fila>
              <Fila label="Caja">{detalle.cajaNombre || '—'}{detalle.sucursalNombre ? ` · ${detalle.sucursalNombre}` : ''}</Fila>
              <Fila label="Abierto">{fmtFecha(detalle.abiertoEn)}</Fila>
              {detalle.cerradoEn && <Fila label="Cerrado">{fmtFecha(detalle.cerradoEn)} · {cerradoPorLabel(detalle)}</Fila>}

              <h4 className="font-semibold text-gray-800 pt-3">Recepción de la caja</h4>
              {detalle.corteAnteriorUsuarioNombre && <Fila label="Recibida de">{detalle.corteAnteriorUsuarioNombre} (#{detalle.corteAnteriorId})</Fila>}
              <Fila label="Debía recibir">{fmt(detalle.montoInicialEsperado)}</Fila>
              <Fila label="Recibió (contado)">{fmt(detalle.montoInicial)}</Fila>
              {detalle.estadoEntrega && <Fila label="Resultado"><EstadoBadge estado={detalle.estadoEntrega} /></Fila>}
              {detalle.diferenciaEntrega != null && Number(detalle.diferenciaEntrega) !== 0 && <Fila label="Diferencia"><Diferencia valor={detalle.diferenciaEntrega} /></Fila>}
              {detalle.notaRecepcion && <p className="italic text-gray-500">“{detalle.notaRecepcion}”</p>}
              {detalle.resolucionEntrega && (
                <p className="text-xs text-gray-500">
                  Resuelta como {(detalle.resolucionEntrega === 'FALTANTE' && Number(detalle.diferenciaEntrega) > 0
                    ? 'sobrante confirmado' : RESOLUCION_ENTREGA[detalle.resolucionEntrega]).toLowerCase()} por {detalle.entregaResueltaPorNombre} ({fmtFecha(detalle.entregaResueltaEn)})
                  {detalle.notaResolucionEntrega ? ` · «${detalle.notaResolucionEntrega}»` : ''}
                </p>
              )}
              {detalle.recibidos?.length > 0 && (
                <p className="text-xs text-gray-500">Lo registrado con la caja cerrada antes de abrir aparece en los movimientos como «Antes de abrir».</p>
              )}

              {detalle.estado === 'CERRADO' && (
                <>
                  <h4 className="font-semibold text-gray-800 pt-3">Arqueo de cierre</h4>
                  <Fila label="Efectivo esperado">{fmt(detalle.montoFinal)}</Fila>
                  <Fila label="Efectivo contado">{fmt(detalle.montoContado)}</Fila>
                  {detalle.estadoArqueo && <Fila label="Resultado"><EstadoBadge estado={detalle.estadoArqueo} /></Fila>}
                  {detalle.diferenciaEfectivo != null && <Fila label="Diferencia"><Diferencia valor={detalle.diferenciaEfectivo} /></Fila>}
                  {detalle.metodoConteo && <Fila label="Conteo">{METODO_CONTEO_LABEL[detalle.metodoConteo]}{detalle.contadoPorNombre ? ` · ${detalle.contadoPorNombre}` : ''}</Fila>}
                  {detalle.evidenciaConteoUrl && <Fila label="Evidencia"><a href={detalle.evidenciaConteoUrl} target="_blank" rel="noopener noreferrer" className="btn-chip">ver</a></Fila>}
                  <Fila label="Dejó en la caja" fuerte>{fmt(detalle.montoEntregado)}</Fila>
                  {detalle.resolucionArqueo && (
                    <p className="text-xs text-gray-500">
                      Resuelta como {RESOLUCION_ARQUEO[detalle.resolucionArqueo].toLowerCase()} por {detalle.arqueoResueltoPorNombre} ({fmtFecha(detalle.arqueoResueltoEn)})
                      {detalle.notaResolucionArqueo ? ` · «${detalle.notaResolucionArqueo}»` : ''}
                    </p>
                  )}
                </>
              )}
              {detalle.notas && <p className="italic text-gray-500 pt-2">{detalle.notas}</p>}
            </div>
            <div className="space-y-1">
              <h4 className="font-semibold text-gray-800">Ventas de tienda</h4>
              <Fila label="Efectivo">{fmt(detalle.ventasEfectivo)}</Fila>
              <Fila label="Tarjeta">{fmt(detalle.ventasTarjeta)}</Fila>
              <Fila label="Transferencia">{fmt(detalle.ventasTransferencia)}</Fila>
              <Fila label={`Total (${detalle.totalTransacciones})`} fuerte>{fmt(detalle.totalVentas)}</Fila>
              {Number(detalle.ventasCredito) > 0 && <Fila label="A crédito (fiado)">{fmt(detalle.ventasCredito)}</Fila>}
              {detalle.canceladas > 0 && <Fila label={`Canceladas (${detalle.canceladas})`} tono="text-red-600">{fmt(detalle.totalCancelado)}</Fila>}
              {(Number(detalle.abonosCreditoEfectivo) > 0 || Number(detalle.abonosCreditoTarjeta) > 0 || Number(detalle.abonosCreditoTransferencia) > 0) && (
                <>
                  <h4 className="font-semibold text-gray-800 pt-3">Abonos de crédito</h4>
                  <Fila label="Efectivo">{fmt(detalle.abonosCreditoEfectivo)}</Fila>
                  <Fila label="Tarjeta">{fmt(detalle.abonosCreditoTarjeta)}</Fila>
                  <Fila label="Transferencia">{fmt(detalle.abonosCreditoTransferencia)}</Fila>
                </>
              )}

              <h4 className="font-semibold text-gray-800 pt-3">Membresías</h4>
              <Fila label="Efectivo">{fmt(detalle.membresiasEfectivo)}</Fila>
              <Fila label="Tarjeta">{fmt(detalle.membresiasTarjeta)}</Fila>
              <Fila label="Transferencia">{fmt(detalle.membresiasTransferencia)}</Fila>
              {detalle.pagosMembresia != null && <Fila label="Pagos">{detalle.pagosMembresia}</Fila>}

              {detalle.estado === 'CERRADO' && (
                <>
                  <h4 className="font-semibold text-gray-800 pt-3">Efectivo en caja</h4>
                  <Fila label="Fondo inicial">{fmt(detalle.montoInicial)}</Fila>
                  <Fila label="Entradas">+{fmt(detalle.totalEntradas)}</Fila>
                  <Fila label="Gastos">−{fmt(detalle.gastos)}</Fila>
                  <Fila label="Retiros">−{fmt(detalle.totalRetiros)}</Fila>
                  {Number(detalle.totalReembolsos) > 0 && <Fila label="Reembolsos pagados">−{fmt(detalle.totalReembolsos)}</Fila>}
                  {Number(detalle.totalPrestamosSalida) > 0 && <Fila label="Préstamos a otras cajas">−{fmt(detalle.totalPrestamosSalida)}</Fila>}
                  {Number(detalle.totalDevoluciones) > 0 && <Fila label="Devoluciones">−{fmt(detalle.totalDevoluciones)}</Fila>}
                </>
              )}
            </div>
          </div>
          <div className="mt-4">
            <MovimientosTurno corteId={detalle.id} movimientos={detalle.movimientos} recibidos={detalle.recibidos} />
          </div>
        </Modal>
      )}
      {resolver && (
        <ResolverArqueoModal corte={resolver} personas={personas} onClose={() => setResolver(null)}
          onResuelto={() => { setResolver(null); cargar(); onCambio?.(); }} />
      )}
    </div>
  );
}
