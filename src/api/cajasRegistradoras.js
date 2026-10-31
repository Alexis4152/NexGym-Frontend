import api from './axios';

// Cajas registradoras (cajones fisicos) por sucursal, con su estado: en uso o cerrada con su entrega pendiente.
export const listCajasRegistradoras = () => api.get('/cajas-registradoras');
export const createCajaRegistradora = (data) => api.post('/cajas-registradoras', data);
export const updateCajaRegistradora = (id, data) => api.put(`/cajas-registradoras/${id}`, data);
// Retirar (RETIRO) o agregar (FONDO) efectivo con la caja cerrada -- solo administradores
export const movimientoCajaCerrada = (id, data) => api.post(`/cajas-registradoras/${id}/movimientos`, data);
export const listPersonasCaja = () => api.get('/cajas-registradoras/personas');
// Reabrir una caja que ya hizo su corte de fin de dia -- solo administradores
export const reabrirDiaCaja = (id) => api.post(`/cajas-registradoras/${id}/reabrir-dia`);
// "Ultimas entregas de caja" entre turnos y su resolucion -- solo administradores
export const listEntregas = (page = 0, size = 20) => api.get('/cajas-registradoras/entregas', { params: { page, size } });
export const contarEntregasSinResolver = () => api.get('/cajas-registradoras/entregas/sin-resolver');
// { resolucion: RETIRO_NO_REGISTRADO|FALTANTE|ERROR_CONTEO, nota, responsableId?, monto?, ocurridoEn?, personaId?, destino? }
export const resolverEntrega = (corteId, data) => api.post(`/cajas-registradoras/entregas/${corteId}/resolver`, data);
// A quien le llega el reporte de fin de dia: { alDueno, usuarioIds, emails }
export const getDestinatariosReporte = () => api.get('/cajas-registradoras/destinatarios-reporte');
export const updateDestinatariosReporte = (data) => api.put('/cajas-registradoras/destinatarios-reporte', data);
