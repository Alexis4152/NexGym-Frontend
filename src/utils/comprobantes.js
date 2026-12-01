// Hallazgo G7: un comprobante solo se muestra como enlace si es un archivo subido al sistema
// (ruta /uploads/...). Cualquier otro valor (javascript:, una pagina externa) se ignora.
const RUTA_VALIDA = /^\/uploads\/[A-Za-z0-9_-]+(\/[A-Za-z0-9_.-]+)+$/;

export function comprobanteSeguro(url) {
  if (typeof url !== 'string') return null;
  const ruta = url.trim();
  return !ruta.includes('..') && RUTA_VALIDA.test(ruta) ? ruta : null;
}
