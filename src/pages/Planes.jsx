import IconButton from '../components/IconButton.jsx';
import { PencilIcon, ArchiveIcon } from '../components/icons.jsx';
import { useEffect, useState } from 'react';
import * as planesApi from '../api/membresiaPlanes';
import * as disciplinasApi from '../api/disciplinas';
import { useNotify } from '../context/NotifyContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import Modal from '../components/Modal.jsx';
import { planLleno, textoCupo } from '../utils/planes.js';
import { confirmarGuardado } from '../utils/confirmaciones.js';
import CamposTopeDescuento from '../components/CamposTopeDescuento.jsx';
import { textoTope, tieneTope } from '../utils/descuentos.js';
import { prepararImagen, errorSubirImagen, TIPOS_IMAGEN, MAX_IMAGE_MB } from '../utils/imagenes.js';

const TIPOS_PLAN = [
  { value: 'PERIODO', label: 'Por periodo (semanal, mensual, anual...)' },
  { value: 'POR_CLASES', label: 'Por numero de clases' },
  { value: 'PASE', label: 'Pase / clase individual' },
  { value: 'PERSONALIZADO', label: 'Personalizado' },
];
const UNIDADES = [
  { value: 'DIA', label: 'Dia(s)' },
  { value: 'SEMANA', label: 'Semana(s)' },
  { value: 'MES', label: 'Mes(es)' },
  { value: 'ANIO', label: 'Año(s)' },
];

const emptyPlanForm = {
  nombre: '', tipoPlan: 'PERIODO', duracionCantidad: '1', duracionUnidad: 'MES', numeroClasesIncluidas: '',
  precio: '', accesoCompleto: false, maxDisciplinasSeleccionables: '1', permiteAbonos: false, montoMinimoAbono: '',
  limiteAlumnos: '', disciplinaIds: [], descuentoMaximoMonto: '', descuentoMaximoPorcentaje: '', requiereClase: false,
};

export default function Planes() {
  const [planes, setPlanes] = useState([]);
  const [disciplinas, setDisciplinas] = useState([]);
  const [modalPlan, setModalPlan] = useState(null);
  const [modalDetalle, setModalDetalle] = useState(null);
  const [planForm, setPlanForm] = useState(emptyPlanForm);
  const { notify, confirmDialog } = useNotify();
  const { hasPermiso } = useAuth();
  const puedeAdministrar = hasPermiso('MEMBRESIAS_PLANES_ADMINISTRAR');

  function abrirPlan(p) {
    if (puedeAdministrar) openEditPlan(p);
    else setModalDetalle(p);
  }

  useEffect(() => {
    cargarPlanes();
    disciplinasApi.listDisciplinasActivas().then(({ data }) => setDisciplinas(data.data));
  }, []);

  function cargarPlanes() {
    planesApi.listMembresiaPlanesActivos().then(({ data }) => setPlanes(data.data));
  }

  function toggleDisciplinaPlan(id) {
    setPlanForm((f) => ({
      ...f,
      disciplinaIds: f.disciplinaIds.includes(id) ? f.disciplinaIds.filter((x) => x !== id) : [...f.disciplinaIds, id],
    }));
  }

  // Imagen del plan en el modal: la que ya tiene (actual), una nueva elegida (nueva, con vista
  // previa local) o la indicacion de quitarla. Se aplica al guardar el plan.
  const [imagenPlan, setImagenPlan] = useState({ actual: null, nueva: null, quitar: false });

  function reiniciarImagen(actual = null) {
    setImagenPlan((prev) => {
      if (prev.nueva) URL.revokeObjectURL(prev.nueva.preview);
      return { actual, nueva: null, quitar: false };
    });
  }

  async function elegirImagenPlan(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const listo = await prepararImagen(file);
      setImagenPlan((prev) => {
        if (prev.nueva) URL.revokeObjectURL(prev.nueva.preview);
        return { ...prev, nueva: { file: listo, preview: URL.createObjectURL(listo) }, quitar: false };
      });
    } catch (err) {
      notify(errorSubirImagen(err), 'error');
    }
  }

  function quitarImagenPlan() {
    setImagenPlan((prev) => {
      if (prev.nueva) URL.revokeObjectURL(prev.nueva.preview);
      return { ...prev, nueva: null, quitar: !!prev.actual };
    });
  }

  // Disciplinas del plan que admiten acceso libre y clases: ahi el dueño elige como se usa el plan.
  const mixtasDelPlan = disciplinas.filter((d) => d.modalidad === 'MIXTA'
    && (planForm.accesoCompleto || planForm.disciplinaIds.includes(d.id)));
  const hayMixtas = mixtasDelPlan.length > 0;

  // Un plan "por clases" (paquete de clases o pase) no puede incluir disciplinas de SOLO acceso
  // libre: esas no tienen clases que consumir. Un plan por periodo/personalizado no tiene esa
  // restriccion (una mensualidad puede cubrir clases ilimitadas o acceso libre).
  const planPorClases = planForm.tipoPlan === 'POR_CLASES' || planForm.tipoPlan === 'PASE';
  const disciplinaIncompatible = (d) => planPorClases && d.modalidad === 'ACCESO_LIBRE';
  const faltaDisciplina = !planForm.accesoCompleto && planForm.disciplinaIds.length === 0;

  // Al cambiar el tipo de plan, quita las disciplinas que ya no apliquen (p. ej. pasar a "por clases"
  // deselecciona las de solo acceso libre).
  function cambiarTipoPlan(tipoPlan) {
    const porClases = tipoPlan === 'POR_CLASES' || tipoPlan === 'PASE';
    setPlanForm((f) => ({
      ...f,
      tipoPlan,
      disciplinaIds: porClases
        ? f.disciplinaIds.filter((id) => disciplinas.find((d) => d.id === id)?.modalidad !== 'ACCESO_LIBRE')
        : f.disciplinaIds,
    }));
  }

  function openCreatePlan() {
    setPlanForm(emptyPlanForm);
    reiniciarImagen();
    setModalPlan({ editing: null });
  }

  function openEditPlan(p) {
    setPlanForm({
      nombre: p.nombre, tipoPlan: p.tipoPlan, duracionCantidad: p.duracionCantidad ?? '', duracionUnidad: p.duracionUnidad || 'MES',
      numeroClasesIncluidas: p.numeroClasesIncluidas ?? '', precio: p.precio, accesoCompleto: p.accesoCompleto,
      maxDisciplinasSeleccionables: p.maxDisciplinasSeleccionables ?? '1', permiteAbonos: p.permiteAbonos,
      montoMinimoAbono: p.montoMinimoAbono ?? '', limiteAlumnos: p.limiteAlumnos ?? '', disciplinaIds: p.disciplinaIds ? [...p.disciplinaIds] : [],
      requiereClase: !!p.requiereClase,
      descuentoMaximoMonto: p.descuentoMaximoMonto ?? '', descuentoMaximoPorcentaje: p.descuentoMaximoPorcentaje ?? '',
    });
    reiniciarImagen(p.imagenUrl || null);
    setModalPlan({ editing: p.id });
  }

  async function handleSubmitPlan(e) {
    e.preventDefault();
    const payload = {
      nombre: planForm.nombre,
      tipoPlan: planForm.tipoPlan,
      duracionCantidad: planForm.tipoPlan !== 'POR_CLASES' || planForm.duracionCantidad ? (planForm.duracionCantidad ? Number(planForm.duracionCantidad) : null) : null,
      duracionUnidad: planForm.duracionCantidad ? planForm.duracionUnidad : null,
      numeroClasesIncluidas: planForm.numeroClasesIncluidas ? Number(planForm.numeroClasesIncluidas) : null,
      precio: Number(planForm.precio),
      accesoCompleto: planForm.accesoCompleto,
      maxDisciplinasSeleccionables: planForm.maxDisciplinasSeleccionables ? Number(planForm.maxDisciplinasSeleccionables) : null,
      permiteAbonos: planForm.permiteAbonos,
      montoMinimoAbono: planForm.permiteAbonos && planForm.montoMinimoAbono ? Number(planForm.montoMinimoAbono) : null,
      limiteAlumnos: planForm.limiteAlumnos ? Number(planForm.limiteAlumnos) : null,
      disciplinaIds: planForm.accesoCompleto ? [] : planForm.disciplinaIds,
      requiereClase: hayMixtas ? planForm.requiereClase : false,
      descuentoMaximoMonto: planForm.descuentoMaximoMonto === '' ? null : Number(planForm.descuentoMaximoMonto),
      descuentoMaximoPorcentaje: planForm.descuentoMaximoPorcentaje === '' ? null : Number(planForm.descuentoMaximoPorcentaje),
    };
    if (!(await confirmarGuardado(confirmDialog, { editando: !!modalPlan.editing, que: 'el plan', nombre: planForm.nombre }))) return;
    try {
      let id = modalPlan.editing;
      if (id) {
        await planesApi.updateMembresiaPlan(id, payload);
      } else {
        const { data } = await planesApi.createMembresiaPlan(payload);
        id = data.data.id;
      }
      let errorImagen = null;
      try {
        if (imagenPlan.nueva) await planesApi.subirImagenPlan(id, imagenPlan.nueva.file);
        else if (imagenPlan.quitar) await planesApi.quitarImagenPlan(id);
      } catch (err) {
        errorImagen = errorSubirImagen(err);
      }
      if (errorImagen) notify(`Plan guardado, pero la imagen no: ${errorImagen}`, 'error');
      else notify(modalPlan.editing ? 'Plan actualizado' : 'Plan creado', 'success');
      reiniciarImagen();
      setModalPlan(null);
      cargarPlanes();
    } catch (err) {
      notify(err.response?.data?.message || 'No se pudo guardar el plan', 'error');
    }
  }

  async function handleDeactivatePlan(p) {
    const ok = await confirmDialog(`Desactivar el plan "${p.nombre}"?`, { danger: true });
    if (!ok) return;
    await planesApi.deactivateMembresiaPlan(p.id);
    notify('Plan desactivado', 'success');
    cargarPlanes();
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-xl font-bold text-gray-800">Planes de membresia</h1>
        {puedeAdministrar && <button className="btn-primary" onClick={openCreatePlan}>+ Plan</button>}
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {planes.map((p) => (
          <div
            key={p.id}
            className="card cursor-pointer hover:shadow-md hover:border-brand-300 transition-all"
            onClick={() => abrirPlan(p)}
          >
            {p.imagenUrl && (
              <img src={p.imagenUrl} alt="" className="-mx-6 -mt-6 mb-3 w-[calc(100%+3rem)] max-w-none h-36 object-cover rounded-t-xl" />
            )}
            <div className="flex items-start justify-between">
              <h3 className="font-semibold text-gray-800">{p.nombre}</h3>
              {puedeAdministrar && (
                <div className="flex gap-1.5 shrink-0">
                  <IconButton icon={PencilIcon} label="Editar" variant="primary" onClick={(e) => { e.stopPropagation(); openEditPlan(p); }} />
                  <IconButton icon={ArchiveIcon} label="Desactivar" variant="danger" onClick={(e) => { e.stopPropagation(); handleDeactivatePlan(p); }} />
                </div>
              )}
            </div>
            <p className="text-2xl font-bold text-brand-700 my-1">${Number(p.precio).toFixed(2)}</p>
            <p className="text-xs text-gray-500">
              {p.tipoPlan === 'PERIODO' && `${p.duracionCantidad} ${p.duracionUnidad?.toLowerCase()}(s)`}
              {p.tipoPlan === 'POR_CLASES' && `${p.numeroClasesIncluidas} clases${p.duracionCantidad ? ` · vigencia ${p.duracionCantidad} ${p.duracionUnidad?.toLowerCase()}(s)` : ' · sin vencimiento'}`}
              {p.tipoPlan === 'PASE' && '1 clase individual'}
              {p.tipoPlan === 'PERSONALIZADO' && 'Personalizado'}
              {p.accesoCompleto ? ' · acceso completo' : p.disciplinaNombres?.length > 1 ? ` · hasta ${p.maxDisciplinasSeleccionables} disciplinas` : ''}
            </p>
            {p.disciplinaNombres?.length > 0 && <p className="text-xs text-gray-400 mt-1">{p.disciplinaNombres.join(', ')}</p>}
            {disciplinas.some((d) => d.modalidad === 'MIXTA' && (p.accesoCompleto || p.disciplinaIds?.includes(d.id))) && (
              <span className={'inline-block mt-1 px-2 py-0.5 rounded-full text-[11px] font-semibold ' + (p.requiereClase ? 'bg-purple-100 text-purple-700' : 'bg-emerald-100 text-emerald-700')}>
                {p.requiereClase ? 'Por clases' : 'Acceso libre'}
              </span>
            )}
            {p.permiteAbonos && <p className="text-xs text-emerald-600 mt-1">Permite abonos{p.montoMinimoAbono ? ` (min. $${Number(p.montoMinimoAbono).toFixed(2)})` : ''}</p>}
            {tieneTope(p.descuentoMaximoMonto, p.descuentoMaximoPorcentaje) && (
              <p className="text-xs text-amber-600 mt-1">Descuento {textoTope(p.descuentoMaximoMonto, p.descuentoMaximoPorcentaje)}</p>
            )}
            {textoCupo(p) && (
              <p className={'text-xs mt-1 font-medium ' + (planLleno(p) ? 'text-red-500' : 'text-gray-400')}>{textoCupo(p)}</p>
            )}
          </div>
        ))}
        {planes.length === 0 && <p className="text-sm text-gray-500">Aun no hay planes de membresia.</p>}
      </div>

      {modalPlan && (
        <Modal title={modalPlan.editing ? 'Editar plan' : 'Nuevo plan de membresia'} onClose={() => setModalPlan(null)}>
          <form onSubmit={handleSubmitPlan} className="space-y-3">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Imagen (opcional)</label>
              {(() => {
                const ver = imagenPlan.nueva?.preview || (!imagenPlan.quitar && imagenPlan.actual);
                return (
                  <div className="flex items-center gap-3">
                    <div className="w-28 h-20 rounded-lg border border-gray-200 bg-gray-50 overflow-hidden flex items-center justify-center shrink-0">
                      {ver ? <img src={ver} alt="" className="w-full h-full object-cover" /> : <span className="text-2xl text-gray-300">🖼️</span>}
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <label className="btn-secondary text-xs !px-3 !py-1.5 cursor-pointer text-center">
                        {ver ? 'Cambiar imagen' : 'Elegir imagen'}
                        <input type="file" accept={TIPOS_IMAGEN} className="hidden" onChange={elegirImagenPlan} />
                      </label>
                      {ver && <button type="button" className="btn-chip-peligro" onClick={quitarImagenPlan}>Quitar imagen</button>}
                    </div>
                  </div>
                );
              })()}
              <p className="text-xs text-gray-400 mt-1">Se ve en el punto de venta y en la tienda en línea. PNG, JPG o WEBP de hasta {MAX_IMAGE_MB} MB.</p>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Nombre</label>
              <input maxLength={100} className="input" value={planForm.nombre} onChange={(e) => setPlanForm({ ...planForm, nombre: e.target.value })} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Tipo</label>
                <select className="input" value={planForm.tipoPlan} onChange={(e) => cambiarTipoPlan(e.target.value)}>
                  {TIPOS_PLAN.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Precio</label>
                <input min="0" max="99999999.99" className="input" type="number" step="0.01" value={planForm.precio} onChange={(e) => setPlanForm({ ...planForm, precio: e.target.value })} />
              </div>
            </div>

            {(planForm.tipoPlan === 'PERIODO' || planForm.tipoPlan === 'PERSONALIZADO') && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Duracion (cantidad)</label>
                  <input min="1" max="2147483647" className="input" type="number" value={planForm.duracionCantidad} onChange={(e) => setPlanForm({ ...planForm, duracionCantidad: e.target.value })} />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Unidad</label>
                  <select className="input" value={planForm.duracionUnidad} onChange={(e) => setPlanForm({ ...planForm, duracionUnidad: e.target.value })}>
                    {UNIDADES.map((u) => <option key={u.value} value={u.value}>{u.label}</option>)}
                  </select>
                </div>
              </div>
            )}
            {(planForm.tipoPlan === 'POR_CLASES' || planForm.tipoPlan === 'PERSONALIZADO') && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Numero de clases incluidas</label>
                <input min="1" max="2147483647" className="input" type="number" value={planForm.numeroClasesIncluidas} onChange={(e) => setPlanForm({ ...planForm, numeroClasesIncluidas: e.target.value })} />
              </div>
            )}
            {planForm.tipoPlan === 'POR_CLASES' && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Vigencia adicional (opcional)</label>
                  <input min="1" max="2147483647" className="input" type="number" placeholder="Cantidad" value={planForm.duracionCantidad} onChange={(e) => setPlanForm({ ...planForm, duracionCantidad: e.target.value })} />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">&nbsp;</label>
                  <select className="input" value={planForm.duracionUnidad} onChange={(e) => setPlanForm({ ...planForm, duracionUnidad: e.target.value })}>
                    {UNIDADES.map((u) => <option key={u.value} value={u.value}>{u.label}</option>)}
                  </select>
                </div>
              </div>
            )}
            {planForm.tipoPlan === 'PASE' && (
              <p className="text-xs text-gray-400">Un pase siempre equivale a 1 clase individual, sin vigencia por fecha.</p>
            )}

            <label className="flex items-center gap-2 text-sm text-gray-700">
              <input type="checkbox" checked={planForm.accesoCompleto} onChange={(e) => setPlanForm({ ...planForm, accesoCompleto: e.target.checked })} />
              Acceso a todas las disciplinas, sin limite
            </label>

            {!planForm.accesoCompleto && (
              <>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Disciplinas permitidas <span className="text-red-500">*</span></label>
                  <div className="flex flex-wrap gap-2">
                    {disciplinas.map((d) => {
                      const incompatible = disciplinaIncompatible(d);
                      const sel = planForm.disciplinaIds.includes(d.id);
                      return (
                        <button type="button" key={d.id} disabled={incompatible}
                          onClick={() => toggleDisciplinaPlan(d.id)}
                          title={incompatible ? 'Es de solo acceso libre: no aplica a un plan por clases' : ''}
                          className={'px-3 py-1 rounded-full text-xs border ' + (incompatible
                            ? 'opacity-40 cursor-not-allowed line-through bg-gray-50 border-gray-200 text-gray-400'
                            : sel ? 'bg-brand-600 text-white border-brand-600' : 'bg-white text-gray-600 border-gray-300')}>
                          {d.icono} {d.nombre}
                        </button>
                      );
                    })}
                    {disciplinas.length === 0 && <p className="text-xs text-gray-400">No hay disciplinas activas. Crea una primero.</p>}
                  </div>
                  <p className="text-xs text-gray-400 mt-1">
                    {planPorClases
                      ? 'Un plan por clases solo admite disciplinas con clases; las de solo acceso libre aparecen deshabilitadas.'
                      : 'Un plan por periodo puede cubrir disciplinas de clases (ilimitadas) o de acceso libre.'}
                  </p>
                  {faltaDisciplina && <p className="text-xs text-red-500 mt-1">Selecciona al menos una disciplina.</p>}
                </div>
                {planForm.disciplinaIds.length > 0 && (
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Cuantas puede elegir el alumno (máx. {planForm.disciplinaIds.length})
                    </label>
                    <input className="input" type="number" min="1" max={planForm.disciplinaIds.length}
                      value={planForm.maxDisciplinasSeleccionables}
                      onChange={(e) => setPlanForm({ ...planForm, maxDisciplinasSeleccionables: e.target.value })} />
                  </div>
                )}
              </>
            )}

            {hayMixtas && (
              <div className="rounded-lg border border-brand-200 bg-brand-50/50 p-3 space-y-2">
                <p className="text-sm font-medium text-gray-800">
                  ¿Cómo se usa este plan en {mixtasDelPlan.map((d) => d.nombre).join(', ')}?
                </p>
                {[
                  [false, 'Acceso libre', `Entra cuando quiera dentro del horario de la disciplina (${mixtasDelPlan.map((d) => `${d.nombre}: ${d.horarioAccesoLibre}`).join(' · ')}).`],
                  [true, 'Por clases', 'Hay que asignarle su clase (horario fijo o reserva); no tiene acceso libre.'],
                ].map(([valor, titulo, texto]) => (
                  <label key={titulo} className={'flex gap-3 items-start p-2.5 rounded-lg cursor-pointer bg-white ' + (planForm.requiereClase === valor ? 'border-2 border-brand-500' : 'border border-gray-200')}>
                    <input type="radio" name="requiereClase" className="mt-1" checked={planForm.requiereClase === valor}
                      onChange={() => setPlanForm({ ...planForm, requiereClase: valor })} />
                    <span>
                      <span className="block font-semibold text-sm text-gray-800">{titulo}</span>
                      <span className="block text-xs text-gray-500">{texto}</span>
                    </span>
                  </label>
                ))}
              </div>
            )}

            <label className="flex items-center gap-2 text-sm text-gray-700">
              <input type="checkbox" checked={planForm.permiteAbonos} onChange={(e) => setPlanForm({ ...planForm, permiteAbonos: e.target.checked })} />
              Permite abonos (pagos parciales)
            </label>
            {planForm.permiteAbonos && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Pago minimo inicial (opcional)</label>
                <input min="0" max="99999999.99" className="input" type="number" step="0.01" value={planForm.montoMinimoAbono} onChange={(e) => setPlanForm({ ...planForm, montoMinimoAbono: e.target.value })} />
              </div>
            )}

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Limite de alumnos con este plan (opcional)</label>
              <input min="1" max="2147483647" className="input" type="number" value={planForm.limiteAlumnos} onChange={(e) => setPlanForm({ ...planForm, limiteAlumnos: e.target.value })} />
            </div>
            <CamposTopeDescuento monto={planForm.descuentoMaximoMonto} porcentaje={planForm.descuentoMaximoPorcentaje}
              onChange={({ monto, porcentaje }) => setPlanForm({ ...planForm, descuentoMaximoMonto: monto, descuentoMaximoPorcentaje: porcentaje })} />
            <button className="btn-primary w-full mt-2" disabled={faltaDisciplina}>{modalPlan.editing ? 'Guardar cambios' : 'Crear plan'}</button>
          </form>
        </Modal>
      )}

      {modalDetalle && (
        <Modal title={modalDetalle.nombre} onClose={() => setModalDetalle(null)}>
          <div className="space-y-3 text-sm">
            {modalDetalle.imagenUrl && <img src={modalDetalle.imagenUrl} alt="" className="w-full h-44 object-cover rounded-lg" />}
            <p className="text-3xl font-bold text-brand-700">${Number(modalDetalle.precio).toFixed(2)}</p>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <p className="text-xs text-gray-500 mb-0.5">Tipo de plan</p>
                <p className="font-medium text-gray-800">{TIPOS_PLAN.find((t) => t.value === modalDetalle.tipoPlan)?.label || modalDetalle.tipoPlan}</p>
              </div>
              <div>
                <p className="text-xs text-gray-500 mb-0.5">Vigencia</p>
                <p className="font-medium text-gray-800">
                  {modalDetalle.tipoPlan === 'PERIODO' && `${modalDetalle.duracionCantidad} ${modalDetalle.duracionUnidad?.toLowerCase()}(s)`}
                  {modalDetalle.tipoPlan === 'POR_CLASES' && `${modalDetalle.numeroClasesIncluidas} clases${modalDetalle.duracionCantidad ? ` · ${modalDetalle.duracionCantidad} ${modalDetalle.duracionUnidad?.toLowerCase()}(s)` : ' · sin vencimiento'}`}
                  {modalDetalle.tipoPlan === 'PASE' && '1 clase individual'}
                  {modalDetalle.tipoPlan === 'PERSONALIZADO' && 'Personalizado'}
                </p>
              </div>
            </div>
            <div>
              <p className="text-xs text-gray-500 mb-0.5">Disciplinas incluidas</p>
              <p className="font-medium text-gray-800">
                {modalDetalle.accesoCompleto
                  ? 'Acceso a todas las disciplinas'
                  : modalDetalle.disciplinaNombres?.length
                    ? `${modalDetalle.disciplinaNombres.join(', ')}${modalDetalle.disciplinaNombres.length > 1 ? ` (elige hasta ${modalDetalle.maxDisciplinasSeleccionables})` : ''}`
                    : 'Sin disciplinas asignadas'}
              </p>
            </div>
            {modalDetalle.permiteAbonos && (
              <div>
                <p className="text-xs text-gray-500 mb-0.5">Abonos</p>
                <p className="font-medium text-emerald-600">
                  Permite pagos parciales{modalDetalle.montoMinimoAbono ? ` (minimo $${Number(modalDetalle.montoMinimoAbono).toFixed(2)})` : ''}
                </p>
              </div>
            )}
            {textoCupo(modalDetalle) && (
              <div>
                <p className="text-xs text-gray-500 mb-0.5">Cupo</p>
                <p className={'font-medium ' + (planLleno(modalDetalle) ? 'text-red-600' : 'text-gray-800')}>{textoCupo(modalDetalle)}</p>
              </div>
            )}
            <button type="button" className="btn-secondary w-full mt-2" onClick={() => setModalDetalle(null)}>Cerrar</button>
          </div>
        </Modal>
      )}
    </div>
  );
}
