import { useEffect, useState } from 'react';
import * as centrosApi from '../api/centros';
import { useAuth } from '../context/AuthContext.jsx';
import { useNotify } from '../context/NotifyContext.jsx';
import Modal from '../components/Modal.jsx';
import { confirmarGuardado } from '../utils/confirmaciones.js';

export default function Centros() {
  const [centros, setCentros] = useState([]);
  const [modal, setModal] = useState(false);
  const [nombre, setNombre] = useState('');
  const [limiteNuevo, setLimiteNuevo] = useState('');
  const [modalLimite, setModalLimite] = useState(null); // centro al que se edita el limite
  const [limiteEdit, setLimiteEdit] = useState('');
  const { selectCentro } = useAuth();
  const { notify, confirmDialog } = useNotify();

  useEffect(() => {
    load();
  }, []);

  function load() {
    centrosApi.listCentros().then(({ data }) => setCentros(data.data));
  }

  async function handleCreate(e) {
    e.preventDefault();
    if (!nombre.trim()) return;
    if (!(await confirmarGuardado(confirmDialog, { editando: false, que: 'el centro', nombre }))) return;
    try {
      await centrosApi.createCentro({ nombre, limiteSucursales: limiteNuevo ? Number(limiteNuevo) : null });
      notify('Centro creado', 'success');
      setModal(false);
      setNombre('');
      setLimiteNuevo('');
      load();
    } catch (err) {
      notify(err.response?.data?.message || 'No se pudo crear el centro', 'error');
    }
  }

  function abrirLimite(c) {
    setLimiteEdit(c.limiteSucursales != null ? String(c.limiteSucursales) : '');
    setModalLimite(c);
  }

  async function handleGuardarLimite(e) {
    e.preventDefault();
    try {
      await centrosApi.setLimiteSucursales(modalLimite.id, limiteEdit ? Number(limiteEdit) : null);
      notify('Límite de sucursales actualizado', 'success');
      setModalLimite(null);
      load();
    } catch (err) {
      notify(err.response?.data?.message || 'No se pudo actualizar el límite', 'error');
    }
  }

  function actuarComo(id) {
    selectCentro(id);
    window.location.href = '/';
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-xl font-bold text-gray-800">Centros deportivos</h1>
        <button className="btn-primary" onClick={() => setModal(true)}>+ Nuevo centro</button>
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {centros.map((c) => (
          <div key={c.id} className="card">
            <h3 className="font-semibold text-gray-800">{c.nombre}</h3>
            <p className="text-xs text-gray-500 mb-2">{c.activo ? 'Activo' : 'Inactivo'} · {c.slugPublico}</p>
            <p className="text-xs text-gray-600 mb-3">
              Sucursales: <strong>{c.sucursalesActivas}</strong>
              {' · '}
              Límite del plan: <strong>{c.limiteSucursales != null ? c.limiteSucursales : 'sin límite'}</strong>
            </p>
            <div className="flex flex-wrap gap-2">
              <button className="btn-secondary text-xs" onClick={() => actuarComo(c.id)}>Actuar como este centro</button>
              <button className="btn-chip-neutro text-xs" onClick={() => abrirLimite(c)}>Editar límite de sucursales</button>
            </div>
          </div>
        ))}
        {centros.length === 0 && <p className="text-sm text-gray-500">Aun no hay centros creados.</p>}
      </div>

      {modal && (
        <Modal title="Nuevo centro deportivo" onClose={() => setModal(false)}>
          <form onSubmit={handleCreate}>
            <label className="block text-sm font-medium text-gray-700 mb-1">Nombre</label>
            <input className="input mb-4" value={nombre} onChange={(e) => setNombre(e.target.value)} autoFocus />
            <label className="block text-sm font-medium text-gray-700 mb-1">Límite de sucursales (plan contratado)</label>
            <input className="input mb-1" type="number" min="1" placeholder="Vacío = sin límite"
              value={limiteNuevo} onChange={(e) => setLimiteNuevo(e.target.value)} />
            <p className="text-xs text-gray-400 mb-4">Máximo de sucursales que el dueño podrá crear. Déjalo vacío para no poner límite.</p>
            <button className="btn-primary w-full">Crear</button>
          </form>
        </Modal>
      )}

      {modalLimite && (
        <Modal title={`Límite de sucursales · ${modalLimite.nombre}`} onClose={() => setModalLimite(null)}>
          <form onSubmit={handleGuardarLimite}>
            <p className="text-sm text-gray-600 mb-3">
              Este centro tiene <strong>{modalLimite.sucursalesActivas}</strong> sucursal(es) activa(s).
            </p>
            <label className="block text-sm font-medium text-gray-700 mb-1">Máximo de sucursales (plan contratado)</label>
            <input className="input mb-1" type="number" min="1" placeholder="Vacío = sin límite"
              value={limiteEdit} onChange={(e) => setLimiteEdit(e.target.value)} autoFocus />
            <p className="text-xs text-gray-400 mb-4">Déjalo vacío para quitar el límite (sucursales ilimitadas).</p>
            <button className="btn-primary w-full">Guardar</button>
          </form>
        </Modal>
      )}
    </div>
  );
}
