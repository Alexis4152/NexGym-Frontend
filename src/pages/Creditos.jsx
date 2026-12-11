import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import * as creditosApi from '../api/creditos';
import AbonoModal from '../components/AbonoModal.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useNotify } from '../context/NotifyContext.jsx';
import Modal from '../components/Modal.jsx';
import IconButton from '../components/IconButton.jsx';
import BotonEscanearQr from '../components/BotonEscanearQr.jsx';
import { DollarIcon, EyeIcon, XCircleIcon } from '../components/icons.jsx';
import { confirmarAccion } from '../utils/confirmaciones.js';
import { LOCALE, tx } from '../i18n';

const fmt = (n) => `$${Number(n || 0).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const fecha = (d) => (d ? new Date(d).toLocaleString(LOCALE, { dateStyle: 'short', timeStyle: 'short' }) : '—');
const METODO = { EFECTIVO: tx('Efectivo'), TARJETA: tx('Tarjeta'), TRANSFERENCIA: tx('Transferencia') };

// Modulo "Creditos" (fiado): quien debe, cuanto y su historial; desde aqui se cobran abonos.
// Solo aparece si el centro lo activa en Configuracion del centro.
export default function Creditos() {
  const { hasPermiso, isEncargadoOSuperior, isSuperAdmin, isSupervisor } = useAuth();
  const { notify } = useNotify();
  const puedeCobrar = hasPermiso('CREDITOS_COBRAR');
  const esDueno = isSuperAdmin || isSupervisor;
  const esAdmin = isSuperAdmin || isEncargadoOSuperior;
  const [q, setQ] = useState('');
  const [resumen, setResumen] = useState(null);
  const [error, setError] = useState('');
  const [detalle, setDetalle] = useState(null);
  const [abonando, setAbonando] = useState(null); // cuenta

  function cargar(texto = q) {
    creditosApi.getResumenCreditos(texto)
      .then(({ data }) => { setResumen(data.data); setError(''); })
      .catch((err) => setError(err.response?.data?.message || tx('No se pudieron cargar los créditos')));
  }

  useEffect(() => {
    const t = setTimeout(() => cargar(q), 250);
    return () => clearTimeout(t);
  }, [q]); // eslint-disable-line react-hooks/exhaustive-deps

  async function verDetalle(alumnoId) {
    try {
      const { data } = await creditosApi.getDetalleCredito(alumnoId);
      setDetalle(data.data);
    } catch (err) {
      notify(err.response?.data?.message || tx('No se pudo cargar la cuenta'), 'error');
    }
  }

  // Escaneo con la camara: abre la cuenta del alumno del QR.
  async function escanearQrCredito(texto) {
    const qr = (texto || '').trim();
    if (!qr) return { ok: false, mensaje: tx('Código vacío') };
    try {
      const { data } = await creditosApi.getCuentaPorQr(qr);
      await verDetalle(data.data.alumnoId);
      return { ok: true, mensaje: tx('Alumno: {0}', data.data.nombre) };
    } catch {
      return { ok: false, mensaje: tx('Ningún alumno tiene ese código QR') };
    }
  }

  function despuesDeAbonar(alumnoId) {
    setAbonando(null);
    cargar();
    if (detalle) verDetalle(alumnoId);
  }

  if (error) {
    return (
      <div className="card max-w-xl">
        <p className="text-sm text-gray-700">{error}</p>
        {esAdmin && <Link to="/centro-info" className="btn-chip mt-2">{tx('Ir a Configuración del centro')}</Link>}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-gray-800">{tx('Créditos')}</h1>
          <p className="text-sm text-gray-500">{tx('Lo que deben los alumnos por compras y renovaciones a crédito.')}</p>
        </div>
        <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-2 text-right">
          <p className="text-xs font-semibold text-amber-800 uppercase tracking-wide">{tx('Por cobrar')}</p>
          <p className="text-2xl font-extrabold text-amber-800">{fmt(resumen?.totalPorCobrar)}</p>
          <p className="text-xs text-amber-700">{tx('{0} alumno(s) con deuda', resumen?.cuentas ?? 0)}</p>
        </div>
      </div>

      <div className="card">
        <div className="flex gap-2 mb-3 max-w-md">
          <input className="input flex-1" placeholder={tx('Buscar alumno o escanea su QR...')} value={q} onChange={(e) => setQ(e.target.value)} />
          <BotonEscanearQr onCodigo={escanearQrCredito} />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm min-w-[560px]">
            <thead>
              <tr className="text-left text-gray-500 border-b border-gray-100">
                <th className="py-2">{tx('Alumno')}</th>
                <th>{tx('Último movimiento')}</th>
                <th className="text-right">{tx('Debe')}</th>
                <th className="text-right">{tx('Acciones')}</th>
              </tr>
            </thead>
            <tbody>
              {(resumen?.deudores || []).map((d) => (
                <tr key={d.alumnoId} className="border-b border-gray-50">
                  <td className="py-2">
                    <div className="flex items-center gap-2">
                      {d.fotoUrl
                        ? <img src={d.fotoUrl} alt="" className="w-8 h-8 rounded-full object-cover" />
                        : <div className="w-8 h-8 rounded-full bg-brand-100 text-brand-700 flex items-center justify-center text-xs font-bold">{d.nombre.slice(0, 1)}</div>}
                      <Link to={`/alumnos/${d.alumnoId}`} className="font-medium text-gray-800 hover:underline">{d.nombre}</Link>
                    </div>
                  </td>
                  <td className="text-gray-500">{fecha(d.ultimoMovimiento)}</td>
                  <td className={'text-right font-semibold ' + (Number(d.saldo) > 0 ? 'text-amber-700' : 'text-emerald-700')}>
                    {Number(d.saldo) >= 0 ? fmt(d.saldo) : tx('{0} a favor', fmt(-d.saldo))}
                  </td>
                  <td className="text-right">
                    <div className="inline-flex gap-1.5 justify-end">
                      <IconButton icon={EyeIcon} label={tx('Ver cuenta')} variant="primary" onClick={() => verDetalle(d.alumnoId)} />
                      {puedeCobrar && Number(d.saldo) > 0 && (
                        <IconButton icon={DollarIcon} label={tx('Registrar abono')} variant="success"
                          onClick={() => setAbonando({ alumnoId: d.alumnoId, nombre: d.nombre, saldo: d.saldo })} />
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {resumen && resumen.deudores.length === 0 && (
                <tr><td colSpan={4} className="py-6 text-center text-gray-400">{q ? tx('Ningún alumno con deuda coincide') : tx('Nadie debe nada') + ' 🎉'}</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {detalle && (
        <DetalleCuenta detalle={detalle} esDueno={esDueno} puedeCobrar={puedeCobrar} esAdmin={esAdmin} onClose={() => setDetalle(null)}
          onAbonar={() => setAbonando({ alumnoId: detalle.cuenta.alumnoId, nombre: detalle.cuenta.nombre, saldo: detalle.cuenta.saldo })}
          onCambio={() => { verDetalle(detalle.cuenta.alumnoId); cargar(); }} />
      )}
      {abonando && <AbonoModal cuenta={abonando} onClose={() => setAbonando(null)} onRegistrado={() => despuesDeAbonar(abonando.alumnoId)} />}
    </div>
  );
}

function DetalleCuenta({ detalle, esDueno, puedeCobrar, esAdmin, onClose, onAbonar, onCambio }) {
  const { notify, confirmDialog } = useNotify();
  const { cuenta, movimientos } = detalle;
  const [cancelando, setCancelando] = useState(null);
  const [motivo, setMotivo] = useState('');

  async function reactivar() {
    if (!(await confirmarAccion(confirmDialog,
      tx('¿Reactivar el crédito de {0}? Debe haber pasado a administración y revisado su situación contigo.', cuenta.nombre),
      { title: tx('Reactivar crédito'), confirmLabel: tx('Sí, reactivar') }))) return;
    try {
      await creditosApi.reactivarCreditoPlazos(cuenta.alumnoId);
      notify(tx('Crédito reactivado'), 'success');
      onCambio();
    } catch (err) {
      notify(err.response?.data?.message || tx('No se pudo reactivar'), 'error');
    }
  }

  async function cancelar() {
    if (!motivo.trim()) { notify(tx('Escribe el motivo'), 'error'); return; }
    const esInteres = cancelando.tipo === 'INTERES';
    if (!(await confirmarAccion(confirmDialog, esInteres
      ? tx('¿Perdonar el interés de {0}? Se resta de su deuda.', fmt(cancelando.monto))
      : tx('¿Cancelar el abono de {0}? Se le regresa ese dinero.', fmt(cancelando.monto)),
      { title: esInteres ? tx('Perdonar interés') : tx('Cancelar abono'), confirmLabel: esInteres ? tx('Sí, perdonar') : tx('Sí, cancelar'), danger: true }))) return;
    try {
      if (esInteres) await creditosApi.perdonarInteres(cancelando.id, motivo.trim());
      else await creditosApi.cancelarAbono(cancelando.id, motivo.trim());
      notify(esInteres ? tx('Interés perdonado') : tx('Abono cancelado'), 'success');
      setCancelando(null);
      setMotivo('');
      onCambio();
    } catch (err) {
      notify(err.response?.data?.message || tx('No se pudo cancelar'), 'error');
    }
  }

  return (
    <Modal title={tx('Cuenta de {0}', cuenta.nombre)} onClose={onClose} wide="xl">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div>
          <p className="text-xs text-gray-500">{tx('Debe')}</p>
          <p className="text-3xl font-extrabold text-amber-700">{fmt(cuenta.saldo)}</p>
          {!cuenta.autorizado && <p className="text-xs font-semibold text-red-700">{tx('Sin crédito autorizado: ya no puede llevarse más a crédito')}</p>}
          {cuenta.limite != null && <p className="text-xs text-gray-500">{tx('Límite {0} · disponible {1}', fmt(cuenta.limite), fmt(cuenta.disponible))}</p>}
        </div>
        <div className="flex flex-col items-end gap-2">
          {puedeCobrar && Number(cuenta.saldo) > 0 && <button type="button" className="btn-primary" onClick={onAbonar}>{tx('Registrar abono')}</button>}
          {esDueno && cuenta.bloqueadoPlazos && <button type="button" className="btn-secondary text-sm" onClick={reactivar}>{tx('Reactivar crédito')}</button>}
        </div>
      </div>
      {cuenta.bloqueadoPlazos && (
        <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
          🔒 {tx('Crédito bloqueado: la membresía llegó al plazo máximo. Debe pasar a administración; el dueño revisa su situación y reactiva el crédito.')}
        </div>
      )}
      {!cuenta.bloqueadoPlazos && cuenta.productoVencido && (
        <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
          ⚠️ {tx('Tiene un crédito de producto vencido (no se pagó el viernes): no se le da más crédito de productos hasta que se ponga al corriente.')}
        </div>
      )}
      <div className="overflow-x-auto">
        <table className="w-full text-sm min-w-[640px]">
          <thead>
            <tr className="text-left text-gray-500 border-b border-gray-100">
              <th className="py-2">{tx('Fecha')}</th>
              <th>{tx('Movimiento')}</th>
              <th>{tx('Registró')}</th>
              <th className="text-right">{tx('Monto')}</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {movimientos.map((m) => (
              <tr key={m.id} className={'border-b border-gray-50 align-top ' + (m.cancelado ? 'opacity-50' : '')}>
                <td className="py-2 text-gray-500 whitespace-nowrap">{fecha(m.createdAt)}</td>
                <td>
                  <span className={'px-2 py-0.5 rounded-full text-xs mr-1 ' + (m.tipo === 'ABONO' ? 'bg-emerald-100 text-emerald-800' : m.tipo === 'INTERES' ? 'bg-red-100 text-red-800' : 'bg-amber-100 text-amber-800')}>
                    {m.tipo === 'CARGO' ? (m.pagoMembresiaId ? tx('Membresía') : tx('Compra')) : m.mora ? tx('Mora') : m.tipo === 'INTERES' ? tx('Interés') : `${tx('Abono')} · ${METODO[m.metodoPago] || m.metodoPago}`}
                  </span>
                  <span className="text-gray-700">{m.nota}</span>
                  {m.tipo === 'CARGO' && m.venceEl && <p className="text-xs text-gray-500">{tx('Vence el {0}', new Date(m.venceEl + 'T00:00:00').toLocaleDateString(LOCALE, { dateStyle: 'medium' }))}</p>}
                  {m.cancelado && <p className="text-xs text-red-600">{tx('Cancelado por')} {m.canceladoPorNombre}: {m.motivoCancelacion}</p>}
                </td>
                <td className="text-gray-600">{m.registradoPorNombre || tx('Sistema')}</td>
                <td className={'text-right font-semibold whitespace-nowrap ' + (m.tipo === 'ABONO' ? 'text-emerald-700' : 'text-amber-700')}>
                  {m.tipo === 'ABONO' ? '−' : '+'}{fmt(m.monto)}
                </td>
                <td className="text-right">
                  {esAdmin && puedeCobrar && m.tipo === 'ABONO' && !m.cancelado && !m.ventaId && (
                    <IconButton icon={XCircleIcon} label={tx('Cancelar abono')} variant="danger" onClick={() => { setCancelando(m); setMotivo(''); }} />
                  )}
                  {esDueno && m.tipo === 'INTERES' && !m.cancelado && !m.ventaId && !m.pagoMembresiaId && (
                    <IconButton icon={XCircleIcon} label={tx('Perdonar interés')} variant="danger" onClick={() => { setCancelando(m); setMotivo(''); }} />
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {cancelando && (
        <div className="mt-4 border border-red-200 bg-red-50 rounded-lg p-3 space-y-2">
          <p className="text-sm text-red-800">{tx(cancelando.tipo === 'INTERES' ? 'Perdonar el interés de {0} del {1}' : 'Cancelar el abono de {0} del {1}', fmt(cancelando.monto), fecha(cancelando.createdAt))}</p>
          <input className="input" maxLength={300} placeholder={tx('Motivo')} value={motivo} onChange={(e) => setMotivo(e.target.value)} />
          <div className="flex gap-2 justify-end">
            <button type="button" className="btn-secondary text-sm" onClick={() => setCancelando(null)}>{tx('No')}</button>
            <button type="button" className="btn-danger text-sm" onClick={cancelar}>{cancelando.tipo === 'INTERES' ? tx('Perdonar interés') : tx('Cancelar abono')}</button>
          </div>
        </div>
      )}
    </Modal>
  );
}
