import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import * as creditosApi from '../api/creditos';
import { useNotify } from '../context/NotifyContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import AbonoModal from './AbonoModal.jsx';
import AvisoSinCorte from './AvisoSinCorte.jsx';
import BuscarAlumnoCredito from './BuscarAlumnoCredito.jsx';
import CamaraScanner from './CamaraScanner.jsx';
import { AVISO_SIN_TARJETA, useMetodosPago } from './CobroPos.jsx';

const fmt = (n) => `$${Number(n || 0).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const METODOS_ABONO = [
  { value: 'EFECTIVO', label: '💵 Efectivo' },
  { value: 'TARJETA', label: '💳 Tarjeta' },
  { value: 'TRANSFERENCIA', label: '🏦 Transfer.' },
];

/** Interes que se suma por lo que se lleva a credito (total - lo que deja). */
export function interesCompra(cuenta, total, abonoNum) {
  const base = Math.max(0, Number(total || 0) - abonoNum);
  return Math.round(base * Number(cuenta?.interesVenta || 0)) / 100;
}

/** Lo minimo que tiene que dejar para no pasar de su limite, contando el interes (0 si no hace falta). */
function minimoQueDeja(cuenta, total) {
  if (cuenta?.limite == null) return 0;
  const libre = Math.max(0, Number(cuenta.limite) - Number(cuenta.saldo));
  const aCredito = Math.floor((libre / (1 + Number(cuenta.interesVenta || 0) / 100)) * 100) / 100;
  return Math.max(0, Math.ceil((Number(total) - aCredito) * 100 - 0.001) / 100);
}

/**
 * Cobro a credito (fiado) en el punto de venta. Pide escanear el QR del alumno (lector o camara) o,
 * si no lo trae, buscarlo y validar su identificacion oficial. Muestra al cajero lo que debe hoy, lo que deberia con esta compra, lo que
 * deja y como lo paga, y la deuda total al final.
 *
 * Es controlado: el estado vive en el POS (valor/onChange) para mandarlo al cobrar.
 *  alumnoFijo = { id, nombre }: al renovar una membresia solo se acepta a ese alumno.
 *  valor = { qr, alumnoId, cuenta, abono, metodoAbono, recibido }
 */
export default function PanelCreditoPos({ total, valor, onChange, deshabilitado, corteAbierto, alumnoFijo, concepto = 'compra' }) {
  const { notify } = useNotify();
  const [codigo, setCodigo] = useState('');
  const [buscando, setBuscando] = useState(false);
  const [camara, setCamara] = useState(false);
  const inputRef = useRef(null);
  const { hasPermiso } = useAuth();
  // Con alumnoFijo se cobra una membresia: la tarjeta sigue el interruptor del super admin.
  const sinTarjeta = useMetodosPago(false, !!alumnoFijo).some((m) => m.deshabilitado);
  const [abonando, setAbonando] = useState(false);
  const [sinQr, setSinQr] = useState(false); // no trae QR: buscarlo y validar su identificacion
  const { cuenta, abono, metodoAbono, recibido } = valor;

  useEffect(() => { if (!cuenta) inputRef.current?.focus(); }, [cuenta]);

  async function buscar(texto) {
    const qr = (texto || '').trim();
    if (!qr) return;
    setBuscando(true);
    try {
      const { data } = await creditosApi.getCuentaPorQr(qr);
      if (alumnoFijo && data.data.alumnoId !== alumnoFijo.id) {
        notify(`Ese QR es de ${data.data.nombre}, y la membresía es de ${alumnoFijo.nombre}`, 'error');
        setCamara(false);
        setCodigo('');
        return;
      }
      onChange({ ...valor, qr, alumnoId: null, cuenta: data.data });
      setCodigo('');
      setCamara(false);
    } catch (err) {
      notify(err.response?.data?.message || 'No se encontró al alumno', 'error');
      setCodigo('');
    } finally {
      setBuscando(false);
    }
  }

  /** Vuelve a leer la cuenta (despues de un abono), con QR o con identificacion. */
  async function refrescar() {
    if (valor.qr) { buscar(valor.qr); return; }
    try {
      const { data } = await creditosApi.getCuentaPorAlumno(valor.alumnoId);
      onChange({ ...valor, cuenta: data.data });
    } catch (err) {
      notify(err.response?.data?.message || 'No se pudo cargar la cuenta', 'error');
    }
  }

  const set = (cambios) => onChange({ ...valor, ...cambios });
  const abonoNum = abono === '' ? 0 : Number(abono);
  const saldo = Number(cuenta?.saldo || 0);
  const conCompra = saldo + Number(total || 0);
  const interes = interesCompra(cuenta, total, abonoNum);
  const deudaFinal = conCompra + interes - abonoNum;
  const limite = cuenta?.limite != null ? Number(cuenta.limite) : null;
  const pasaLimite = limite != null && deudaFinal > limite + 0.001;
  const recibidoNum = recibido === '' ? null : Number(recibido);
  const cambio = recibidoNum != null ? recibidoNum - abonoNum : null;

  if (!cuenta && sinQr) {
    return (
      <BuscarAlumnoCredito alumnoFijo={alumnoFijo} onCancelar={() => setSinQr(false)}
        onIdentificado={(c) => { setSinQr(false); onChange({ ...valor, qr: '', alumnoId: c.alumnoId, cuenta: c }); }} />
    );
  }

  if (!cuenta) {
    return (
      <div className="rounded-xl border-2 border-dashed border-brand-300 bg-brand-50/50 p-3 space-y-2">
        <p className="text-sm font-semibold text-gray-800">Escanea el QR {alumnoFijo ? `de ${alumnoFijo.nombre}` : 'del alumno'}</p>
        <p className="text-xs text-gray-500">Para dar crédito hay que identificar al alumno con su QR o con su identificación oficial.</p>
        <input ref={inputRef} className="input" placeholder="Acerca el QR al lector…" value={codigo} disabled={buscando || deshabilitado}
          onChange={(e) => setCodigo(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); buscar(codigo); } }} />
        <button type="button" className="btn-secondary w-full text-sm" disabled={deshabilitado} onClick={() => setCamara(true)}>📷 Usar la cámara</button>
        <button type="button" className="btn-secondary w-full text-sm" disabled={deshabilitado} onClick={() => setSinQr(true)}>{alumnoFijo ? '🪪 No trae su QR: validar su teléfono e identificación' : '🔎 No trae su QR: buscar por nombre y teléfono'}</button>
        {camara && <CamaraScanner titulo="QR del alumno" onCodigo={buscar} onClose={() => setCamara(false)} />}
      </div>
    );
  }

  const LIMPIO = { qr: '', alumnoId: null, cuenta: null, abono: '', metodoAbono: 'EFECTIVO', recibido: '' };

  if (cuenta.bloqueo) {
    const porLimite = cuenta.bloqueo === 'LIMITE';
    return (
      <div className="rounded-xl border-2 border-red-300 bg-red-50 p-3 space-y-3" role="alert">
        <p className="font-bold text-red-800">{porLimite ? '🔒 Llegó a su límite de crédito' : '🚫 No se le puede dar crédito'}</p>
        <p className="text-sm text-red-800">{cuenta.mensajeBloqueo}</p>
        {porLimite && (
          <div className="text-sm space-y-1 bg-white rounded-lg px-3 py-2">
            <div className="flex justify-between"><span className="text-gray-600">Debe hoy</span><strong className="text-red-700">{fmt(saldo)}</strong></div>
            <div className="flex justify-between"><span className="text-gray-600">Su límite</span><span>{fmt(limite)}</span></div>
          </div>
        )}
        {porLimite && (hasPermiso('CREDITOS_COBRAR')
          ? <button type="button" className="btn-primary w-full" onClick={() => setAbonando(true)}>Registrar abono</button>
          : <p className="text-xs text-red-700">No tienes permiso para cobrar abonos: pídelo a un encargado.</p>)}
        <button type="button" className="btn-secondary w-full text-sm" onClick={() => onChange(LIMPIO)}>{alumnoFijo ? 'Regresar' : 'Elegir a otro alumno'}</button>
        {/* Fuera del POS: su columna es fija y taparía parte del fondo. */}
        {abonando && createPortal(
          // Sin dejar pasar el envio: si el panel esta dentro de otro formulario, tambien lo enviaria.
          <div onSubmit={(e) => e.stopPropagation()}>
            <AbonoModal cuenta={cuenta} sinTarjeta={sinTarjeta} onClose={() => setAbonando(false)}
              onRegistrado={() => { setAbonando(false); refrescar(); }} />
          </div>,
          document.body,
        )}
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-brand-200 bg-white p-3 space-y-3">
      <div className="flex items-center gap-3">
        {cuenta.fotoUrl
          ? <img src={cuenta.fotoUrl} alt="" className="w-11 h-11 rounded-full object-cover" />
          : <div className="w-11 h-11 rounded-full bg-brand-100 text-brand-700 flex items-center justify-center font-bold">{cuenta.nombre.slice(0, 1)}</div>}
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-gray-900 truncate">{cuenta.nombre}</p>
          <p className="text-xs text-gray-500">{limite != null ? `Límite de crédito ${fmt(limite)}` : 'Sin límite de crédito'}</p>
          {!valor.qr && <p className="text-xs text-emerald-700">🪪 Identificación oficial validada</p>}
        </div>
        <button type="button" className="text-xs text-brand-700 hover:underline shrink-0"
          onClick={() => onChange(LIMPIO)}>Cambiar</button>
      </div>

      <div className="text-sm space-y-1 bg-gray-50 rounded-lg px-3 py-2">
        <div className="flex justify-between"><span className="text-gray-600">Debe hoy</span><span>{fmt(saldo)}</span></div>
        <div className="flex justify-between"><span className="text-gray-600">+ Esta {concepto}</span><span>{fmt(total)}</span></div>
        <div className="flex justify-between font-semibold border-t border-gray-200 pt-1"><span>Debería con esta {concepto}</span><span>{fmt(conCompra)}</span></div>
      </div>

      <div>
        <p className="text-xs font-medium text-gray-600 mb-1">¿Deja algún pago?</p>
        <div className="grid grid-cols-3 gap-2">
          {[['Nada', 0], ['Mitad', Math.round(Number(total) * 50) / 100], ['Todo', Number(total)]].map(([etq, v]) => (
            <button key={etq} type="button" disabled={!(Number(total) > 0)} onClick={() => set({ abono: v === 0 ? '' : String(v), recibido: '' })}
              className={'py-2 rounded-lg text-sm font-semibold border-2 disabled:opacity-40 ' + (abonoNum === v
                ? 'bg-brand-600 text-white border-brand-600' : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50')}>
              {etq}
            </button>
          ))}
        </div>
        <input type="number" min="0" step="0.01" max={total} className="input mt-2" placeholder="Otro monto"
          value={abono} onChange={(e) => set({ abono: e.target.value, recibido: '' })} />
        {abonoNum > Number(total) && <p className="text-xs text-red-600 mt-1">No puede dejar más que el total.</p>}
      </div>

      {!corteAbierto && (abonoNum > 0
        ? <AvisoSinCorte accion="recibir el pago que deja el cliente" />
        : <p className="text-xs text-gray-600 bg-gray-50 rounded-lg px-3 py-2">Si no deja pago, se suma a su deuda sin necesidad de abrir un corte de caja.</p>)}

      {abonoNum > 0 && (
        <div className="space-y-2">
          <div className="grid grid-cols-3 gap-2">
            {METODOS_ABONO.map((m) => (
              <button key={m.value} type="button" disabled={sinTarjeta && m.value === 'TARJETA'} onClick={() => set({ metodoAbono: m.value, recibido: '' })}
                className={'disabled:opacity-40 disabled:cursor-not-allowed py-2 rounded-lg text-xs font-semibold border-2 ' + (metodoAbono === m.value
                  ? 'bg-brand-600 text-white border-brand-600' : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50')}>
                {m.label}
              </button>
            ))}
          </div>
          {sinTarjeta && <p className="text-xs text-gray-500">{AVISO_SIN_TARJETA}</p>}
          {metodoAbono === 'EFECTIVO' && (
            <div>
              <label className="text-xs font-medium text-gray-500 block">¿Con cuánto paga?</label>
              <div className="flex gap-2 mt-1">
                <input type="number" min="0" step="0.01" className="input" value={recibido} onChange={(e) => set({ recibido: e.target.value })} />
                <button type="button" className="btn-secondary text-xs !px-3 shrink-0" onClick={() => set({ recibido: String(abonoNum) })}>Exacto</button>
              </div>
              {cambio != null && (cambio < 0
                ? <p className="text-xs text-red-600 mt-1">Falta: {fmt(-cambio)}</p>
                : <p className="text-sm text-emerald-700 font-semibold mt-1">Cambio: {fmt(cambio)}</p>)}
            </div>
          )}
        </div>
      )}

      <div className={'rounded-lg px-3 py-2 ' + (pasaLimite ? 'bg-red-50 border border-red-200' : 'bg-amber-50 border border-amber-200')}>
        {interes > 0 && <div className="flex justify-between text-sm text-gray-700"><span>+ Interés ({Number(cuenta.interesVenta)}%)</span><span>{fmt(interes)}</span></div>}
        {abonoNum > 0 && <div className="flex justify-between text-sm text-gray-700"><span>− Deja ahora</span><span>{fmt(abonoNum)}</span></div>}
        <div className="flex justify-between items-baseline">
          <span className="text-xs font-bold uppercase tracking-wide text-amber-800">Deuda total</span>
          <span className={'text-2xl font-extrabold ' + (pasaLimite ? 'text-red-700' : 'text-amber-800')}>{fmt(deudaFinal)}</span>
        </div>
        {pasaLimite && <p className="text-xs text-red-700 mt-1">Pasa del límite de {fmt(limite)}: pide que deje al menos {fmt(minimoQueDeja(cuenta, total))}.</p>}
      </div>
    </div>
  );
}

/** Errores que impiden cobrar a credito, para el POS. null si todo esta bien. */
export function errorCredito(valor, total, corteAbierto) {
  const { cuenta, abono, metodoAbono, recibido } = valor;
  if (!cuenta) return 'Identifica al alumno con su QR o con su identificación oficial';
  if (cuenta.bloqueo) return cuenta.mensajeBloqueo;
  const abonoNum = abono === '' ? 0 : Number(abono);
  if (abonoNum > 0 && !corteAbierto) return 'Para recibir el pago que deja el cliente debes abrir un corte de caja';
  if (abonoNum < 0 || abonoNum > Number(total)) return 'Lo que deja no puede ser mayor al total de la compra';
  if (abonoNum > 0 && metodoAbono === 'EFECTIVO' && (recibido === '' || Number(recibido) < abonoNum)) return 'Captura con cuánto paga en efectivo';
  const deudaFinal = Number(cuenta.saldo || 0) + Number(total) + interesCompra(cuenta, total, abonoNum) - abonoNum;
  if (cuenta.limite != null && deudaFinal > Number(cuenta.limite) + 0.001) return `La deuda pasaría del límite de crédito (${fmt(cuenta.limite)})`;
  return null;
}
