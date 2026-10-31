import api from './axios';

// Reembolsos: lo que el centro le debe a quien puso efectivo de su bolsa en una caja (un aporte).
export const listReembolsos = (estado = 'PENDIENTE', page = 0, size = 20) =>
  api.get('/reembolsos', { params: { estado, page, size } });
export const totalReembolsosPendiente = () => api.get('/reembolsos/total-pendiente');
// { origen: 'CORTE', corteId } o { origen: 'EXTERNO', metodo: TRANSFERENCIA|EFECTIVO_EXTERNO, pagadoPorId?, referencia?, comprobanteUrl? }
export const pagarReembolso = (id, data) => api.post(`/reembolsos/${id}/pagar`, data);
