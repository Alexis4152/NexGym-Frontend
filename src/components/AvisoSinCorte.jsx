import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import * as cortesCajaApi from '../api/cortesCaja';
import { tx } from '../i18n';

/** Corte de caja abierto de quien tiene la sesion: `undefined` mientras carga, `null` si no tiene. */
export function useCorteAbierto() {
  const [corte, setCorte] = useState(undefined);
  useEffect(() => {
    cortesCajaApi.getCorteAbierto().then(({ data }) => setCorte(data.data ?? null)).catch(() => setCorte(null));
  }, []);
  return corte;
}

/** Aviso de "no hay corte abierto", igual al del punto de venta. `accion`: lo que no se puede hacer. */
export default function AvisoSinCorte({ accion, className = '' }) {
  return (
    <div className={`bg-red-50 border border-red-200 text-red-800 text-sm rounded-lg px-4 py-3 ${className}`}>
      ⚠️ {tx('No hay corte de caja abierto. Debes')} <Link to="/cortes-caja" className="underline font-semibold">{tx('abrir un corte')}</Link> {tx('antes de poder {0}', accion)}.
    </div>
  );
}
