// Plantilla fija del aviso de mantenimiento que ve cualquiera en el Login (es de la plataforma,
// no de un centro). El SUPER_ADMIN solo elige las fechas/horas (ver pages/Mantenimiento.jsx);
// el texto es siempre este, para que sea consistente sin importar quien lo programe. Login.jsx
// y la vista previa de Mantenimiento.jsx comparten estas funciones.
import { LOCALE, tx } from '../i18n';

function formatoDia(iso) {
  return new Date(iso).toLocaleDateString(LOCALE, { weekday: 'long', day: 'numeric', month: 'long' });
}

function formatoHora(iso) {
  return new Date(iso).toLocaleTimeString(LOCALE, { hour: 'numeric', minute: '2-digit', hour12: true });
}

/** Aviso ANTES de que empiece la ventana (fase PROGRAMADA). */
export function mensajeMantenimientoProgramado(inicio, fin) {
  const mismoDia = new Date(inicio).toDateString() === new Date(fin).toDateString();
  const cuando = mismoDia
    ? tx('el {0}, de {1} a {2}', formatoDia(inicio), formatoHora(inicio), formatoHora(fin))
    : tx('del {0} a las {1}, hasta el {2} a las {3}', formatoDia(inicio), formatoHora(inicio), formatoDia(fin), formatoHora(fin));
  return tx('Estimado usuario: tendremos una ventana de mantenimiento programada {0} (hora aproximada). '
    + 'Durante ese tiempo el sistema podría no estar disponible. Agradecemos tu paciencia.', cuando);
}

/** Aviso MIENTRAS la ventana está en curso (fase EN_CURSO). */
export function mensajeMantenimientoEnCurso(fin) {
  return tx('Estimado usuario: en este momento estamos realizando mantenimiento al sistema. '
    + 'Hora estimada de finalización: {0}. Agradecemos tu paciencia.', formatoHora(fin));
}
