import { useEffect, useState } from 'react';
import * as centrosApi from '../api/centros';
import { useAuth } from '../context/AuthContext.jsx';
import { useNotify } from '../context/NotifyContext.jsx';
import { applyBrandColor } from '../utils/theme';
import { confirmarAccion, confirmarGuardado } from '../utils/confirmaciones.js';
import DomicilioForm, { domicilioDesde, validarDomicilio, erroresDomicilioDelServidor } from '../components/DomicilioForm.jsx';
import DiasInhabilesCentro from '../components/DiasInhabilesCentro.jsx';
import { prepararImagen, errorSubirImagen } from '../utils/imagenes.js';

// El backend manda `domicilio` null mientras no se capture; el formulario siempre trabaja con un objeto.
const conDomicilio = (c) => ({ ...c, domicilio: domicilioDesde(c.domicilio), direccionAnterior: !c.domicilio && c.direccion ? c.direccion : '' });

export default function CentroInfo() {
  const { user, actingCentroId, hasPermiso } = useAuth();
  const puedeConfigurarDescuentos = hasPermiso('DESCUENTOS_CONFIGURAR');
  const [form, setForm] = useState(null);
  const [subiendoLogo, setSubiendoLogo] = useState(false);
  const [domicilioErrors, setDomicilioErrors] = useState({});
  const { notify, confirmDialog } = useNotify();
  const centroId = user?.centroId || actingCentroId;

  useEffect(() => {
    if (centroId) centrosApi.getCentro(centroId).then(({ data }) => setForm(conDomicilio(data.data)));
  }, [centroId]);

  async function handleSubmit(e) {
    e.preventDefault();
    const errs = validarDomicilio(form.domicilio);
    setDomicilioErrors(errs);
    if (Object.keys(errs).length) {
      notify('El domicilio del centro es obligatorio: completa los campos marcados', 'error');
      document.getElementById('domicilio-centro')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    if (!(await confirmarGuardado(confirmDialog, { editando: true, que: 'la configuración del centro', nombre: form.nombre }))) return;
    try {
      const payload = {
        ...form,
        creditoLimiteAlumno: form.creditoLimiteAlumno === '' || form.creditoLimiteAlumno == null ? null : Number(form.creditoLimiteAlumno),
      };
      const { data } = await centrosApi.updateCentro(centroId, payload);
      setForm(conDomicilio(data.data));
      applyBrandColor(data.data.colorPrimario);
      // El menu (modulo Creditos) y el POS dependen de esta configuracion.
      window.dispatchEvent(new Event('centro-actualizado'));
      notify('Configuracion actualizada', 'success');
    } catch (err) {
      const errsServidor = erroresDomicilioDelServidor(err.response?.data?.data);
      setDomicilioErrors(errsServidor);
      notify(Object.values(errsServidor)[0] || err.response?.data?.message || 'No se pudo guardar', 'error');
    }
  }

  async function handleSubirLogo(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!(await confirmarAccion(confirmDialog, `¿Cambiar el logo del centro por "${file.name}"?`))) {
      e.target.value = '';
      return;
    }
    setSubiendoLogo(true);
    try {
      const { data } = await centrosApi.uploadLogoCentro(centroId, await prepararImagen(file));
      // Conserva lo que el usuario lleve capturado en el formulario; solo cambia el logo.
      setForm((f) => ({ ...f, logoUrl: data.data.logoUrl }));
      // El menu lateral muestra el logo: que lo vuelva a pedir.
      window.dispatchEvent(new Event('centro-actualizado'));
      notify('Logo actualizado', 'success');
    } catch (err) {
      notify(errorSubirImagen(err, 'No se pudo subir el logo'), 'error');
    } finally {
      setSubiendoLogo(false);
      e.target.value = '';
    }
  }

  if (!form) return <p className="text-gray-400">Cargando...</p>;

  return (
    <div>
      <h1 className="text-xl font-bold text-gray-800 mb-6">Configuracion del centro</h1>
      <form onSubmit={handleSubmit} className="card max-w-xl space-y-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Nombre</label>
          <input maxLength={150} className="input" value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Telefono</label>
            <input  className="input" value={form.telefono || ''} onChange={(e) => setForm({ ...form, telefono: e.target.value })} />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Correo de contacto</label>
            <input  className="input" value={form.emailContacto || ''} onChange={(e) => setForm({ ...form, emailContacto: e.target.value })} />
          </div>
        </div>
        <div id="domicilio-centro">
          <h2 className="font-semibold text-gray-800 mb-1">Domicilio del centro</h2>
          <p className="text-xs text-gray-400 mb-2">Obligatorio. Aparece en tickets y en la tienda en línea.</p>
          {!form.domicilio.codigoPostal && !form.domicilio.calle && (
            <p className="text-xs bg-amber-50 text-amber-800 rounded px-2 py-1 mb-2">
              Aún no has capturado el domicilio del centro.
              {form.direccionAnterior && <> Dirección anterior: {form.direccionAnterior}</>}
            </p>
          )}
          <DomicilioForm value={form.domicilio} errors={domicilioErrors}
            onChange={(d) => setForm((f) => ({ ...f, domicilio: d }))} />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Color de marca</label>
          <input type="color" className="input h-10" value={form.colorPrimario || '#1c6690'} onChange={(e) => setForm({ ...form, colorPrimario: e.target.value })} />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">Logo</label>
          <div className="flex items-center gap-3">
            {form.logoUrl ? (
              <img src={form.logoUrl} alt="" className="w-16 h-16 rounded-lg object-contain border border-gray-200 bg-white" />
            ) : (
              <div className="w-16 h-16 rounded-lg bg-gray-100 flex items-center justify-center text-gray-400 text-2xl">🏢</div>
            )}
            <label className="btn-secondary text-sm cursor-pointer">
              {subiendoLogo ? 'Subiendo...' : 'Cambiar logo'}
              <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={handleSubirLogo} disabled={subiendoLogo} />
            </label>
          </div>
          <p className="text-xs text-gray-400 mt-1">Aparece en el menú lateral, en el catálogo público y en el folleto/QR de apartados. PNG, JPG o WEBP; de preferencia cuadrado.</p>
        </div>

        <hr className="border-gray-100" />
        <h2 className="font-semibold text-gray-800">Tienda de apartados</h2>
        <label className="flex items-center gap-2 text-sm text-gray-700">
          <input type="checkbox" checked={form.apartadosActivo} onChange={(e) => setForm({ ...form, apartadosActivo: e.target.checked })} />
          Habilitar tienda de apartados publica
        </label>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Enlace publico (slug)</label>
          <input  className="input" value={form.slugPublico || ''} onChange={(e) => setForm({ ...form, slugPublico: e.target.value })} placeholder="mi-gimnasio" />
          {form.apartadosActivo && (
            <p className="text-xs text-gray-400 mt-1">{window.location.origin}/tienda/{form.slugPublico || '...'}</p>
          )}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Horas para recoger (por defecto)</label>
            <input max="2147483647" type="number" min="1" className="input" value={form.horasApartadoDefault ?? 24}
              onChange={(e) => setForm({ ...form, horasApartadoDefault: Number(e.target.value) })} />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Descuento maximo por monto ($, opcional)</label>
            <input min="0" max="99999999.99" type="number" step="0.01" className="input" disabled={!puedeConfigurarDescuentos} value={form.montoMaximoDescuentoApartado ?? ''}
              onChange={(e) => setForm({ ...form, montoMaximoDescuentoApartado: e.target.value === '' ? null : Number(e.target.value) })} />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Descuento maximo por % (opcional)</label>
            <input min="0" max="100" type="number" step="0.01" className="input" disabled={!puedeConfigurarDescuentos} value={form.porcentajeMaximoDescuentoApartado ?? ''}
              onChange={(e) => setForm({ ...form, porcentajeMaximoDescuentoApartado: e.target.value === '' ? null : Number(e.target.value) })} />
          </div>
        </div>
        <p className="text-xs text-gray-400 -mt-2">
          Si ambos quedan vacios, no se podran aplicar descuentos al confirmar un apartado.
          {!puedeConfigurarDescuentos && ' Solo el dueño, o a quien el le de permiso, puede cambiarlos.'}
        </p>

        <hr className="border-gray-100" />
        <h2 className="font-semibold text-gray-800">Notificaciones</h2>
        <label className="flex items-center gap-2 text-sm text-gray-700">
          <input type="checkbox" checked={form.notificacionesMembresiaActivo}
            onChange={(e) => setForm({ ...form, notificacionesMembresiaActivo: e.target.checked })} />
          Avisos de membresias (vencimientos, pagos, renovaciones)
        </label>
        <label className="flex items-center gap-2 text-sm text-gray-700">
          <input type="checkbox" checked={form.notificacionesClaseActivo}
            onChange={(e) => setForm({ ...form, notificacionesClaseActivo: e.target.checked })} />
          Avisos de clases (reservas, recordatorios, cambios y cancelaciones)
        </label>
        <label className="flex items-center gap-2 text-sm text-gray-700">
          <input type="checkbox" checked={form.notificacionesEmailActivo}
            onChange={(e) => setForm({ ...form, notificacionesEmailActivo: e.target.checked })} />
          Enviar por correo electronico
        </label>
        <label className="flex items-center gap-2 text-sm text-gray-700">
          <input type="checkbox" checked={form.notificacionesInternoActivo}
            onChange={(e) => setForm({ ...form, notificacionesInternoActivo: e.target.checked })} />
          Mostrar en la campana interna
        </label>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Avisar vencimiento (dias antes)</label>
            <input  className="input" value={form.notificacionesDiasAntesVencimiento || ''}
              onChange={(e) => setForm({ ...form, notificacionesDiasAntesVencimiento: e.target.value })}
              placeholder="7,3,1,0" />
            <p className="text-xs text-gray-400 mt-1">Lista separada por comas. 0 = el mismo dia.</p>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Recordatorio de clase (horas antes)</label>
            <input max="2147483647" type="number" min="0" className="input" value={form.notificacionesHorasAntesClase ?? ''}
              onChange={(e) => setForm({ ...form, notificacionesHorasAntesClase: e.target.value === '' ? null : Number(e.target.value) })} />
            <p className="text-xs text-gray-400 mt-1">Vacio o 0 desactiva el recordatorio.</p>
          </div>
        </div>

        <hr className="border-gray-100" />
        <h2 className="font-semibold text-gray-800">Días de operación</h2>
        <div className="space-y-2">
          <label className="flex items-start gap-2 cursor-pointer">
            <input type="radio" name="operaDomingos" className="mt-1" checked={!form.operaDomingos}
              onChange={() => setForm({ ...form, operaDomingos: false })} />
            <span className="text-sm text-gray-700">Lunes a sábado <span className="text-gray-400">(el domingo no es día hábil)</span></span>
          </label>
          <label className="flex items-start gap-2 cursor-pointer">
            <input type="radio" name="operaDomingos" className="mt-1" checked={!!form.operaDomingos}
              onChange={() => setForm({ ...form, operaDomingos: true })} />
            <span className="text-sm text-gray-700">Lunes a domingo</span>
          </label>
          <p className="text-xs text-gray-400">
            Define el siguiente día hábil en que empieza a correr una membresía cuando ya no hay clase disponible el día que se
            contrata. Los días festivos o de cierre se registran abajo, en "Días inhábiles". La duración de la membresía se
            sigue contando en días calendario.
          </p>
        </div>

        <hr className="border-gray-100" />
        <h2 className="font-semibold text-gray-800">Caja</h2>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Cierre automatico de cortes (hora)</label>
          <input type="time" className="input w-40" value={form.horaCierreAutomaticoCorte ? form.horaCierreAutomaticoCorte.slice(0, 5) : ''}
            onChange={(e) => setForm({ ...form, horaCierreAutomaticoCorte: e.target.value || null })} />
          <p className="text-xs text-gray-400 mt-1">
            Si al llegar esta hora alguien dejo un corte de caja abierto, el sistema lo cierra solo (sin contar: se entrega el efectivo esperado, marcado como "Sistema").
            Vacio = desactivado.
          </p>
        </div>
        <label className="flex items-start gap-2 cursor-pointer">
          <input type="checkbox" className="mt-1" checked={!!form.conteoCiego} onChange={(e) => setForm({ ...form, conteoCiego: e.target.checked })} />
          <span>
            <span className="text-sm font-medium text-gray-700">Conteo ciego</span>
            <span className="block text-xs text-gray-400">
              Mientras su corte está abierto, el cajero no ve cuánto efectivo debería haber: cuenta y cierra, y lo ve hasta después.
              Dueño y administradores siempre lo ven.
            </span>
          </span>
        </label>

        <div className="border-t border-gray-100 pt-4">
          <label className="flex items-start gap-2 cursor-pointer">
            <input type="checkbox" className="mt-1" checked={!!form.creditosActivo} onChange={(e) => setForm({ ...form, creditosActivo: e.target.checked })} />
            <span>
              <span className="text-sm font-medium text-gray-700">Créditos (fiado) a alumnos</span>
              <span className="block text-xs text-gray-400">
                En el punto de venta aparece «Crédito»: se escanea el QR del alumno, puede dejar un pago y el resto queda a su cuenta.
                En Ventas y tienda aparece «Créditos» para ver quién debe y cobrar.
              </span>
            </span>
          </label>
          {form.creditosActivo && (
            <div className="mt-3 ml-6">
              <label className="block text-sm font-medium text-gray-700 mb-1">Deuda máxima por alumno (opcional)</label>
              <input type="number" min="0" step="0.01" max="9999999999.99" className="input w-48" placeholder="Sin límite"
                value={form.creditoLimiteAlumno ?? ''} onChange={(e) => setForm({ ...form, creditoLimiteAlumno: e.target.value })} />
              <p className="text-xs text-gray-400 mt-1">Si una venta deja al alumno debiendo más de esto, no se permite (puede dejar un pago mayor). Vacío = sin límite.</p>
            </div>
          )}
        </div>

        <button className="btn-primary w-full mt-2">Guardar cambios</button>
      </form>
      <DiasInhabilesCentro centroId={centroId} />
    </div>
  );
}
