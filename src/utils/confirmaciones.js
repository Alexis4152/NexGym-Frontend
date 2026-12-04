import { tx } from '../i18n';
// Mensajes estandar del modal de confirmacion (NotifyContext#confirmDialog) para las
// acciones que crean o modifican registros. Regla: toda accion que guarde, modifique,
// cancele o elimine algo pide confirmacion antes de llamar al backend.

/** Alta o edicion de un registro. `que` con articulo: "el alumno", "la sucursal"... */
export function confirmarGuardado(confirmDialog, { editando, que, nombre }) {
  const etiqueta = nombre ? ` "${String(nombre).trim()}"` : '';
  return confirmDialog(
    // `que` llega en español ("al alumno", "la sucursal"...) y se traduce aqui, una sola vez para todo el portal.
    editando ? tx('¿Guardar los cambios de {0}{1}?', tx(que), etiqueta) : tx('¿Registrar {0}{1}?', tx(que), etiqueta),
    { title: editando ? tx('Confirmar cambios') : tx('Confirmar registro'), confirmLabel: editando ? tx('Sí, guardar') : tx('Sí, registrar') },
  );
}

/** Cualquier otra accion (subir una foto, ajustar stock, abrir un corte...). */
export function confirmarAccion(confirmDialog, mensaje, { title = tx('Confirmar acción'), confirmLabel = tx('Sí, continuar'), danger = false } = {}) {
  return confirmDialog(mensaje, { title, confirmLabel, danger });
}
