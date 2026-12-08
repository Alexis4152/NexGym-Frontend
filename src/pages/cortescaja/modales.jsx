import { useEffect, useState } from 'react';
import * as cortesCajaApi from '../../api/cortesCaja';
import * as cajasApi from '../../api/cajasRegistradoras';
import * as cajaLibroApi from '../../api/caja';
import * as reembolsosApi from '../../api/reembolsos';
import { useNotify } from '../../context/NotifyContext.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import Modal from '../../components/Modal.jsx';
import {
  fmt, fmtFecha, Fila, ListaMovimientos, SubirComprobante, useConfirmacionMonto,
  METODO_CONTEO_LABEL, DestinoSelect, errorDestino,
} from './comun.jsx';
import { confirmarAccion, confirmarGuardado } from '../../utils/confirmaciones.js';

const errorDe = (err, def) => err.response?.data?.message || def;

// ------------------------------------------------------------------ abrir: recibir la caja
/**
 * Abrir corte RECIBIENDO una caja: muestra cuanto se debe recibir y por que (lo que entrego el
 * ultimo turno +/- movimientos con la caja cerrada), el cajero cuenta su fondo y confirma que
 * esta de acuerdo. Si no coincide, la nota es obligatoria.
 *
 * Si su fondo es menor a lo que quedo (excedente), puede registrar ese excedente como gastos o
 * retiros (bajan lo que recibe). Lo que no registre queda como diferencia al confirmar que ya
 * no va a registrar mas (homologado con DemoPV#ReceiveModal).
 */
export function AbrirCorteModal({ caja, onRefrescar, onClose, onAbierto }) {
  const { user } = useAuth();
  const { notify, confirmDialog } = useNotify();
  const conf = useConfirmacionMonto();
  const pend = caja.pendiente || {};
  const esperado = pend.monto;
  const [contado, setContado] = useState('');
  const [nota, setNota] = useState('');
  const [deAcuerdo, setDeAcuerdo] = useState(false);
  const [yaNoMas, setYaNoMas] = useState(false);
  const [cantidadesBien, setCantidadesBien] = useState(false);
  const [registrando, setRegistrando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const entregaVacia = esperado != null && Number(esperado) === 0;
  const dif = esperado != null && !entregaVacia && contado !== '' ? Math.round((Number(contado) - Number(esperado)) * 100) / 100 : null;
  // Excedente: lo que quedo y no forma parte de su fondo. Mientras pueda registrarlo como gasto o
  // retiro todavia no es una diferencia; lo es cuando confirma que ya no va a registrar mas.
  const excedente = dif != null && dif < 0 ? -dif : 0;
  const resuelto = excedente === 0 || yaNoMas;
  const difiere = dif != null && dif !== 0 && resuelto;
  const misMovimientos = (pend.movimientos || []).filter((m) => m.registradoPorId === user?.id);

  async function enviar(e) {
    e.preventDefault();
    if (contado === '') { notify('Escribe con cuánto efectivo abres', 'error'); return; }
    if (!resuelto) { notify('Registra el excedente como gasto o retiro, o confirma que ya no vas a registrar más', 'error'); return; }
    if (misMovimientos.length > 0 && !cantidadesBien) { notify('Confirma que las cantidades que registraste son correctas', 'error'); return; }
    if (difiere && !nota.trim()) { notify('Lo que contaste no coincide: escribe una nota', 'error'); return; }
    if (!deAcuerdo) { notify('Confirma que contaste el efectivo y estás de acuerdo', 'error'); return; }
    if (!(await confirmarAccion(confirmDialog,
      `¿Abrir tu corte en ${caja.nombre} recibiendo ${fmt(contado)} en efectivo?`,
      { title: 'Confirmar apertura de corte', confirmLabel: 'Sí, abrir' }))) return;
    setEnviando(true);
    try {
      await cortesCajaApi.abrirCorteCaja({
        cajaRegistradoraId: caja.id,
        montoContado: Number(contado),
        deAcuerdo: true,
        confirmacionDiferenciaGrande: conf.confirmado(contado),
        nota: nota.trim() || null,
      });
      notify(`Corte abierto en ${caja.nombre}`, 'success');
      onAbierto();
    } catch (err) {
      if (!conf.esDiferenciaGrande(err)) notify(errorDe(err, 'No se pudo abrir el corte'), 'error');
    } finally {
      setEnviando(false);
    }
  }

  if (registrando) {
    return (
      <MovimientoCajaCerradaModal caja={caja} tipo="GASTO" excedente={excedente}
        onClose={() => setRegistrando(false)}
        onRegistrado={async () => {
          await onRefrescar?.();
          setRegistrando(false);
          setYaNoMas(false);
          setCantidadesBien(false);
          conf.reiniciar();
        }} />
    );
  }

  return (
    <Modal title={`Recibir ${caja.nombre}${caja.sucursalNombre ? ` · ${caja.sucursalNombre}` : ''}`} onClose={onClose}>
      <form onSubmit={enviar} className="space-y-3">
        <div className="bg-gray-50 border border-gray-200 rounded-lg px-3 py-2 text-sm space-y-1">
          {esperado == null ? (
            <p className="text-gray-600">Esta caja todavía no tiene entrega previa: lo que cuentes será tu fondo inicial.</p>
          ) : (
            <>
              <Fila label="Debes recibir" fuerte>{fmt(esperado)}</Fila>
              {pend.ultimoCorteUsuarioNombre && (
                <p className="text-xs text-gray-500">
                  Entregó {pend.ultimoCorteUsuarioNombre} ({fmtFecha(pend.ultimoCorteCerradoEn)}): {fmt(pend.ultimoCorteMontoEntregado)}
                  {pend.ultimoCorteMetodoConteo && ` · ${METODO_CONTEO_LABEL[pend.ultimoCorteMetodoConteo]}`}
                </p>
              )}
              {pend.movimientos?.length > 0 && (
                <div className="pt-1">
                  <p className="text-xs font-medium text-gray-600">Movimientos con la caja cerrada:</p>
                  <ListaMovimientos movimientos={pend.movimientos} />
                </div>
              )}
            </>
          )}
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            {esperado != null ? '¿Con cuánto abres? Cuenta tu fondo *' : 'Fondo inicial *'}
          </label>
          <input max="9999999999.99" type="number" step="0.01" min="0" className="input" value={contado} autoFocus
            onChange={(e) => { setContado(e.target.value); setYaNoMas(false); conf.reiniciar(); }} />
          {difiere && (
            <p className="text-xs text-red-600 mt-1">Diferencia: {dif > 0 ? '+' : ''}{fmt(dif)}</p>
          )}
        </div>
        {excedente > 0 && (
          <div className="border border-amber-300 bg-amber-50 rounded-lg p-3 space-y-2">
            <div className="flex justify-between font-semibold text-amber-900 text-sm"><span>Excedente</span><span>{fmt(excedente)}</span></div>
            <p className="text-sm text-amber-900">Es lo que quedó y no forma parte de tu fondo. Si se usó o se lo llevaron, regístralo:</p>
            <button type="button" className="btn-secondary text-sm" onClick={() => setRegistrando(true)}>Registrar gasto o retiro</button>
            <label className="flex items-start gap-2 text-sm text-gray-700 cursor-pointer">
              <input type="checkbox" className="mt-0.5" checked={yaNoMas} onChange={(e) => setYaNoMas(e.target.checked)} />
              Ya no voy a registrar más gastos ni retiros. Lo que falta queda como diferencia.
            </label>
          </div>
        )}
        {resuelto && conf.campo(contado)}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Nota {difiere ? '*' : '(opcional)'}</label>
          <textarea maxLength={500} className="input" rows={2} value={nota} onChange={(e) => setNota(e.target.value)}
            placeholder={difiere ? 'Explica la diferencia (un administrador la revisará)' : ''} />
        </div>
        {misMovimientos.length > 0 && (
          <label className="flex items-start gap-2 text-sm text-gray-700 cursor-pointer">
            <input type="checkbox" className="mt-0.5" checked={cantidadesBien} onChange={(e) => setCantidadesBien(e.target.checked)} />
            Revisé las cantidades que registré como gastos y retiros, y son correctas.
          </label>
        )}
        <label className="flex items-start gap-2 text-sm text-gray-700 cursor-pointer">
          <input type="checkbox" className="mt-0.5" checked={deAcuerdo} onChange={(e) => setDeAcuerdo(e.target.checked)} />
          <span>Conté el efectivo y recibo la caja con <strong>{contado !== '' ? fmt(contado) : '—'}</strong>. Estoy de acuerdo.</span>
        </label>
        <button className="btn-primary w-full" disabled={enviando || (conf.pidiendo && !conf.confirmado(contado))}>
          {enviando ? 'Abriendo...' : 'Abrir corte'}
        </button>
      </form>
    </Modal>
  );
}

// ------------------------------------------------------------------ cerrar con arqueo
/** Cierre con arqueo: el cajero cuenta el efectivo; queda en la caja para el siguiente turno. */
export function CerrarCorteModal({ corte, resumen, finDeDia = false, onClose, onCerrado }) {
  const { notify, confirmDialog } = useNotify();
  const conf = useConfirmacionMonto();
  const [contado, setContado] = useState('');
  const [notas, setNotas] = useState('');
  const [enviando, setEnviando] = useState(false);
  const ciego = resumen.efectivoEsperado == null;
  const esperado = Number(resumen.efectivoEsperado ?? 0);
  const difiere = !ciego && contado !== '' && Number(contado) !== esperado;

  async function enviar(e) {
    e.preventDefault();
    if (contado === '') { notify('Escribe cuánto efectivo contaste', 'error'); return; }
    if (difiere && !notas.trim()) { notify('El efectivo no cuadra: escribe una nota', 'error'); return; }
    const caja = corte.cajaNombre || 'la caja';
    if (!conf.pidiendo) {
      const ok = await confirmDialog(finDeDia
        ? `¿Hacer el corte de fin de día con ${fmt(contado)} contados? Se enviará el reporte del día de ${caja} y la caja no se podrá volver a abrir hasta mañana.`
        : `¿Cerrar el corte con ${fmt(contado)} contados? Ese efectivo queda en la caja para el siguiente turno.`, { danger: true });
      if (!ok) return;
      // Fin de día: segunda confirmación, porque bloquea la caja y manda el reporte.
      if (finDeDia && !(await confirmDialog(
        `Confirma de nuevo: ${caja} quedará CERRADA hasta mañana y se enviará el reporte del día. Esta acción no se puede deshacer.`,
        { danger: true }))) return;
    }
    setEnviando(true);
    try {
      const payload = {
        montoContado: Number(contado),
        notas: notas.trim() || null,
        confirmacionDiferenciaGrande: conf.confirmado(contado),
      };
      const { data } = finDeDia
        ? await cortesCajaApi.finDeDiaCorte(corte.id, payload)
        : await cortesCajaApi.cerrarCorteCaja(corte.id, payload);
      if (finDeDia) notify('Corte de fin de día realizado; se envió el reporte del día', 'success');
      onCerrado(data.data);
    } catch (err) {
      if (!conf.esDiferenciaGrande(err)) notify(errorDe(err, 'No se pudo cerrar el corte'), 'error');
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Modal title={finDeDia ? 'Corte de fin de día (arqueo)' : 'Cerrar corte (arqueo)'} onClose={onClose}>
      <form onSubmit={enviar} className="space-y-3">
        <div className="bg-gray-50 border border-gray-200 rounded-lg px-3 py-2 text-sm space-y-1">
          <Fila label="Fondo inicial">{fmt(resumen.montoInicial)}</Fila>
          {!ciego && <Fila label="Ventas en efectivo">{fmt(resumen.ventasEfectivo)}</Fila>}
          {!ciego && <Fila label="Membresías en efectivo">{fmt(resumen.membresiasEfectivo)}</Fila>}
          {!ciego && Number(resumen.abonosCreditoEfectivo) > 0 && <Fila label="Abonos de crédito en efectivo">+{fmt(resumen.abonosCreditoEfectivo)}</Fila>}
          <Fila label="Entradas">+{fmt(resumen.totalEntradas)}</Fila>
          <Fila label="Gastos">−{fmt(resumen.totalGastos)}</Fila>
          <Fila label="Retiros">−{fmt(resumen.totalRetiros)}</Fila>
          {Number(resumen.totalReembolsos) > 0 && <Fila label="Reembolsos pagados">−{fmt(resumen.totalReembolsos)}</Fila>}
          {Number(resumen.totalPrestamosSalida) > 0 && <Fila label="Préstamos a otras cajas">−{fmt(resumen.totalPrestamosSalida)}</Fila>}
          {Number(resumen.totalDevoluciones) > 0 && <Fila label="Devoluciones">−{fmt(resumen.totalDevoluciones)}</Fila>}
          {ciego
            ? <p className="text-xs text-gray-500 pt-1">Conteo ciego: verás cuánto debía haber después de cerrar.</p>
            : <Fila label="Efectivo esperado" fuerte>{fmt(resumen.efectivoEsperado)}</Fila>}
        </div>
        {/* Movimientos del turno que NO son efectivo (transferencia/tarjeta de POS, apartados
            liquidados, membresías y abonos) y las cancelaciones: no cambian el efectivo contado,
            pero quedan a la vista al cerrar el corte. */}
        {(() => {
          const noEfectivo = [
            ['Ventas con tarjeta', resumen.ventasTarjeta],
            ['Ventas por transferencia', resumen.ventasTransferencia],
            ['Membresías con tarjeta', resumen.membresiasTarjeta],
            ['Membresías por transferencia', resumen.membresiasTransferencia],
            ['Abonos de crédito con tarjeta', resumen.abonosCreditoTarjeta],
            ['Abonos de crédito por transferencia', resumen.abonosCreditoTransferencia],
          ].filter(([, v]) => Number(v) > 0);
          const hayCancel = Number(resumen.canceladas) > 0;
          if (noEfectivo.length === 0 && !hayCancel) return null;
          return (
            <div className="bg-gray-50 border border-gray-200 rounded-lg px-3 py-2 text-sm space-y-1">
              <p className="font-semibold text-gray-700">Otros movimientos del turno</p>
              <p className="text-xs text-gray-500 -mt-1">No entran al efectivo contado; quedan registrados en el corte.</p>
              {noEfectivo.map(([label, v]) => <Fila key={label} label={label}>{fmt(v)}</Fila>)}
              {hayCancel && <Fila label={`Cancelaciones del turno (${resumen.canceladas})`} tono="text-red-600">{fmt(resumen.totalCancelado)}</Fila>}
            </div>
          );
        })()}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Efectivo contado en la caja *</label>
          <input max="9999999999.99" type="number" step="0.01" min="0" className="input" value={contado} autoFocus
            onChange={(e) => { setContado(e.target.value); conf.reiniciar(); }} />
          {difiere && <p className="text-xs text-red-600 mt-1">Diferencia: {Number(contado) > esperado ? '+' : ''}{fmt(Number(contado) - esperado)}</p>}
        </div>
        {conf.campo(contado)}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Notas {difiere ? '*' : '(opcional)'}</label>
          <textarea maxLength={300} className="input" rows={2} value={notas} onChange={(e) => setNotas(e.target.value)} />
        </div>
        {finDeDia && (
          <div className="bg-red-50 border border-red-200 rounded-lg px-3 py-2 text-sm text-red-900 space-y-1">
            <p className="font-semibold">Este es el último corte del día de {corte.cajaNombre || 'esta caja'}.</p>
            <p>Se enviará un correo con el Excel de los cortes de hoy de esta caja a los destinatarios configurados, y no se podrá volver a abrir hasta mañana (salvo que un administrador la reabra). Lo contado se queda en la caja.</p>
          </div>
        )}
        <button className="btn-danger w-full" disabled={enviando || (conf.pidiendo && !conf.confirmado(contado))}>
          {enviando ? 'Cerrando...' : finDeDia ? 'Hacer corte de fin de día' : 'Cerrar corte'}
        </button>
      </form>
    </Modal>
  );
}

// ------------------------------------------------------------------ movimientos del turno
const TIPOS = {
  salida: [
    { value: 'GASTO', label: 'Gasto' },
    { value: 'RETIRO', label: 'Retiro (solo administradores)', soloAdmin: true },
    { value: 'REEMBOLSO', label: 'Pagar un reembolso pendiente' },
    { value: 'PRESTAMO_SALIDA', label: 'Préstamo a otra caja' },
  ],
  entrada: [
    { value: 'FONDO', label: 'Entrada de cambio / fondo extra' },
    { value: 'APORTE', label: 'Aporte (alguien puso dinero de su bolsa)' },
    { value: 'PRESTAMO_ENTRADA', label: 'Préstamo recibido de otra caja' },
  ],
};

/** Registrar una entrada o salida de efectivo dentro del corte abierto. */
export function MovimientoCorteModal({ corte, grupo, esAdmin, cajas, onClose, onRegistrado }) {
  const { notify, confirmDialog } = useNotify();
  const opciones = TIPOS[grupo].filter((t) => !t.soloAdmin || esAdmin);
  const [form, setForm] = useState({ tipo: opciones[0].value, monto: '', concepto: '', categoriaId: '', destino: '', destinoOtro: '', personaId: '', cajaContraparteId: '', referencia: '', comprobanteUrl: null, reembolsoId: '' });
  const [categorias, setCategorias] = useState([]);
  const [personas, setPersonas] = useState([]);
  const [reembolsos, setReembolsos] = useState(null);
  const [enviando, setEnviando] = useState(false);
  const otrasCajas = (cajas || []).filter((c) => c.id !== corte.cajaId);
  const esReembolso = form.tipo === 'REEMBOLSO';
  const reembolso = (reembolsos || []).find((r) => String(r.id) === String(form.reembolsoId));
  // Un pago de reembolso es siempre por el monto completo del reembolso elegido.
  const monto = esReembolso ? (reembolso ? Number(reembolso.monto) : 0) : Number(form.monto || 0);

  useEffect(() => {
    cajaLibroApi.listCategoriasMovimiento('EGRESO').then(({ data }) => setCategorias(data.data)).catch(() => setCategorias([]));
    cajasApi.listPersonasCaja().then(({ data }) => setPersonas(data.data)).catch(() => {});
    if (grupo === 'salida') {
      reembolsosApi.listReembolsos('PENDIENTE', 0, 100).then(({ data }) => setReembolsos(data.data.content)).catch(() => setReembolsos([]));
    }
  }, [grupo]);

  const set = (campo, valor) => setForm((f) => ({ ...f, [campo]: valor }));

  async function enviar(e) {
    e.preventDefault();
    if (esReembolso && !reembolso) { notify('Elige el reembolso a pagar', 'error'); return; }
    if (!esReembolso && (!form.monto || Number(form.monto) <= 0)) { notify('Captura un monto mayor a cero', 'error'); return; }
    if (form.tipo === 'APORTE' && !form.personaId) { notify('Indica quién puso el dinero', 'error'); return; }
    if (form.tipo === 'APORTE' && !form.concepto.trim()) { notify('Escribe el motivo del aporte', 'error'); return; }
    if (form.tipo === 'RETIRO') {
      const errDestino = errorDestino(form.destino, form.destinoOtro);
      if (errDestino) { notify(errDestino, 'error'); return; }
    }
    const tipoLabel = opciones.find((t) => t.value === form.tipo)?.label.replace(/ \(.*\)$/, '') || form.tipo;
    const msg = esReembolso
      ? `¿Pagar ${fmt(monto)} a ${reembolso.personaNombre} con efectivo de la caja?`
      : `¿Registrar ${tipoLabel.toLowerCase()} por ${fmt(monto)}?`;
    if (!(await confirmarAccion(confirmDialog, msg,
      { title: 'Confirmar movimiento de efectivo', confirmLabel: 'Sí, registrar' }))) return;
    setEnviando(true);
    try {
      await cortesCajaApi.registrarMovimientoCorte(corte.id, {
        tipo: form.tipo,
        monto: esReembolso ? null : Number(form.monto),
        concepto: form.concepto.trim() || null,
        categoriaId: form.tipo === 'GASTO' ? (form.categoriaId ? Number(form.categoriaId) : null) : null,
        destino: form.tipo === 'RETIRO' ? form.destino || null : null,
        destinoOtro: form.tipo === 'RETIRO' && form.destino === 'OTRO' ? form.destinoOtro.trim() : null,
        personaId: (form.tipo === 'RETIRO' || form.tipo === 'APORTE') && form.personaId ? Number(form.personaId) : null,
        cajaContraparteId: form.tipo.startsWith('PRESTAMO') && form.cajaContraparteId ? Number(form.cajaContraparteId) : null,
        referencia: form.referencia.trim() || null,
        comprobanteUrl: form.comprobanteUrl,
        reembolsoId: esReembolso ? Number(form.reembolsoId) : null,
      });
      notify('Movimiento registrado', 'success');
      onRegistrado();
    } catch (err) {
      notify(errorDe(err, 'No se pudo registrar el movimiento'), 'error');
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Modal title={grupo === 'salida' ? 'Registrar salida de efectivo' : 'Registrar entrada de efectivo'} onClose={onClose}>
      <form onSubmit={enviar} className="space-y-3">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Tipo</label>
          <select className="input" value={form.tipo} onChange={(e) => set('tipo', e.target.value)}>
            {opciones.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
        </div>
        {esReembolso ? (
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Reembolso a pagar *</label>
            {reembolsos === null ? <p className="text-xs text-gray-400">Cargando...</p>
              : reembolsos.length === 0 ? <p className="text-sm text-gray-500">No hay reembolsos pendientes.</p> : (
                <select className="input" value={form.reembolsoId} onChange={(e) => set('reembolsoId', e.target.value)}>
                  <option value="">Selecciona...</option>
                  {reembolsos.map((r) => (
                    <option key={r.id} value={r.id}>{r.personaNombre} · {fmt(r.monto)}{r.motivo ? ` · ${r.motivo}` : ''}</option>
                  ))}
                </select>
              )}
            {reembolso && <p className="text-xs text-gray-500 mt-1">Se paga completo: {fmt(reembolso.monto)} a {reembolso.personaNombre}.</p>}
          </div>
        ) : (
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Monto *</label>
            <input max="9999999999.99" type="number" step="0.01" min="0" className="input" value={form.monto} onChange={(e) => set('monto', e.target.value)} autoFocus />
          </div>
        )}
        {form.tipo === 'APORTE' && (
          <>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">¿Quién puso el dinero? *</label>
              <select className="input" value={form.personaId} onChange={(e) => set('personaId', e.target.value)}>
                <option value="">Selecciona...</option>
                {personas.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Motivo *</label>
              <input className="input" maxLength={150} value={form.concepto} onChange={(e) => set('concepto', e.target.value)} placeholder="Ej. faltaba cambio para dar a un cliente" />
              <p className="text-xs text-gray-400 mt-1">Queda como reembolso pendiente: el centro le debe ese dinero a la persona hasta que se le pague.</p>
            </div>
          </>
        )}
        {form.tipo === 'GASTO' && (
          <>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Concepto *</label>
              <input className="input" maxLength={150} value={form.concepto} onChange={(e) => set('concepto', e.target.value)} placeholder="Ej. garrafones de agua" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Categoría del gasto *</label>
              <select className="input" value={form.categoriaId} onChange={(e) => set('categoriaId', e.target.value)}>
                <option value="">Selecciona...</option>
                {categorias.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
              </select>
              <p className="text-xs text-gray-400 mt-1">También se registra como egreso en Caja. Sin comprobante queda pendiente de aprobación.</p>
            </div>
            <SubirComprobante url={form.comprobanteUrl} onSubido={(u) => set('comprobanteUrl', u)} />
          </>
        )}
        {form.tipo === 'RETIRO' && (
          <>
            <DestinoSelect value={form.destino} onChange={(v) => set('destino', v)} otro={form.destinoOtro} onOtroChange={(v) => set('destinoOtro', v)} />
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">¿Quién se lleva el dinero?</label>
              <select className="input" value={form.personaId} onChange={(e) => set('personaId', e.target.value)}>
                <option value="">Yo</option>
                {personas.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Referencia (opcional)</label>
              <input className="input" maxLength={100} value={form.referencia} onChange={(e) => set('referencia', e.target.value)} placeholder="Ej. folio del depósito" />
            </div>
          </>
        )}
        {form.tipo.startsWith('PRESTAMO') && (
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">{form.tipo === 'PRESTAMO_SALIDA' ? 'Caja a la que prestas' : 'Caja que te presta'} *</label>
            <select className="input" value={form.cajaContraparteId} onChange={(e) => set('cajaContraparteId', e.target.value)}>
              <option value="">Selecciona...</option>
              {otrasCajas.map((c) => <option key={c.id} value={c.id}>{c.nombre}{c.sucursalNombre ? ` · ${c.sucursalNombre}` : ''}</option>)}
            </select>
            <p className="text-xs text-gray-400 mt-1">La otra caja registra su lado por separado.</p>
          </div>
        )}
        {form.tipo === 'FONDO' && (
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Motivo (opcional)</label>
            <input className="input" maxLength={150} value={form.concepto} onChange={(e) => set('concepto', e.target.value)} placeholder="Ej. cambio en monedas" />
          </div>
        )}
        <button className="btn-primary w-full" disabled={enviando}>{enviando ? 'Registrando...' : 'Registrar'}</button>
      </form>
    </Modal>
  );
}

// ------------------------------------------------------------------ cierre forzado
/** Forzar el cierre del corte de otro (se fue sin cerrar), indicando como se conto. */
export function ForzarCierreModal({ corte, onClose, onCerrado }) {
  const { notify, confirmDialog } = useNotify();
  const [form, setForm] = useState({ metodoConteo: 'ADMIN_PRESENCIAL', montoContado: '', reportadoPorId: '', evidenciaUrl: null, motivo: '' });
  const [personas, setPersonas] = useState([]);
  const [enviando, setEnviando] = useState(false);
  useEffect(() => { cajasApi.listPersonasCaja().then(({ data }) => setPersonas(data.data)).catch(() => {}); }, []);
  const set = (campo, valor) => setForm((f) => ({ ...f, [campo]: valor }));
  const pideMonto = form.metodoConteo !== 'NO_CONTADO';

  async function enviar(e) {
    e.preventDefault();
    if (!form.motivo.trim()) { notify('Escribe el motivo', 'error'); return; }
    if (pideMonto && form.montoContado === '') { notify('Captura cuánto efectivo se contó', 'error'); return; }
    const ok = await confirmDialog(`¿Forzar el cierre del corte de ${corte.usuarioNombre}?`, { danger: true });
    if (!ok) return;
    setEnviando(true);
    try {
      await cortesCajaApi.forzarCierreCorte(corte.corteId ?? corte.id, {
        metodoConteo: form.metodoConteo,
        montoContado: pideMonto ? Number(form.montoContado) : null,
        reportadoPorId: form.metodoConteo === 'REPORTADO_REMOTO' && form.reportadoPorId ? Number(form.reportadoPorId) : null,
        evidenciaUrl: form.evidenciaUrl,
        motivo: form.motivo.trim(),
      });
      notify('Corte cerrado', 'success');
      onCerrado();
    } catch (err) {
      notify(errorDe(err, 'No se pudo cerrar el corte'), 'error');
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Modal title={`Forzar cierre · ${corte.usuarioNombre}`} onClose={onClose}>
      <form onSubmit={enviar} className="space-y-3">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">¿Cómo se contó el efectivo?</label>
          <select className="input" value={form.metodoConteo} onChange={(e) => set('metodoConteo', e.target.value)}>
            <option value="ADMIN_PRESENCIAL">Lo conté yo en persona</option>
            <option value="REPORTADO_REMOTO">Me lo reportó el cajero a distancia</option>
            <option value="NO_CONTADO">Nadie lo contó (se entrega el esperado)</option>
          </select>
        </div>
        {pideMonto && (
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Efectivo contado *</label>
            <input max="9999999999.99" type="number" step="0.01" min="0" className="input" value={form.montoContado} onChange={(e) => set('montoContado', e.target.value)} />
          </div>
        )}
        {form.metodoConteo === 'REPORTADO_REMOTO' && (
          <>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">¿Quién lo reportó? *</label>
              <select className="input" value={form.reportadoPorId} onChange={(e) => set('reportadoPorId', e.target.value)}>
                <option value="">Selecciona...</option>
                {personas.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
              </select>
            </div>
            <SubirComprobante etiqueta="Evidencia (foto del conteo, opcional)" url={form.evidenciaUrl} onSubido={(u) => set('evidenciaUrl', u)} />
          </>
        )}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Motivo *</label>
          <input className="input" maxLength={200} value={form.motivo} onChange={(e) => set('motivo', e.target.value)} placeholder="Ej. el cajero se fue sin cerrar" />
        </div>
        <button className="btn-danger w-full" disabled={enviando}>{enviando ? 'Cerrando...' : 'Forzar cierre'}</button>
      </form>
    </Modal>
  );
}

// ------------------------------------------------------------------ caja cerrada
/**
 * Movimiento de efectivo con la caja cerrada (entre turnos). Ajusta lo que recibira quien la
 * abra; si el admin cuenta lo que queda, la entrega pasa a ser su conteo.
 *
 * Con `excedente` se abre al recibir la caja (DemoPV#ClosedMovementModal): solo gasto o retiro,
 * hasta ese monto (lo que quedo y no forma parte del fondo de quien la recibe). Se avisa por
 * correo a los destinatarios del reporte de caja.
 */
export function MovimientoCajaCerradaModal({ caja, tipo: tipoInicial, excedente, onClose, onRegistrado }) {
  const { notify, confirmDialog } = useNotify();
  const recibiendo = excedente != null;
  const actual = Number(caja.pendiente?.monto ?? 0);
  const [tipo, setTipo] = useState(tipoInicial);
  const [form, setForm] = useState({
    monto: '', concepto: '', categoriaId: '', destino: '', destinoOtro: '', personaId: '', referencia: '',
    comprobanteUrl: null, contar: false, restanteContado: '',
  });
  const [categorias, setCategorias] = useState([]);
  const [personas, setPersonas] = useState([]);
  const [enviando, setEnviando] = useState(false);
  const set = (campo, valor) => setForm((f) => ({ ...f, [campo]: valor }));
  const esGasto = tipo === 'GASTO';
  const esSalida = tipo === 'RETIRO' || esGasto;
  const disponible = recibiendo ? excedente : actual;
  const monto = Number(form.monto || 0);
  const restante = esSalida ? actual - monto : actual + monto;
  const excede = esSalida && monto > disponible;
  const pestanas = recibiendo
    ? [{ v: 'GASTO', l: 'Gasto' }, { v: 'RETIRO', l: 'Retiro' }]
    : [{ v: 'RETIRO', l: 'Retirar' }, { v: 'GASTO', l: 'Gasto' }, { v: 'FONDO', l: 'Agregar efectivo' }];

  useEffect(() => {
    cajaLibroApi.listCategoriasMovimiento('EGRESO').then(({ data }) => setCategorias(data.data)).catch(() => setCategorias([]));
    // Al recibir, solo quien maneja caja (admin, dueño o con permiso de abrir caja) puede ser responsable.
    cajasApi.listPersonasCaja()
      .then(({ data }) => setPersonas(recibiendo ? data.data.filter((p) => p.manejaCaja !== false) : data.data))
      .catch(() => {});
  }, [recibiendo]);

  async function enviar(e) {
    e.preventDefault();
    if (!form.monto || monto <= 0) { notify('Captura un monto mayor a cero', 'error'); return; }
    if (excede) { notify(recibiendo ? `El excedente es de ${fmt(disponible)}` : `Solo hay ${fmt(actual)} en la caja`, 'error'); return; }
    if (tipo === 'RETIRO') {
      const err = errorDestino(form.destino, form.destinoOtro);
      if (err) { notify(err, 'error'); return; }
    }
    if (esGasto && !form.concepto.trim()) { notify('Escribe el concepto del gasto', 'error'); return; }
    if (esGasto && !form.categoriaId) { notify('Elige la categoría del gasto', 'error'); return; }
    if (recibiendo && !form.personaId) { notify(esGasto ? 'Indica quién hizo el gasto' : 'Indica quién retiró', 'error'); return; }
    const msg = recibiendo
      ? `¿Registrar ${esGasto ? 'el gasto' : 'el retiro'} de ${fmt(monto)}? Se avisará por correo a quienes reciben el reporte de caja.`
      : `¿${tipo === 'FONDO' ? 'Agregar' : esGasto ? 'Registrar un gasto de' : 'Retirar'} ${fmt(monto)} ${tipo === 'FONDO' ? 'a' : 'de'} ${caja.nombre}? Quedarán ${fmt(form.contar && form.restanteContado !== '' ? form.restanteContado : restante)}.`;
    if (!(await confirmarAccion(confirmDialog, msg,
      { title: 'Confirmar movimiento de efectivo', confirmLabel: 'Sí, registrar' }))) return;
    setEnviando(true);
    try {
      await cajasApi.movimientoCajaCerrada(caja.id, {
        tipo,
        monto,
        concepto: form.concepto.trim() || null,
        categoriaId: esGasto ? Number(form.categoriaId) : null,
        destino: tipo === 'RETIRO' ? form.destino : null,
        destinoOtro: tipo === 'RETIRO' && form.destino === 'OTRO' ? form.destinoOtro.trim() : null,
        personaId: esSalida && form.personaId ? Number(form.personaId) : null,
        referencia: form.referencia.trim() || null,
        comprobanteUrl: esGasto ? form.comprobanteUrl : null,
        restanteContado: !recibiendo && form.contar && form.restanteContado !== '' ? Number(form.restanteContado) : null,
      });
      notify(esGasto ? 'Gasto registrado' : tipo === 'RETIRO' ? 'Retiro registrado' : 'Entrada registrada', 'success');
      onRegistrado();
    } catch (err) {
      notify(errorDe(err, 'No se pudo registrar'), 'error');
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Modal title={recibiendo ? 'Registrar gasto o retiro' : `${caja.nombre} (cerrada)`} onClose={onClose}>
      <form onSubmit={enviar} className="space-y-3">
        <p className="text-sm text-gray-600">
          {recibiendo
            ? 'De lo que quedó en la caja y no forma parte de tu fondo.'
            : 'Movimiento entre turnos: lo verá quien abra la caja al recibirla.'}
        </p>
        <div role="tablist" className={'grid gap-1 p-1 bg-gray-100 rounded-lg ' + (pestanas.length === 3 ? 'grid-cols-3' : 'grid-cols-2')}>
          {pestanas.map((p) => (
            <button key={p.v} type="button" role="tab" aria-selected={tipo === p.v} onClick={() => setTipo(p.v)}
              className={'py-1.5 rounded-md text-sm font-medium ' + (tipo === p.v ? 'bg-white shadow text-gray-900' : 'text-gray-600')}>
              {p.l}
            </button>
          ))}
        </div>
        <div className="flex justify-between bg-gray-50 rounded-lg px-3 py-2 text-sm">
          <span className="text-gray-600">{recibiendo ? 'Excedente' : 'Pendiente de entregar'}</span>
          <strong>{fmt(disponible)}</strong>
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            {esGasto ? 'Monto del gasto *' : tipo === 'RETIRO' ? 'Monto a retirar *' : 'Monto a agregar *'}
          </label>
          <input max="9999999999.99" type="number" step="0.01" min="0" className="input" value={form.monto} onChange={(e) => set('monto', e.target.value)} autoFocus />
          {excede && <p className="text-xs text-red-600 mt-1">{recibiendo ? `El excedente es de ${fmt(disponible)}.` : `Solo hay ${fmt(actual)} en la caja.`}</p>}
          {!recibiendo && form.monto && !excede && <p className="text-xs text-gray-500 mt-1">Quedarán {fmt(restante)}</p>}
        </div>
        {tipo === 'RETIRO' && (
          <DestinoSelect value={form.destino} onChange={(v) => set('destino', v)} otro={form.destinoOtro} onOtroChange={(v) => set('destinoOtro', v)} />
        )}
        {esGasto && (
          <>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Concepto *</label>
              <input className="input" maxLength={150} value={form.concepto} onChange={(e) => set('concepto', e.target.value)} placeholder="Ej. garrafones de agua" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Categoría del gasto *</label>
              <select className="input" value={form.categoriaId} onChange={(e) => set('categoriaId', e.target.value)}>
                <option value="">Selecciona...</option>
                {categorias.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
              </select>
              <p className="text-xs text-gray-400 mt-1">También se registra como egreso en Caja. Sin comprobante queda pendiente de aprobación.</p>
            </div>
          </>
        )}
        {esSalida && (
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">{esGasto ? '¿Quién hizo el gasto?' : '¿Quién retira?'}{recibiendo ? ' *' : ''}</label>
              <select className="input" value={form.personaId} onChange={(e) => set('personaId', e.target.value)}>
                <option value="">{recibiendo ? 'Selecciona...' : 'Yo'}</option>
                {personas.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Referencia (opcional)</label>
              <input className="input" maxLength={100} value={form.referencia} onChange={(e) => set('referencia', e.target.value)} placeholder="Folio, sobre..." />
            </div>
          </div>
        )}
        {esGasto && <SubirComprobante url={form.comprobanteUrl} onSubido={(u) => set('comprobanteUrl', u)} />}
        {tipo === 'FONDO' && (
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Motivo (opcional)</label>
            <input className="input" maxLength={150} value={form.concepto} onChange={(e) => set('concepto', e.target.value)} placeholder="Ej. cambio para el día" />
          </div>
        )}
        {!recibiendo && (
          <>
            <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
              <input type="checkbox" checked={form.contar} onChange={(e) => set('contar', e.target.checked)} />
              Conté lo que queda en la caja
            </label>
            {form.contar && (
              <input max="9999999999.99" type="number" step="0.01" min="0" className="input" placeholder="Lo que quedó contado" value={form.restanteContado}
                onChange={(e) => set('restanteContado', e.target.value)} />
            )}
          </>
        )}
        <button className={(esSalida ? 'btn-danger' : 'btn-primary') + ' w-full'} disabled={enviando || excede}>
          {enviando ? 'Registrando...' : esGasto ? 'Registrar gasto' : tipo === 'RETIRO' ? 'Registrar retiro' : 'Agregar efectivo'}
        </button>
      </form>
    </Modal>
  );
}

/** Alta o edicion de una caja. */
export function CajaFormModal({ caja, sucursales, onClose, onGuardado }) {
  const { notify, confirmDialog } = useNotify();
  const [nombre, setNombre] = useState(caja?.nombre || '');
  const [sucursalId, setSucursalId] = useState(caja?.sucursalId || (sucursales.length === 1 ? sucursales[0].id : ''));
  const [activo, setActivo] = useState(caja ? caja.activo : true);
  const [enviando, setEnviando] = useState(false);

  async function enviar(e) {
    e.preventDefault();
    if (!(await confirmarGuardado(confirmDialog, { editando: !!caja, que: 'la caja', nombre }))) return;
    setEnviando(true);
    try {
      if (caja) await cajasApi.updateCajaRegistradora(caja.id, { nombre, activo });
      else await cajasApi.createCajaRegistradora({ nombre, sucursalId: sucursalId ? Number(sucursalId) : null });
      notify(caja ? 'Caja actualizada' : 'Caja creada', 'success');
      onGuardado();
    } catch (err) {
      notify(errorDe(err, 'No se pudo guardar la caja'), 'error');
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Modal title={caja ? `Editar ${caja.nombre}` : 'Nueva caja'} onClose={onClose}>
      <form onSubmit={enviar} className="space-y-3">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Nombre *</label>
          <input className="input" maxLength={60} value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Ej. Caja 2" />
        </div>
        {!caja && sucursales.length > 0 && (
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Sucursal *</label>
            <select className="input" value={sucursalId} onChange={(e) => setSucursalId(e.target.value)}>
              <option value="">Selecciona...</option>
              {sucursales.map((s) => <option key={s.id} value={s.id}>{s.nombre}</option>)}
            </select>
          </div>
        )}
        {caja && (
          <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
            <input type="checkbox" checked={activo} onChange={(e) => setActivo(e.target.checked)} /> Caja activa
          </label>
        )}
        <button className="btn-primary w-full" disabled={enviando || !nombre.trim()}>{enviando ? 'Guardando...' : 'Guardar'}</button>
      </form>
    </Modal>
  );
}
