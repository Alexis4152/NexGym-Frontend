import IconButton from '../components/IconButton.jsx';
import { PencilIcon, ArchiveIcon } from '../components/icons.jsx';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import * as alumnosApi from '../api/alumnos';
import * as creditosApi from '../api/creditos';
import { getCentroActual } from '../api/centros';
import * as disciplinasApi from '../api/disciplinas';
import { useNotify } from '../context/NotifyContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import Modal from '../components/Modal.jsx';
import Pagination from '../components/Pagination.jsx';
import PhoneInput from '../components/PhoneInput.jsx';
import CamposTelefonoAlumno, { erroresTelefonoAlumno, esMenor } from '../components/CamposTelefonoAlumno.jsx';
import BotonEscanearQr from '../components/BotonEscanearQr.jsx';
import { generarQrDataUrl } from '../utils/qr.js';
import { confirmarAccion, confirmarGuardado } from '../utils/confirmaciones.js';
import { tx } from '../i18n';

// Un QR leido por un lector "escribe" el token completo + Enter; una busqueda a mano
// nunca llega a esta longitud (ver misma nota en Asistencia.jsx).
const LARGO_MINIMO_QR = 20;

const emptyForm = {
  nombre: '', fechaNacimiento: '', telefono: '', email: '',
  contactoEmergenciaNombre: '', contactoEmergenciaTelefono: '', observaciones: '',
  estado: 'ACTIVO', disciplinaIds: [], fotoUrl: null,
  menorDeEdad: false, tutorNombre: '', tutorFechaNacimiento: '', telefonoCompartido: false,
};

const fechaCorta = (f) => (f ? f.split('-').reverse().join('/') : null);

/** Datos que faltan para poder dar crédito (se validan contra su identificación oficial). */
function faltantesParaCredito(a) {
  const f = [];
  if (!a.email) f.push(tx('correo'));
  if (!a.telefono) f.push(tx('teléfono'));
  if (!a.fotoUrl) f.push(tx('foto'));
  if (!a.fechaNacimiento) f.push(tx('fecha de nacimiento'));
  if (a.menorDeEdad) {
    if (!a.tutorNombre) f.push(tx('nombre del padre o tutor'));
    if (!a.tutorFechaNacimiento) f.push(tx('fecha de nacimiento del padre o tutor'));
  }
  return f;
}

const ESTADO_LABEL = { ACTIVO: tx('Activo'), INACTIVO: tx('Inactivo'), SUSPENDIDO: tx('Suspendido') };
const ESTADO_COLOR = { ACTIVO: 'bg-emerald-100 text-emerald-700', INACTIVO: 'bg-gray-100 text-gray-600', SUSPENDIDO: 'bg-amber-100 text-amber-700' };

export default function Alumnos() {
  const [pageData, setPageData] = useState({ content: [], totalPages: 0 });
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(20);
  const [q, setQ] = useState('');
  const [estadoFiltro, setEstadoFiltro] = useState('');
  const [disciplinaFiltro, setDisciplinaFiltro] = useState('');
  const [creditoFiltro, setCreditoFiltro] = useState('');
  const [disciplinas, setDisciplinas] = useState([]);
  const [modal, setModal] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [errors, setErrors] = useState({});
  const [subiendoFoto, setSubiendoFoto] = useState(false);
  const [modalQrNuevo, setModalQrNuevo] = useState(null); // { nombre, qrImagen }
  const [modalCredito, setModalCredito] = useState(null); // { alumno, validada } - validar identidad para dar credito
  const { notify, confirmDialog } = useNotify();
  const navigate = useNavigate();
  const { user, hasPermiso } = useAuth();
  // Un instructor solo consulta a los alumnos de sus clases: nunca agrega, edita ni da de baja.
  const esInstructor = !!user?.esInstructor;
  const puedeCrear = !esInstructor && hasPermiso('ALUMNOS_CREAR');
  const puedeEditar = !esInstructor && hasPermiso('ALUMNOS_EDITAR');
  const puedeDarBaja = !esInstructor && hasPermiso('ALUMNOS_BAJA');

  // Credito: el dueño (o a quien le dio el permiso) decide aqui quien puede comprar a credito.
  const [creditosActivo, setCreditosActivo] = useState(false);
  useEffect(() => {
    getCentroActual().then(({ data }) => setCreditosActivo(!!data.data?.creditosActivo)).catch(() => {});
  }, []);
  const decideCredito = creditosActivo && !esInstructor && hasPermiso('CREDITOS_AUTORIZAR');

  async function handleCredito(a) {
    // Quitar credito: confirmacion simple (lo que ya debe no cambia).
    if (a.creditoAutorizado) {
      if (!(await confirmarAccion(confirmDialog, tx('¿Quitarle el crédito a {0}? Lo que ya debe no cambia.', a.nombre),
        { title: tx('Quitar crédito'), confirmLabel: tx('Sí, quitar'), danger: true }))) return;
      try {
        await creditosApi.autorizarCredito(a.id, false);
        notify(tx('Crédito retirado'), 'success');
        load();
      } catch (err) {
        notify(err.response?.data?.message || tx('No se pudo cambiar el crédito'), 'error');
      }
      return;
    }
    // Dar credito: faltan datos -> abrir edicion (obligatorios); completos -> validar identidad.
    const faltan = faltantesParaCredito(a);
    if (faltan.length) {
      notify(tx('Para dar crédito primero completa: {0}', faltan.join(', ')), 'info');
      openEdit(a, true);
      return;
    }
    setModalCredito({ alumno: a, validada: false });
  }

  async function confirmarDarCredito() {
    try {
      await creditosApi.autorizarCredito(modalCredito.alumno.id, true);
      notify(tx('Crédito autorizado'), 'success');
      setModalCredito(null);
      load();
    } catch (err) {
      notify(err.response?.data?.message || tx('No se pudo cambiar el crédito'), 'error');
    }
  }

  function handleImprimirQrNuevo() {
    const ventana = window.open('', '_blank', 'width=400,height=500');
    ventana.document.write(`
      <html><head><title>QR - ${modalQrNuevo.nombre}</title></head>
      <body style="text-align:center;font-family:sans-serif;padding:20px;">
        <h3>${modalQrNuevo.nombre}</h3>
        <img src="${modalQrNuevo.qrImagen}" style="width:240px;height:240px;" />
        <script>window.onload = () => window.print();</script>
      </body></html>
    `);
    ventana.document.close();
  }

  async function handleBuscarKeyDown(e) {
    if (e.key !== 'Enter' || q.trim().length < LARGO_MINIMO_QR) return;
    try {
      const { data } = await alumnosApi.buscarAlumnoPorQr(q.trim());
      navigate(`/alumnos/${data.data.id}`);
    } catch {
      notify(tx('Ningún alumno tiene ese código QR'), 'error');
    }
  }

  // Escaneo con la camara desde el buscador de la lista: abre el expediente del alumno.
  async function escanearQrLista(texto) {
    const qr = (texto || '').trim();
    if (!qr) return { ok: false, mensaje: tx('Código vacío') };
    try {
      const { data } = await alumnosApi.buscarAlumnoPorQr(qr);
      navigate(`/alumnos/${data.data.id}`);
      return { ok: true, mensaje: tx('Alumno: {0}', data.data.nombre) };
    } catch {
      return { ok: false, mensaje: tx('Ningún alumno tiene ese código QR') };
    }
  }

  useEffect(() => {
    disciplinasApi.listDisciplinasActivas().then(({ data }) => setDisciplinas(data.data));
  }, []);

  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, estadoFiltro, disciplinaFiltro, creditoFiltro, page, size]);

  function load() {
    alumnosApi.listAlumnos(q, page, size, { estado: estadoFiltro, disciplinaId: disciplinaFiltro, credito: creditoFiltro })
      .then(({ data }) => setPageData(data.data));
  }

  function openCreate() {
    setForm(emptyForm);
    setErrors({});
    setModal({ editing: null });
  }

  // creditoFlujo = true: la edicion se abrio para completar los datos obligatorios de credito;
  // al guardar, si quedan completos, se pasa a validar su identidad.
  function openEdit(a, creditoFlujo = false) {
    setForm({
      nombre: a.nombre, fechaNacimiento: a.fechaNacimiento || '', telefono: a.telefono || '', email: a.email || '',
      contactoEmergenciaNombre: a.contactoEmergenciaNombre || '', contactoEmergenciaTelefono: a.contactoEmergenciaTelefono || '',
      observaciones: a.observaciones || '', estado: a.estado, disciplinaIds: a.disciplinaIds || [], fotoUrl: a.fotoUrl || null,
      menorDeEdad: !!a.menorDeEdad, tutorNombre: a.tutorNombre || '', tutorFechaNacimiento: a.tutorFechaNacimiento || '',
      telefonoCompartido: !!a.telefonoCompartido,
    });
    setErrors({});
    setModal({ editing: a.id, creditoFlujo });
  }

  async function handleSubirFoto(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!(await confirmarAccion(confirmDialog, tx('¿Cambiar la foto de "{0}" por "{1}"?', form.nombre, file.name)))) {
      e.target.value = '';
      return;
    }
    setSubiendoFoto(true);
    try {
      const { data } = await alumnosApi.subirFotoAlumno(modal.editing, file);
      setForm((f) => ({ ...f, fotoUrl: data.data.fotoUrl }));
      load();
    } catch (err) {
      notify(err.response?.data?.message || tx('No se pudo subir la foto'), 'error');
    } finally {
      setSubiendoFoto(false);
      e.target.value = '';
    }
  }

  function toggleDisciplina(id) {
    setForm((f) => ({
      ...f,
      disciplinaIds: f.disciplinaIds.includes(id) ? f.disciplinaIds.filter((x) => x !== id) : [...f.disciplinaIds, id],
    }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!form.nombre.trim()) {
      setErrors({ nombre: tx('El nombre es obligatorio') });
      return;
    }
    const faltan = erroresTelefonoAlumno(form);
    // En el flujo de credito, los datos con que se valida la identificacion oficial son obligatorios.
    if (modal.creditoFlujo) {
      if (!form.email?.trim()) faltan.email = tx('El correo es obligatorio para dar crédito');
      if (!form.fechaNacimiento) faltan.fechaNacimiento = tx('La fecha de nacimiento es obligatoria para dar crédito');
      if (!form.fotoUrl) faltan.fotoUrl = tx('Sube una foto para validarla con su identificación');
      if (form.menorDeEdad && !form.tutorFechaNacimiento) faltan.tutorFechaNacimiento = tx('La fecha de nacimiento del padre o tutor es obligatoria para dar crédito');
    }
    if (Object.keys(faltan).length) {
      setErrors(faltan);
      return;
    }
    const payload = { ...form, fechaNacimiento: form.fechaNacimiento || null, tutorFechaNacimiento: form.tutorFechaNacimiento || null };
    if (!(await confirmarGuardado(confirmDialog, { editando: !!modal.editing, que: 'al alumno', nombre: form.nombre }))) return;
    try {
      if (modal.editing) {
        const { data } = await alumnosApi.updateAlumno(modal.editing, payload);
        notify(tx('Alumno actualizado'), 'success');
        const creditoFlujo = modal.creditoFlujo;
        setModal(null);
        load();
        // Venia de activar credito: si ya tiene todos los datos, pasa a validar su identidad.
        if (creditoFlujo) {
          const restan = faltantesParaCredito(data.data);
          if (restan.length) notify(tx('Aún falta para dar crédito: {0}', restan.join(', ')), 'info');
          else setModalCredito({ alumno: data.data, validada: false });
        }
      } else {
        const { data } = await alumnosApi.createAlumno(payload);
        const nuevo = data.data;
        notify(
          nuevo.email ? tx('Alumno registrado, su QR también se envió por correo') : tx('Alumno registrado'),
          'success'
        );
        setModal(null);
        load();
        const qrImagen = await generarQrDataUrl(nuevo.codigoQr);
        setModalQrNuevo({ nombre: nuevo.nombre, qrImagen });
      }
    } catch (err) {
      setErrors(err.response?.data?.data || {});
      notify(Object.values(err.response?.data?.data || {})[0] || err.response?.data?.message || tx('No se pudo guardar al alumno'), 'error');
    }
  }

  async function handleDeactivate(a) {
    const ok = await confirmDialog(tx('¿Dar de baja a {0}?', a.nombre), { danger: true });
    if (!ok) return;
    await alumnosApi.deactivateAlumno(a.id);
    notify(tx('Alumno dado de baja'), 'success');
    load();
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-xl font-bold text-gray-800">{esInstructor ? tx('Alumnos de mis clases') : tx('Alumnos')}</h1>
        {puedeCrear && (
          <button className="btn-primary" onClick={openCreate}>
            + {tx('Nuevo alumno')}
          </button>
        )}
      </div>
      {esInstructor && (
        <p className="text-sm text-gray-500 -mt-4 mb-4">
          {tx('Solo ves a los alumnos registrados a tus clases. Para cualquier cambio, pide ayuda en recepción.')}
        </p>
      )}

      <div className="flex flex-wrap gap-3 mb-4 items-end">
        <div className="flex gap-2 flex-1 min-w-[240px]">
          <input className="input flex-1" placeholder={tx('Buscar por nombre o escanea su QR...')} value={q}
            onChange={(e) => { setPage(0); setQ(e.target.value); }} onKeyDown={handleBuscarKeyDown} />
          <BotonEscanearQr onCodigo={escanearQrLista} />
        </div>
        {!esInstructor && (
          <>
            <div>
              <label className="block text-xs text-gray-500 mb-1">{tx('Estado')}</label>
              <select className="input w-40" value={estadoFiltro} onChange={(e) => { setPage(0); setEstadoFiltro(e.target.value); }}>
                <option value="">{tx('Todos')}</option>
                <option value="ACTIVO">{ESTADO_LABEL.ACTIVO}</option>
                <option value="INACTIVO">{ESTADO_LABEL.INACTIVO}</option>
                <option value="SUSPENDIDO">{ESTADO_LABEL.SUSPENDIDO}</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-gray-500 mb-1">{tx('Disciplinas')}</label>
              <select className="input w-44" value={disciplinaFiltro} onChange={(e) => { setPage(0); setDisciplinaFiltro(e.target.value); }}>
                <option value="">{tx('Todas')}</option>
                {disciplinas.map((d) => <option key={d.id} value={d.id}>{d.nombre}</option>)}
              </select>
            </div>
            {creditosActivo && (
              <div>
                <label className="block text-xs text-gray-500 mb-1">{tx('Crédito')}</label>
                <select className="input w-36" value={creditoFiltro} onChange={(e) => { setPage(0); setCreditoFiltro(e.target.value); }}>
                  <option value="">{tx('Todos')}</option>
                  <option value="true">{tx('Sí')}</option>
                  <option value="false">{tx('No')}</option>
                </select>
              </div>
            )}
            {(estadoFiltro || disciplinaFiltro || creditoFiltro) && (
              <button type="button" className="btn-secondary text-sm"
                onClick={() => { setPage(0); setEstadoFiltro(''); setDisciplinaFiltro(''); setCreditoFiltro(''); }}>
                {tx('Limpiar filtros')}
              </button>
            )}
          </>
        )}
      </div>

      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-gray-500 border-b border-gray-100">
              <th className="py-2">{tx('Nombre')}</th>
              <th>{tx('Disciplinas')}</th>
              <th>{tx('Estado')}</th>
              <th>{tx('Ingreso')}</th>
              {decideCredito && <th>{tx('Crédito')}</th>}
              <th></th>
            </tr>
          </thead>
          <tbody>
            {pageData.content.map((a) => (
              <tr key={a.id} className="border-b border-gray-50">
                <td className="py-2 font-medium text-gray-800">
                  <Link to={`/alumnos/${a.id}`} className="hover:underline">
                    {a.nombre}
                  </Link>
                </td>
                <td className="text-gray-600">{a.disciplinaNombres?.join(', ') || '-'}</td>
                <td>
                  <span className={'px-2 py-0.5 rounded-full text-xs ' + ESTADO_COLOR[a.estado]}>{ESTADO_LABEL[a.estado]}</span>
                </td>
                <td className="text-gray-500">{a.fechaIngreso}</td>
                {decideCredito && (
                  <td>
                    <button type="button" role="switch" aria-checked={a.creditoAutorizado} aria-label={tx('Crédito de {0}', a.nombre)}
                      onClick={() => handleCredito(a)} className="inline-flex items-center gap-2">
                      <span className={'w-9 h-5 rounded-full p-0.5 transition-colors ' + (a.creditoAutorizado ? 'bg-emerald-500' : 'bg-gray-300')}>
                        <span className={'block w-4 h-4 rounded-full bg-white transition-transform ' + (a.creditoAutorizado ? 'translate-x-4' : '')} />
                      </span>
                      <span className={'text-xs ' + (a.creditoAutorizado ? 'text-emerald-700 font-semibold' : 'text-gray-500')}>{a.creditoAutorizado ? tx('Sí') : tx('No')}</span>
                    </button>
                  </td>
                )}
                <td className="text-right">
                  <div className="inline-flex gap-1.5 justify-end">
                    {puedeEditar && <IconButton icon={PencilIcon} label={tx('Editar')} variant="primary" onClick={() => openEdit(a)} />}
                    {puedeDarBaja && a.estado === 'ACTIVO' && (
                      <IconButton icon={ArchiveIcon} label={tx('Dar de baja')} variant="danger" onClick={() => handleDeactivate(a)} />
                    )}
                  </div>
                </td>
              </tr>
            ))}
            {pageData.content.length === 0 && (
              <tr>
                <td colSpan={decideCredito ? 6 : 5} className="py-6 text-center text-gray-400">
                  {tx('Sin resultados')}
                </td>
              </tr>
            )}
          </tbody>
        </table>
        <Pagination
          page={page} totalPages={pageData.totalPages} onChange={setPage}
          size={size} onSizeChange={(n) => { setPage(0); setSize(n); }} totalElements={pageData.totalElements}
        />
      </div>

      {modal && (
        <Modal title={modal.editing ? tx('Editar alumno') : tx('Nuevo alumno')} onClose={() => setModal(null)} wide>
          <form onSubmit={handleSubmit} className="space-y-3">
            {modal.creditoFlujo && (
              <div className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
                💳 {tx('Para dar crédito necesitas correo, teléfono, foto y fecha de nacimiento (y los del padre o tutor si es menor). Complétalos y guarda para continuar.')}
              </div>
            )}
            {modal.editing && (
              <div className="flex items-center gap-3">
                {form.fotoUrl ? (
                  <img src={form.fotoUrl} alt="" className="w-14 h-14 rounded-full object-cover border border-gray-200" />
                ) : (
                  <div className="w-14 h-14 rounded-full bg-gray-100 flex items-center justify-center text-gray-400 text-xl">🧑</div>
                )}
                <div>
                  <label className="btn-secondary text-xs cursor-pointer">
                    {subiendoFoto ? tx('Subiendo...') : tx('Cambiar foto')}
                    <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={handleSubirFoto} disabled={subiendoFoto} />
                  </label>
                  {errors.fotoUrl && <p className="text-xs text-red-600 mt-1">{errors.fotoUrl}</p>}
                </div>
              </div>
            )}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">{tx('Nombre completo')}</label>
                <input maxLength={150} className="input" value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} />
                {errors.nombre && <p className="text-xs text-red-600 mt-1">{errors.nombre}</p>}
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">{tx('Fecha de nacimiento')}</label>
                <input type="date" className="input" value={form.fechaNacimiento} onChange={(e) => setForm({ ...form, fechaNacimiento: e.target.value, ...(e.target.value ? { menorDeEdad: esMenor(e.target.value), ...(esMenor(e.target.value) ? {} : { tutorNombre: '', tutorFechaNacimiento: '', telefonoCompartido: false }) } : {}) })} />
                {errors.fechaNacimiento && <p className="text-xs text-red-600 mt-1">{errors.fechaNacimiento}</p>}
              </div>
            </div>
            <CamposTelefonoAlumno valor={form} errors={errors} onChange={(c) => setForm((f) => ({ ...f, ...c }))} />
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2">
                <label className="block text-sm font-medium text-gray-700 mb-1">{tx('Correo')}</label>
                <input maxLength={150} className="input" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
                {errors.email && <p className="text-xs text-red-600 mt-1">{errors.email}</p>}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">{tx('Contacto de emergencia')}</label>
                <input maxLength={150} className="input" value={form.contactoEmergenciaNombre} onChange={(e) => setForm({ ...form, contactoEmergenciaNombre: e.target.value })} />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">{tx('Teléfono de emergencia')}</label>
                <PhoneInput value={form.contactoEmergenciaTelefono} onChange={(v) => setForm({ ...form, contactoEmergenciaTelefono: v })} />
              </div>
            </div>
            {modal.editing && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">{tx('Estado')}</label>
                <select className="input" value={form.estado} onChange={(e) => setForm({ ...form, estado: e.target.value })}>
                  <option value="ACTIVO">{tx('Activo')}</option>
                  <option value="INACTIVO">{tx('Inactivo')}</option>
                  <option value="SUSPENDIDO">{tx('Suspendido')}</option>
                </select>
              </div>
            )}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">{tx('Disciplinas')}</label>
              <div className="flex flex-wrap gap-2">
                {disciplinas.map((d) => (
                  <button
                    type="button"
                    key={d.id}
                    onClick={() => toggleDisciplina(d.id)}
                    className={
                      'px-3 py-1 rounded-full text-xs border ' +
                      (form.disciplinaIds.includes(d.id) ? 'bg-brand-600 text-white border-brand-600' : 'bg-white text-gray-600 border-gray-300')
                    }
                  >
                    {d.icono} {d.nombre}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">{tx('Observaciones')}</label>
              <textarea maxLength={1000} className="input" rows={2} value={form.observaciones} onChange={(e) => setForm({ ...form, observaciones: e.target.value })} />
            </div>
            <button className="btn-primary w-full mt-2">{modal.editing ? tx('Guardar cambios') : tx('Registrar alumno')}</button>
          </form>
        </Modal>
      )}

      {modalQrNuevo && (
        <Modal title={tx('Alumno registrado')} onClose={() => setModalQrNuevo(null)}>
          <div className="text-center space-y-3">
            <p className="text-sm text-gray-600">
              {tx('El QR de')} <strong>{modalQrNuevo.nombre}</strong> {tx('ya está listo para usarse en Asistencia, punto de venta y demás búsquedas.')}
            </p>
            <img src={modalQrNuevo.qrImagen} alt={tx('QR del alumno')} className="w-48 h-48 mx-auto border border-gray-200 rounded-lg" />
            <div className="flex gap-2">
              <button type="button" className="btn-secondary flex-1" onClick={handleImprimirQrNuevo}>🖨️ {tx('Imprimir ahora')}</button>
              <button type="button" className="btn-primary flex-1" onClick={() => setModalQrNuevo(null)}>{tx('Listo')}</button>
            </div>
          </div>
        </Modal>
      )}

      {modalCredito && (
        <Modal title={tx('Validar identidad para dar crédito')} onClose={() => setModalCredito(null)}>
          {(() => {
            const a = modalCredito.alumno;
            return (
              <div className="space-y-3">
                <p className="text-sm font-bold text-amber-900">🪪 {a.menorDeEdad ? tx('Pide la identificación oficial del padre o tutor') : tx('Pide su identificación oficial')}</p>
                <p className="text-xs text-amber-900">{a.menorDeEdad
                  ? tx('Compara el nombre y la fecha de nacimiento del padre o tutor en su INE (o pasaporte/licencia) con los de abajo.')
                  : tx('Compara el nombre, la foto y la fecha de nacimiento de su INE (o pasaporte/licencia) con los de abajo.')}</p>
                <div className="flex gap-3 bg-amber-50 border border-amber-200 rounded-lg p-3">
                  {a.fotoUrl
                    ? <img src={a.fotoUrl} alt="" className="w-20 h-20 rounded-lg object-cover shrink-0" />
                    : <div className="w-20 h-20 rounded-lg bg-brand-100 text-brand-700 flex items-center justify-center font-bold text-2xl shrink-0">{a.nombre.slice(0, 1)}</div>}
                  <div className="min-w-0 text-sm">
                    <p className="font-semibold text-gray-900">{a.nombre}</p>
                    {a.fechaNacimiento && <p className="text-gray-600">{tx('Nació el {0}', fechaCorta(a.fechaNacimiento))}</p>}
                    {a.telefono && <p className="text-gray-600">{tx('Tel.')} {a.telefono}</p>}
                    {a.menorDeEdad && (
                      <div className="mt-1 pt-1 border-t border-amber-200">
                        <p className="text-gray-900">{tx('Padre o tutor')}: <strong>{a.tutorNombre}</strong></p>
                        {a.tutorFechaNacimiento && <p className="text-gray-600">{tx('Nació el {0}', fechaCorta(a.tutorFechaNacimiento))}</p>}
                      </div>
                    )}
                  </div>
                </div>
                <label className="flex items-start gap-2 text-sm text-gray-800 cursor-pointer">
                  <input type="checkbox" className="mt-0.5 w-5 h-5 shrink-0" checked={modalCredito.validada}
                    onChange={(e) => setModalCredito((m) => ({ ...m, validada: e.target.checked }))} />
                  <span>{a.menorDeEdad
                    ? tx('Revisé su identificación oficial y los datos coinciden con el padre o tutor')
                    : tx('Revisé su identificación oficial y los datos coinciden')}</span>
                </label>
                <button type="button" className="btn-primary w-full" disabled={!modalCredito.validada} onClick={confirmarDarCredito}>
                  {tx('Sí, dar crédito')}
                </button>
                <button type="button" className="btn-secondary w-full text-sm" onClick={() => setModalCredito(null)}>{tx('Cancelar')}</button>
              </div>
            );
          })()}
        </Modal>
      )}
    </div>
  );
}
