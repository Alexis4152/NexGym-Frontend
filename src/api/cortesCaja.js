import api from './axios';

export const getCorteAbierto = () => api.get('/cortes-caja/abierto');
export const listCortesCaja = (filtros = {}, page = 0, size = 20) =>
  api.get('/cortes-caja', { params: { ...filtros, page, size } });
export const listCajeros = () => api.get('/cortes-caja/cajeros');
export const getCorteCaja = (id) => api.get(`/cortes-caja/${id}`);
export const getCorteCajaResumen = (id) => api.get(`/cortes-caja/${id}/resumen`);
// { cajaRegistradoraId, montoContado, deAcuerdo, confirmacionDiferenciaGrande?, nota? }
export const abrirCorteCaja = (data) => api.post('/cortes-caja/abrir', data);
// { montoContado, notas?, confirmacionDiferenciaGrande? } -- cierre con arqueo
export const cerrarCorteCaja = (id, data) => api.post(`/cortes-caja/${id}/cerrar`, data);
// Igual que cerrar, pero ademas manda el reporte del dia de la caja y la bloquea hasta manana
export const finDeDiaCorte = (id, data) => api.post(`/cortes-caja/${id}/fin-de-dia`, data);
// { resolucion: FALTANTE|SOBRANTE|ERROR_CONTEO, nota, responsableId? } -- solo administradores
export const resolverArqueo = (id, data) => api.post(`/cortes-caja/${id}/resolver-arqueo`, data);
export const contarArqueosSinResolver = () => api.get('/cortes-caja/arqueos/sin-resolver');
// { metodoConteo, montoContado?, reportadoPorId?, evidenciaUrl?, motivo } -- solo administradores
export const forzarCierreCorte = (id, data) => api.post(`/cortes-caja/${id}/forzar-cierre`, data);
export const listMovimientosCorte = (id) => api.get(`/cortes-caja/${id}/movimientos`);
export const listMovimientosRecibidos = (id) => api.get(`/cortes-caja/${id}/movimientos-recibidos`);
// Ventas y pagos de membresia cancelados del turno, con quien los cancelo
export const listCancelacionesCorte = (id) => api.get(`/cortes-caja/${id}/cancelaciones`);
// Productos de una venta cancelada que aparece en el corte
export const listProductosCancelados = (corteId, ventaId) => api.get(`/cortes-caja/${corteId}/ventas/${ventaId}/productos`);
export const registrarMovimientoCorte = (id, data) => api.post(`/cortes-caja/${id}/movimientos`, data);
export const subirComprobanteCorte = (file) => {
  const fd = new FormData();
  fd.append('file', file);
  return api.post('/cortes-caja/comprobantes', fd);
};
// Reporte de fin de dia (el Excel que se manda por correo al cerrar el dia de la caja).
// Descargar: solo SUPER_ADMIN y dueno del centro (SUPERVISOR). Reenviar: encargado (ADMIN) en adelante.
export const descargarReporteFinDia = (id) => api.get(`/cortes-caja/${id}/reporte-fin-dia.xlsx`, { responseType: 'blob' });
export const reenviarReporteFinDia = (id) => api.post(`/cortes-caja/${id}/reporte-fin-dia/reenviar`);
