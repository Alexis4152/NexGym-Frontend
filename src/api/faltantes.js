import api from './axios';

// Faltantes de efectivo a cargo de una persona (se generan al resolver una diferencia como
// faltante confirmado). Solo administradores.
export const listFaltantes = (pagados = false, page = 0, size = 20) =>
  api.get('/faltantes', { params: { pagados, page, size } });
export const totalFaltantesPendiente = () => api.get('/faltantes/total-pendiente');
export const listPagosFaltante = (id) => api.get(`/faltantes/${id}/pagos`);
// { monto, metodo: CAJA|TRANSFERENCIA|EFECTIVO_EXTERNO|NOMINA, corteId? (con CAJA), referencia?, comprobanteUrl? }
export const pagarFaltante = (id, data) => api.post(`/faltantes/${id}/pagos`, data);
