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

/**
 * Aviso de "no hay corte abierto", el mismo en todo el sistema. `accion`: lo que no se puede hacer
 * (ya traducida); `nota`: aclaracion opcional al final. El boton lleva a Cortes de caja.
 */
export default function AvisoSinCorte({ accion, nota, className = '' }) {
  return (
    <div className={`flex flex-wrap items-center justify-between gap-x-3 gap-y-2 bg-red-50 border border-red-200 text-red-800 text-sm rounded-lg px-4 py-3 ${className}`}>
      <p className="min-w-0 flex-1">⚠️ {tx('No hay corte de caja abierto. Debes abrir uno antes de poder {0}.', accion)}{nota ? ` ${nota}` : ''}</p>
      <Link to="/cortes-caja" className="btn-chip-peligro bg-white">{tx('Abrir corte de caja')}</Link>
    </div>
  );
}
