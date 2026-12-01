import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import * as creditosApi from '../api/creditos';
import * as cortesCajaApi from '../api/cortesCaja';
import { useAuth } from '../context/AuthContext.jsx';
import { useNotify } from '../context/NotifyContext.jsx';
import Modal from '../components/Modal.jsx';
import IconButton from '../components/IconButton.jsx';
import { DollarIcon, EyeIcon, XCircleIcon } from '../components/icons.jsx';
import { confirmarAccion } from '../utils/confirmaciones.js';

const fmt = (n) => `$${Number(n || 0).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const fecha = (d) => (d ? new Date(d).toLocaleString('es-MX', { dateStyle: 'short', timeStyle: 'short' }) : '—');
const METODO = { EFECTIVO: 'Efectivo', TARJETA: 'Tarjeta', TRANSFERENCIA: 'Transferencia' };
const METODOS_ABONO = [
  { value: 'EFECTIVO', label: '💵 Efectivo' },
  { value: 'TARJETA', label: '💳 Tarjeta' },
  { value: 'TRANSFERENCIA', label: '🏦 Transfer.' },
];

// Modulo "Creditos" (fiado): quien debe, cuanto y su historial; desde aqui se cobran abonos.
// Solo aparece si el centro lo activa en Configuracion del centro.
export default function Creditos() {
  const { hasPermiso, isEncargadoOSuperior, isSuperAdmin } = useAuth();
  const { notify } = useNotify();
  const puedeCobrar = hasPermiso('CREDITOS_COBRAR');
  const esAdmin = isSuperAdmin || isEncargadoOSuperior;
  const [q, setQ] = useState('');
  const [resumen, setResumen] = useState(null);
  const [error, setError] = useState('');
  const [detalle, setDetalle] = useState(null);
  const [abonando, setAbonando] = useState(null); // cuenta

  function cargar(texto = q) {
    creditosApi.getResumenCreditos(texto)
      .then(({ data }) => { setResumen(data.data); setError(''); })
      .catch((err) => setError(err.response?.data?.message || 'No se pudieron cargar los créditos'));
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
      notify(err.response?.data?.message || 'No se pudo cargar la cuenta', 'error');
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
        {esAdmin && <Link to="/centro-info" className="text-sm text-brand-600 hover:underline mt-2 inline-block">Ir a Configuración del centro</Link>}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-gray-800">Créditos</h1>
          <p className="text-sm text-gray-500">Lo que deben los alumnos por compras a crédito en el punto de venta.</p>
        </div>
        <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-2 text-right">
          <p className="text-xs font-semibold text-amber-800 uppercase tracking-wide">Por cobrar</p>
          <p className="text-2xl font-extrabold text-amber-800">{fmt(resumen?.totalPorCobrar)}</p>
          <p className="text-xs text-amber-700">{resumen?.cuentas ?? 0} alumno(s) con deuda</p>
        </div>
      </div>

      <div className="card">
        <input className="input mb-3" placeholder="Buscar alumno..." value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="overflow-x-auto">
          <table className="w-full text-sm min-w-[560px]">
            <thead>
              <tr className="text-left text-gray-500 border-b border-gray-100">
                <th className="py-2">Alumno</th>
                <th>Último movimiento</th>
                <th className="text-right">Debe</th>
                <th className="text-right">Acciones</th>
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
                    {Number(d.saldo) >= 0 ? fmt(d.saldo) : `${fmt(-d.saldo)} a favor`}
                  </td>
                  <td className="text-right">
                    <div className="inline-flex gap-1.5 justify-end">
                      <IconButton icon={EyeIcon} label="Ver cuenta" variant="primary" onClick={() => verDetalle(d.alumnoId)} />
                      {puedeCobrar && Number(d.saldo) > 0 && (
                        <IconButton icon={DollarIcon} label="Registrar abono" variant="success"
                          onClick={() => setAbonando({ alumnoId: d.alumnoId, nombre: d.nombre, saldo: d.saldo })} />
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {resumen && resumen.deudores.length === 0 && (
                <tr><td colSpan={4} className="py-6 text-center text-gray-400">{q ? 'Ningún alumno con deuda coincide' : 'Nadie debe nada 🎉'}</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {detalle && (
        <DetalleCuenta detalle={detalle} puedeCobrar={puedeCobrar} esAdmin={esAdmin} onClose={() => setDetalle(null)}
          onAbonar={() => setAbonando({ alumnoId: detalle.cuenta.alumnoId, nombre: detalle.cuenta.nombre, saldo: detalle.cuenta.saldo })}
          onCambio={() => { verDetalle(detalle.cuenta.alumnoId); cargar(); }} />
      )}
      {abonando && <AbonoModal cuenta={abonando} onClose={() => setAbonando(null)} onRegistrado={() => despuesDeAbonar(abonando.alumnoId)} />}
    </div>
  );
}

function DetalleCuenta({ detalle, puedeCobrar, esAdmin, onClose, onAbonar, onCambio }) {
  const { notify, confirmDialog } = useNotify();
  const { cuenta, movimientos } = detalle;
  const [cancelando, setCancelando] = useState(null);
  const [motivo, setMotivo] = useState('');

  async function cancelar() {
    if (!motivo.trim()) { notify('Escribe el motivo', 'error'); return; }
    if (!(await confirmarAccion(confirmDialog, `¿Cancelar el abono de ${fmt(cancelando.monto)}? Se le regresa ese dinero.`,
      { title: 'Cancelar abono', confirmLabel: 'Sí, cancelar', danger: true }))) return;
    try {
      await creditosApi.cancelarAbono(cancelando.id, motivo.trim());
      notify('Abono cancelado', 'success');
      setCancelando(null);
      setMotivo('');
      onCambio();
    } catch (err) {
      notify(err.response?.data?.message || 'No se pudo cancelar', 'error');
    }
  }

  return (
    <Modal title={`Cuenta de ${cuenta.nombre}`} onClose={onClose} wide="xl">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div>
          <p className="text-xs text-gray-500">Debe</p>
          <p className="text-3xl font-extrabold text-amber-700">{fmt(cuenta.saldo)}</p>
          {cuenta.limite != null && <p className="text-xs text-gray-500">Límite {fmt(cuenta.limite)} · disponible {fmt(cuenta.disponible)}</p>}
        </div>
        {puedeCobrar && Number(cuenta.saldo) > 0 && <button type="button" className="btn-primary" onClick={onAbonar}>Registrar abono</button>}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm min-w-[640px]">
          <thead>
            <tr className="text-left text-gray-500 border-b border-gray-100">
              <th className="py-2">Fecha</th>
              <th>Movimiento</th>
              <th>Registró</th>
              <th className="text-right">Monto</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {movimientos.map((m) => (
              <tr key={m.id} className={'border-b border-gray-50 align-top ' + (m.cancelado ? 'opacity-50' : '')}>
                <td className="py-2 text-gray-500 whitespace-nowrap">{fecha(m.createdAt)}</td>
                <td>
                  <span className={'px-2 py-0.5 rounded-full text-xs mr-1 ' + (m.tipo === 'CARGO' ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800')}>
                    {m.tipo === 'CARGO' ? 'Compra' : `Abono · ${METODO[m.metodoPago] || m.metodoPago}`}
                  </span>
                  <span className="text-gray-700">{m.nota}</span>
                  {m.cancelado && <p className="text-xs text-red-600">Cancelado por {m.canceladoPorNombre}: {m.motivoCancelacion}</p>}
                </td>
                <td className="text-gray-600">{m.registradoPorNombre}</td>
                <td className={'text-right font-semibold whitespace-nowrap ' + (m.tipo === 'CARGO' ? 'text-amber-700' : 'text-emerald-700')}>
                  {m.tipo === 'CARGO' ? '+' : '−'}{fmt(m.monto)}
                </td>
                <td className="text-right">
                  {esAdmin && puedeCobrar && m.tipo === 'ABONO' && !m.cancelado && !m.ventaId && (
                    <IconButton icon={XCircleIcon} label="Cancelar abono" variant="danger" onClick={() => { setCancelando(m); setMotivo(''); }} />
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {cancelando && (
        <div className="mt-4 border border-red-200 bg-red-50 rounded-lg p-3 space-y-2">
          <p className="text-sm text-red-800">Cancelar el abono de {fmt(cancelando.monto)} del {fecha(cancelando.createdAt)}</p>
          <input className="input" maxLength={300} placeholder="Motivo" value={motivo} onChange={(e) => setMotivo(e.target.value)} />
          <div className="flex gap-2 justify-end">
            <button type="button" className="btn-secondary text-sm" onClick={() => setCancelando(null)}>No</button>
            <button type="button" className="btn-danger text-sm" onClick={cancelar}>Cancelar abono</button>
          </div>
        </div>
      )}
    </Modal>
  );
}

function AbonoModal({ cuenta, onClose, onRegistrado }) {
  const { notify, confirmDialog } = useNotify();
  const saldo = Number(cuenta.saldo);
  const [monto, setMonto] = useState('');
  const [metodo, setMetodo] = useState('EFECTIVO');
  const [recibido, setRecibido] = useState('');
  const [nota, setNota] = useState('');
  const [corte, setCorte] = useState(undefined);
  const [enviando, setEnviando] = useState(false);
  const montoNum = monto === '' ? 0 : Number(monto);
  const cambio = recibido === '' ? null : Number(recibido) - montoNum;

  useEffect(() => {
    cortesCajaApi.getCorteAbierto().then(({ data }) => setCorte(data.data)).catch(() => setCorte(null));
  }, []);

  async function enviar(e) {
    e.preventDefault();
    if (!(montoNum > 0)) { notify('Captura un monto mayor a cero', 'error'); return; }
    if (montoNum > saldo) { notify(`El abono no puede ser mayor a lo que debe (${fmt(saldo)})`, 'error'); return; }
    if (metodo === 'EFECTIVO' && !corte) { notify('Para cobrar en efectivo abre tu corte de caja', 'error'); return; }
    if (metodo === 'EFECTIVO' && (recibido === '' || Number(recibido) < montoNum)) { notify('Captura con cuánto paga', 'error'); return; }
    if (!(await confirmarAccion(confirmDialog,
      `¿Registrar abono de ${fmt(montoNum)} de ${cuenta.nombre}? Quedará debiendo ${fmt(saldo - montoNum)}.`,
      { title: 'Registrar abono', confirmLabel: 'Sí, registrar' }))) return;
    setEnviando(true);
    try {
      await creditosApi.registrarAbono(cuenta.alumnoId, {
        monto: montoNum, metodoPago: metodo,
        montoRecibido: metodo === 'EFECTIVO' ? Number(recibido) : null,
        nota: nota.trim() || null,
      });
      notify('Abono registrado', 'success');
      onRegistrado();
    } catch (err) {
      notify(err.response?.data?.message || 'No se pudo registrar el abono', 'error');
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Modal title={`Abono de ${cuenta.nombre}`} onClose={onClose}>
      <form onSubmit={enviar} className="space-y-3">
        <div className="flex justify-between bg-amber-50 rounded-lg px-3 py-2">
          <span className="text-sm text-amber-800">Debe</span><strong className="text-amber-800">{fmt(saldo)}</strong>
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">¿Cuánto abona? *</label>
          <div className="flex gap-2">
            <input type="number" min="0" step="0.01" max={saldo} className="input" value={monto} autoFocus onChange={(e) => { setMonto(e.target.value); setRecibido(''); }} />
            <button type="button" className="btn-secondary text-xs !px-3 shrink-0" onClick={() => { setMonto(String(saldo)); setRecibido(''); }}>Todo</button>
          </div>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {METODOS_ABONO.map((m) => (
            <button key={m.value} type="button" onClick={() => { setMetodo(m.value); setRecibido(''); }}
              className={'py-2 rounded-lg text-sm font-semibold border-2 ' + (metodo === m.value ? 'bg-brand-600 text-white border-brand-600' : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50')}>
              {m.label}
            </button>
          ))}
        </div>
        {metodo === 'EFECTIVO' && corte === null && (
          <p className="text-sm text-red-700 bg-red-50 rounded-lg px-3 py-2">Para cobrar en efectivo <Link to="/cortes-caja" className="underline font-semibold">abre tu corte de caja</Link>: el dinero entra a tu caja.</p>
        )}
        {metodo === 'EFECTIVO' && corte && (
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">¿Con cuánto paga?</label>
            <div className="flex gap-2">
              <input type="number" min="0" step="0.01" className="input" value={recibido} onChange={(e) => setRecibido(e.target.value)} />
              <button type="button" className="btn-secondary text-xs !px-3 shrink-0" onClick={() => setRecibido(String(montoNum))}>Exacto</button>
            </div>
            {cambio != null && (cambio < 0 ? <p className="text-xs text-red-600 mt-1">Falta {fmt(-cambio)}</p>
              : <p className="text-sm text-emerald-700 font-semibold mt-1">Cambio: {fmt(cambio)}</p>)}
          </div>
        )}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Nota (opcional)</label>
          <input className="input" maxLength={300} value={nota} onChange={(e) => setNota(e.target.value)} />
        </div>
        {montoNum > 0 && montoNum <= saldo && (
          <div className="flex justify-between text-sm"><span className="text-gray-600">Quedará debiendo</span><strong>{fmt(saldo - montoNum)}</strong></div>
        )}
        <button className="btn-primary w-full" disabled={enviando}>{enviando ? 'Registrando...' : `Registrar abono${montoNum > 0 ? ` ${fmt(montoNum)}` : ''}`}</button>
      </form>
    </Modal>
  );
}
