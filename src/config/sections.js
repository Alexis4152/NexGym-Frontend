import { tx } from '../i18n';

// Catalogo de secciones (RBAC) para el sidebar y el guard de rutas. Debe reflejar
// el enum Seccion del backend (com.nexora.sport.model.Seccion). Usado por Roles.jsx
// para el checklist de permisos por rol -- NO reordenar/agrupar aqui, es un catalogo
// plano de "que puede ver" un rol, independiente de como se organice el menu.
export const SECTIONS = [
  { code: 'DASHBOARD', label: tx('Panel'), icon: '📊', path: '/' },
  { code: 'ALUMNOS', label: tx('Alumnos'), icon: '🧑‍🤝‍🧑', path: '/alumnos' },
  { code: 'MEMBRESIAS', label: tx('Membresias'), icon: '🎫', path: '/membresias' },
  { code: 'CLASES', label: tx('Clases y horarios'), icon: '🗓️', path: '/clases' },
  { code: 'ASISTENCIA', label: tx('Asistencia'), icon: '✅', path: '/asistencia' },
  { code: 'INSTRUCTORES', label: tx('Instructores'), icon: '🏋️', path: '/instructores' },
  { code: 'DISCIPLINAS', label: tx('Disciplinas'), icon: '🥊', path: '/disciplinas' },
  { code: 'INVENTARIO', label: tx('Inventario'), icon: '📦', path: '/inventario' },
  { code: 'TIENDA', label: tx('Tienda'), icon: '🛍️', path: '/tienda' },
  { code: 'CAJA', label: tx('Caja'), icon: '💰', path: '/caja' },
  { code: 'COMPRAS', label: tx('Compras y proveedores'), icon: '🚚', path: '/compras' },
  { code: 'REPORTES', label: tx('Reportes'), icon: '📈', path: '/reportes' },
  { code: 'NOTIFICACIONES', label: tx('Notificaciones'), icon: '🔔', path: '/notificaciones' },
  { code: 'USUARIOS', label: tx('Usuarios'), icon: '👤', path: '/usuarios' },
  { code: 'ROLES', label: tx('Roles y permisos'), icon: '🔐', path: '/roles' },
  { code: 'CENTROS', label: tx('Centros'), icon: '🏢', path: '/centros' },
];

// Estructura de NAVEGACION del sidebar -- puramente organizacion visual, agrupa
// pantallas relacionadas bajo un encabezado colapsable. NO otorga permisos: cada
// hijo sigue respetando exactamente el mismo `section` (Seccion backend) que tenia
// como pestaña o como item plano antes de esta reorganizacion (ver auditoria de la
// tarea "reorganizar navegacion"). Si un hijo no tiene `section` usa `requires`
// ('admin' | 'superAdmin') para casos especiales que ya existian (Centros, Config.
// del centro) y que tampoco pasan por Seccion.
export const NAV_GROUPS = [
  { type: 'link', code: 'DASHBOARD', label: tx('Panel'), icon: '📊', path: '/', section: 'DASHBOARD' },
  {
    type: 'group', code: 'GRUPO_VENTAS', label: tx('Ventas y tienda'), icon: '🛒',
    children: [
      { code: 'PUNTO_VENTA', label: tx('Punto de venta'), path: '/punto-venta', section: 'TIENDA' },
      { code: 'VENTAS', label: tx('Ventas'), path: '/ventas', section: 'TIENDA' },
      { code: 'APARTADOS', label: tx('Apartados'), path: '/apartados', section: 'TIENDA' },
      // Solo si el centro activo el modulo (Configuracion del centro) y con permiso CREDITOS_VER.
      { code: 'CREDITOS', label: tx('Créditos'), path: '/creditos', section: 'TIENDA', permiso: 'CREDITOS_VER', modulo: 'creditos' },
      { code: 'CATALOGO_PUBLICO', label: tx('Catálogo público'), path: '/catalogo-publico', section: 'TIENDA' },
    ],
  },
  {
    type: 'group', code: 'GRUPO_MEMBRESIAS', label: tx('Membresías y cobranza'), icon: '🎫',
    children: [
      { code: 'MEMBRESIAS', label: tx('Membresías'), path: '/membresias', section: 'MEMBRESIAS' },
      { code: 'PLANES', label: tx('Planes'), path: '/planes', section: 'MEMBRESIAS' },
    ],
  },
  {
    type: 'group', code: 'GRUPO_DEPORTIVA', label: tx('Gestión deportiva'), icon: '🏋️',
    children: [
      { code: 'ALUMNOS', label: tx('Alumnos'), path: '/alumnos', section: 'ALUMNOS' },
      { code: 'CLASES', label: tx('Clases y horarios'), path: '/clases', section: 'CLASES' },
      { code: 'ASISTENCIA', label: tx('Asistencia'), path: '/asistencia', section: 'ASISTENCIA' },
      { code: 'DISPOSITIVOS_ACCESO', label: tx('Pantalla de acceso'), path: '/dispositivos-acceso', requires: 'admin' },
      { code: 'INSTRUCTORES', label: tx('Instructores'), path: '/instructores', section: 'INSTRUCTORES' },
      { code: 'DISCIPLINAS', label: tx('Disciplinas'), path: '/disciplinas', section: 'DISCIPLINAS' },
      // Instalaciones (Lugar) sigue viviendo bajo Seccion=CLASES en el backend
      // (LugarController @sectionAccess.check('CLASES')) -- solo se separo la
      // navegacion, no se creo un permiso nuevo.
      { code: 'INSTALACIONES', label: tx('Instalaciones'), path: '/instalaciones', section: 'CLASES' },
      // Cupo de TODAS las sucursales del centro (no solo la del actor) -- para
      // mostrador, ver ClaseService.disponibilidad en el backend.
      { code: 'DISPONIBILIDAD', label: tx('Disponibilidad'), path: '/disponibilidad', section: 'CLASES' },
    ],
  },
  {
    type: 'group', code: 'GRUPO_INVENTARIO', label: tx('Inventario y compras'), icon: '📦',
    children: [
      { code: 'INVENTARIO', label: tx('Inventario'), path: '/inventario', section: 'INVENTARIO' },
      { code: 'COMPRAS', label: tx('Compras'), path: '/compras', section: 'COMPRAS' },
      { code: 'PROVEEDORES', label: tx('Proveedores'), path: '/proveedores', section: 'COMPRAS' },
    ],
  },
  {
    type: 'group', code: 'GRUPO_CAJA', label: tx('Caja y finanzas'), icon: '💰',
    children: [
      { code: 'CAJA', label: tx('Caja'), path: '/caja', section: 'CAJA' },
      // Cortes de caja sigue viviendo bajo Seccion=TIENDA en el backend
      // (CorteCajaController @sectionAccess.check('TIENDA')): el corte hoy solo
      // cubre ventas de tienda, aunque conceptualmente ya no vive en ese menu.
      { code: 'CORTES_CAJA', label: tx('Cortes de caja'), path: '/cortes-caja', section: 'TIENDA' },
    ],
  },
  // Reportes: un solo catalogo (pages/Reportes.jsx), sin submodulos.
  { type: 'link', code: 'REPORTES', label: tx('Reportes'), icon: '📈', path: '/reportes', section: 'REPORTES' },
  { type: 'link', code: 'NOTIFICACIONES', label: tx('Notificaciones'), icon: '🔔', path: '/notificaciones', section: 'NOTIFICACIONES' },
  {
    type: 'group', code: 'GRUPO_ADMIN', label: tx('Administración'), icon: '⚙️',
    children: [
      { code: 'USUARIOS', label: tx('Usuarios'), path: '/usuarios', section: 'USUARIOS' },
      { code: 'ROLES', label: tx('Roles y permisos'), path: '/roles', section: 'ROLES' },
      { code: 'CENTRO_INFO', label: tx('Configuración del centro'), path: '/centro-info', requires: 'admin' },
      // Administrar sucursales (crear/editar/desactivar) es exclusivo del Dueno o
      // SUPER_ADMIN (SucursalService.assertPuedeAdministrarSucursales en el backend) --
      // un Admin/Operativo de sucursal ni siquiera ve esta opcion en el menu, solo
      // opera dentro de la(s) sucursal(es) que tiene asignada(s).
      { code: 'SUCURSALES', label: tx('Sucursales'), path: '/sucursales', requires: 'admin' },
      { code: 'CENTROS', label: tx('Centros'), path: '/centros', requires: 'superAdmin' },
      { code: 'CORREO_SISTEMA', label: tx('Correo del sistema'), path: '/correo-sistema', requires: 'superAdmin' },
      { code: 'ARCO', label: tx('Solicitudes ARCO'), path: '/solicitudes-arco', requires: 'superAdmin' },
      { code: 'MANTENIMIENTO', label: tx('Mantenimiento'), path: '/mantenimiento', requires: 'superAdmin' },
      // Sin section/requires: cualquier usuario ve y levanta sus propias solicitudes ARCO.
      { code: 'MIS_ARCO', label: tx('Mis solicitudes ARCO'), path: '/mis-solicitudes-arco' },
    ],
  },
];
