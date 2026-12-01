import IconButton from '../../components/IconButton.jsx';
import { PencilIcon } from '../../components/icons.jsx';
import { useEffect, useState } from 'react';
import * as cajasApi from '../../api/cajasRegistradoras';
import * as sucursalesApi from '../../api/sucursales';
import { useNotify } from '../../context/NotifyContext.jsx';
import Pagination from '../../components/Pagination.jsx';
import * as cortesCajaApi from '../../api/cortesCaja';
import Modal from '../../components/Modal.jsx';
import { fmt, fmtFecha, Fila, ListaMovimientos, EstadoBadge, METODO_CONTEO_LABEL, RESOLUCION_ENTREGA } from './comun.jsx';
import MovimientosTurno from './MovimientosTurno.jsx';
import { ForzarCierreModal, MovimientoCajaCerradaModal, CajaFormModal } from './modales.jsx';
import { ResolverEntregaModal } from './resoluciones.jsx';
import { confirmarAccion } from '../../utils/confirmaciones.js';

// Pestaña "Cajas" (Encargado/Dueño): una tarjeta por caja con su estado -- en uso (cajero,
// desde cuando, efectivo esperado y "Forzar cierre"), cerrada (lo que recibira el siguiente
// turno y por que, "Retirar" y "Agregar efectivo") o cerrada por fin de dia ("Reabrir caja").
// Abajo, las ultimas entregas entre turnos con "Resolver" para las diferencias. Homologada con
// DemoPV#RegistersTab.
export default function CajasTab({ onCambio }) {
  const { notify, confirmDialog } = useNotify();
  const [cajas, setCajas] = useState(null);
  const [sucursales, setSucursales] = useState([]);
  const [personas, setPersonas] = useState([]);
  const [entregas, setEntregas] = useState({ content: [], totalPages: 0, totalElements: 0 });
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(10);
  const [forzar, setForzar] = useState(null);
  const [movCerrada, setMovCerrada] = useState(null); // { caja, tipo }
  const [editar, setEditar] = useState(null); // caja | 'nueva'
  const [resolver, setResolver] = useState(null);
  const [verTurno, setVerTurno] = useState(null); // { corte, resumen, movimientos, cajaNombre }

  // Corte en curso de una caja: fondo, cobros y movimientos del turno (DemoPV#openCutDetail).
  async function abrirTurno(c) {
    try {
      const id = c.corteAbierto.corteId;
      const [{ data: d }, { data: r }, { data: m }] = await Promise.all([
        cortesCajaApi.getCorteCaja(id), cortesCajaApi.getCorteCajaResumen(id), cortesCajaApi.listMovimientosCorte(id),
      ]);
      setVerTurno({ corte: d.data, resumen: r.data, movimientos: m.data, cajaNombre: c.nombre });
    } catch (err) {
      notify(err.response?.data?.message || 'No se pudo cargar el turno', 'error');
    }
  }

  useEffect(() => {
    cargar();
    sucursalesApi.listSucursalesActivas().then(({ data }) => setSucursales(data.data)).catch(() => {});
    cajasApi.listPersonasCaja().then(({ data }) => setPersonas(data.data)).catch(() => {});
  }, []);

  useEffect(() => { cargarEntregas(); }, [page, size]); // eslint-disable-line react-hooks/exhaustive-deps

  function cargar() {
    cajasApi.listCajasRegistradoras()
      .then(({ data }) => setCajas(data.data))
      .catch((err) => { notify(err.response?.data?.message || 'No se pudieron cargar las cajas', 'error'); setCajas([]); });
  }

  function cargarEntregas() {
    cajasApi.listEntregas(page, size).then(({ data }) => setEntregas(data.data)).catch(() => {});
  }

  function despuesDeCambio() {
    cargar();
    cargarEntregas();
    onCambio?.();
  }

  async function reabrir(c) {
    if (!(await confirmarAccion(confirmDialog,
      `¿Reabrir ${c.nombre}? Ya hizo su corte de fin de día; si la reabres se podrá volver a abrir corte en ella hoy. Los cortes que se hagan irán en su siguiente reporte.`,
      { title: 'Reabrir caja', confirmLabel: 'Sí, reabrir' }))) return;
    try {
      await cajasApi.reabrirDiaCaja(c.id);
      notify(`${c.nombre} reabierta`, 'success');
      despuesDeCambio();
    } catch (err) {
      notify(err.response?.data?.message || 'No se pudo reabrir la caja', 'error');
    }
  }

  if (cajas === null) return <p className="text-sm text-gray-400">Cargando...</p>;

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <button type="button" className="btn-primary text-sm" onClick={() => setEditar('nueva')}>+ Nueva caja</button>
      </div>
      <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
        {cajas.map((c) => (
          <div key={c.id} className={'card space-y-2 ' + (c.activo ? '' : 'opacity-60')}>
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-semibold text-gray-800">{c.nombre}</p>
                {c.sucursalNombre && <p className="text-xs text-gray-400">{c.sucursalNombre}</p>}
              </div>
              <div className="flex items-center gap-2">
                <span className={'px-2 py-0.5 rounded-full text-xs ' + (!c.activo ? 'bg-gray-100 text-gray-500'
                  : c.corteAbierto ? 'bg-emerald-100 text-emerald-700' : c.finDia ? 'bg-purple-100 text-purple-700' : 'bg-blue-100 text-blue-700')}>
                  {!c.activo ? 'Inactiva' : c.corteAbierto ? 'En uso' : c.finDia ? 'Fin de día' : 'Cerrada'}
                </span>
                <IconButton icon={PencilIcon} label="Editar caja" variant="primary" onClick={() => setEditar(c)} />
              </div>
            </div>

            {c.corteAbierto ? (
              <div className="text-sm space-y-1">
                <p className="text-gray-700">{c.corteAbierto.usuarioNombre} · corte #{c.corteAbierto.corteId}</p>
                <p className="text-xs text-gray-400">Desde {fmtFecha(c.corteAbierto.abiertoEn)}</p>
                {c.corteAbierto.efectivoEsperado != null && (
                  <p className="text-gray-700">Efectivo esperado: <strong>{fmt(c.corteAbierto.efectivoEsperado)}</strong></p>
                )}
                <button type="button" className="btn-secondary text-xs w-full mt-2" onClick={() => abrirTurno(c)}>
                  Ver movimientos del turno
                </button>
                <button type="button" className="btn-danger text-xs w-full mt-2"
                  onClick={() => setForzar({ ...c.corteAbierto, cajaNombre: c.nombre })}>
                  Forzar cierre
                </button>
              </div>
            ) : (
              <div className="text-sm space-y-1">
                <p className="text-gray-700">
                  Entrega pendiente: <strong>{c.pendiente?.monto != null ? fmt(c.pendiente.monto) : 'sin entrega previa'}</strong>
                </p>
                {c.pendiente?.ultimoCorteUsuarioNombre && (
                  <p className="text-xs text-gray-500">
                    Último turno: {c.pendiente.ultimoCorteUsuarioNombre} ({fmtFecha(c.pendiente.ultimoCorteCerradoEn)}) entregó {fmt(c.pendiente.ultimoCorteMontoEntregado)}
                  </p>
                )}
                {c.pendiente?.metodoConteo && (
                  <p className="text-xs text-gray-400">
                    {METODO_CONTEO_LABEL[c.pendiente.metodoConteo]}{c.pendiente.contadoPorNombre ? ` · ${c.pendiente.contadoPorNombre}` : ''}
                  </p>
                )}
                {c.pendiente?.movimientos?.length > 0 && (
                  <div className="pt-1">
                    <p className="text-xs font-medium text-gray-600">Movimientos con la caja cerrada:</p>
                    <ListaMovimientos movimientos={c.pendiente.movimientos} />
                  </div>
                )}
                {c.activo && c.finDia && (
                  <div className="pt-2 space-y-1">
                    <p className="text-xs text-purple-700">Hizo su corte de fin de día ({fmtFecha(c.ultimoFinDiaEn)}). Un cajero no la puede abrir hasta mañana.</p>
                    <button type="button" className="btn-secondary text-xs w-full" onClick={() => reabrir(c)}>Reabrir caja</button>
                  </div>
                )}
                {c.activo && (
                  <div className="flex gap-2 pt-2">
                    <button type="button" className="btn-secondary text-xs flex-1" disabled={!c.pendiente?.monto}
                      onClick={() => setMovCerrada({ caja: c, tipo: 'RETIRO' })}>Retirar o gasto</button>
                    <button type="button" className="btn-secondary text-xs flex-1"
                      onClick={() => setMovCerrada({ caja: c, tipo: 'FONDO' })}>Agregar efectivo</button>
                  </div>
                )}
              </div>
            )}
          </div>
        ))}
      </div>

      <div className="card overflow-x-auto">
        <h3 className="font-semibold text-gray-800 mb-2">Últimas entregas de caja</h3>
        <table className="w-full text-sm min-w-[820px]">
          <thead>
            <tr className="text-left text-gray-500 border-b border-gray-100">
              <th className="py-2">Caja</th>
              <th>Entregó</th>
              <th>Recibió</th>
              <th className="text-right">Debía recibir</th>
              <th className="text-right">Contó</th>
              <th className="pl-4">Estado</th>
            </tr>
          </thead>
          <tbody>
            {entregas.content.map((e) => {
              const dif = Number(e.diferencia ?? 0);
              return (
                <tr key={e.corteId} className="border-b border-gray-50 align-top">
                  <td className="py-2 text-gray-700">{e.cajaNombre || '—'}</td>
                  <td className="text-gray-700">{e.deUsuarioNombre || '—'}<span className="block text-[11px] text-gray-400">{fmtFecha(e.deCerradoEn)}</span></td>
                  <td className="text-gray-700">{e.aUsuarioNombre}<span className="block text-[11px] text-gray-400">{fmtFecha(e.aAbiertoEn)}</span></td>
                  <td className="text-right">{fmt(e.esperado)}</td>
                  <td className={'text-right ' + (dif !== 0 ? 'font-semibold text-red-700' : '')}>{fmt(e.recibido)}</td>
                  <td className="pl-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <EstadoBadge estado={e.estado} />
                      {dif !== 0 && <span className="text-xs text-gray-500">{dif < 0 ? '−' : '+'}{fmt(Math.abs(dif))}</span>}
                      {e.estado === 'DIFERENCIA' && (
                        <button type="button" className="btn-secondary text-xs !py-1" onClick={() => setResolver(e)}>Resolver</button>
                      )}
                    </div>
                    {e.estado === 'RESUELTA' && (
                      <p className="text-xs text-gray-500 mt-1">
                        {e.resolucion === 'FALTANTE' && dif > 0 ? 'Sobrante confirmado' : RESOLUCION_ENTREGA[e.resolucion]} · {e.resueltaPorNombre}
                        {e.notaResolucion ? ` · «${e.notaResolucion}»` : ''}
                        {e.faltanteId && <span className="block font-medium text-red-700">Faltante a cargo de {e.faltantePersonaNombre}</span>}
                      </p>
                    )}
                    {e.notaRecepcion && e.estado !== 'RESUELTA' && <p className="text-xs text-gray-500 mt-1">«{e.notaRecepcion}»</p>}
                  </td>
                </tr>
              );
            })}
            {entregas.content.length === 0 && (
              <tr><td colSpan={6} className="py-6 text-center text-gray-400">Todavía no hay entregas entre turnos</td></tr>
            )}
          </tbody>
        </table>
        <Pagination page={page} totalPages={entregas.totalPages} onChange={setPage} size={size}
          onSizeChange={(n) => { setSize(n); setPage(0); }} totalElements={entregas.totalElements} />
      </div>

      {forzar && <ForzarCierreModal corte={forzar} onClose={() => setForzar(null)} onCerrado={() => { setForzar(null); despuesDeCambio(); }} />}
      {movCerrada && (
        <MovimientoCajaCerradaModal caja={movCerrada.caja} tipo={movCerrada.tipo}
          onClose={() => setMovCerrada(null)} onRegistrado={() => { setMovCerrada(null); despuesDeCambio(); }} />
      )}
      {editar && (
        <CajaFormModal caja={editar === 'nueva' ? null : editar} sucursales={sucursales}
          onClose={() => setEditar(null)} onGuardado={() => { setEditar(null); despuesDeCambio(); }} />
      )}
      {verTurno && (
        <Modal title={`${verTurno.cajaNombre} · corte #${verTurno.corte.id}`} onClose={() => setVerTurno(null)} wide="xl">
          <div className="grid sm:grid-cols-3 gap-4 text-sm mb-4">
            <div className="space-y-1">
              <Fila label="Cajero">{verTurno.corte.usuarioNombre}</Fila>
              <Fila label="Desde">{fmtFecha(verTurno.corte.abiertoEn)}</Fila>
              <Fila label="Fondo inicial">{fmt(verTurno.resumen.montoInicial)}</Fila>
            </div>
            <div className="space-y-1">
              <Fila label="Ventas en efectivo">+{fmt(verTurno.resumen.ventasEfectivo)}</Fila>
              <Fila label="Membresías en efectivo">+{fmt(verTurno.resumen.membresiasEfectivo)}</Fila>
              <Fila label="Entradas">+{fmt(verTurno.resumen.totalEntradas)}</Fila>
            </div>
            <div className="space-y-1">
              <Fila label="Salidas">−{fmt(Number(verTurno.resumen.totalGastos) + Number(verTurno.resumen.totalRetiros)
                + Number(verTurno.resumen.totalReembolsos) + Number(verTurno.resumen.totalPrestamosSalida) + Number(verTurno.resumen.totalDevoluciones ?? 0))}</Fila>
              <Fila label="Efectivo esperado" fuerte>{fmt(verTurno.resumen.efectivoEsperado)}</Fila>
            </div>
          </div>
          <MovimientosTurno corteId={verTurno.corte.id} movimientos={verTurno.movimientos} />
        </Modal>
      )}
      {resolver && (
        <ResolverEntregaModal entrega={resolver} personas={personas} onClose={() => setResolver(null)}
          onResuelta={() => { setResolver(null); despuesDeCambio(); }} />
      )}
    </div>
  );
}
