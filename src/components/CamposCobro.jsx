import { BotonesMetodo, EfectivoRecibido, useMetodosPago } from './CobroPos.jsx';

const fmt = (n) => `$${Number(n || 0).toFixed(2)}`;

/**
 * Calculo de un cobro. En efectivo el cliente puede entregar mas de lo que debe: se cobra hasta
 * el total y lo demas es su cambio (mismo calculo que el backend). Con otro metodo no hay cambio.
 */
export function calcularCobro(total, monto, metodoPago) {
  const recibido = Number(monto || 0);
  const esEfectivo = metodoPago === 'EFECTIVO';
  const error = !esEfectivo && recibido > total
    ? `Con ${metodoPago.toLowerCase()} no hay cambio: el pago no puede pasar de ${fmt(total)}`
    : null;
  return {
    recibido, esEfectivo, error,
    aplicado: Math.min(recibido, total),
    cambio: esEfectivo ? Math.max(0, recibido - total) : 0,
  };
}

/**
 * Cobro de una membresia con los mismos metodos y billetes que el punto de venta. Lo usan el alta, la
 * renovacion, "Registrar pago" y los apartados. Con conCredito, children es lo que se captura al elegir Crédito.
 */
export default function CamposCobro({ total, monto, metodoPago, onChange, opcional = false, conCredito = false, children }) {
  const metodos = useMetodosPago(conCredito, true);
  const { esEfectivo, error } = calcularCobro(total, monto, metodoPago);
  return (
    <div className="space-y-3">
      <BotonesMetodo metodos={metodos} value={metodoPago} onChange={(m) => { if (m !== metodoPago) onChange({ monto: '', metodoPago: m }); }} />
      {metodoPago === 'CREDITO' ? children : esEfectivo ? (
        <EfectivoRecibido total={total} value={monto} parcial onChange={(v) => onChange({ monto: v, metodoPago })}
          titulo={`¿Con cuánto paga?${opcional ? ' (opcional)' : ''}`} />
      ) : (
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Monto a cobrar{opcional ? ' (opcional)' : ''}</label>
          <div className="flex gap-2">
            <input min="0" max="99999999.99" className="input" type="number" step="0.01" aria-label="Monto a cobrar" value={monto}
              onChange={(e) => onChange({ monto: e.target.value, metodoPago })} />
            <button type="button" className="btn-secondary text-xs !px-3 shrink-0" disabled={!(total > 0)}
              onClick={() => onChange({ monto: String(total), metodoPago })}>Exacto {fmt(total)}</button>
          </div>
        </div>
      )}
      {error && <p className="text-xs text-red-600">{error}.</p>}
    </div>
  );
}
