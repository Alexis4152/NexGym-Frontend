import api from './axios';

// Reportes (catalogo estilo corporacion). params: { from, to, sucursalId }
export const catalogo = () => api.get('/reportes/catalogo');
export const reporteDetallado = (tipo, params) => api.get(`/reportes/catalogo/${tipo}`, { params });
export const exportarReporteDetallado = (tipo, format, params) =>
  api.get(`/reportes/catalogo/${tipo}/export`, { params: { ...params, format }, responseType: 'blob' });
