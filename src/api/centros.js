import api from './axios';

export const listCentros = () => api.get('/centros');
export const listCentrosDisponibles = () => api.get('/centros/disponibles');
export const getCentro = (id) => api.get(`/centros/${id}`);
// Articulos vendibles del centro, para elegir los elegibles a credito a plazo en la configuracion
export const getArticulosVendibles = (id) => api.get(`/centros/${id}/articulos-vendibles`);
// Centro en el que se trabaja ahora (logo, nombre) y la sucursal activa, para el menu lateral
export const getCentroActual = () => api.get('/centros/actual');
export const createCentro = (data) => api.post('/centros', data);
export const updateCentro = (id, data) => api.put(`/centros/${id}`, data);
// Tope de sucursales (plan contratado); solo SUPER_ADMIN. limiteSucursales null = sin limite.
export const setLimiteSucursales = (id, limiteSucursales) => api.put(`/centros/${id}/limite-sucursales`, { limiteSucursales });
export const uploadLogoCentro = (id, file) => {
  const formData = new FormData();
  formData.append('file', file);
  return api.post(`/centros/${id}/logo`, formData);
};

/** Festivos / dias en que el centro no abre (ver CalendarioCentroService). */
export const listDiasInhabiles = (centroId) => api.get(`/centros/${centroId}/dias-inhabiles`);
export const agregarDiaInhabil = (centroId, data) => api.post(`/centros/${centroId}/dias-inhabiles`, data);
export const eliminarDiaInhabil = (centroId, id) => api.delete(`/centros/${centroId}/dias-inhabiles/${id}`);
