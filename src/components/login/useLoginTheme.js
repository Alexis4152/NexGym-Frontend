import { useEffect, useMemo, useState } from 'react';
import { getTemaLoginPublico } from '../../api/temaLogin';
import { getMonthTheme, mexicoNow, PLAIN_THEME } from '../../utils/loginThemes';

// El interruptor se pide una sola vez por carga de la pagina: Login, Olvide y Restablecer lo
// comparten al navegar entre ellas sin volver a consultar el backend.
let pedido = null;

function temaActual(activo) {
  if (!activo) return PLAIN_THEME;
  const ahora = mexicoNow();
  return getMonthTheme(ahora.month, ahora.year);
}

/**
 * Tema del pase de acceso: el del mes actual en la hora de Mexico, o el pase sin adornos si el
 * SUPER_ADMIN apago los temas (Mantenimiento). Mientras llega la respuesta se muestra sin
 * adornos, para no "brincar" de un tema a otro; si el backend no responde, se queda con el tema
 * del mes (es el comportamiento por defecto).
 */
export default function useLoginTheme() {
  const [activo, setActivo] = useState(null);

  useEffect(() => {
    let cancelado = false;
    pedido = pedido ?? getTemaLoginPublico()
      .then((r) => r.data.data?.temporadaActiva !== false)
      .catch(() => { pedido = null; return true; });
    pedido.then((v) => { if (!cancelado) setActivo(v); });
    return () => { cancelado = true; };
  }, []);

  return useMemo(() => (activo === null ? PLAIN_THEME : temaActual(activo)), [activo]);
}
