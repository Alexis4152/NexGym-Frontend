import { useEffect, useState } from 'react';
import { applyDefaultBrand } from '../utils/theme';
import { tx } from '../i18n';
import { useNavigate } from 'react-router-dom';
import * as centrosApi from '../api/centros';
import { useAuth } from '../context/AuthContext.jsx';
import { useNotify } from '../context/NotifyContext.jsx';
import Modal from '../components/Modal.jsx';
import { confirmarGuardado } from '../utils/confirmaciones.js';

export default function SelectCentro() {
  // Aun sin centro: color por defecto (igual que DemoPV).
  useEffect(() => { applyDefaultBrand(); }, []);
  const [centros, setCentros] = useState([]);
  const [showCreate, setShowCreate] = useState(false);
  const [nombre, setNombre] = useState('');
  const { selectCentro, isSuperAdmin } = useAuth();
  const { notify, confirmDialog } = useNotify();
  const navigate = useNavigate();

  useEffect(() => {
    load();
  }, []);

  function load() {
    // SUPER_ADMIN ve todos los centros de la plataforma; un Supervisor multi-centro
    // ve solo su centro "hogar" + los adicionales que se le hayan asignado.
    centrosApi.listCentrosDisponibles().then(({ data }) => setCentros(data.data));
  }

  function handleSelect(id) {
    selectCentro(id);
    navigate('/');
  }

  async function handleCreate(e) {
    e.preventDefault();
    if (!nombre.trim()) return;
    if (!(await confirmarGuardado(confirmDialog, { editando: false, que: 'el centro', nombre }))) return;
    try {
      const { data } = await centrosApi.createCentro({ nombre });
      notify(tx('Centro creado'), 'success');
      setShowCreate(false);
      setNombre('');
      load();
      selectCentro(data.data.id);
      navigate('/');
    } catch (err) {
      notify(err.response?.data?.message ? tx(err.response.data.message) : tx('No se pudo crear el centro'), 'error');
    }
  }

  return (
    <div className="min-h-screen bg-gray-50 px-4 py-10">
      <div className="max-w-2xl mx-auto">
        <div className="flex items-center justify-between mb-6">
          <h1 className="text-xl font-bold text-gray-800">{tx('Selecciona un centro deportivo')}</h1>
          {isSuperAdmin && (
            <button className="btn-primary" onClick={() => setShowCreate(true)}>
              + {tx('Nuevo centro')}
            </button>
          )}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {centros.map((c) => (
            <button
              key={c.id}
              onClick={() => handleSelect(c.id)}
              className="card text-left hover:border-brand-400 transition-colors"
            >
              <p className="font-semibold text-gray-800">{c.nombre}</p>
              <p className="text-xs text-gray-500">{c.activo ? tx('Activo') : tx('Inactivo')}</p>
            </button>
          ))}
          {centros.length === 0 && <p className="text-sm text-gray-500">{tx('Aún no hay centros creados.')}</p>}
        </div>
      </div>

      {showCreate && (
        <Modal title={tx('Nuevo centro deportivo')} onClose={() => setShowCreate(false)}>
          <form onSubmit={handleCreate}>
            <label className="block text-sm font-medium text-gray-700 mb-1">{tx('Nombre')}</label>
            <input className="input mb-4" value={nombre} onChange={(e) => setNombre(e.target.value)} autoFocus />
            <button className="btn-primary w-full">{tx('Crear')}</button>
          </form>
        </Modal>
      )}
    </div>
  );
}
