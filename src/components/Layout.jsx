import { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { useNotify } from '../context/NotifyContext.jsx';
import { NAV_GROUPS } from '../config/sections.js';
import { useEscapeClose } from '../hooks/useEscapeClose.js';
import { getApartadosPendientes } from '../api/apartados';
import { contarSolicitudesArcoAbiertas } from '../api/arco';
import NotificationBell from './NotificationBell.jsx';
import AvisosEntrada from './AvisosEntrada.jsx';
import { getCentroActual } from '../api/centros';
import { applyCentroBrand } from '../utils/theme';
import { tx, LANG, setLang } from '../i18n';
import { useTheme, useModoOscuroDelPortal } from '../context/ThemeContext.jsx';
import logoNexora from '../assets/logo.png';

// Cada cuanto se revisan los apartados pendientes de la tienda en linea para el badge del
// menu y el aviso de "nuevo apartado" (independiente del POLL de la campana).
const POLL_APARTADOS_MS = 30_000;

// Sidebar homologado con DemoPV: mismo esquema oscuro (--brand-sidebar), mismo
// patron de grupos colapsables con chevron (como el submenu "Configuracion" de
// DemoPV, generalizado aqui a varios grupos), y el mismo comportamiento de
// sidebar fijo colapsable a solo-iconos + drawer off-canvas en movil/tablet que
// usa DemoPV (components/Layout.jsx alla). Los grupos son SOLO organizacion
// visual: cada hijo sigue filtrandose por su propio `section`/`requires`.
//
// El menu se comporta como acordeon de un solo nivel: como mucho un grupo
// permanece abierto a la vez (abrir uno cierra el que estuviera abierto antes,
// ya sea por click manual o por navegar a una ruta de otro grupo), y el estado
// NO se persiste entre recargas -- cada vez que se entra o se recarga la
// pagina, todos los grupos inician cerrados salvo el que contiene la ruta
// activa en ese momento (si la hay).
const COLLAPSED_KEY = 'nexorasport_sidebar_collapsed';

// Un hijo esta "activo" si la ruta coincide exacto o es una sub-ruta suya
// (p. ej. /alumnos/42 debe activar el link "Alumnos", cuyo path es /alumnos).
function pathActivo(childPath, pathname) {
  return pathname === childPath || pathname.startsWith(childPath + '/');
}

function grupoDeRuta(pathname) {
  return NAV_GROUPS.find((g) => g.type === 'group' && g.children.some((c) => pathActivo(c.path, pathname)));
}

export default function Layout() {
  const { user, hasSection, hasPermiso, isAdmin, isSuperAdmin, isPlatformActor, logout, actingCentroId, actingSucursalId } = useAuth();
  // Sucursal ACTIVA: un Admin/Operativo con mas de una sucursal autorizada puede
  // cambiar sin cerrar sesion (seccion 17 del encargo); Dueno/SUPER_ADMIN tambien
  // puede fijar una concreta (p. ej. para abrir Caja), aunque no se les obligue.
  const totalSucursalesAsignadas = (user?.sucursalId ? 1 : 0) + (user?.sucursalesAdicionalesIds?.length || 0);
  const mostrarCambiarSucursal = isAdmin || totalSucursalesAsignadas > 1;
  const navigate = useNavigate();
  const location = useLocation();
  const mainRef = useRef(null);
  // Sin localStorage a proposito: arranca siempre cerrado, el efecto de abajo lo
  // ajusta a la ruta activa en cuanto se monta (entrar o recargar = limpio).
  const [openGroup, setOpenGroup] = useState(null);
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(COLLAPSED_KEY) === '1');
  const [mobileOpen, setMobileOpen] = useState(false);
  useEscapeClose(() => setMobileOpen(false));
  const { notify } = useNotify();
  // Modo oscuro (nexora-hotel): solo aplica mientras se esta dentro del portal.
  const { dark, toggle: toggleTema } = useTheme();
  useModoOscuroDelPortal();

  // Encabezado del menu (homologado con DemoPV): logo y nombre del centro en el que se trabaja
  // (el elegido, si es un dueño multi-centro o el SUPER_ADMIN) y la sucursal activa. Se vuelve
  // a pedir al cambiar de centro/sucursal y cuando se sube un logo nuevo (CentroInfo).
  // Tambien pinta su color de marca (DemoPV: applyBrandFor): sin centro (SUPER_ADMIN que no
  // ha elegido) queda la marca por defecto.
  const [centroActual, setCentroActual] = useState(null);
  useEffect(() => {
    let vivo = true;
    const cargar = () => getCentroActual().then(({ data }) => {
      if (!vivo) return;
      setCentroActual(data.data);
      applyCentroBrand(data.data?.colorPrimario);
    }).catch(() => {});
    cargar();
    window.addEventListener('centro-actualizado', cargar);
    return () => { vivo = false; window.removeEventListener('centro-actualizado', cargar); };
  }, [actingCentroId, actingSucursalId, user?.id]);
  const nombreCentro = centroActual?.nombre || user?.centroNombre || 'NexoraSport';
  const logoCentro = centroActual?.logoUrl || logoNexora;

  // Apartados de la tienda en linea pendientes de atender: badge en "Apartados" y aviso
  // emergente cuando llega uno nuevo. Mismo publico que la notificacion (seccion TIENDA:
  // SUPER_ADMIN, Dueno, Administrador, Recepcion y Caja/Ventas).
  const veApartados = isSuperAdmin || hasSection('TIENDA');
  const [apartadosPendientes, setApartadosPendientes] = useState(0);
  const apartadosPrevios = useRef(null);
  useEffect(() => {
    if (!veApartados) return undefined;
    apartadosPrevios.current = null;
    async function revisar() {
      try {
        const { data } = await getApartadosPendientes();
        const total = (data.data.productos || 0) + (data.data.planes || 0);
        if (apartadosPrevios.current != null && total > apartadosPrevios.current) {
          const n = total - apartadosPrevios.current;
          notify(n === 1 ? tx('🔔 Llegó un nuevo apartado desde la tienda en línea') : tx('🔔 Llegaron {0} apartados nuevos desde la tienda en línea', n), 'success');
        }
        apartadosPrevios.current = total;
        setApartadosPendientes(total);
      } catch {
        // SUPER_ADMIN sin centro elegido, sin red, etc.: sin badge.
      }
    }
    revisar();
    const interval = setInterval(revisar, POLL_APARTADOS_MS);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [veApartados, user?.centroId, location.pathname === '/apartados']);

  // Solicitudes ARCO sin cerrar (solo SUPER_ADMIN las atiende): badge en "Solicitudes ARCO".
  const [arcoAbiertas, setArcoAbiertas] = useState(0);
  useEffect(() => {
    if (!isSuperAdmin) return;
    contarSolicitudesArcoAbiertas().then(({ data }) => setArcoAbiertas(data.data || 0)).catch(() => {});
  }, [isSuperAdmin, location.pathname]);

  const badges = { APARTADOS: apartadosPendientes, ARCO: arcoAbiertas };
  const badgeDe = (codigo) => badges[codigo] || 0;
  const Badge = ({ n }) => n > 0 && (
    <span className="inline-flex items-center justify-center min-w-5 h-5 px-1.5 rounded-full bg-red-500 text-white text-[10px] font-bold">{n}</span>
  );

  useEffect(() => {
    mainRef.current?.scrollTo(0, 0);
    window.scrollTo(0, 0);
  }, [location.pathname]);

  function isChildVisible(child) {
    if (child.requires === 'admin') return isAdmin;
    if (child.requires === 'superAdmin') return isSuperAdmin;
    if (child.modulo === 'creditos' && !centroActual?.creditosActivo) return false;
    if (child.permiso && !isSuperAdmin && !hasPermiso(child.permiso)) return false;
    if (child.section) return hasSection(child.section);
    return true;
  }

  // Click manual en el encabezado de un grupo: si ya estaba abierto lo cierra,
  // si no, lo abre y cierra cualquier otro grupo que estuviera abierto.
  function toggleGroup(code) {
    setOpenGroup((actual) => (actual === code ? null : code));
  }

  function toggleCollapsed() {
    setCollapsed((c) => {
      const next = !c;
      localStorage.setItem(COLLAPSED_KEY, next ? '1' : '0');
      return next;
    });
  }

  // Cada vez que cambia la ruta (incluido el montaje inicial -- entrar o
  // recargar la pagina): si la nueva ruta pertenece a un grupo, ese es el UNICO
  // que queda abierto; si no pertenece a ninguno (p. ej. Panel, Notificaciones),
  // se cierran todos.
  useEffect(() => {
    setOpenGroup(grupoDeRuta(location.pathname)?.code ?? null);
  }, [location.pathname]);

  // Panel flotante de submodulos con el menu reducido. Va con position:fixed porque el
  // <nav> tiene overflow y lo recortaria. Se cierra con un pequeño retraso para que dé
  // tiempo de mover el puntero del icono al panel.
  const [flyout, setFlyout] = useState(null); // { code, top, left }
  const flyoutTimer = useRef(null);
  function abrirFlyout(code, el) {
    clearTimeout(flyoutTimer.current);
    const r = el.getBoundingClientRect();
    setFlyout({ code, top: r.top, left: r.right + 8 });
  }
  function cerrarFlyoutLuego() {
    clearTimeout(flyoutTimer.current);
    flyoutTimer.current = setTimeout(() => setFlyout(null), 150);
  }
  useEffect(() => { setFlyout(null); }, [location.pathname, collapsed]);
  useEffect(() => () => clearTimeout(flyoutTimer.current), []);
  const grupoFlyout = flyout && NAV_GROUPS.find((g) => g.code === flyout.code);
  const hijosFlyout = grupoFlyout ? grupoFlyout.children.filter(isChildVisible) : [];

  async function handleLogout() {
    await logout();
    navigate('/login');
  }

  // Cuerpo del sidebar, compartido entre el <aside> fijo de escritorio (respeta
  // `collapsed`) y el drawer off-canvas de movil (siempre expandido). `onNavigate`
  // se dispara al hacer click en un link -- en el drawer cierra el overlay.
  function renderSidebarBody(isCollapsed, onNavigate) {
    return (
      <>
        <div className="p-5 border-b border-[var(--brand-sidebar-border)] overflow-hidden">
          {isCollapsed ? (
            <img src={logoCentro} alt={nombreCentro} title={nombreCentro}
              className="w-10 h-10 rounded-full mx-auto object-cover bg-white shadow-[0_0_12px_rgb(var(--brand-500)/0.5)]" />
          ) : (
            <>
              <div className="flex items-center gap-3 min-w-0">
                <img src={logoCentro} alt={nombreCentro}
                  className="w-11 h-11 rounded-full shrink-0 object-cover bg-white shadow-[0_0_12px_rgb(var(--brand-500)/0.5)]" />
                <p className="font-bold text-white text-base leading-tight line-clamp-2">{nombreCentro}</p>
              </div>
              <p className="text-xs text-brand-200/80 mt-2 truncate">{user?.nombre}</p>
              {(centroActual?.sucursalNombre || mostrarCambiarSucursal) && (
                <p className="text-xs text-slate-400 truncate">🏢 {centroActual?.sucursalNombre || tx('Todas las sucursales')}</p>
              )}
              {/* Dueño multi-centro / SUPER_ADMIN y quien maneja varias sucursales: cambiar sin
                  cerrar sesion, como "Cambiar tienda" en DemoPV. */}
              <div className="flex flex-wrap gap-1.5 mt-2">
                {isPlatformActor && (
                  <button type="button" onClick={() => { navigate('/select-centro'); onNavigate?.(); }}
                    className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-xs font-medium text-brand-100 transition-colors hover:bg-white/15 hover:text-white">
                    🔁 {tx('Cambiar centro')}
                  </button>
                )}
                {mostrarCambiarSucursal && (
                  <button type="button" onClick={() => { navigate('/select-sucursal'); onNavigate?.(); }}
                    className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-xs font-medium text-brand-100 transition-colors hover:bg-white/15 hover:text-white">
                    🔁 {tx('Cambiar sucursal')}
                  </button>
                )}
              </div>
            </>
          )}
        </div>

        <nav className="flex-1 overflow-y-auto overflow-x-hidden py-3 px-3 space-y-1">
          {NAV_GROUPS.map((item) => {
            if (item.type === 'link') {
              if (!hasSection(item.section)) return null;
              return (
                <NavLink
                  key={item.code} to={item.path} end={item.path === '/'} title={isCollapsed ? item.label : undefined}
                  onClick={onNavigate}
                  className={({ isActive }) =>
                    'flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ' +
                    (isCollapsed ? 'justify-center' : '') + ' ' +
                    (isActive ? 'bg-brand-600/20 text-brand-200' : 'text-slate-400 hover:bg-white/5 hover:text-white')
                  }
                >
                  <span>{item.icon}</span>
                  {!isCollapsed && <span className="whitespace-nowrap">{item.label}</span>}
                </NavLink>
              );
            }

            const hijosVisibles = item.children.filter(isChildVisible);
            if (hijosVisibles.length === 0) return null;
            const contieneActivo = hijosVisibles.some((c) => pathActivo(c.path, location.pathname));

            // Modo icono: un solo icono por modulo; al pasar el puntero se despliega a un
            // lado un panel flotante con sus submodulos (click en el icono = primer submodulo).
            if (isCollapsed) {
              const badgeGrupo = hijosVisibles.reduce((s, c) => s + badgeDe(c.code), 0);
              const visible = flyout?.code === item.code;
              return (
                <button
                  key={item.code} type="button"
                  onMouseEnter={(e) => abrirFlyout(item.code, e.currentTarget)}
                  onMouseLeave={cerrarFlyoutLuego}
                  onFocus={(e) => abrirFlyout(item.code, e.currentTarget)}
                  onClick={() => { navigate(hijosVisibles[0].path); setFlyout(null); onNavigate?.(); }}
                  aria-label={item.label} aria-haspopup="menu" aria-expanded={visible}
                  className={
                    'relative w-full flex items-center justify-center px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ' +
                    (contieneActivo ? 'bg-brand-600/20 text-brand-200' : visible ? 'bg-white/5 text-white' : 'text-slate-400 hover:bg-white/5 hover:text-white')
                  }
                >
                  <span>{item.icon}</span>
                  {badgeGrupo > 0 && <span className="absolute top-1 right-1 w-2.5 h-2.5 rounded-full bg-red-500" />}
                </button>
              );
            }

            const abierto = openGroup === item.code;
            const badgeGrupo = hijosVisibles.reduce((s, c) => s + badgeDe(c.code), 0);
            return (
              <div key={item.code}>
                <button
                  type="button"
                  onClick={() => toggleGroup(item.code)}
                  className={
                    'w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ' +
                    (contieneActivo ? 'text-brand-200' : 'text-slate-400 hover:bg-white/5 hover:text-white')
                  }
                >
                  <span>{item.icon}</span>
                  <span className="flex-1 text-left whitespace-nowrap">{item.label}</span>
                  {!abierto && <Badge n={badgeGrupo} />}
                  <span className={'text-xs transition-transform ' + (abierto ? 'rotate-90' : '')}>›</span>
                </button>
                {abierto && (
                  <div className="mt-1 ml-4 pl-3 border-l border-[var(--brand-sidebar-border)] space-y-1">
                    {hijosVisibles.map((c) => (
                      <NavLink
                        key={c.code} to={c.path} onClick={onNavigate}
                        className={({ isActive }) =>
                          'flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-sm transition-colors whitespace-nowrap ' +
                          (isActive ? 'bg-brand-600/20 text-brand-200 font-medium' : 'text-slate-400 hover:bg-white/5 hover:text-white')
                        }
                      >
                        <span>{c.label}</span>
                        <Badge n={badgeDe(c.code)} />
                      </NavLink>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
          {/* Con el menu colapsado no hay encabezado con texto: los accesos para cambiar de
              centro/sucursal quedan aqui como iconos. */}
          {isCollapsed && isPlatformActor && (
            <NavLink to="/select-centro" title={tx('Cambiar centro')} onClick={onNavigate}
              className="flex items-center justify-center px-3 py-2.5 rounded-lg text-sm text-slate-400 hover:bg-white/5 hover:text-white">
              <span>🔀</span>
            </NavLink>
          )}
          {isCollapsed && mostrarCambiarSucursal && (
            <NavLink to="/select-sucursal" title={tx('Cambiar sucursal')} onClick={onNavigate}
              className="flex items-center justify-center px-3 py-2.5 rounded-lg text-sm text-slate-400 hover:bg-white/5 hover:text-white">
              <span>🏢</span>
            </NavLink>
          )}
        </nav>

        {/* Pie del menu como en nexora-corporacion: solo quien esta conectado. Tema, idioma,
            campana y cerrar sesion viven en la barra superior. */}
        <div className="p-3 border-t border-[var(--brand-sidebar-border)]">
          <div className={'flex items-center gap-3 px-2 py-1.5 ' + (isCollapsed ? 'justify-center' : '')}
            title={isCollapsed ? `${user?.nombre ?? ''} · ${user?.rolNombre ?? ''}` : undefined}>
            <Avatar name={user?.nombre} size="h-8 w-8 text-[11px]" />
            {!isCollapsed && (
              <span className="min-w-0">
                <span className="block truncate text-[13px] font-medium text-slate-200">{user?.nombre}</span>
                <span className="block truncate text-[11px] text-slate-500">{user?.rolNombre}</span>
              </span>
            )}
          </div>
        </div>
      </>
    );
  }

  return (
    <div className="h-screen flex bg-gray-50 dark:bg-ink-950 overflow-hidden">
      {/* Sidebar fijo -- solo visible desde `lg:` en adelante */}
      <aside className={'hidden lg:flex ' + (collapsed ? 'w-20' : 'w-64') + ' shrink-0 bg-[var(--brand-sidebar)] border-r border-[var(--brand-sidebar-border)] flex-col transition-all duration-200 relative'}>
        {renderSidebarBody(collapsed, undefined)}
      </aside>

      {collapsed && grupoFlyout && hijosFlyout.length > 0 && (
        <div
          role="menu"
          onMouseEnter={() => clearTimeout(flyoutTimer.current)}
          onMouseLeave={cerrarFlyoutLuego}
          style={{ top: Math.max(8, Math.min(flyout.top, window.innerHeight - (48 + hijosFlyout.length * 38) - 8)), left: flyout.left }}
          className="hidden lg:block fixed z-50 min-w-52 rounded-xl border border-[var(--brand-sidebar-border)] bg-[var(--brand-sidebar)] p-1.5 shadow-2xl"
        >
          <p className="px-3 pt-1.5 pb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500 whitespace-nowrap">
            {grupoFlyout.icon} {grupoFlyout.label}
          </p>
          {hijosFlyout.map((c) => (
            <NavLink
              key={c.code} to={c.path} role="menuitem" onClick={() => setFlyout(null)}
              className={({ isActive }) =>
                'flex items-center justify-between gap-3 px-3 py-2 rounded-lg text-sm transition-colors whitespace-nowrap ' +
                (isActive ? 'bg-brand-600/20 text-brand-200 font-medium' : 'text-slate-300 hover:bg-white/5 hover:text-white')
              }
            >
              <span>{c.label}</span>
              <Badge n={badgeDe(c.code)} />
            </NavLink>
          ))}
        </div>
      )}

      {/* Drawer off-canvas -- solo antes de `lg:` */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div className="absolute inset-0 bg-black/50" onClick={() => setMobileOpen(false)} />
          <aside className="relative w-72 max-w-[85vw] bg-[var(--brand-sidebar)] flex flex-col h-full">
            {renderSidebarBody(false, () => setMobileOpen(false))}
          </aside>
        </div>
      )}

      {/* Main */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Barra superior (nexora-corporacion): contraer menu a la izquierda; idioma, campana,
            tema y menu de usuario a la derecha. */}
        <header className="flex h-16 shrink-0 items-center gap-1.5 border-b border-gray-200/70 bg-white/80 px-3 backdrop-blur-xl dark:border-white/[.06] sm:px-6">
          <button onClick={() => setMobileOpen(true)} className={ICON_BTN + ' lg:hidden'} aria-label={tx('Abrir menú')}>
            <Icono d={IC.menu} />
          </button>
          <button onClick={toggleCollapsed} className={ICON_BTN + ' hidden lg:inline-flex'}
            title={collapsed ? tx('Expandir menú') : tx('Contraer menú')} aria-label={collapsed ? tx('Expandir menú') : tx('Contraer menú')}>
            <Icono d={collapsed ? IC.panelAbrir : IC.panelCerrar} />
          </button>
          <div className="lg:hidden flex items-center gap-2 min-w-0">
            <img src={logoCentro} alt="" className="w-8 h-8 rounded-full object-cover bg-white border border-gray-200 shrink-0" />
            <span className="font-semibold text-gray-800 truncate">{nombreCentro}</span>
          </div>
          <div className="flex-1" />
          {centroActual?.catalogoPublicoActivo && centroActual?.slugPublico && (
            <button type="button"
              onClick={() => window.open(`${window.location.origin}/tienda/${centroActual.slugPublico}`, '_blank', 'noopener')}
              title={tx('Tienda en línea')} aria-label={tx('Tienda en línea')} className={ICON_BTN}>
              <Icono d={IC.tienda} />
            </button>
          )}
          <button type="button" onClick={() => setLang(LANG === 'es' ? 'en' : 'es')}
            title={LANG === 'es' ? 'English' : 'Español'} aria-label={LANG === 'es' ? 'Switch to English' : 'Cambiar a español'}
            className={ICON_BTN + ' text-xs font-bold tracking-wide'}>
            {LANG === 'es' ? 'EN' : 'ES'}
          </button>
          {(hasSection('NOTIFICACIONES') || isSuperAdmin) && <NotificationBell />}
          <button type="button" onClick={toggleTema} className={ICON_BTN}
            title={dark ? tx('Modo claro') : tx('Modo oscuro')} aria-label={dark ? tx('Modo claro') : tx('Modo oscuro')}>
            <Icono d={dark ? IC.sol : IC.luna} />
          </button>
          <MenuUsuario
            user={user}
            onCambiarCentro={isPlatformActor ? () => navigate('/select-centro') : null}
            onCambiarSucursal={mostrarCambiarSucursal ? () => navigate('/select-sucursal') : null}
            onLogout={handleLogout}
          />
        </header>
        {/* pb extra cuando esta el boton flotante "Entrada" (abajo a la derecha), para que la
            paginacion y el contenido no queden debajo de el. */}
        <main ref={mainRef} className={'flex-1 overflow-y-auto p-6 ' + (hasSection('ASISTENCIA') ? 'pb-28' : '')}>
          <Outlet />
        </main>
        {hasSection('ASISTENCIA') && <AvisosEntrada />}
      </div>
    </div>
  );
}

// ---- Barra superior (homologada con nexora-corporacion) ----
const ICON_BTN = 'inline-flex h-9 min-w-9 shrink-0 items-center justify-center rounded-xl px-2 text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-800 dark:hover:bg-white/5';

// Trazos de lucide (mismos iconos que corporacion, en linea para no agregar dependencias).
const IC = {
  menu: ['M4 6h16', 'M4 12h16', 'M4 18h16'],
  panelCerrar: ['M3 5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z', 'M9 3v18', 'm16 15-3-3 3-3'],
  panelAbrir: ['M3 5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z', 'M9 3v18', 'm14 9 3 3-3 3'],
  sol: ['M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z', 'M12 2v2', 'M12 20v2', 'm4.93 4.93 1.41 1.41', 'm17.66 17.66 1.41 1.41', 'M2 12h2', 'M20 12h2', 'm6.34 17.66-1.41 1.41', 'm19.07 4.93-1.41 1.41'],
  luna: ['M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z'],
  chevron: ['m6 9 6 6 6-6'],
  salir: ['M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4', 'm16 17 5-5-5-5', 'M21 12H9'],
  centro: ['M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z', 'M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2', 'M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2', 'M10 6h4', 'M10 10h4', 'M10 14h4', 'M10 18h4'],
  sucursal: ['m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z', 'M9 22V12h6v10'],
  tienda: ['M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z', 'M3 6h18', 'M16 10a4 4 0 0 1-8 0'],
};

export function Icono({ d, className = 'h-[18px] w-[18px]' }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      {d.map((p) => <path key={p} d={p} />)}
    </svg>
  );
}

function iniciales(nombre = '') {
  return nombre.trim().split(/\s+/).slice(0, 2).map((p) => p[0] || '').join('').toUpperCase() || '?';
}

function Avatar({ name = '', size = 'h-9 w-9 text-xs' }) {
  let hue = 0;
  for (const ch of name || '') hue = (hue * 31 + ch.charCodeAt(0)) % 360;
  return (
    <span className={`grid shrink-0 place-items-center rounded-full font-semibold text-white ${size}`}
      style={{ background: `linear-gradient(135deg, hsl(${hue} 70% 58%), hsl(${(hue + 50) % 360} 65% 42%))` }}>
      {iniciales(name)}
    </span>
  );
}

function MenuUsuario({ user, onCambiarCentro, onCambiarSucursal, onLogout }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    const cerrar = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', cerrar);
    return () => document.removeEventListener('mousedown', cerrar);
  }, []);
  const item = 'flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 dark:hover:bg-white/5';
  const elegir = (fn) => () => { setOpen(false); fn(); };
  return (
    <div className="relative" ref={ref}>
      <button type="button" onClick={() => setOpen((o) => !o)} aria-haspopup="menu" aria-expanded={open}
        className="flex items-center gap-2 rounded-xl py-1 pl-1 pr-2 transition-colors hover:bg-gray-100 dark:hover:bg-white/5">
        <Avatar name={user?.nombre} size="h-8 w-8 text-[11px]" />
        <Icono d={IC.chevron} className="hidden h-4 w-4 text-gray-400 sm:block" />
      </button>
      {open && (
        <div role="menu" className="absolute right-0 z-50 mt-2 w-64 overflow-hidden rounded-2xl bg-white p-1.5 shadow-2xl ring-1 ring-gray-200 dark:ring-white/10">
          <div className="px-3 py-2.5">
            <p className="truncate text-sm font-semibold text-gray-900">{user?.nombre}</p>
            {user?.email && <p className="truncate text-xs text-gray-500">{user.email}</p>}
            <p className="mt-1 text-[11px] font-semibold text-brand-600 dark:text-brand-300">{user?.rolNombre}</p>
          </div>
          {onCambiarCentro && (
            <button type="button" role="menuitem" onClick={elegir(onCambiarCentro)} className={item}>
              <Icono d={IC.centro} className="h-4 w-4 text-gray-400" />{tx('Cambiar centro')}
            </button>
          )}
          {onCambiarSucursal && (
            <button type="button" role="menuitem" onClick={elegir(onCambiarSucursal)} className={item}>
              <Icono d={IC.sucursal} className="h-4 w-4 text-gray-400" />{tx('Cambiar sucursal')}
            </button>
          )}
          <button type="button" role="menuitem" onClick={elegir(onLogout)}
            className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-red-600 hover:bg-red-50 dark:hover:bg-red-500/10">
            <Icono d={IC.salir} className="h-4 w-4" />{tx('Cerrar sesión')}
          </button>
        </div>
      )}
    </div>
  );
}
