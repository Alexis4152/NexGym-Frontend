import api from './axios';

// Ventanas de mantenimiento de la plataforma (replica DemoPV). Cada ventana: { id, inicio, fin, fase }
// con fase 'PROGRAMADA' (no empieza) o 'EN_CURSO'. data = null si no hay ninguna relevante.

/** Sin sesion: lo consulta el Login para mostrar el aviso o la pantalla de mantenimiento. */
export const getMantenimientoPublico = () => api.get('/public/mantenimiento');

/** Panel del SUPER_ADMIN: la ventana programada o en curso, si hay. */
export const getMantenimientoActual = () => api.get('/admin/mantenimiento/actual');

/** @param {{inicio: string, fin: string}} data fechas de un input datetime-local */
export const programarMantenimiento = (data) => api.post('/admin/mantenimiento', data);

export const extenderMantenimiento = (id, fin) => api.put(`/admin/mantenimiento/${id}/extender`, { fin });

/** Solo una ventana que todavia no empieza. */
export const cancelarMantenimiento = (id) => api.delete(`/admin/mantenimiento/${id}`);

/** Termina ya una ventana EN CURSO (el fin pasa a "ahora"): el Login se libera para todos. Solo SUPER_ADMIN. */
export const terminarMantenimiento = (id) => api.put(`/admin/mantenimiento/${id}/terminar`);
