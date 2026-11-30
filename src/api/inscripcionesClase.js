import api from './axios';

/** Horarios fijos del alumno (lugar apartado en una clase todas las semanas). */
export const listHorariosFijos = (alumnoId) => api.get('/inscripciones-clase', { params: { alumnoId } });
export const listClasesParaHorarioFijo = (alumnoId) => api.get('/inscripciones-clase/clases-disponibles', { params: { alumnoId } });
export const crearHorarioFijo = (alumnoId, claseId) => api.post('/inscripciones-clase', { alumnoId, claseId });
export const cancelarHorarioFijo = (id) => api.delete(`/inscripciones-clase/${id}`);

/** Enlace personal "Mis clases" del alumno (para mandarselo); regenerar invalida el anterior. */
export const getEnlaceMisClases = (alumnoId) => api.get('/inscripciones-clase/enlace-mis-clases', { params: { alumnoId } });
export const regenerarEnlaceMisClases = (alumnoId) => api.post('/inscripciones-clase/enlace-mis-clases/regenerar', null, { params: { alumnoId } });

/** Avisos de ausencia (liberan su lugar ese dia) y faltas sin aviso. */
export const listAusenciasHorarioFijo = (alumnoId) => api.get('/inscripciones-clase/ausencias', { params: { alumnoId } });
export const avisarAusencia = (inscripcionId, fecha, motivo) => api.post(`/inscripciones-clase/${inscripcionId}/ausencias`, { fecha, motivo });
export const quitarAvisoAusencia = (ausenciaId) => api.delete(`/inscripciones-clase/ausencias/${ausenciaId}`);
