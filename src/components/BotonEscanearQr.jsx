import { useState } from 'react';
import CamaraScanner from './CamaraScanner.jsx';
import { tx } from '../i18n';

/**
 * Boton reutilizable para los buscadores de alumno: abre la camara del dispositivo y escanea el
 * QR del alumno. `onCodigo(texto)` resuelve el codigo (puede ser async) y devuelve { ok, mensaje }
 * para mostrar el aviso dentro de la camara, igual que CamaraScanner.
 */
export default function BotonEscanearQr({ onCodigo, titulo = 'Escanear QR del alumno', etiqueta = 'Cámara', className = '' }) {
  const [abierta, setAbierta] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setAbierta(true)}
        className={'shrink-0 rounded-lg border border-brand-300 text-brand-700 hover:bg-brand-50 px-3 py-2 text-sm font-medium ' + className}
        title={tx('Escanear QR con la cámara')}
      >
        📷 {tx(etiqueta)}
      </button>
      {abierta && (
        <CamaraScanner
          titulo={titulo}
          onCodigo={onCodigo}
          onClose={() => setAbierta(false)}
        />
      )}
    </>
  );
}
