import api from './axios';

// Creditos (fiado) a alumnos -- solo con el modulo activo en Configuracion del centro.
export const getResumenCreditos = (q = '') => api.get('/creditos', { params: { q: q || undefined } });
export const getCuentaPorQr = (codigoQr) => api.get(`/creditos/por-qr/${encodeURIComponent(codigoQr)}`);
export const getDetalleCredito = (alumnoId) => api.get(`/creditos/alumnos/${alumnoId}`);
// { monto, metodoPago: EFECTIVO|TARJETA|TRANSFERENCIA, montoRecibido?, nota? }
export const registrarAbono = (alumnoId, data) => api.post(`/creditos/alumnos/${alumnoId}/abonos`, data);
export const cancelarAbono = (abonoId, motivo) => api.post(`/creditos/abonos/${abonoId}/cancelar`, { motivo });
export const autorizarCredito = (alumnoId, autorizado) => api.put(`/creditos/alumnos/${alumnoId}/autorizacion`, { autorizado });
export const perdonarInteres = (interesId, motivo) => api.post(`/creditos/intereses/${interesId}/perdonar`, { motivo });
// Sin QR: por nombre o telefono (hay que validar su identificacion oficial).
export const buscarAlumnosCredito = (nombre, telefono) => api.get('/creditos/buscar-alumnos', { params: { nombre, telefono } });
export const getCuentaPorAlumno = (alumnoId) => api.get(`/creditos/alumnos/${alumnoId}/cuenta`);
