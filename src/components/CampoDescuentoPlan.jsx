import { useAuth } from '../context/AuthContext.jsx';
import { errorDescuento, maximoDescuento, textoTope, tieneTope } from '../utils/descuentos.js';
import { tx } from '../i18n';

/** Error del descuento capturado para `plan` (null si es valido), para deshabilitar el envio. */
export function errorDescuentoPlan(plan, descuento) {
  if (!plan) return null;
  return errorDescuento(descuento, plan.precio, 1, plan.descuentoMaximoMonto, plan.descuentoMaximoPorcentaje);
}

// Descuento al contratar/renovar un plan: solo con DESCUENTOS_APLICAR y dentro del tope que el
// dueño le fijo al plan (el backend lo valida de nuevo).
export default function CampoDescuentoPlan({ plan, value, onChange }) {
  const { hasPermiso } = useAuth();
  const puede = hasPermiso('DESCUENTOS_APLICAR');
  const conTope = plan && tieneTope(plan.descuentoMaximoMonto, plan.descuentoMaximoPorcentaje);
  const error = errorDescuentoPlan(plan, value);

  if (!puede || !conTope) {
    return (
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">{tx('Descuento')}</label>
        <p className="text-xs text-gray-500">
          {!plan ? tx('Elige un plan.')
            : !puede ? tx('No tienes permiso para aplicar descuentos.')
              : tx('Este plan no tiene un tope de descuento configurado por el dueño.')}
        </p>
      </div>
    );
  }
  const max = maximoDescuento(plan.precio, 1, plan.descuentoMaximoMonto, plan.descuentoMaximoPorcentaje);
  return (
    <div>
      <label className="block text-sm font-medium text-gray-700 mb-1">{tx('Descuento')}</label>
      <input className={'input' + (error ? ' border-red-400' : '')} type="number" step="0.01" min="0" max={max}
        value={value} onChange={(e) => onChange(e.target.value)} />
      <p className={'text-xs mt-1 ' + (error ? 'text-red-600' : 'text-gray-400')}>
        {error || tx('Permitido {0} (máx. ${1})', textoTope(plan.descuentoMaximoMonto, plan.descuentoMaximoPorcentaje), max.toFixed(2))}
      </p>
    </div>
  );
}
