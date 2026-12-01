import { useEffect, useState } from 'react';
import * as disciplinasApi from '../api/disciplinas';
import { useNotify } from '../context/NotifyContext.jsx';
import Modal from '../components/Modal.jsx';
import { confirmarGuardado } from '../utils/confirmaciones.js';

const emptyForm = {
  nombre: '', descripcion: '', icono: '', color: '#1c6690', modalidad: 'CLASES', limiteAlumnos: '', requiereInstalacion: true,
  accesoLibre24h: true, accesoLibreApertura: '06:00', accesoLibreCierre: '22:00',
};
const MODALIDADES = [
  { value: 'CLASES', titulo: 'Por clases', texto: 'Solo en sus clases, con horario e instructor (box, spinning…).' },
  { value: 'ACCESO_LIBRE', titulo: 'Acceso libre', texto: 'Entran cuando quieran dentro de su horario (gym, cardio). No lleva clases.' },
  { value: 'MIXTA', titulo: 'Acceso libre y clases', texto: 'Las dos: cada plan decide si da acceso libre o es por clases.' },
];
const ETIQUETA_MODALIDAD = { CLASES: 'Por clases', ACCESO_LIBRE: 'Acceso libre', MIXTA: 'Acceso libre y clases' };
const hhmm = (t) => (t ? String(t).slice(0, 5) : '');

// Set curado para elegir de un vistazo; el campo de texto de al lado sigue libre por
// si quieren pegar otro emoji distinto (ej. desde el selector de emoji del sistema).
const ICONOS_SUGERIDOS = [
  '🥊', '🤼', '🥋', '🧘', '🏋️', '🤸', '🤾', '🏊', '🚴', '🏃',
  '🧗', '🤺', '⚽', '🏀', '🏐', '🎾', '🏓', '🏸', '⛹️', '🥅',
  '🏹', '🤹', '🚵', '🏄', '🤽', '🎽', '🥇', '💪', '❤️‍🔥', '🏅',
];

export default function Disciplinas() {
  const [items, setItems] = useState([]);
  const [modal, setModal] = useState(null); // null | { editing }
  const [form, setForm] = useState(emptyForm);
  const [errors, setErrors] = useState({});
  const { notify, confirmDialog } = useNotify();

  useEffect(() => {
    load();
  }, []);

  function load() {
    disciplinasApi.listDisciplinas(0, 100).then(({ data }) => setItems(data.data.content));
  }

  function openCreate() {
    setForm(emptyForm);
    setErrors({});
    setModal({ editing: null });
  }

  function openEdit(d) {
    setForm({
      nombre: d.nombre,
      descripcion: d.descripcion || '',
      icono: d.icono || '',
      color: d.color || '#1c6690',
      modalidad: d.modalidad,
      limiteAlumnos: d.limiteAlumnos ?? '',
      requiereInstalacion: d.requiereInstalacion ?? true,
      accesoLibre24h: d.accesoLibre24h ?? true,
      accesoLibreApertura: hhmm(d.accesoLibreApertura) || '06:00',
      accesoLibreCierre: hhmm(d.accesoLibreCierre) || '22:00',
    });
    setErrors({});
    setModal({ editing: d.id });
  }

  function validate() {
    const e = {};
    if (!form.nombre.trim()) e.nombre = 'El nombre es obligatorio';
    if (form.modalidad !== 'CLASES' && !form.accesoLibre24h) {
      if (!form.accesoLibreApertura || !form.accesoLibreCierre) e.horario = 'Indica a qué hora abre y cierra';
      else if (form.accesoLibreApertura === form.accesoLibreCierre) e.horario = 'La apertura y el cierre no pueden ser iguales (para todo el día elige 24 horas)';
    }
    return e;
  }

  async function handleSubmit(ev) {
    ev.preventDefault();
    const e = validate();
    if (Object.keys(e).length) {
      setErrors(e);
      return;
    }
    const libre = form.modalidad !== 'CLASES';
    const payload = {
      ...form,
      limiteAlumnos: form.limiteAlumnos ? Number(form.limiteAlumnos) : null,
      accesoLibre24h: !libre || form.accesoLibre24h,
      accesoLibreApertura: libre && !form.accesoLibre24h ? form.accesoLibreApertura : null,
      accesoLibreCierre: libre && !form.accesoLibre24h ? form.accesoLibreCierre : null,
    };
    if (!(await confirmarGuardado(confirmDialog, { editando: !!modal.editing, que: 'la disciplina', nombre: form.nombre }))) return;
    try {
      if (modal.editing) {
        await disciplinasApi.updateDisciplina(modal.editing, payload);
        notify('Disciplina actualizada', 'success');
      } else {
        await disciplinasApi.createDisciplina(payload);
        notify('Disciplina creada', 'success');
      }
      setModal(null);
      load();
    } catch (err) {
      setErrors(err.response?.data?.data || {});
      if (!err.response?.data?.data) notify(err.response?.data?.message || 'No se pudo guardar la disciplina', 'error');
    }
  }

  async function handleDeactivate(d) {
    const ok = await confirmDialog(`Desactivar "${d.nombre}"?`, { danger: true });
    if (!ok) return;
    await disciplinasApi.deactivateDisciplina(d.id);
    notify('Disciplina desactivada', 'success');
    load();
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-xl font-bold text-gray-800">Disciplinas</h1>
        <button className="btn-primary" onClick={openCreate}>
          + Nueva disciplina
        </button>
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {items.map((d) => (
          <div key={d.id} className={'card ' + (!d.activo ? 'opacity-50' : '')}>
            <div className="flex items-center gap-2 mb-2">
              <span className="text-xl">{d.icono || '🏅'}</span>
              <h3 className="font-semibold text-gray-800">{d.nombre}</h3>
            </div>
            <p className="text-xs text-gray-500 mb-2">{d.descripcion}</p>
            <p className="text-xs text-gray-400 mb-3">
              {ETIQUETA_MODALIDAD[d.modalidad] || d.modalidad}
              {d.modalidad !== 'CLASES' && ` · acceso ${d.horarioAccesoLibre === '24 horas' ? 'las 24 horas' : `de ${d.horarioAccesoLibre}`}`}
              {d.limiteAlumnos ? ` · limite ${d.limiteAlumnos} alumnos` : ''}
              {d.requiereInstalacion ? ' · requiere instalacion' : ' · sin instalacion especifica'}
            </p>
            <div className="flex gap-2">
              <button className="btn-secondary text-xs" onClick={() => openEdit(d)}>
                Editar
              </button>
              {d.activo && (
                <button className="btn-danger text-xs" onClick={() => handleDeactivate(d)}>
                  Desactivar
                </button>
              )}
            </div>
          </div>
        ))}
        {items.length === 0 && <p className="text-sm text-gray-500">Aun no hay disciplinas registradas.</p>}
      </div>

      {modal && (
        <Modal title={modal.editing ? 'Editar disciplina' : 'Nueva disciplina'} onClose={() => setModal(null)}>
          <form onSubmit={handleSubmit} className="space-y-3">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Nombre</label>
              <input maxLength={100}
                className="input"
                value={form.nombre}
                onChange={(e) => setForm({ ...form, nombre: e.target.value })}
              />
              {errors.nombre && <p className="text-xs text-red-600 mt-1">{errors.nombre}</p>}
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Descripcion</label>
              <textarea maxLength={500}
                className="input"
                rows={2}
                value={form.descripcion}
                onChange={(e) => setForm({ ...form, descripcion: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Icono (emoji)</label>
                <input maxLength={10}
                  className="input mb-2"
                  value={form.icono}
                  onChange={(e) => setForm({ ...form, icono: e.target.value })}
                  placeholder="🥊"
                />
                <div className="flex flex-wrap gap-1">
                  {ICONOS_SUGERIDOS.map((icono) => (
                    <button
                      type="button"
                      key={icono}
                      onClick={() => setForm({ ...form, icono })}
                      className={
                        'w-8 h-8 flex items-center justify-center rounded-lg border text-lg leading-none ' +
                        (form.icono === icono ? 'border-brand-500 ring-1 ring-brand-500 bg-brand-50' : 'border-gray-200 hover:border-brand-300')
                      }
                      title={icono}
                    >
                      {icono}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Color</label>
                <input
                  type="color"
                  className="input h-10"
                  value={form.color}
                  onChange={(e) => setForm({ ...form, color: e.target.value })}
                />
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">¿Cómo se usa?</label>
              <div className="space-y-2">
                {MODALIDADES.map((m) => (
                  <label key={m.value} className={'flex gap-3 items-start p-3 rounded-lg cursor-pointer ' + (form.modalidad === m.value ? 'border-2 border-brand-500 bg-brand-50' : 'border border-gray-200')}>
                    <input type="radio" name="modalidad" className="mt-1" checked={form.modalidad === m.value}
                      onChange={() => setForm({ ...form, modalidad: m.value })} />
                    <span>
                      <span className="block font-semibold text-sm text-gray-800">{m.titulo}</span>
                      <span className="block text-xs text-gray-500">{m.texto}</span>
                    </span>
                  </label>
                ))}
              </div>
            </div>
            {form.modalidad !== 'CLASES' && (
              <div className="rounded-lg bg-gray-50 border border-gray-200 p-3 space-y-2">
                <p className="text-sm font-medium text-gray-700">Horario del acceso libre</p>
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => setForm({ ...form, accesoLibre24h: true })}
                    className={'px-3 py-1.5 rounded-lg text-sm font-semibold border-2 ' + (form.accesoLibre24h ? 'bg-brand-600 text-white border-brand-600' : 'bg-white text-gray-700 border-gray-200')}>
                    Abierto 24 horas
                  </button>
                  <button type="button" onClick={() => setForm({ ...form, accesoLibre24h: false })}
                    className={'px-3 py-1.5 rounded-lg text-sm font-semibold border-2 ' + (!form.accesoLibre24h ? 'bg-brand-600 text-white border-brand-600' : 'bg-white text-gray-700 border-gray-200')}>
                    Horario específico
                  </button>
                </div>
                {!form.accesoLibre24h && (
                  <div className="flex items-center gap-2 text-sm">
                    <span className="text-gray-600">De</span>
                    <input type="time" className="input w-32" value={form.accesoLibreApertura} onChange={(e) => setForm({ ...form, accesoLibreApertura: e.target.value })} />
                    <span className="text-gray-600">a</span>
                    <input type="time" className="input w-32" value={form.accesoLibreCierre} onChange={(e) => setForm({ ...form, accesoLibreCierre: e.target.value })} />
                  </div>
                )}
                {errors.horario && <p className="text-xs text-red-600">{errors.horario}</p>}
                <p className="text-xs text-gray-400">
                  Fuera de este horario no se registra la entrada de acceso libre. Si cierra después de medianoche (p. ej. 18:00 a 02:00) también funciona.
                </p>
              </div>
            )}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Limite de alumnos</label>
                <input min="1" max="2147483647"
                  className="input"
                  type="number"
                  value={form.limiteAlumnos}
                  onChange={(e) => setForm({ ...form, limiteAlumnos: e.target.value })}
                />
              </div>
              <div />
            </div>
            <label className="flex items-center gap-2 text-sm text-gray-700">
              <input
                type="checkbox"
                checked={form.requiereInstalacion}
                onChange={(e) => setForm({ ...form, requiereInstalacion: e.target.checked })}
              />
              Requiere seleccionar una instalacion al crear una clase
            </label>
            <button className="btn-primary w-full mt-2">{modal.editing ? 'Guardar cambios' : 'Crear disciplina'}</button>
          </form>
        </Modal>
      )}
    </div>
  );
}
