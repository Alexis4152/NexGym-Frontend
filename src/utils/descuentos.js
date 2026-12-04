import { tx } from '../i18n';
// Espejo de TopeDescuento (backend): topes de descuento por plan/articulo que fija el dueño.
// Tope en monto (por pieza) y en % del importe; si estan los dos manda el mas restrictivo,
// si no hay ninguno no se puede descontar. El backend valida de nuevo al guardar.

const num = (v) => (v === null || v === undefined || v === '' ? null : Number(v));

/** Lo mas que se le puede descontar a `precio` x `cantidad`; 0 si no tiene topes. */
export function maximoDescuento(precio, cantidad, maxMonto, maxPorcentaje) {
  const monto = num(maxMonto);
  const pct = num(maxPorcentaje);
  if (monto === null && pct === null) return 0;
  const bruto = Number(precio || 0) * Number(cantidad || 1);
  let max = bruto;
  if (monto !== null) max = Math.min(max, monto * Number(cantidad || 1));
  if (pct !== null) max = Math.min(max, Math.round(bruto * pct) / 100);
  return Math.max(0, max);
}

export function tieneTope(maxMonto, maxPorcentaje) {
  return num(maxMonto) !== null || num(maxPorcentaje) !== null;
}

/** "hasta $50 o 10%" / "sin descuento". `porPieza` agrega "por pieza" al monto. */
export function textoTope(maxMonto, maxPorcentaje, porPieza = false) {
  const partes = [];
  if (num(maxMonto) !== null) partes.push(`$${Number(maxMonto).toFixed(2)}${porPieza ? ' ' + tx('por pieza') : ''}`);
  if (num(maxPorcentaje) !== null) partes.push(`${Number(maxPorcentaje)}%`);
  return partes.length ? tx('hasta {0}', partes.join(' ' + tx('o') + ' ')) : tx('sin descuento');
}

/** Mensaje de error del descuento capturado, o null si es valido. */
export function errorDescuento(descuento, precio, cantidad, maxMonto, maxPorcentaje) {
  const d = Number(descuento || 0);
  if (d === 0) return null;
  if (d < 0) return tx('El descuento no puede ser negativo');
  if (!tieneTope(maxMonto, maxPorcentaje)) return tx('No tiene un tope de descuento configurado por el dueño');
  const max = maximoDescuento(precio, cantidad, maxMonto, maxPorcentaje);
  if (d > max + 0.001) return tx('El descuento máximo es de ${0}', max.toFixed(2));
  return null;
}
