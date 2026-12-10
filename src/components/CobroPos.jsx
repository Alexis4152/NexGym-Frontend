import { useEffect, useState } from 'react';
import { getCentroActual } from '../api/centros';
import { useAuth } from '../context/AuthContext.jsx';
import { tx } from '../i18n';

// Cobro como en el punto de venta (metodos, billetes y cambio). Lo usan el POS, las membresias y
// los apartados, para que se cobre igual en todos lados.

export const MAX_DINERO = 9999999999.99;
const fmt = (n) => `$${Number(n || 0).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const METODOS = [
  { value: 'EFECTIVO', label: '💵 ' + tx('Efectivo') },
  { value: 'TARJETA', label: '💳 ' + tx('Tarjeta') },
  { value: 'TRANSFERENCIA', label: '🏦 ' + tx('Transfer.') },
];

/** Efectivo y transferencia siempre; tarjeta si el super admin la activo; "Crédito" a quien puede otorgarlo. */
export function metodosDePago(conTarjeta, conCredito) {
  return [...METODOS.filter((m) => m.value !== 'TARJETA' || conTarjeta), ...(conCredito ? [{ value: 'CREDITO', label: '📒 ' + tx('Crédito') }] : [])];
}

/** Metodos disponibles en este centro para quien cobra. permitirCredito = esta pantalla acepta credito. */
export function useMetodosPago(permitirCredito = false) {
  const { hasPermiso } = useAuth();
  const [centro, setCentro] = useState(null);
  useEffect(() => {
    getCentroActual().then(({ data }) => setCentro(data.data)).catch(() => {});
  }, []);
  return metodosDePago(!!centro?.apartadosPagoTarjeta, permitirCredito && !!centro?.creditosActivo && hasPermiso('CREDITOS_OTORGAR'));
}

/** Datos bancarios del centro (mismos que la tienda en línea), traídos solo con getCentroActual:
 *  no hace falta pasarlos por props. null mientras carga o si el centro no tiene cuenta. */
export function useDatosTransferencia() {
  const [datos, setDatos] = useState(null);
  useEffect(() => {
    getCentroActual().then(({ data }) => setDatos(data.data?.transferencia || null)).catch(() => {});
  }, []);
  return datos;
}

function FilaTransferencia({ etiqueta, valor, copiable }) {
  const [copiado, setCopiado] = useState(false);
  const copiar = () => navigator.clipboard?.writeText(valor)
    .then(() => { setCopiado(true); setTimeout(() => setCopiado(false), 1500); }).catch(() => {});
  return (
    <div className="flex justify-between items-center gap-3">
      <span className="text-brand-800/80 shrink-0">{etiqueta}</span>
      <span className="flex items-center gap-2 min-w-0">
        <span className="font-semibold text-brand-900 truncate">{valor}</span>
        {copiable && (
          <button type="button" onClick={copiar} className="text-xs text-brand-700 font-semibold shrink-0 hover:underline">
            {copiado ? tx('¡Copiado!') : tx('Copiar')}
          </button>
        )}
      </span>
    </div>
  );
}

/**
 * Panel informativo (solo lectura) con la cuenta del centro para que quien cobra se la dé al
 * cliente cuando el pago es por transferencia. Se muestra solo si metodo === 'TRANSFERENCIA' y
 * el centro tiene datos capturados; si no, no aparece nada. No valida ni registra el pago.
 */
export function DatosTransferencia({ metodo }) {
  const datos = useDatosTransferencia();
  if (metodo !== 'TRANSFERENCIA' || !datos) return null;
  const filas = [
    ['Banco', datos.banco, false],
    ['Titular', datos.titular, false],
    ['CLABE', datos.clabe, true],
    ['Cuenta o tarjeta', datos.cuenta, true],
  ].filter((f) => f[1]);
  if (filas.length === 0) return null;
  return (
    <div className="bg-brand-50 border border-brand-200 rounded-lg px-3 py-2 text-sm space-y-1">
      <p className="font-semibold text-brand-900">{tx('Datos para la transferencia (compártelos con el cliente)')}</p>
      {filas.map(([etiqueta, valor, copiable]) => (
        <FilaTransferencia key={etiqueta} etiqueta={tx(etiqueta)} valor={valor} copiable={copiable} />
      ))}
      {datos.instrucciones && <p className="text-xs text-brand-800/90 pt-1 whitespace-pre-line">{datos.instrucciones}</p>}
    </div>
  );
}

/**
 * Botones de método de pago. Si creditoBloqueado es true, el botón "Crédito" se muestra con candado,
 * deshabilitado, y debajo un aviso para pasar con el administrador (el alumno no tiene crédito habilitado).
 */
export function BotonesMetodo({ metodos, value, onChange, creditoBloqueado = false }) {
  return (
    <div>
      <p className="text-xs font-medium text-gray-600 mb-1">{tx('Método de pago')}</p>
      <div className={'grid gap-2 ' + (metodos.length === 3 ? 'grid-cols-3' : 'grid-cols-2')}>
        {metodos.map((m) => {
          const bloqueado = creditoBloqueado && m.value === 'CREDITO';
          return (
            <button key={m.value} type="button" aria-pressed={value === m.value}
              disabled={bloqueado} title={bloqueado ? tx('Crédito no habilitado para este alumno.') : undefined}
              onClick={() => { if (!bloqueado) onChange(m.value); }}
              className={'py-2.5 rounded-lg text-sm font-semibold border-2 transition-colors disabled:cursor-not-allowed disabled:opacity-60 ' + (value === m.value
                ? 'bg-brand-600 text-white border-brand-600' : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50')}>
              {bloqueado ? '🔒 ' + tx('Crédito') : m.label}
            </button>
          );
        })}
      </div>
      {creditoBloqueado && (
        <p className="mt-2 text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
          {tx('Crédito no habilitado para este alumno. Pasa con el administrador para revisarlo.')}
        </p>
      )}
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
export function EfectivoRecibido({ total, value, onChange, deshabilitado = false, parcial = false, titulo = tx('¿Con cuánto paga el cliente?') }) {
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
      { key: 'exacto', label: tx('Exacto'), valor: exacto, exacto: true },
      ...billetesPara(exacto).map((v) => ({ key: String(v), label: `$${v.toLocaleString('es-MX')}`, valor: v })),
    ].map((b) => ({ ...b, elegido: value !== '' && recibido === b.valor, elegir: () => onChange(String(b.valor)) })) : [];

  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-medium text-gray-600">{titulo}</p>
        <button type="button" aria-pressed={sumar} title={tx('Para cuando paga con varios billetes: cada botón suma')}
          onClick={() => { setSumar((v) => !v); onChange(''); }}
          className={'px-2.5 py-1 rounded-full text-xs font-semibold border transition-colors shrink-0 ' + (sumar
            ? 'bg-brand-100 text-brand-800 border-brand-400' : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50')}>
          {sumar ? tx('Sumando billetes') : tx('Sumar billetes')}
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
          <span className="min-w-0 break-all">{tx('Recibido')}: <strong className="text-gray-900">{fmt(recibido)}</strong></span>
          <button type="button" className="shrink-0 text-brand-700 font-semibold px-1" onClick={() => onChange('')}>{tx('Limpiar')}</button>
        </div>
      )}
      <label className="text-xs font-medium text-gray-500 block mt-2">{tx('Otro monto')}</label>
      <input min="0" max="9999999999.99" type="number" step="0.01" className="input mt-1" aria-label={tx('Otro monto recibido')} value={value}
        onChange={(e) => onChange(e.target.value)} />
      {value !== '' && !deshabilitado && (cambio < 0
        ? (!parcial && <p className="text-sm mt-1 text-red-600">{tx('Falta por cobrar')}: {fmt(-cambio)}</p>)
        : (
          <div className="flex justify-between items-baseline mt-2 rounded-lg bg-emerald-50 px-3 py-2">
            <span className="text-xs font-bold text-emerald-700 uppercase tracking-wide">{tx('Cambio')}</span>
            <span className="text-2xl font-extrabold text-emerald-700">{fmt(cambio)}</span>
          </div>
        ))}
    </div>
  );
}
