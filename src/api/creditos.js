import api from './axios';

// Creditos (fiado) a alumnos -- solo con el modulo activo en Configuracion del centro.
export const getResumenCreditos = (q = '') => api.get('/creditos', { params: { q: q || undefined } });
export const getCuentaPorQr = (codigoQr) => api.get(`/creditos/por-qr/${encodeURIComponent(codigoQr)}`);
export const getDetalleCredito = (alumnoId) => api.get(`/creditos/alumnos/${alumnoId}`);
// { monto, metodoPago: EFECTIVO|TARJETA|TRANSFERENCIA, montoRecibido?, nota? }
export const registrarAbono = (alumnoId, data) => api.post(`/creditos/alumnos/${alumnoId}/abonos`, data);
export const cancelarAbono = (abonoId, motivo) => api.post(`/creditos/abonos/${abonoId}/cancelar`, { motivo });
