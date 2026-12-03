import { useState } from 'react';
import * as creditosApi from '../api/creditos';
import { useNotify } from '../context/NotifyContext.jsx';
import { confirmarAccion } from '../utils/confirmaciones.js';
import AvisoSinCorte, { useCorteAbierto } from './AvisoSinCorte.jsx';
import Modal from './Modal.jsx';

const fmt = (n) => `$${Number(n || 0).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const METODOS_ABONO = [
  { value: 'EFECTIVO', label: '💵 Efectivo' },
  { value: 'TARJETA', label: '💳 Tarjeta' },
  { value: 'TRANSFERENCIA', label: '🏦 Transfer.' },
];

/** Cobrar un abono a la deuda de un alumno. cuenta = { alumnoId, nombre, saldo }. */
export default function AbonoModal({ cuenta, sinTarjeta = false, onClose, onRegistrado }) {
  const { notify, confirmDialog } = useNotify();
  const saldo = Number(cuenta.saldo);
  const [monto, setMonto] = useState('');
  const [metodo, setMetodo] = useState('EFECTIVO');
  const [recibido, setRecibido] = useState('');
  const [nota, setNota] = useState('');
  const corte = useCorteAbierto();
  const [enviando, setEnviando] = useState(false);
  const montoNum = monto === '' ? 0 : Number(monto);
  const cambio = recibido === '' ? null : Number(recibido) - montoNum;

  async function enviar(e) {
    e.preventDefault();
    if (!(montoNum > 0)) { notify('Captura un monto mayor a cero', 'error'); return; }
    if (montoNum > saldo) { notify(`El abono no puede ser mayor a lo que debe (${fmt(saldo)})`, 'error'); return; }
    if (!corte) { notify('Debes abrir un corte de caja antes de registrar abonos', 'error'); return; }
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
            <button key={m.value} type="button" disabled={sinTarjeta && m.value === 'TARJETA'} onClick={() => { setMetodo(m.value); setRecibido(''); }}
              className={'disabled:opacity-40 disabled:cursor-not-allowed py-2 rounded-lg text-sm font-semibold border-2 ' + (metodo === m.value ? 'bg-brand-600 text-white border-brand-600' : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50')}>
              {m.label}
            </button>
          ))}
        </div>
        {corte === null && <AvisoSinCorte accion="registrar abonos" />}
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
        <button className="btn-primary w-full" disabled={enviando || !corte}>{enviando ? 'Registrando...' : corte === null ? 'Abre un corte para cobrar' : `Registrar abono${montoNum > 0 ? ` ${fmt(montoNum)}` : ''}`}</button>
      </form>
    </Modal>
  );
}
