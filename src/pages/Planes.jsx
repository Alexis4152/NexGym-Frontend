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
import SelectorHora from '../components/SelectorHora.jsx';
import { textoTope, tieneTope } from '../utils/descuentos.js';
import { prepararImagen, errorSubirImagen, TIPOS_IMAGEN, MAX_IMAGE_MB } from '../utils/imagenes.js';

const hhmm = (t) => (t ? String(t).slice(0, 5) : '');
const ETIQUETA_ACCESO = { ACCESO_LIBRE: 'Acceso libre', POR_CLASES: 'Por clases', AMBAS: 'Acceso libre y clases' };
const TIPOS_ACCESO = [
  { value: 'ACCESO_LIBRE', titulo: 'Acceso libre', texto: 'Entra cuando quiera dentro del horario; no lleva clases (gym, cardio, pesas).' },
  { value: 'POR_CLASES', titulo: 'Por clases', texto: 'Solo en sus clases, con horario e instructor (box, spinning…).' },
  { value: 'AMBAS', titulo: 'Acceso libre y clases', texto: 'Las dos: entra libre dentro del horario y además puede tomar clases.' },
];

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
  limiteAlumnos: '', disciplinaIds: [], descuentoMaximoMonto: '', descuentoMaximoPorcentaje: '',
  tipoAcceso: 'AMBAS', accesoLibre24h: true, accesoLibreApertura: '06:00', accesoLibreCierre: '22:00',
  precioCongelable: false, congelacionMeses: '12', disponibleDesde: '', disponibleHasta: '',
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

  const faltaDisciplina = !planForm.accesoCompleto && planForm.disciplinaIds.length === 0;
  // El tipo de acceso del plan decide si hay horario de acceso libre que capturar.
  const daAccesoLibre = planForm.tipoAcceso !== 'POR_CLASES';

  function cambiarTipoPlan(tipoPlan) {
    setPlanForm((f) => ({ ...f, tipoPlan }));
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
      tipoAcceso: p.tipoAcceso || 'AMBAS', accesoLibre24h: p.accesoLibre24h ?? true,
      accesoLibreApertura: hhmm(p.accesoLibreApertura) || '06:00', accesoLibreCierre: hhmm(p.accesoLibreCierre) || '22:00',
      descuentoMaximoMonto: p.descuentoMaximoMonto ?? '', descuentoMaximoPorcentaje: p.descuentoMaximoPorcentaje ?? '',
      precioCongelable: !!p.precioCongelable, congelacionMeses: p.congelacionMeses ?? '12',
      disponibleDesde: p.disponibleDesde ?? '', disponibleHasta: p.disponibleHasta ?? '',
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
      tipoAcceso: planForm.tipoAcceso,
      accesoLibre24h: !daAccesoLibre || planForm.accesoLibre24h,
      accesoLibreApertura: daAccesoLibre && !planForm.accesoLibre24h ? planForm.accesoLibreApertura : null,
      accesoLibreCierre: daAccesoLibre && !planForm.accesoLibre24h ? planForm.accesoLibreCierre : null,
      descuentoMaximoMonto: planForm.descuentoMaximoMonto === '' ? null : Number(planForm.descuentoMaximoMonto),
      descuentoMaximoPorcentaje: planForm.descuentoMaximoPorcentaje === '' ? null : Number(planForm.descuentoMaximoPorcentaje),
      precioCongelable: planForm.precioCongelable,
      congelacionMeses: planForm.precioCongelable && planForm.congelacionMeses ? Number(planForm.congelacionMeses) : null,
      disponibleDesde: planForm.disponibleDesde || null,
      disponibleHasta: planForm.disponibleHasta || null,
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
            <span className={'inline-block mt-1 px-2 py-0.5 rounded-full text-[11px] font-semibold ' + (p.tipoAcceso === 'POR_CLASES'
              ? 'bg-purple-100 text-purple-700' : p.tipoAcceso === 'ACCESO_LIBRE' ? 'bg-emerald-100 text-emerald-700' : 'bg-blue-100 text-blue-700')}>
              {ETIQUETA_ACCESO[p.tipoAcceso] || 'Acceso libre y clases'}
              {p.tipoAcceso !== 'POR_CLASES' && p.horarioAccesoLibre && p.horarioAccesoLibre !== '24 horas' ? ` · ${p.horarioAccesoLibre}` : ''}
            </span>
            {p.precioCongelable && (
              <span className="inline-block mt-1 ml-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-blue-100 text-blue-700">
                🔒 Precio congelado {p.congelacionMeses || 12} meses
              </span>
            )}
            {(p.disponibleDesde || p.disponibleHasta) && (
              <p className="text-xs text-blue-500 mt-1">
                Promo{p.disponibleDesde ? ` desde ${p.disponibleDesde}` : ''}{p.disponibleHasta ? ` hasta ${p.disponibleHasta}` : ''}
              </p>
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
                      const sel = planForm.disciplinaIds.includes(d.id);
                      return (
                        <button type="button" key={d.id}
                          onClick={() => toggleDisciplinaPlan(d.id)}
                          className={'px-3 py-1 rounded-full text-xs border ' + (sel
                            ? 'bg-brand-600 text-white border-brand-600' : 'bg-white text-gray-600 border-gray-300')}>
                          {d.icono} {d.nombre}
                        </button>
                      );
                    })}
                    {disciplinas.length === 0 && <p className="text-xs text-gray-400">No hay disciplinas activas. Crea una primero.</p>}
                  </div>
                  {faltaDisciplina && <p className="text-xs text-red-500 mt-1">Selecciona al menos una disciplina.</p>}
                </div>
                {planForm.disciplinaIds.length > 0 && (
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      ¿Cuántas disciplinas puede elegir el alumno? (de las {planForm.disciplinaIds.length} marcadas)
                    </label>
                    <input className="input" type="number" min="1" max={planForm.disciplinaIds.length}
                      value={planForm.maxDisciplinasSeleccionables}
                      onChange={(e) => setPlanForm({ ...planForm, maxDisciplinasSeleccionables: e.target.value })} />
                    <p className="text-xs text-gray-400 mt-1">
                      Para planes combo: marcas varias disciplinas y el alumno escoge esta cantidad al contratar
                      (ej. de 4 disciplinas, elige 2). Deja 1 si solo puede tomar una.
                    </p>
                  </div>
                )}
              </>
            )}

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">¿Cómo se usa este plan?</label>
              <div className="space-y-2">
                {TIPOS_ACCESO.map((m) => (
                  <label key={m.value} className={'flex gap-3 items-start p-2.5 rounded-lg cursor-pointer bg-white ' + (planForm.tipoAcceso === m.value ? 'border-2 border-brand-500' : 'border border-gray-200')}>
                    <input type="radio" name="tipoAcceso" className="mt-1" checked={planForm.tipoAcceso === m.value}
                      onChange={() => setPlanForm({ ...planForm, tipoAcceso: m.value })} />
                    <span>
                      <span className="block font-semibold text-sm text-gray-800">{m.titulo}</span>
                      <span className="block text-xs text-gray-500">{m.texto}</span>
                    </span>
                  </label>
                ))}
              </div>
            </div>

            {daAccesoLibre && (
              <div className="rounded-lg bg-gray-50 border border-gray-200 p-3 space-y-2">
                <p className="text-sm font-medium text-gray-700">Horario del acceso libre</p>
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => setPlanForm({ ...planForm, accesoLibre24h: true })}
                    className={'px-3 py-1.5 rounded-lg text-sm font-semibold border-2 ' + (planForm.accesoLibre24h ? 'bg-brand-600 text-white border-brand-600' : 'bg-white text-gray-700 border-gray-200')}>
                    Abierto 24 horas
                  </button>
                  <button type="button" onClick={() => setPlanForm({ ...planForm, accesoLibre24h: false })}
                    className={'px-3 py-1.5 rounded-lg text-sm font-semibold border-2 ' + (!planForm.accesoLibre24h ? 'bg-brand-600 text-white border-brand-600' : 'bg-white text-gray-700 border-gray-200')}>
                    Horario específico
                  </button>
                </div>
                {!planForm.accesoLibre24h && (
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="text-gray-600">De</span>
                    <SelectorHora value={planForm.accesoLibreApertura} onChange={(v) => setPlanForm({ ...planForm, accesoLibreApertura: v })} />
                    <span className="text-gray-600">a</span>
                    <SelectorHora value={planForm.accesoLibreCierre} onChange={(v) => setPlanForm({ ...planForm, accesoLibreCierre: v })} />
                  </div>
                )}
                <p className="text-xs text-gray-400">
                  Fuera de este horario no se registra la entrada de acceso libre. Si cierra después de medianoche (p. ej. 18:00 a 02:00) también funciona.
                </p>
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

            <div className="rounded-lg border border-gray-200 p-3 space-y-2">
              <label className="flex items-center gap-2 text-sm text-gray-700">
                <input type="checkbox" checked={planForm.precioCongelable}
                  onChange={(e) => setPlanForm({ ...planForm, precioCongelable: e.target.checked })} />
                <span className="font-medium">🔒 Congelar precio al contratar</span>
              </label>
              <p className="text-xs text-gray-500">
                El alumno conserva este precio al renovar aunque luego subas el plan. Ideal para promos tipo
                “congela tu mensualidad”.
              </p>
              {planForm.precioCongelable && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">¿Por cuántos meses se congela?</label>
                  <input min="1" max="60" className="input" type="number" value={planForm.congelacionMeses}
                    onChange={(e) => setPlanForm({ ...planForm, congelacionMeses: e.target.value })} />
                  <p className="text-xs text-gray-400 mt-1">Contados desde la fecha de alta de cada alumno (12 = un año).</p>
                </div>
              )}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Disponible desde (opcional)</label>
                  <input type="date" className="input" value={planForm.disponibleDesde}
                    onChange={(e) => setPlanForm({ ...planForm, disponibleDesde: e.target.value })} />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Disponible hasta (opcional)</label>
                  <input type="date" className="input" value={planForm.disponibleHasta}
                    onChange={(e) => setPlanForm({ ...planForm, disponibleHasta: e.target.value })} />
                </div>
              </div>
              <p className="text-xs text-gray-400">
                Fuera de estas fechas el plan no se puede contratar (las renovaciones de alumnos ya congelados sí se respetan).
              </p>
            </div>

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
