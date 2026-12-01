import { useEffect, useRef } from 'react';
import { LARGO_MINIMO_QR } from './useLectorQr.js';

const MS_MAX_ENTRE_TECLAS = 50;
const MS_SILENCIO_FIN = 120;

/**
 * Lector de QR USB para una pantalla sin campos de texto (modo kiosco): escucha el teclado de
 * toda la pagina, asi nunca se "pierde el foco". Reconoce la rafaga del lector (teclas a
 * menos de 50 ms) y la entrega al terminar (Enter, Tab o un silencio corto). Lo que una
 * persona teclee despacio se ignora.
 */
export function useLectorGlobal(onEscaneo, activo = true) {
  const bufferRef = useRef('');
  const ultimaRef = useRef(0);
  const timerRef = useRef(null);
  const onEscaneoRef = useRef(onEscaneo);

  useEffect(() => { onEscaneoRef.current = onEscaneo; });

  useEffect(() => {
    if (!activo) return undefined;
    function entregar() {
      const codigo = bufferRef.current.trim();
      bufferRef.current = '';
      if (codigo.length >= LARGO_MINIMO_QR) onEscaneoRef.current(codigo);
    }
    function onKeyDown(e) {
      const ahora = performance.now();
      if (e.key === 'Enter' || e.key === 'Tab') {
        if (bufferRef.current) {
          e.preventDefault();
          clearTimeout(timerRef.current);
          entregar();
        }
        return;
      }
      if (e.key.length !== 1) return;
      if (ahora - ultimaRef.current > MS_MAX_ENTRE_TECLAS * 2) bufferRef.current = '';
      ultimaRef.current = ahora;
      bufferRef.current += e.key;
      clearTimeout(timerRef.current);
      timerRef.current = setTimeout(entregar, MS_SILENCIO_FIN);
    }
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      clearTimeout(timerRef.current);
    };
  }, [activo]);
}
