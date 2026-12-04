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
  menorDeEdad: false, tutorNombre: '', telefonoCompartido: false,
};

const ESTADO_LABEL = { ACTIVO: tx('Activo'), INACTIVO: tx('Inactivo'), SUSPENDIDO: tx('Suspendido') };
const ESTADO_COLOR = { ACTIVO: 'bg-emerald-100 text-emerald-700', INACTIVO: 'bg-gray-100 text-gray-600', SUSPENDIDO: 'bg-amber-100 text-amber-700' };

export default function Alumnos() {
  const [pageData, setPageData] = useState({ content: [], totalPages: 0 });
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(20);
  const [q, setQ] = useState('');
  const [disciplinas, setDisciplinas] = useState([]);
  const [modal, setModal] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [errors, setErrors] = useState({});
  const [subiendoFoto, setSubiendoFoto] = useState(false);
  const [modalQrNuevo, setModalQrNuevo] = useState(null); // { nombre, qrImagen }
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
    const dar = !a.creditoAutorizado;
    if (!(await confirmarAccion(confirmDialog,
      dar ? tx('¿Permitir que {0} compre a crédito?', a.nombre) : tx('¿Quitarle el crédito a {0}? Lo que ya debe no cambia.', a.nombre),
      { title: dar ? tx('Dar crédito') : tx('Quitar crédito'), confirmLabel: dar ? tx('Sí, dar crédito') : tx('Sí, quitar'), danger: !dar }))) return;
    try {
      await creditosApi.autorizarCredito(a.id, dar);
      notify(dar ? tx('Crédito autorizado') : tx('Crédito retirado'), 'success');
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

  useEffect(() => {
    disciplinasApi.listDisciplinasActivas().then(({ data }) => setDisciplinas(data.data));
  }, []);

  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, page, size]);

  function load() {
    alumnosApi.listAlumnos(q, page, size).then(({ data }) => setPageData(data.data));
  }

  function openCreate() {
    setForm(emptyForm);
    setErrors({});
    setModal({ editing: null });
  }

  function openEdit(a) {
    setForm({
      nombre: a.nombre, fechaNacimiento: a.fechaNacimiento || '', telefono: a.telefono || '', email: a.email || '',
      contactoEmergenciaNombre: a.contactoEmergenciaNombre || '', contactoEmergenciaTelefono: a.contactoEmergenciaTelefono || '',
      observaciones: a.observaciones || '', estado: a.estado, disciplinaIds: a.disciplinaIds || [], fotoUrl: a.fotoUrl || null,
      menorDeEdad: !!a.menorDeEdad, tutorNombre: a.tutorNombre || '', telefonoCompartido: !!a.telefonoCompartido,
    });
    setErrors({});
    setModal({ editing: a.id });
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
    if (Object.keys(faltan).length) {
      setErrors(faltan);
      return;
    }
    const payload = { ...form, fechaNacimiento: form.fechaNacimiento || null };
    if (!(await confirmarGuardado(confirmDialog, { editando: !!modal.editing, que: 'al alumno', nombre: form.nombre }))) return;
    try {
      if (modal.editing) {
        await alumnosApi.updateAlumno(modal.editing, payload);
        notify(tx('Alumno actualizado'), 'success');
        setModal(null);
        load();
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

      <input className="input max-w-xs mb-4" placeholder={tx('Buscar por nombre o escanea su QR...')} value={q}
        onChange={(e) => { setPage(0); setQ(e.target.value); }} onKeyDown={handleBuscarKeyDown} />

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
            {modal.editing && (
              <div className="flex items-center gap-3">
                {form.fotoUrl ? (
                  <img src={form.fotoUrl} alt="" className="w-14 h-14 rounded-full object-cover border border-gray-200" />
                ) : (
                  <div className="w-14 h-14 rounded-full bg-gray-100 flex items-center justify-center text-gray-400 text-xl">🧑</div>
                )}
                <label className="btn-secondary text-xs cursor-pointer">
                  {subiendoFoto ? tx('Subiendo...') : tx('Cambiar foto')}
                  <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={handleSubirFoto} disabled={subiendoFoto} />
                </label>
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
                <input type="date" className="input" value={form.fechaNacimiento} onChange={(e) => setForm({ ...form, fechaNacimiento: e.target.value, ...(e.target.value ? { menorDeEdad: esMenor(e.target.value), ...(esMenor(e.target.value) ? {} : { tutorNombre: '', telefonoCompartido: false }) } : {}) })} />
              </div>
            </div>
            <CamposTelefonoAlumno valor={form} errors={errors} onChange={(c) => setForm((f) => ({ ...f, ...c }))} />
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2">
                <label className="block text-sm font-medium text-gray-700 mb-1">{tx('Correo')}</label>
                <input maxLength={150} className="input" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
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
    </div>
  );
}
