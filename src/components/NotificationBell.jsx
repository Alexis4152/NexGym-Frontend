import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useNavigate } from 'react-router-dom';
import * as notificacionesApi from '../api/notificaciones';
import { rutaDeNotificacion } from '../utils/rutaNotificacion';
import { tx } from '../i18n';
import { ding, guardarSonidoActivado, sonidoActivado } from '../utils/sonidoNotificacion';

const POLL_MS = 30_000;

function tiempoRelativo(iso) {
  const diffMs = Date.now() - new Date(iso).getTime();
  const min = Math.floor(diffMs / 60000);
  if (min < 1) return tx('Hace un momento');
  if (min < 60) return tx('Hace {0} min', min);
  const horas = Math.floor(min / 60);
  if (horas < 24) return tx('Hace {0} h', horas);
  const dias = Math.floor(horas / 24);
  return tx('Hace {0} d', dias);
}

export default function NotificationBell() {
  const [open, setOpen] = useState(false);
  const [count, setCount] = useState(0);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [pos, setPos] = useState(null);
  const boxRef = useRef(null);
  const panelRef = useRef(null);
  const navigate = useNavigate();

  // El panel se pinta en un portal con posicion fija: la campana vive en el encabezado
  // del sidebar, que tiene overflow-hidden (para la animacion de colapsar) y lo recortaria.
  function calcularPosicion() {
    if (!boxRef.current) return;
    const rect = boxRef.current.getBoundingClientRect();
    const ancho = Math.min(320, window.innerWidth * 0.9);
    // Vive en la barra superior, a la derecha: el panel se alinea al borde derecho de la campana.
    const left = Math.max(8, Math.min(rect.right - ancho, window.innerWidth - ancho - 8));
    setPos({ top: rect.bottom + 8, left });
  }

  useEffect(() => {
    if (!open) return;
    window.addEventListener('resize', calcularPosicion);
    return () => window.removeEventListener('resize', calcularPosicion);
  }, [open]);

  // Sonido (nexora-hotel): aqui no hay conexion en vivo, el contador se revisa cada POLL_MS.
  // Si SUBIO respecto a la revision anterior llego algo nuevo: la campana se mueve y, con el
  // sonido activado, suena el "ding" (una sola vez por notificacion aunque haya varias pestañas).
  // La primera revision (al entrar o recargar) nunca suena.
  const [sonido, setSonido] = useState(sonidoActivado);
  const [ringing, setRinging] = useState(false);
  const ultimoConteo = useRef(null);
  const sonidoRef = useRef(sonido);
  sonidoRef.current = sonido;

  function avisarNueva() {
    setRinging(true);
    setTimeout(() => setRinging(false), 1200);
    if (!sonidoRef.current) return;
    notificacionesApi.listNotificaciones(true, 0, 1)
      .then(({ data }) => { const n = data.data.content[0]; if (n) ding(n.id); })
      .catch(() => {});
  }

  function cargarContador() {
    notificacionesApi.countNoLeidas().then(({ data }) => {
      const c = data.data.count;
      if (ultimoConteo.current != null && c > ultimoConteo.current) avisarNueva();
      ultimoConteo.current = c;
      setCount(c);
    }).catch(() => {});
  }

  function toggleSonido() {
    const nuevo = !sonido;
    setSonido(nuevo);
    guardarSonidoActivado(nuevo);
    if (nuevo) ding(null, true); // vista previa de como suena
  }

  function cargarLista() {
    setLoading(true);
    notificacionesApi.listNotificaciones(false, 0, 8)
      .then(({ data }) => setItems(data.data.content))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    cargarContador();
    const interval = setInterval(cargarContador, POLL_MS);
    // Revisa también al volver a la pestaña o a la ventana: así un aviso nuevo (p. ej. un
    // apartado de la tienda en línea) aparece al instante en cuanto el usuario vuelve, sin
    // esperar el siguiente poll.
    const onFocus = () => { if (!document.hidden) cargarContador(); };
    document.addEventListener('visibilitychange', onFocus);
    window.addEventListener('focus', onFocus);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onFocus);
      window.removeEventListener('focus', onFocus);
    };
  }, []);

  useEffect(() => {
    function onClickOutside(e) {
      if (boxRef.current?.contains(e.target) || panelRef.current?.contains(e.target)) return;
      setOpen(false);
    }
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, []);

  function toggle() {
    const next = !open;
    if (next) {
      calcularPosicion();
      cargarLista();
    }
    setOpen(next);
  }

  async function handleLeer(n) {
    if (!n.leida) {
      await notificacionesApi.marcarLeida(n.id);
      setItems((prev) => prev.map((x) => (x.id === n.id ? { ...x, leida: true } : x)));
      setCount((c) => Math.max(0, c - 1));
      if (ultimoConteo.current != null) ultimoConteo.current = Math.max(0, ultimoConteo.current - 1);
    }
    // Abrir la notificacion lleva directo a la pantalla de lo que avisa (inventario, clases,
    // ficha del alumno, apartados, etc.).
    const ruta = rutaDeNotificacion(n);
    if (ruta) {
      setOpen(false);
      navigate(ruta);
    }
  }

  async function handleLeerTodas() {
    await notificacionesApi.marcarTodasLeidas();
    setItems((prev) => prev.map((x) => ({ ...x, leida: true })));
    setCount(0);
    ultimoConteo.current = 0;
  }

  return (
    <div className="relative" ref={boxRef}>
      <button
        className="relative inline-flex h-9 w-9 items-center justify-center rounded-xl text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-800 dark:hover:bg-white/5"
        onClick={toggle}
        aria-label={tx('Notificaciones')}
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"
          className={'h-[18px] w-[18px] ' + (ringing ? 'motion-safe:animate-bounce' : '')}>
          <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
        </svg>
        {count > 0 && (
          <span className="absolute -top-0.5 -right-0.5 bg-red-600 text-white text-[10px] leading-none rounded-full min-w-[16px] h-4 px-1 flex items-center justify-center">
            {count > 99 ? '99+' : count}
          </span>
        )}
      </button>

      {open && pos && createPortal(
        <div
          ref={panelRef}
          style={{ top: pos.top, left: pos.left }}
          className="fixed w-80 max-w-[90vw] bg-white rounded-2xl shadow-2xl border border-gray-200 dark:border-white/10 z-[60] max-h-[70vh] flex flex-col"
        >
          <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100">
            <span className="font-semibold text-gray-800 text-sm flex items-center gap-1">
              {tx('Notificaciones')}
              <button type="button" onClick={toggleSonido}
                className="w-7 h-7 flex items-center justify-center rounded-full hover:bg-gray-100 text-sm"
                title={sonido ? tx('Silenciar sonido') : tx('Activar sonido')}
                aria-label={sonido ? tx('Silenciar sonido') : tx('Activar sonido')} aria-pressed={sonido}>
                {sonido ? '🔊' : '🔇'}
              </button>
            </span>
            {count > 0 && (
              <button className="btn-chip" onClick={handleLeerTodas}>
                {tx('Marcar todas como leídas')}
              </button>
            )}
          </div>
          <div className="overflow-y-auto flex-1">
            {loading && <p className="text-center text-xs text-gray-400 py-6">{tx('Cargando...')}</p>}
            {!loading && items.length === 0 && (
              <p className="text-center text-xs text-gray-400 py-6">{tx('Sin notificaciones')}</p>
            )}
            {!loading && items.map((n) => (
              <button
                key={n.id}
                onClick={() => handleLeer(n)}
                className={'w-full text-left px-4 py-3 border-b border-gray-50 hover:bg-gray-50 ' + (!n.leida ? 'bg-brand-50/40' : '')}
              >
                <div className="flex items-start gap-2">
                  {!n.leida && <span className="w-1.5 h-1.5 rounded-full bg-brand-600 mt-1.5 shrink-0" />}
                  <div className={n.leida ? 'ml-3.5' : ''}>
                    <p className="text-sm text-gray-800 font-medium leading-snug">{n.titulo}</p>
                    <p className="text-xs text-gray-500 leading-snug mt-0.5 line-clamp-2">{n.mensaje}</p>
                    <p className="text-[11px] text-gray-400 mt-1">{tiempoRelativo(n.createdAt)}</p>
                  </div>
                </div>
              </button>
            ))}
          </div>
          <Link
            to="/notificaciones"
            onClick={() => setOpen(false)}
            className="text-center text-xs font-medium text-brand-600 hover:bg-gray-50 py-2.5 border-t border-gray-100"
          >
            {tx('Ver todas')}
          </Link>
        </div>,
        document.body
      )}
    </div>
  );
}
