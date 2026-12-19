import api from './axios';

// Tema de temporada del inicio de sesion (ver utils/loginThemes.js): { temporadaActiva }.

/** Sin sesion: lo consulta el pase de acceso (Login, Olvide mi contrasena, Restablecer). */
export const getTemaLoginPublico = () => api.get('/public/tema-login');

/** Panel del SUPER_ADMIN (Mantenimiento). */
export const getTemaLogin = () => api.get('/admin/tema-login');

/** Activa o desactiva el tema del mes en el Login de todos los centros. Solo SUPER_ADMIN. */
export const actualizarTemaLogin = (temporadaActiva) => api.put('/admin/tema-login', { temporadaActiva });
