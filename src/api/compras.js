import api from './axios';

export const listCompras = (page = 0, size = 20) => api.get('/compras', { params: { page, size } });
export const createCompra = (data) => api.post('/compras', data);
// Recibir la compra (informativo): la marca como recibida del proveedor. NO suma stock; el
// encargado del inventario ingresa las cantidades recibidas por sucursal desde "Faltantes por ingresar".
export const recibirCompra = (id) => api.post(`/compras/${id}/recibir`);
// Cajas con corte abierto, para elegir de cuál sale el efectivo.
export const cajasConCorte = () => api.get('/compras/cajas-con-corte');
