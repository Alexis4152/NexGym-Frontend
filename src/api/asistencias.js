import api from './axios';

export const listAsistencias = (page = 0, size = 20, { q = '', disciplinaId = '', desde = '', hasta = '' } = {}) =>
  api.get('/asistencias', { params: {
    page, size,
    q: q || undefined,
    disciplinaId: disciplinaId || undefined,
    desde: desde || undefined,
    hasta: hasta || undefined,
  } });
/**
 * A que puede entrar el alumno ahora: clases en horario y acceso libre, con la membresia
 * recomendada. Con `claseId` esa clase de hoy se incluye aunque ya este fuera de horario
 * ("Pasar lista por clase": alguien que llego tarde).
 */
export const opcionesAsistencia = (alumnoId, claseId = null) =>
  api.get('/asistencias/opciones', { params: { alumnoId, ...(claseId ? { claseId } : {}) } });
/** modoInscripcion ('SIEMPRE' | 'SOLO_HOY') solo cuando entra a una clase sin horario fijo ni reserva. */
export const registrarAsistencia = (data) => api.post('/asistencias', data);
export const anularAsistencia = (id, motivo) => api.post(`/asistencias/${id}/anular`, { motivo });

/** "Pasar lista por clase" */
export const listClasesHoy = () => api.get('/asistencias/clases-hoy');
export const listaDeClase = (claseId) => api.get(`/asistencias/clases-hoy/${claseId}/lista`);
