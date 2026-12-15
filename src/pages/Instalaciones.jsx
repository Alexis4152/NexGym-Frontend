import IconButton from '../components/IconButton.jsx';
import { PencilIcon, ArchiveIcon } from '../components/icons.jsx';
import { useEffect, useState } from 'react';
import * as disciplinasApi from '../api/disciplinas';
import * as lugaresApi from '../api/lugares';
import * as sucursalesApi from '../api/sucursales';
import { useNotify } from '../context/NotifyContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import Modal from '../components/Modal.jsx';
import Pagination from '../components/Pagination.jsx';
import { confirmarGuardado } from '../utils/confirmaciones.js';

const emptyLugarForm = { sucursalId: '', nombre: '', usaDireccionSucursal: true, direccion: '', indicacion: '', notas: '', capacidadMaxima: '', disciplinaIds: [] };

// Misma comparacion que LugarService#normalizar: sin mayusculas, acentos ni espacios de mas.
const normalizar = (s) => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim().replace(/\s+/g, ' ');

export default function Instalaciones() {
  const [disciplinas, setDisciplinas] = useState([]);
  const [sucursales, setSucursales] = useState([]);
  const [lugares, setLugares] = useState([]);
  const [modalLugar, setModalLugar] = useState(null);
  const [lugarForm, setLugarForm] = useState(emptyLugarForm);
  const [lugarErrors, setLugarErrors] = useState({});
  const { notify, confirmDialog } = useNotify();
  const { hasPermiso } = useAuth();
  const puedeAdministrar = hasPermiso('INSTALACIONES_ADMINISTRAR');

  // Filtros + paginado en cliente (la lista completa ya viene cargada).
  const [q, setQ] = useState('');
  const [sucursalFiltro, setSucursalFiltro] = useState('');
  const [disciplinaFiltro, setDisciplinaFiltro] = useState('');
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(20);

  const unicaSucursal = sucursales.length === 1 ? sucursales[0] : null;

  const query = normalizar(q);
  const lugaresFiltrados = lugares.filter((l) => {
    if (query && !normalizar(l.nombre).includes(query) && !normalizar(l.ubicacion).includes(query)) return false;
    if (sucursalFiltro && String(l.sucursalId) !== String(sucursalFiltro)) return false;
    // "Todas" (sin disciplinas) sirve para cualquier disciplina, así que también coincide.
    if (disciplinaFiltro) {
      const ids = l.disciplinaIds || [];
      if (ids.length && !ids.includes(Number(disciplinaFiltro))) return false;
    }
    return true;
  });
  const totalPaginas = Math.max(1, Math.ceil(lugaresFiltrados.length / size));
  const pagina = Math.min(page, totalPaginas - 1);
  const lugaresPagina = lugaresFiltrados.slice(pagina * size, pagina * size + size);
  const hayFiltros = q || sucursalFiltro || disciplinaFiltro;

  useEffect(() => {
    loadLugares();
    sucursalesApi.listSucursalesActivas().then(({ data }) => setSucursales(data.data));
    disciplinasApi.listDisciplinasActivas().then(({ data }) => setDisciplinas(data.data));
  }, []);

  function loadLugares() {
    lugaresApi.listLugaresActivos().then(({ data }) => setLugares(data.data));
  }

  function openCreateLugar() {
    setLugarForm({ ...emptyLugarForm, sucursalId: unicaSucursal ? unicaSucursal.id : '' });
    setLugarErrors({});
    setModalLugar({ editing: null });
  }

  function openEditLugar(l) {
    setLugarForm({
      sucursalId: l.sucursalId, nombre: l.nombre, usaDireccionSucursal: l.usaDireccionSucursal ?? !l.direccion,
      direccion: l.direccion || '', indicacion: l.indicacion || '', notas: l.notas || '',
      capacidadMaxima: l.capacidadMaxima ?? '', disciplinaIds: l.disciplinaIds ? [...l.disciplinaIds] : [],
    });
    setLugarErrors({});
    setModalLugar({ editing: l.id });
  }

  function toggleDisciplinaLugar(id) {
    setLugarForm((f) => ({
      ...f,
      disciplinaIds: f.disciplinaIds.includes(id) ? f.disciplinaIds.filter((x) => x !== id) : [...f.disciplinaIds, id],
    }));
  }

  async function handleSubmitLugar(e) {
    e.preventDefault();
    if (!lugarForm.nombre.trim()) {
      notify('El nombre del lugar es obligatorio', 'error');
      return;
    }
    if (!lugarForm.sucursalId) {
      notify('Selecciona a que sucursal pertenece', 'error');
      return;
    }
    // Aviso inmediato con la lista ya cargada; el backend vuelve a validar (y es el que manda).
    const mismaSucursal = lugares.filter((l) => String(l.sucursalId) === String(lugarForm.sucursalId) && l.id !== modalLugar.editing);
    const nombreRepetido = mismaSucursal.find((l) => normalizar(l.nombre) === normalizar(lugarForm.nombre));
    // Con el domicilio de la sucursal varias instalaciones comparten direccion: ahi no aplica.
    const direccionRepetida = !lugarForm.usaDireccionSucursal && normalizar(lugarForm.direccion)
      && mismaSucursal.find((l) => !l.usaDireccionSucursal && normalizar(l.direccion) === normalizar(lugarForm.direccion));
    const errs = {};
    if (!lugarForm.usaDireccionSucursal && !lugarForm.direccion.trim()) errs.direccion = 'Escribe la dirección o elige el domicilio de la sucursal';
    if (nombreRepetido) errs.nombre = `Ya existe la instalación "${nombreRepetido.nombre}" en esta sucursal. Usa un nombre diferente.`;
    if (direccionRepetida) errs.direccion = `La instalación "${direccionRepetida.nombre}" ya tiene esa dirección. Usa una dirección diferente.`;
    setLugarErrors(errs);
    if (Object.keys(errs).length) {
      notify(Object.values(errs)[0], 'error');
      return;
    }
    const payload = {
      ...lugarForm,
      direccion: lugarForm.usaDireccionSucursal ? null : lugarForm.direccion.trim(),
      indicacion: lugarForm.indicacion.trim() || null,
      capacidadMaxima: lugarForm.capacidadMaxima ? Number(lugarForm.capacidadMaxima) : null,
    };
    if (!(await confirmarGuardado(confirmDialog, { editando: !!modalLugar.editing, que: 'la instalación', nombre: lugarForm.nombre }))) return;
    try {
      if (modalLugar.editing) {
        await lugaresApi.updateLugar(modalLugar.editing, payload);
        notify('Instalacion actualizada', 'success');
      } else {
        await lugaresApi.createLugar(payload);
        notify('Instalacion creada', 'success');
      }
      setModalLugar(null);
      loadLugares();
    } catch (err) {
      const data = err.response?.data?.data;
      const errsServidor = data && typeof data === 'object' ? data : {};
      setLugarErrors(errsServidor);
      notify(Object.values(errsServidor)[0] || err.response?.data?.message || 'No se pudo guardar la instalacion', 'error');
    }
  }

  async function handleDeactivateLugar(l) {
    const ok = await confirmDialog(`Desactivar "${l.nombre}"?`, { danger: true });
    if (!ok) return;
    await lugaresApi.deactivateLugar(l.id);
    notify('Instalacion desactivada', 'success');
    loadLugares();
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-xl font-bold text-gray-800">Instalaciones</h1>
        {puedeAdministrar && <button className="btn-primary" onClick={openCreateLugar}>+ Instalacion</button>}
      </div>

      <div className="flex flex-wrap gap-3 mb-4 items-end">
        <div className="flex-1 min-w-[220px]">
          <label className="block text-xs text-gray-500 mb-1">Buscar</label>
          <input className="input" placeholder="Nombre o ubicación..." value={q}
            onChange={(e) => { setPage(0); setQ(e.target.value); }} />
        </div>
        {sucursales.length > 1 && (
          <div>
            <label className="block text-xs text-gray-500 mb-1">Sucursal</label>
            <select className="input w-48" value={sucursalFiltro} onChange={(e) => { setPage(0); setSucursalFiltro(e.target.value); }}>
              <option value="">Todas</option>
              {sucursales.map((s) => <option key={s.id} value={s.id}>{s.nombre}</option>)}
            </select>
          </div>
        )}
        <div>
          <label className="block text-xs text-gray-500 mb-1">Disciplina</label>
          <select className="input w-48" value={disciplinaFiltro} onChange={(e) => { setPage(0); setDisciplinaFiltro(e.target.value); }}>
            <option value="">Todas</option>
            {disciplinas.map((d) => <option key={d.id} value={d.id}>{d.nombre}</option>)}
          </select>
        </div>
        {hayFiltros && (
          <button type="button" className="btn-secondary text-sm"
            onClick={() => { setPage(0); setQ(''); setSucursalFiltro(''); setDisciplinaFiltro(''); }}>
            Limpiar filtros
          </button>
        )}
      </div>

      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-gray-500 border-b border-gray-100">
              <th className="py-2">Nombre</th>
              {sucursales.length > 1 && <th>Sucursal</th>}
              <th>Ubicación</th>
              <th>Capacidad</th>
              <th>Disciplinas</th>
              {puedeAdministrar && <th></th>}
            </tr>
          </thead>
          <tbody>
            {lugaresPagina.map((l) => (
              <tr key={l.id} className="border-b border-gray-50">
                <td className="py-2 font-medium text-gray-800">{l.nombre}</td>
                {sucursales.length > 1 && <td className="text-gray-600">{l.sucursalNombre}</td>}
                <td className="text-gray-600">
                  {l.ubicacion || '-'}
                  {l.usaDireccionSucursal && <span className="block text-[11px] text-gray-400">Domicilio de la sucursal</span>}
                </td>
                <td className="text-gray-500">{l.capacidadMaxima ?? 'Sin limite'}</td>
                <td className="text-gray-500">{l.disciplinaNombres?.length ? l.disciplinaNombres.join(', ') : 'Todas'}</td>
                {puedeAdministrar && (
                  <td className="text-right">
                    <div className="inline-flex gap-1.5 justify-end">
                      <IconButton icon={PencilIcon} label="Editar" variant="primary" onClick={() => openEditLugar(l)} />
                      <IconButton icon={ArchiveIcon} label="Desactivar" variant="danger" onClick={() => handleDeactivateLugar(l)} />
                    </div>
                  </td>
                )}
              </tr>
            ))}
            {lugaresFiltrados.length === 0 && (
              <tr>
                <td colSpan={(sucursales.length > 1 ? 5 : 4) + (puedeAdministrar ? 1 : 0)} className="py-6 text-center text-gray-400">
                  {hayFiltros ? 'Ninguna instalación coincide con el filtro.' : 'Aun no hay instalaciones registradas.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
        <Pagination
          page={pagina} totalPages={totalPaginas} onChange={setPage}
          size={size} onSizeChange={(n) => { setPage(0); setSize(n); }} totalElements={lugaresFiltrados.length}
        />
      </div>

      {modalLugar && (
        <Modal title={modalLugar.editing ? 'Editar instalacion' : 'Nueva instalacion'} onClose={() => setModalLugar(null)}>
          <form onSubmit={handleSubmitLugar} className="space-y-3">
            {sucursales.length > 1 && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Sucursal</label>
                <select className="input" value={lugarForm.sucursalId} onChange={(e) => setLugarForm({ ...lugarForm, sucursalId: e.target.value })}>
                  <option value="">Selecciona una sucursal</option>
                  {sucursales.map((s) => <option key={s.id} value={s.id}>{s.nombre}</option>)}
                </select>
              </div>
            )}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Nombre</label>
              <input maxLength={150} className="input" placeholder="Ej. Ring de box" value={lugarForm.nombre} onChange={(e) => setLugarForm({ ...lugarForm, nombre: e.target.value })} />
              <p className="text-xs text-gray-400 mt-1">Solo el nombre del espacio; dónde está se indica abajo.</p>
              {lugarErrors.nombre && <p className="text-xs text-red-600 mt-1">{lugarErrors.nombre}</p>}
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">¿Dónde está?</label>
              {(() => {
                const suc = sucursales.find((s) => String(s.id) === String(lugarForm.sucursalId));
                return (
                  <div className="space-y-2">
                    <label className={'flex gap-3 items-start p-3 rounded-lg cursor-pointer ' + (lugarForm.usaDireccionSucursal ? 'border-2 border-brand-500 bg-brand-50' : 'border border-gray-200')}>
                      <input type="radio" name="ubicacionLugar" className="mt-1" checked={lugarForm.usaDireccionSucursal}
                        onChange={() => setLugarForm({ ...lugarForm, usaDireccionSucursal: true })} />
                      <span>
                        <span className="block font-semibold text-sm text-gray-800">En la sucursal{suc ? ` «${suc.nombre}»` : ''}</span>
                        <span className="block text-xs text-gray-500">{suc ? (suc.direccion || 'La sucursal aún no tiene dirección capturada') : 'Elige primero la sucursal'}</span>
                      </span>
                    </label>
                    <label className={'flex gap-3 items-start p-3 rounded-lg cursor-pointer ' + (!lugarForm.usaDireccionSucursal ? 'border-2 border-brand-500 bg-brand-50' : 'border border-gray-200')}>
                      <input type="radio" name="ubicacionLugar" className="mt-1" checked={!lugarForm.usaDireccionSucursal}
                        onChange={() => setLugarForm({ ...lugarForm, usaDireccionSucursal: false })} />
                      <span className="flex-1">
                        <span className="block font-semibold text-sm text-gray-800">En otra dirección</span>
                        <span className="block text-xs text-gray-500">Otro edificio o local, fuera de la sucursal.</span>
                        {!lugarForm.usaDireccionSucursal && (
                          <input maxLength={300} className="input mt-2" placeholder="Ej. Av. Reforma 123" value={lugarForm.direccion}
                            onChange={(e) => setLugarForm({ ...lugarForm, direccion: e.target.value })} />
                        )}
                      </span>
                    </label>
                  </div>
                );
              })()}
              {lugarErrors.direccion && <p className="text-xs text-red-600 mt-1">{lugarErrors.direccion}</p>}
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Indicación (opcional)</label>
              <input maxLength={150} className="input" placeholder="Ej. Piso 3, al fondo del pasillo" value={lugarForm.indicacion}
                onChange={(e) => setLugarForm({ ...lugarForm, indicacion: e.target.value })} />
              <p className="text-xs text-gray-400 mt-1">Para ubicarlo dentro del lugar: piso, área, salón…</p>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Capacidad maxima (opcional)</label>
              <input min="1" max="2147483647" type="number" className="input" value={lugarForm.capacidadMaxima} onChange={(e) => setLugarForm({ ...lugarForm, capacidadMaxima: e.target.value })} />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Disciplinas compatibles (vacio = todas)</label>
              <div className="flex flex-wrap gap-2">
                {disciplinas.map((d) => (
                  <button type="button" key={d.id} onClick={() => toggleDisciplinaLugar(d.id)}
                    className={'px-3 py-1 rounded-full text-xs border ' + (lugarForm.disciplinaIds.includes(d.id) ? 'bg-brand-600 text-white border-brand-600' : 'bg-white text-gray-600 border-gray-300')}>
                    {d.icono} {d.nombre}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Notas (opcional)</label>
              <textarea maxLength={300} className="input" rows={2} value={lugarForm.notas} onChange={(e) => setLugarForm({ ...lugarForm, notas: e.target.value })} />
            </div>
            <button className="btn-primary w-full mt-2">{modalLugar.editing ? 'Guardar cambios' : 'Crear instalacion'}</button>
          </form>
        </Modal>
      )}
    </div>
  );
}
