// A que pantalla llevar al abrir una notificacion. Se resuelve primero por la entidad concreta
// (articulo, clase, alumno...) y, para los avisos agregados del centro (sin una entidad puntual),
// por el tipo. Devuelve null si no hay un destino razonable (se queda en la bandeja).
export function rutaDeNotificacion(n) {
  switch (n.entidadTipo) {
    case 'APARTADO': return '/apartados';
    case 'APARTADO_PLAN': return '/apartados?tab=planes';
    case 'ARTICULO': return '/inventario';
    case 'CLASE': return '/clases';
    case 'RESERVA': return '/clases';
    case 'DISCIPLINA': return '/disciplinas';
    case 'PLAN': return '/planes';
    case 'MOVIMIENTO': return '/caja';
    case 'INSTRUCTOR': return '/clases';
    case 'MEMBRESIA': return n.alumnoId ? `/alumnos/${n.alumnoId}` : '/membresias';
    case 'ALUMNO': return n.alumnoId ? `/alumnos/${n.alumnoId}` : '/alumnos';
    case 'CENTRO':
      // Avisos agregados del centro: no apuntan a un registro, llevan a la seccion.
      return n.tipo === 'ADMIN_ALUMNOS_SALDO_PENDIENTE' ? '/alumnos' : '/membresias';
    default:
      // Sin entidad reconocida: si viene ligada a un alumno, a su ficha.
      return n.alumnoId ? `/alumnos/${n.alumnoId}` : null;
  }
}

// Texto corto para el boton "ir a..." segun el destino.
export function etiquetaDestinoNotificacion(n) {
  switch (n.entidadTipo) {
    case 'APARTADO':
    case 'APARTADO_PLAN': return 'Ver apartado';
    case 'ARTICULO': return 'Ver en inventario';
    case 'CLASE':
    case 'RESERVA': return 'Ver clases';
    case 'DISCIPLINA': return 'Ver disciplinas';
    case 'PLAN': return 'Ver planes';
    case 'MOVIMIENTO': return 'Ver en caja';
    case 'INSTRUCTOR': return 'Ver clases';
    case 'MEMBRESIA': return n.alumnoId ? 'Ver alumno' : 'Ver membresías';
    case 'ALUMNO': return n.alumnoId ? 'Ver alumno' : 'Ver alumnos';
    case 'CENTRO': return n.tipo === 'ADMIN_ALUMNOS_SALDO_PENDIENTE' ? 'Ver alumnos' : 'Ver membresías';
    default: return n.alumnoId ? 'Ver alumno' : null;
  }
}
