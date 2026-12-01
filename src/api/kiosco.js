import axios from 'axios';
import api from './axios';

// ---------------------------------------------------------------- la pantalla (sin sesion)
// Cliente aparte, sin el interceptor que manda a /login: la pantalla se identifica con el
// token del dispositivo (X-Kiosco-Token), que solo sirve para escanear.
const kioscoApi = axios.create({ baseURL: import.meta.env.VITE_API_URL || '/api', timeout: 15000 });
const TOKEN_KEY = 'nexorasport_kiosco_token';
// Cada enlace (/plaza, /centro-sur...) guarda su propio token: un mismo equipo puede abrir la
// pantalla que le toca. /kiosco (sin enlace) sigue usando la llave de siempre.
let llave = TOKEN_KEY;
export const usarPantalla = (enlace) => { llave = enlace ? `${TOKEN_KEY}:${enlace}` : TOKEN_KEY; };

export const tokenGuardado = () => localStorage.getItem(llave);
export const guardarToken = (token) => localStorage.setItem(llave, token);
export const olvidarToken = () => localStorage.removeItem(llave);

const conToken = () => ({ headers: { 'X-Kiosco-Token': tokenGuardado() || '' } });

export const vincular = (codigo, enlace) => kioscoApi.post('/public/kiosco/vincular', { codigo, enlace: enlace || null });
/** Marca de la pantalla de un enlace (nombre, sucursal, logo) para mostrarla antes de vincular. */
export const pantalla = (enlace) => kioscoApi.get(`/public/kiosco/pantalla/${encodeURIComponent(enlace)}`);
export const info = () => kioscoApi.get('/public/kiosco/info', conToken());
/** { qr, claseId?, disciplinaId?, membresiaId? } -> lo que se le muestra al alumno. */
export const escanear = (data) => kioscoApi.post('/public/kiosco/escaneo', data, conToken());

// ---------------------------------------------------------------- personal (con sesion)
export const listarDispositivos = () => api.get('/dispositivos-acceso');
export const crearDispositivo = (data) => api.post('/dispositivos-acceso', data);
export const actualizarDispositivo = (id, data) => api.put(`/dispositivos-acceso/${id}`, data);
export const regenerarCodigo = (id) => api.post(`/dispositivos-acceso/${id}/codigo`);
export const revocarDispositivo = (id) => api.delete(`/dispositivos-acceso/${id}`);

/** Avisos de la entrada de hoy posteriores a `desdeId` (los mas nuevos primero). */
export const eventosAcceso = (desdeId = 0) => api.get('/eventos-acceso', { params: { desdeId } });
export const atenderEvento = (id) => api.post(`/eventos-acceso/${id}/atender`);
