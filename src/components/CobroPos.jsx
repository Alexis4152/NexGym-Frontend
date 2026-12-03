import { useEffect, useState } from 'react';
import { getCentroActual } from '../api/centros';
import { useAuth } from '../context/AuthContext.jsx';

// Cobro como en el punto de venta (metodos, billetes y cambio). Lo usan el POS, las membresias y
// los apartados, para que se cobre igual en todos lados.

export const MAX_DINERO = 9999999999.99;
const fmt = (n) => `$${Number(n || 0).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export const AVISO_SIN_TARJETA = '🔒 El pago con tarjeta está deshabilitado en las membresías.';

const METODOS = [
  { value: 'EFECTIVO', label: '💵 Efectivo' },
  { value: 'TARJETA', label: '💳 Tarjeta' },
  { value: 'TRANSFERENCIA', label: '🏦 Transfer.' },
  { value: 'OTRO', label: '🔖 Otro' },
];

/** Con el modulo de creditos activo "Otro" se quita, y "Crédito" sale a quien puede otorgarlo. */
export function metodosDePago(creditosActivo, puedeCredito) {
  if (!creditosActivo) return METODOS;
  return [...METODOS.filter((m) => m.value !== 'OTRO'), ...(puedeCredito ? [{ value: 'CREDITO', label: '📒 Crédito' }] : [])];
}

/**
 * Metodos disponibles en este centro para quien cobra. permitirCredito = esta pantalla acepta credito.
 * deMembresia = respeta el interruptor de tarjeta del super admin (si esta apagado, el boton sale deshabilitado).
 */
export function useMetodosPago(permitirCredito = false, deMembresia = false) {
  const { hasPermiso } = useAuth();
  const [creditosActivo, setCreditosActivo] = useState(false);
  const [tarjeta, setTarjeta] = useState(!deMembresia);
  useEffect(() => {
    getCentroActual().then(({ data }) => {
      setCreditosActivo(!!data.data?.creditosActivo);
      if (deMembresia) setTarjeta(!!data.data?.apartadosPagoTarjeta);
    }).catch(() => {});
  }, [deMembresia]);
  return metodosDePago(creditosActivo, permitirCredito && hasPermiso('CREDITOS_OTORGAR'))
    .map((m) => (m.value === 'TARJETA' && !tarjeta ? { ...m, deshabilitado: true } : m));
}

export function BotonesMetodo({ metodos, value, onChange }) {
  return (
    <div>
      <p className="text-xs font-medium text-gray-600 mb-1">Método de pago</p>
      <div className="grid grid-cols-2 gap-2">
        {metodos.map((m) => (
          <button key={m.value} type="button" aria-pressed={value === m.value} disabled={m.deshabilitado} onClick={() => onChange(m.value)}
            className={'py-2.5 rounded-lg text-sm font-semibold border-2 transition-colors disabled:opacity-40 disabled:cursor-not-allowed ' + (value === m.value
              ? 'bg-brand-600 text-white border-brand-600' : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50')}>
            {m.label}
          </button>
        ))}
      </div>
      {metodos.some((m) => m.deshabilitado) && <p className="text-xs text-gray-500 mt-1">{AVISO_SIN_TARJETA}</p>}
    </div>
  );
}

// "Exacto" + el total redondeado hacia arriba a 10, 50, 100, 500 y 1000 (DemoPV#cashBills).
function billetesPara(total) {
  if (!(total > 0)) return [];
  const valores = new Set();
  for (const paso of [10, 50, 100, 500, 1000]) {
    let v = Math.ceil(total / paso) * paso;
    if (v <= total) v += paso;
    valores.add(v);
  }
  return [...valores].sort((a, b) => a - b).slice(0, 5);
}

/** ¿Con cuanto paga? Billetes, otro monto y cambio. parcial = puede pagar menos (abono): no se marca como falta. */
export function EfectivoRecibido({ total, value, onChange, deshabilitado = false, parcial = false, titulo = '¿Con cuánto paga el cliente?' }) {
  const [sumar, setSumar] = useState(false);
  const exacto = Math.round(Number(total || 0) * 100) / 100;
  const recibido = Number(value || 0);
  const cambio = recibido - exacto;
  const botones = sumar
    ? [20, 50, 100, 200, 500, 1000].map((v) => ({
      key: `+${v}`, label: `+ $${v.toLocaleString('es-MX')}`,
      elegir: () => onChange(String(Math.min(MAX_DINERO, Math.round((Math.max(0, recibido) + v) * 100) / 100))),
    }))
    : exacto > 0 ? [
      { key: 'exacto', label: 'Exacto', valor: exacto, exacto: true },
      ...billetesPara(exacto).map((v) => ({ key: String(v), label: `$${v.toLocaleString('es-MX')}`, valor: v })),
    ].map((b) => ({ ...b, elegido: value !== '' && recibido === b.valor, elegir: () => onChange(String(b.valor)) })) : [];

  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-medium text-gray-600">{titulo}</p>
        <button type="button" aria-pressed={sumar} title="Para cuando paga con varios billetes: cada botón suma"
          onClick={() => { setSumar((v) => !v); onChange(''); }}
          className={'px-2.5 py-1 rounded-full text-xs font-semibold border transition-colors shrink-0 ' + (sumar
            ? 'bg-brand-100 text-brand-800 border-brand-400' : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50')}>
          {sumar ? 'Sumando billetes' : 'Sumar billetes'}
        </button>
      </div>
      <div className="grid grid-cols-3 gap-2 mt-2">
        {botones.map((b) => (
          <button key={b.key} type="button" disabled={deshabilitado} onClick={b.elegir}
            className={'py-2.5 rounded-lg text-sm font-bold border-2 transition-colors disabled:opacity-40 disabled:cursor-not-allowed ' + (b.elegido
              ? 'bg-brand-600 text-white border-brand-600'
              : b.exacto ? 'bg-emerald-50 text-emerald-700 border-emerald-300 hover:bg-emerald-100'
                : 'bg-white text-gray-800 border-gray-200 hover:bg-gray-50')}>
            {b.label}
          </button>
        ))}
      </div>
      {sumar && value !== '' && (
        <div className="flex justify-between items-start gap-2 text-sm text-gray-600 mt-2">
          <span className="min-w-0 break-all">Recibido: <strong className="text-gray-900">{fmt(recibido)}</strong></span>
          <button type="button" className="shrink-0 text-brand-700 font-semibold px-1" onClick={() => onChange('')}>Limpiar</button>
        </div>
      )}
      <label className="text-xs font-medium text-gray-500 block mt-2">Otro monto</label>
      <input min="0" max="9999999999.99" type="number" step="0.01" className="input mt-1" aria-label="Otro monto recibido" value={value}
        onChange={(e) => onChange(e.target.value)} />
      {value !== '' && !deshabilitado && (cambio < 0
        ? (!parcial && <p className="text-sm mt-1 text-red-600">Falta por cobrar: {fmt(-cambio)}</p>)
        : (
          <div className="flex justify-between items-baseline mt-2 rounded-lg bg-emerald-50 px-3 py-2">
            <span className="text-xs font-bold text-emerald-700 uppercase tracking-wide">Cambio</span>
            <span className="text-2xl font-extrabold text-emerald-700">{fmt(cambio)}</span>
          </div>
        ))}
    </div>
  );
}
