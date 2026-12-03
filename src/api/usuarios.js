import api from './axios';

export const listUsuarios = (page = 0, size = 20) => api.get('/usuarios', { params: { page, size } });
export const createUsuario = (data) => api.post('/usuarios', data);
export const updateUsuario = (id, data) => api.put(`/usuarios/${id}`, data);
export const deactivateUsuario = (id) => api.delete(`/usuarios/${id}`);
/** Permisos de descuentos de una persona (solo el dueño). */
export const updatePermisosDescuento = (id, configurar, aplicar) => api.put(`/usuarios/${id}/permisos-descuento`, { configurar, aplicar });
/** Nueva contraseña temporal por correo, mientras el usuario no haya entrado por primera vez. */
export const reenviarAcceso = (id) => api.post(`/usuarios/${id}/reenviar-acceso`);
export const updatePermisosCredito = (id, otorgar, autorizar) => api.put(`/usuarios/${id}/permisos-credito`, { otorgar, autorizar });
