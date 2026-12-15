import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import * as centrosApi from '../api/centros';
import { listMembresiaPlanesActivos } from '../api/membresiaPlanes';
import { useAuth } from '../context/AuthContext.jsx';
import { useNotify } from '../context/NotifyContext.jsx';
import { applyBrandColor, brandPreview, COLOR_NEXORA, isValidHex } from '../utils/theme';
import { confirmarAccion, confirmarGuardado } from '../utils/confirmaciones.js';
import DomicilioForm, { domicilioDesde, validarDomicilio, erroresDomicilioDelServidor } from '../components/DomicilioForm.jsx';
import DiasInhabilesCentro from '../components/DiasInhabilesCentro.jsx';
import { prepararImagen, errorSubirImagen } from '../utils/imagenes.js';

// El backend manda `domicilio` null mientras no se capture; el formulario siempre trabaja con un objeto.
const conDomicilio = (c) => ({ ...c, domicilio: domicilioDesde(c.domicilio), direccionAnterior: !c.domicilio && c.direccion ? c.direccion : '' });

const PESTANAS = [
  { id: 'general', label: '🏢 General' },
  { id: 'apariencia', label: '🎨 Apariencia' },
  { id: 'tienda', label: '🛍️ Tienda en línea' },
  { id: 'pagos', label: '🏦 Pagos en línea' },
  { id: 'creditos', label: '📒 Créditos' },
  { id: 'caja', label: '💰 Caja' },
  { id: 'notificaciones', label: '🔔 Notificaciones' },
  { id: 'operacion', label: '📅 Días de operación' },
];

// Selector de muchos elementos (planes/productos) con atajo "todos", buscador, resumen de
// seleccionados y tope de resultados: evita listas kilometricas cuando hay N opciones.
function ChipSelectorCredito({ titulo, items, seleccionados, onToggle, todos, onTodos, labelTodos, placeholder, vacio }) {
  const [q, setQ] = useState('');
  const TOPE = 60; // tope de chips a la vista cuando no se busca; el buscador llega al resto
  const norm = (s) => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const etiqueta = (it) => it.nombre + (it.sucursalNombre ? ' · ' + it.sucursalNombre : '');
  const ids = Array.isArray(seleccionados) ? seleccionados : [];
  const query = norm(q.trim());
  // Lista siempre visible; al escribir solo se filtra.
  const visibles = query ? items.filter((it) => norm(etiqueta(it)).includes(query)) : items;
  const mostrados = visibles.slice(0, TOPE);
  const chip = (it) => {
    const activo = ids.includes(it.id);
    return (
      <button type="button" key={it.id} onClick={() => onToggle(it.id)}
        className={'px-3 py-1 rounded-full text-xs border ' + (activo ? 'bg-brand-600 text-white border-brand-600' : 'bg-white text-gray-600 border-gray-300')}>
        {etiqueta(it)}{activo ? ' ✕' : ''}
      </button>
    );
  };
  return (
    <div>
      <p className="text-sm font-medium text-gray-700 mb-1">{titulo} {ids.length > 0 && <span className="text-xs font-normal text-gray-400">({ids.length} seleccionado{ids.length === 1 ? '' : 's'})</span>}</p>
      <label className="flex items-center gap-2 text-sm text-gray-600 mb-2 cursor-pointer">
        <input type="checkbox" checked={!!todos} onChange={(e) => onTodos(e.target.checked)} />
        {labelTodos}
      </label>
      {!todos && (
        <div className="space-y-2">
          {items.length === 0 && <p className="text-xs text-gray-400">{vacio}</p>}
          {items.length > 0 && (
            <input className="input w-full max-w-sm" placeholder={placeholder} value={q} onChange={(e) => setQ(e.target.value)} />
          )}
          <div className="flex flex-wrap gap-2 items-center">
            {items.length > 0 && visibles.length === 0 && <span className="text-xs text-gray-400">Sin coincidencias.</span>}
            {mostrados.map((it) => chip(it))}
            {visibles.length > TOPE && <span className="text-xs text-gray-400">y {visibles.length - TOPE} más… usa el buscador</span>}
          </div>
        </div>
      )}
    </div>
  );
}

export default function CentroInfo() {
  // Lo capturado vive en form: al cambiar de pestaña no se pierde, y Guardar guarda todas.
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = PESTANAS.some((p) => p.id === searchParams.get('tab')) ? searchParams.get('tab') : 'general';
  const setTab = (id) => setSearchParams(id === 'general' ? {} : { tab: id }, { replace: true });
  const cambiarCuenta = (cambios) => setForm((f) => ({ ...f, transferencia: { activa: false, ...f.transferencia, ...cambios } }));
  const { user, actingCentroId, hasPermiso, isSuperAdmin, isSupervisor } = useAuth();
  // Las reglas de los creditos solo las cambia el dueño (el backend tambien lo valida).
  const esDueno = isSuperAdmin || isSupervisor;
  const numeroONull = (v) => (v === '' || v == null ? null : Number(v));
  const puedeConfigurarDescuentos = hasPermiso('DESCUENTOS_CONFIGURAR');
  const [form, setForm] = useState(null);
  const [subiendoLogo, setSubiendoLogo] = useState(false);
  const [domicilioErrors, setDomicilioErrors] = useState({});
  // Catalogos para elegir lo elegible a credito a plazo.
  const [planesCredito, setPlanesCredito] = useState([]);
  const [vendiblesCredito, setVendiblesCredito] = useState([]);
  const { notify, confirmDialog } = useNotify();
  const centroId = user?.centroId || actingCentroId;

  useEffect(() => {
    if (centroId) centrosApi.getCentro(centroId).then(({ data }) => setForm(conDomicilio(data.data)));
  }, [centroId]);

  useEffect(() => {
    if (!centroId) return;
    listMembresiaPlanesActivos().then(({ data }) => setPlanesCredito(data.data || [])).catch(() => {});
    centrosApi.getArticulosVendibles(centroId).then(({ data }) => setVendiblesCredito(data.data || [])).catch(() => {});
  }, [centroId]);

  // Alterna un id dentro de un arreglo del form (planes/articulos elegibles a credito a plazo).
  const toggleEnLista = (campo, id) => setForm((f) => {
    const arr = Array.isArray(f[campo]) ? f[campo] : [];
    return { ...f, [campo]: arr.includes(id) ? arr.filter((x) => x !== id) : [...arr, id] };
  });

  async function handleSubmit(e) {
    e.preventDefault();
    const errs = validarDomicilio(form.domicilio);
    setDomicilioErrors(errs);
    if (Object.keys(errs).length) {
      notify('El domicilio del centro es obligatorio: completa los campos marcados', 'error');
      setTab('general');
      setTimeout(() => document.getElementById('domicilio-centro')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 50);
      return;
    }
    // Lo obligatorio de otras pestañas: el navegador no lo revisa si no estan a la vista.
    if (form.creditosActivo && (form.creditoInteresVenta === '' || form.creditoInteresDeuda === '')) {
      setTab('creditos');
      notify('Captura el porcentaje de interés, o quita la casilla', 'error');
      return;
    }
    const cuenta = form.transferencia;
    if (cuenta?.activa && (!cuenta.banco?.trim() || !cuenta.titular?.trim() || (!cuenta.clabe && !cuenta.cuenta))) {
      setTab('pagos');
      notify('Para recibir transferencias captura el banco, el titular y la CLABE (o la cuenta)', 'error');
      return;
    }
    if (!(await confirmarGuardado(confirmDialog, { editando: true, que: 'la configuración del centro', nombre: form.nombre }))) return;
    try {
      const payload = {
        ...form,
        creditoLimiteAlumno: numeroONull(form.creditoLimiteAlumno),
        creditoInteresVenta: numeroONull(form.creditoInteresVenta),
        creditoInteresDeuda: numeroONull(form.creditoInteresDeuda),
        creditoInteresDeudaDias: numeroONull(form.creditoInteresDeuda) ? numeroONull(form.creditoInteresDeudaDias) ?? 30 : null,
        creditoMoraSemanal: numeroONull(form.creditoMoraSemanal),
        creditoMembresiaPlazoMeses: numeroONull(form.creditoMembresiaPlazoMeses),
        creditoMembresiaPlazoMaxMeses: numeroONull(form.creditoMembresiaPlazoMaxMeses),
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
      const datos = err.response?.data?.data;
      const otro = datos && typeof datos === 'object' && !Array.isArray(datos) ? Object.entries(datos)[0] : null;
      if (Object.keys(errsServidor).length) setTab('general');
      else if (otro?.[0].startsWith('transferencia')) setTab('pagos');
      notify(Object.values(errsServidor)[0] || otro?.[1] || err.response?.data?.message || 'No se pudo guardar', 'error');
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
      <div role="tablist" aria-label="Secciones de la configuración" className="flex flex-wrap gap-1 border-b border-gray-200 mb-4 max-w-4xl">
        {PESTANAS.map((p) => (
          <button key={p.id} type="button" role="tab" aria-selected={tab === p.id} onClick={() => setTab(p.id)}
            className={'px-3 pb-2 pt-1 text-sm whitespace-nowrap border-b-2 ' + (tab === p.id ? 'border-brand-600 text-brand-700 font-medium' : 'border-transparent text-gray-500 hover:text-gray-700')}>
            {p.label}
          </button>
        ))}
      </div>
      <form onSubmit={handleSubmit} className="card max-w-3xl space-y-4">
        {tab === 'general' && <div className="space-y-4">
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
        </div>}
        {tab === 'tienda' && <div className="space-y-4">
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
        </div>}
        {tab === 'pagos' && <div className="space-y-4">
          <h2 className="font-semibold text-gray-800">Anticipo por transferencia</h2>
          <p className="text-sm text-gray-500">Tus clientes verán esta cuenta al apartar una membresía en la tienda en línea.{!esDueno && ' 🔒 Solo el dueño puede cambiarla.'}</p>
          <fieldset disabled={!esDueno} className="space-y-3">
            <label className="flex items-center gap-2 text-sm text-gray-700">
              <input type="checkbox" checked={!!form.transferencia?.activa} onChange={(e) => cambiarCuenta({ activa: e.target.checked })} />
              Recibir anticipos por transferencia
            </label>
            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Banco</label>
                <input className="input" maxLength={80} aria-label="Banco" value={form.transferencia?.banco || ''} onChange={(e) => cambiarCuenta({ banco: e.target.value })} />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Titular de la cuenta</label>
                <input className="input" maxLength={150} aria-label="Titular de la cuenta" value={form.transferencia?.titular || ''} onChange={(e) => cambiarCuenta({ titular: e.target.value })} />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">CLABE (18 números)</label>
                <input className="input" inputMode="numeric" maxLength={18} aria-label="CLABE" value={form.transferencia?.clabe || ''} onChange={(e) => cambiarCuenta({ clabe: e.target.value.replace(/\D/g, '') })} />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Cuenta o tarjeta (opcional)</label>
                <input className="input" inputMode="numeric" maxLength={30} aria-label="Cuenta o tarjeta" value={form.transferencia?.cuenta || ''} onChange={(e) => cambiarCuenta({ cuenta: e.target.value.replace(/\D/g, '') })} />
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Instrucciones para el cliente (opcional)</label>
              <textarea className="input" rows={2} maxLength={300} value={form.transferencia?.instrucciones || ''} onChange={(e) => cambiarCuenta({ instrucciones: e.target.value })} />
            </div>
          </fieldset>
          {isSuperAdmin && (
            <div className="border-t border-gray-100 pt-4">
              <h2 className="font-semibold text-gray-800 mb-1">Pago con tarjeta</h2>
              <label className="flex items-start gap-2 text-sm text-gray-700 cursor-pointer">
                <input type="checkbox" className="mt-1" checked={!!form.apartadosPagoTarjeta} onChange={(e) => setForm({ ...form, apartadosPagoTarjeta: e.target.checked })} />
                <span>
                  Permitir pagar con tarjeta
                  <span className="block text-xs text-amber-700">Solo el super administrador ve esta opción. Aplica a todos los cobros: punto de venta, membresías, apartados, abonos y el anticipo de la tienda en línea. En la tienda todavía no hay un banco conectado: no se cobra de verdad, pero el anticipo se registra como pagado.</span>
                </span>
              </label>
            </div>
          )}
        </div>}
        {tab === 'creditos' && <div className="space-y-4">
        <div className="">
          {!esDueno && <p className="text-xs text-gray-500 mb-2">🔒 Solo el dueño puede cambiar las reglas de los créditos.</p>}
          <label className="flex items-start gap-2 cursor-pointer">
            <input type="checkbox" className="mt-1" disabled={!esDueno} checked={!!form.creditosActivo} onChange={(e) => setForm({ ...form, creditosActivo: e.target.checked })} />
            <span>
              <span className="text-sm font-medium text-gray-700">Créditos (fiado) a alumnos</span>
              <span className="block text-xs text-gray-400">
                En el punto de venta aparece «Crédito»: se escanea el QR del alumno, puede dejar un pago y el resto queda a su cuenta.
                En Ventas y tienda aparece «Créditos» para ver quién debe y cobrar.
              </span>
            </span>
          </label>
          {form.creditosActivo && (
            <fieldset disabled={!esDueno} className="mt-3 ml-6">
              <p className="text-xs text-gray-600 bg-brand-50 rounded-lg px-3 py-2 mb-3">Elige en <strong>Alumnos</strong> quién puede comprar a crédito, y en <strong>Usuarios</strong> o <strong>Roles</strong> quién puede venderlo.</p>
              <label className="block text-sm font-medium text-gray-700 mb-1">Deuda máxima por alumno (opcional)</label>
              <input type="number" min="0" step="0.01" max="9999999999.99" className="input w-48" placeholder="Sin límite"
                value={form.creditoLimiteAlumno ?? ''} onChange={(e) => setForm({ ...form, creditoLimiteAlumno: e.target.value })} />
              <p className="text-xs text-gray-400 mt-1">Si una venta deja al alumno debiendo más de esto, no se permite (puede dejar un pago mayor). Vacío = sin límite.
                Si ya llegó a su límite, tiene que abonar antes de llevarse algo más.</p>

              <p className="text-sm font-medium text-gray-700 mt-4 mb-1">Interés (opcional)</p>
              <label className="flex items-start gap-2 cursor-pointer">
                <input type="checkbox" className="mt-1" checked={form.creditoInteresVenta != null}
                  onChange={(e) => setForm({ ...form, creditoInteresVenta: e.target.checked ? '' : null })} />
                <span>
                  <span className="text-sm text-gray-700">Cobrar interés en los productos</span>
                  <span className="block text-xs text-gray-400">Se suma una vez por compra, sobre lo que se lleva a crédito (sin contar lo que deja pagado).</span>
                </span>
              </label>
              {form.creditoInteresVenta != null && (
                <div className="ml-6 mt-1 flex items-center gap-2 text-sm text-gray-700">
                  <input type="number" min="0.01" max="100" step="0.01" required className="input w-28" aria-label="Interés en productos"
                    value={form.creditoInteresVenta} onChange={(e) => setForm({ ...form, creditoInteresVenta: e.target.value })} /> %
                </div>
              )}
              <label className="flex items-start gap-2 cursor-pointer mt-3">
                <input type="checkbox" className="mt-1" checked={form.creditoInteresDeuda != null}
                  onChange={(e) => setForm({ ...form, creditoInteresDeuda: e.target.checked ? '' : null, creditoInteresDeudaDias: e.target.checked ? 30 : null })} />
                <span>
                  <span className="text-sm text-gray-700">Cobrar interés en la deuda</span>
                  <span className="block text-xs text-gray-400">
                    Se suma solo, cada cierto número de días, sobre las compras que sigan sin pagarse. No cobra interés sobre interés ni días anteriores a activarlo.
                  </span>
                </span>
              </label>
              {form.creditoInteresDeuda != null && (
                <div className="ml-6 mt-1 flex flex-wrap items-center gap-2 text-sm text-gray-700">
                  <input type="number" min="0.01" max="100" step="0.01" required className="input w-28" aria-label="Interés en la deuda"
                    value={form.creditoInteresDeuda} onChange={(e) => setForm({ ...form, creditoInteresDeuda: e.target.value })} /> % cada
                  <input type="number" min="1" max="365" step="1" required className="input w-24" aria-label="Cada cuántos días"
                    value={form.creditoInteresDeudaDias ?? ''} onChange={(e) => setForm({ ...form, creditoInteresDeudaDias: e.target.value })} /> días
                </div>
              )}
            </fieldset>
          )}
        </div>
        <div className="border-t pt-4">
          <label className="flex items-start gap-2 cursor-pointer">
            <input type="checkbox" className="mt-1" disabled={!esDueno} checked={!!form.creditoPlazosActivo}
              onChange={(e) => setForm({ ...form, creditoPlazosActivo: e.target.checked })} />
            <span>
              <span className="text-sm font-medium text-gray-700">Crédito a plazo (reglas de cobranza)</span>
              <span className="block text-xs text-gray-400">
                Régimen aparte del límite y los intereses de arriba. Membresías: se pagan dentro del mes (un pago por semana);
                pasado el mes corre una mora semanal hasta el plazo máximo, y al llegar se bloquea el crédito hasta que el dueño lo reactive.
                Productos: se liquidan cada viernes (en viernes solo se otorga si se paga ese mismo día).
              </span>
            </span>
          </label>
          {form.creditoPlazosActivo && (
            <fieldset disabled={!esDueno} className="mt-3 ml-6 space-y-4">
              <div className="flex flex-wrap items-center gap-2 text-sm text-gray-700">
                Mora por semana vencida (membresías) $
                <input type="number" min="0" step="0.01" className="input w-28" aria-label="Mora semanal"
                  value={form.creditoMoraSemanal ?? ''} onChange={(e) => setForm({ ...form, creditoMoraSemanal: e.target.value })} />
              </div>
              <div className="flex flex-wrap items-center gap-2 text-sm text-gray-700">
                Plazo de la membresía
                <input type="number" min="1" max="24" step="1" className="input w-20" aria-label="Plazo en meses"
                  value={form.creditoMembresiaPlazoMeses ?? ''} onChange={(e) => setForm({ ...form, creditoMembresiaPlazoMeses: e.target.value })} /> mes(es);
                se bloquea a los
                <input type="number" min="1" max="24" step="1" className="input w-20" aria-label="Plazo máximo en meses"
                  value={form.creditoMembresiaPlazoMaxMeses ?? ''} onChange={(e) => setForm({ ...form, creditoMembresiaPlazoMaxMeses: e.target.value })} /> mes(es)
              </div>

              <ChipSelectorCredito titulo="Planes que pueden ir a crédito" items={planesCredito}
                seleccionados={form.creditoPlanIds} onToggle={(id) => toggleEnLista('creditoPlanIds', id)}
                todos={form.creditoPlazosTodosPlanes} onTodos={(v) => setForm({ ...form, creditoPlazosTodosPlanes: v })}
                labelTodos="Todos los planes" placeholder="Buscar plan por nombre..." vacio="No hay planes activos." />

              <ChipSelectorCredito titulo="Productos que pueden ir a crédito" items={vendiblesCredito}
                seleccionados={form.creditoArticuloIds} onToggle={(id) => toggleEnLista('creditoArticuloIds', id)}
                todos={form.creditoPlazosTodosArticulos} onTodos={(v) => setForm({ ...form, creditoPlazosTodosArticulos: v })}
                labelTodos="Todos los productos" placeholder="Buscar producto o sucursal..." vacio="No hay productos vendibles." />
            </fieldset>
          )}
        </div>
        </div>}
        {tab === 'caja' && <div className="space-y-4">
        <h2 className="font-semibold text-gray-800">Caja</h2>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Cierre automatico de cortes (hora)</label>
          {isSuperAdmin ? (
            <input type="time" className="input w-40" value={form.horaCierreAutomaticoCorte ? form.horaCierreAutomaticoCorte.slice(0, 5) : ''}
              onChange={(e) => setForm({ ...form, horaCierreAutomaticoCorte: e.target.value || null })} />
          ) : (
            <input type="time" className="input w-40 bg-gray-100 text-gray-500" disabled
              value={form.horaCierreAutomaticoCorte ? form.horaCierreAutomaticoCorte.slice(0, 5) : ''} />
          )}
          <p className="text-xs text-gray-400 mt-1">
            Si al llegar esta hora alguien dejo un corte de caja abierto, el sistema lo cierra solo (sin contar: se entrega el efectivo esperado, marcado como "Sistema").
            Vacio = desactivado. {!isSuperAdmin && <span className="text-gray-500">Solo el super administrador puede cambiar esta hora.</span>}
            {' '}Si la hora es de madrugada (antes de las 4:00 a.m.), el reporte corresponde al dia anterior trabajado.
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
        </div>}
        {tab === 'notificaciones' && <div className="space-y-4">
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
        </div>}
        {tab === 'operacion' && <div className="space-y-4">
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
        </div>}
        {tab === 'apariencia' && (
          <Apariencia color={form.colorPrimario} nombre={form.nombre}
            onChange={(c) => setForm((f) => ({ ...f, colorPrimario: c }))} />
        )}
        <button className="btn-primary w-full mt-2">Guardar cambios</button>
      </form>
      {tab === 'operacion' && <DiasInhabilesCentro centroId={centroId} />}
    </div>
  );
}

/**
 * Pestaña "Apariencia" (homologada con DemoPV, pages/Appearance.jsx): color de marca del centro,
 * que se usa en botones, menú activo y el fondo del menú lateral para todos sus usuarios, y en
 * sus pantallas públicas (kiosco, tienda en línea, Mis clases). Se guarda con el resto de la
 * configuración ("Guardar cambios"); la vista previa muestra cómo quedará antes de guardar.
 */
function Apariencia({ color, nombre, onChange }) {
  const valor = isValidHex(color) ? color.toLowerCase() : COLOR_NEXORA;
  const [texto, setTexto] = useState(valor);
  useEffect(() => { setTexto(valor); }, [valor]);
  const { ramp, fondo, borde } = brandPreview(valor);
  const rgb = (k) => `rgb(${ramp[k].split(' ').join(',')})`;

  function escribir(v) {
    const limpio = (v.startsWith('#') ? v : `#${v}`).trim();
    setTexto(limpio);
    if (isValidHex(limpio)) onChange(limpio.toLowerCase());
  }

  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-semibold text-gray-800">Apariencia</h2>
        <p className="text-sm text-gray-500">
          Elige el color de marca de <span className="font-medium">{nombre}</span>. Se usa en botones, menú activo y el fondo
          del menú lateral de todos los usuarios del centro, y en sus pantallas públicas (kiosco, tienda en línea, Mis clases).
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-4">
        <input type="color" value={valor} onChange={(e) => onChange(e.target.value.toLowerCase())}
          className="w-16 h-16 rounded-lg border border-gray-200 cursor-pointer" aria-label="Color de marca" />
        <div>
          <label htmlFor="color-hex" className="block text-sm font-medium text-gray-700">Color del centro</label>
          <input id="color-hex" className="input !w-32 font-mono mt-1" value={texto} maxLength={7}
            onChange={(e) => escribir(e.target.value)} />
          {!isValidHex(texto) && <p className="text-xs text-red-600 mt-1">Usa el formato #RRGGBB</p>}
        </div>
        {valor !== COLOR_NEXORA && (
          <button type="button" className="btn-secondary text-sm" onClick={() => onChange(COLOR_NEXORA)}>
            Usar color por defecto
          </button>
        )}
      </div>

      <div>
        <p className="text-xs text-gray-500 mb-2">Paleta generada</p>
        <div className="flex rounded-lg overflow-hidden border border-gray-200">
          {Object.keys(ramp).map((k) => (
            <div key={k} className="flex-1 h-10" style={{ backgroundColor: rgb(k) }} title={k} />
          ))}
        </div>
      </div>

      <div>
        <p className="text-xs text-gray-500 mb-2">Vista previa</p>
        <div className="flex rounded-xl overflow-hidden border border-gray-200 h-40">
          <div className="w-44 p-3 space-y-1.5" style={{ backgroundColor: fondo, borderRight: `1px solid ${borde}` }}>
            <div className="h-2.5 w-20 rounded mb-3" style={{ backgroundColor: borde }} />
            <div className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-white" style={{ backgroundColor: rgb(600) }}>Opción activa</div>
            <div className="px-2.5 py-1.5 text-xs text-gray-400">Otra opción</div>
            <div className="px-2.5 py-1.5 text-xs text-gray-400">Otra opción</div>
          </div>
          <div className="flex-1 bg-gray-50 p-4 space-y-3">
            <div className="flex gap-2 flex-wrap">
              <span className="rounded-lg px-3 py-1.5 text-xs font-medium text-white" style={{ backgroundColor: rgb(600) }}>Botón principal</span>
              <span className="rounded-full px-2.5 py-1 text-xs font-medium" style={{ backgroundColor: rgb(50), color: rgb(700) }}>Etiqueta</span>
            </div>
            <p className="text-xs" style={{ color: rgb(700) }}>Texto resaltado</p>
          </div>
        </div>
      </div>
    </div>
  );
}
