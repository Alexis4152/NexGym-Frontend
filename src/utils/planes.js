import { tx } from '../i18n';
/** Descripcion corta y computada de un MembresiaPlanDto (el modelo no guarda un texto
 * libre de "descripcion" -- se arma a partir de tipoPlan/duracion/clases/disciplinas). */
export function describirPlan(p) {
  const partes = [];
  if (p.tipoPlan === 'PERIODO') partes.push(`${p.duracionCantidad} ${tx(p.duracionUnidad || '').toLowerCase()}(s)`);
  else if (p.tipoPlan === 'POR_CLASES') {
    partes.push(tx('{0} clases', p.numeroClasesIncluidas));
    if (p.duracionCantidad) partes.push(tx('vigencia {0}', `${p.duracionCantidad} ${tx(p.duracionUnidad || '').toLowerCase()}(s)`));
  } else if (p.tipoPlan === 'PASE') partes.push(tx('1 clase individual'));
  else if (p.tipoPlan === 'PERSONALIZADO') partes.push(tx('Personalizado'));

  partes.push(p.accesoCompleto ? tx('acceso a todas las disciplinas') : (p.disciplinaNombres?.length ? p.disciplinaNombres.join(', ') : tx('sin disciplinas asignadas')));
  if (p.permiteAbonos) partes.push(tx('permite abonos'));
  return partes.join(' · ');
}

/** true cuando el plan ya no tiene lugar para un alumno NUEVO (ver
 * MembresiaService#assertCupoDisponible en el backend, que es quien realmente lo
 * bloquea -- esto solo evita el viaje al servidor para el caso obvio). */
export function planLleno(p) {
  return p.limiteAlumnos != null && p.cupoDisponible === 0;
}

/** Texto de cupo para mostrar en la tarjeta del plan, o null si el plan no tiene limite. */
export function textoCupo(p) {
  if (p.limiteAlumnos == null) return null;
  return planLleno(p) ? tx('Cupo lleno') : tx('{0} de {1} lugares disponibles', p.cupoDisponible, p.limiteAlumnos);
}
