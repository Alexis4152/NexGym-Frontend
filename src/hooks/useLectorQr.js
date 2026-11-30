import { useEffect, useRef, useState } from 'react';

// Un QR leido por un lector fisico se "escribe" completo en el campo; un nombre tecleado a
// mano nunca llega a esta longitud.
export const LARGO_MINIMO_QR = 20;
// El lector "teclea" cada caracter con pocos milisegundos de diferencia; una persona tarda
// mas de ~80 ms entre teclas. Si llega una rafaga asi y luego silencio, es un escaneo y se
// procesa solo, aunque el lector no mande Enter al final.
const MS_MAX_ENTRE_TECLAS_LECTOR = 50;
const MS_SILENCIO_FIN_ESCANEO = 120;

/**
 * Campo de texto que sirve para buscar por nombre Y para un lector de QR USB: detecta la rafaga
 * del lector (o su Enter/Tab final) y llama `onEscaneo(codigo)` sin que nadie presione nada.
 * Devuelve el valor (para la busqueda por nombre) y las props para el <input>.
 */
export function useLectorQr(onEscaneo) {
  const [valor, setValor] = useState('');
  const inputRef = useRef(null);
  const teclasRef = useRef([]);
  const timerRef = useRef(null);
  const onEscaneoRef = useRef(onEscaneo);

  useEffect(() => { onEscaneoRef.current = onEscaneo; });
  useEffect(() => () => clearTimeout(timerRef.current), []);

  function esRafagaDeLector() {
    const t = teclasRef.current;
    if (t.length < LARGO_MINIMO_QR) return false;
    return (t[t.length - 1] - t[0]) / (t.length - 1) <= MS_MAX_ENTRE_TECLAS_LECTOR;
  }

  function onChange(e) {
    const v = e.target.value;
    setValor(v);
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      if (esRafagaDeLector() && v.trim().length >= LARGO_MINIMO_QR) onEscaneoRef.current(v.trim());
    }, MS_SILENCIO_FIN_ESCANEO);
  }

  function onKeyDown(e) {
    if (e.key.length === 1) {
      const ahora = performance.now();
      const t = teclasRef.current;
      if (t.length && ahora - t[t.length - 1] > MS_MAX_ENTRE_TECLAS_LECTOR * 2) teclasRef.current = [];
      teclasRef.current.push(ahora);
      return;
    }
    // Algunos lectores terminan con Enter y otros con Tab: cualquiera de los dos dispara ya.
    if ((e.key === 'Enter' || (e.key === 'Tab' && esRafagaDeLector())) && valor.trim().length >= LARGO_MINIMO_QR) {
      e.preventDefault();
      clearTimeout(timerRef.current);
      onEscaneoRef.current(valor.trim());
    }
  }

  /** Vacia el campo y lo deja listo (con foco) para el siguiente escaneo. */
  function limpiar() {
    setValor('');
    teclasRef.current = [];
    setTimeout(() => inputRef.current?.focus(), 0);
  }

  return {
    valor,
    /** true si lo escrito parece nombre (no un QR a medio escanear): para la busqueda por nombre. */
    esBusquedaPorNombre: !!valor && valor.length < LARGO_MINIMO_QR,
    inputProps: { ref: inputRef, value: valor, onChange, onKeyDown },
    limpiar,
    enfocar: () => setTimeout(() => inputRef.current?.focus(), 0),
  };
}
