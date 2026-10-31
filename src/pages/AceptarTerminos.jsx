import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import * as authApi from '../api/auth';
import { useAuth } from '../context/AuthContext.jsx';
import { useNotify } from '../context/NotifyContext.jsx';
import { confirmarAccion } from '../utils/confirmaciones.js';

// Pantalla obligatoria del primer login (user.debeAceptarTerminos): PrivateRoute manda aquí
// cualquier otra ruta mientras falte aceptar. Fuera del Layout, igual que ChangePasswordRequired.
export default function AceptarTerminos() {
  const { user, setUser, logout } = useAuth();
  const { notify, confirmDialog } = useNotify();
  const navigate = useNavigate();
  const [aceptaTerminos, setAceptaTerminos] = useState(false);
  const [aceptaAviso, setAceptaAviso] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    if (!aceptaTerminos || !aceptaAviso) {
      setError('Debes marcar ambas casillas para continuar');
      return;
    }
    setError('');
    if (!(await confirmarAccion(confirmDialog, '¿Aceptar los Términos y condiciones y el Aviso de privacidad?', { title: 'Confirmar aceptación', confirmLabel: 'Sí, acepto' }))) return;
    setLoading(true);
    try {
      await authApi.aceptarTerminos();
      setUser({ ...user, debeAceptarTerminos: false });
      notify('Aceptación registrada', 'success');
      navigate('/');
    } catch (err) {
      setError(err.response?.data?.message || 'No se pudo registrar tu aceptación');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 px-4">
      <form onSubmit={handleSubmit} className="card w-full max-w-sm space-y-4">
        <div>
          <h1 className="text-lg font-bold text-gray-800 mb-1">Antes de continuar</h1>
          <p className="text-sm text-gray-500">
            {user?.nombre ? `Hola ${user.nombre}, necesitamos` : 'Necesitamos'} que confirmes lo siguiente para seguir usando el sistema.
          </p>
        </div>

        <label className="flex items-start gap-2 text-sm text-gray-700 cursor-pointer">
          <input type="checkbox" className="mt-0.5" checked={aceptaTerminos} onChange={(e) => setAceptaTerminos(e.target.checked)} />
          <span>
            He leído y acepto los{' '}
            <Link to="/terminos" target="_blank" className="text-brand-600 hover:underline">Términos y condiciones</Link>
          </span>
        </label>
        <label className="flex items-start gap-2 text-sm text-gray-700 cursor-pointer">
          <input type="checkbox" className="mt-0.5" checked={aceptaAviso} onChange={(e) => setAceptaAviso(e.target.checked)} />
          <span>
            He leído el{' '}
            <Link to="/aviso-de-privacidad" target="_blank" className="text-brand-600 hover:underline">Aviso de privacidad</Link>
          </span>
        </label>

        {error && <p className="text-sm text-red-600">{error}</p>}

        <button className="btn-primary w-full" disabled={loading}>
          {loading ? 'Guardando...' : 'Aceptar y continuar'}
        </button>
        <button type="button" className="w-full text-sm text-gray-400 hover:text-gray-600" onClick={logout}>
          Cerrar sesión
        </button>
      </form>
    </div>
  );
}
