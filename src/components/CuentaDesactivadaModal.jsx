import { useEffect, useState } from 'react';

const MENSAJE_DEFECTO = 'Tu cuenta fue desactivada. Contacta a tu administrador.';

/**
 * Aviso global cuando la cuenta del usuario se desactiva estando la sesion abierta. Lo dispara el
 * interceptor de axios (evento 'nexorasport:cuenta-desactivada') al recibir el 403 del backend.
 * Es bloqueante: cubre toda la pantalla y solo deja "Aceptar", que limpia la sesion y manda al login.
 * Para ese momento el interceptor ya corto todas las peticiones, asi que no se ve informacion del sistema.
 */
export default function CuentaDesactivadaModal() {
  const [abierto, setAbierto] = useState(false);
  const [mensaje, setMensaje] = useState(MENSAJE_DEFECTO);

  useEffect(() => {
    function onDesactivada(e) {
      setMensaje(e.detail?.message || MENSAJE_DEFECTO);
      setAbierto(true);
    }
    window.addEventListener('nexorasport:cuenta-desactivada', onDesactivada);
    return () => window.removeEventListener('nexorasport:cuenta-desactivada', onDesactivada);
  }, []);

  function aceptar() {
    localStorage.removeItem('nexorasport_token');
    localStorage.removeItem('nexorasport_user');
    localStorage.removeItem('nexorasport_acting_centro');
    localStorage.removeItem('nexorasport_acting_sucursal');
    // Redireccion dura: reinicia por completo el estado de la SPA y aterriza en el login.
    window.location.href = '/login';
  }

  if (!abierto) return null;

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 p-4">
      <div className="w-full max-w-md rounded-2xl bg-white shadow-xl p-6 text-center">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-red-100">
          <svg className="h-7 w-7 text-red-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v4m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
          </svg>
        </div>
        <h2 className="text-lg font-bold text-gray-800 mb-2">Cuenta desactivada</h2>
        <p className="text-sm text-gray-600 mb-6">{mensaje}</p>
        <button
          type="button"
          onClick={aceptar}
          className="w-full rounded-lg bg-red-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-red-700 transition-colors"
        >
          Aceptar
        </button>
      </div>
    </div>
  );
}
