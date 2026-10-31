import { useAuth } from '../context/AuthContext.jsx';

// Topes de descuento de un plan o articulo (ver utils/descuentos.js). Solo los edita quien tiene
// DESCUENTOS_CONFIGURAR (el dueño o a quien se lo otorgue); los demas los ven en solo lectura.
export default function CamposTopeDescuento({ monto, porcentaje, onChange, porPieza = false }) {
  const { hasPermiso } = useAuth();
  const puede = hasPermiso('DESCUENTOS_CONFIGURAR');
  return (
    <div className="rounded-lg border border-gray-200 p-3">
      <p className="text-sm font-medium text-gray-700">Descuento maximo permitido</p>
      <p className="text-xs text-gray-500 mb-2">
        {puede
          ? 'Lo mas que se le podra descontar al cobrar. Si dejas los dos vacios, no se le podra aplicar descuento.'
          : 'Solo el dueño, o a quien el le de permiso, puede cambiar este tope.'}
      </p>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-xs text-gray-600 mb-1">Monto (${porPieza ? ' por pieza' : ''})</label>
          <input max="99999999.99" className="input" type="number" step="0.01" min="0" disabled={!puede} value={monto ?? ''}
            onChange={(e) => onChange({ monto: e.target.value, porcentaje })} />
        </div>
        <div>
          <label className="block text-xs text-gray-600 mb-1">Porcentaje (%)</label>
          <input className="input" type="number" step="0.01" min="0" max="100" disabled={!puede} value={porcentaje ?? ''}
            onChange={(e) => onChange({ monto, porcentaje: e.target.value })} />
        </div>
      </div>
    </div>
  );
}
