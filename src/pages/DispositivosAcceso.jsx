import IconButton from '../components/IconButton.jsx';
import { PencilIcon, RefreshIcon, ArchiveIcon } from '../components/icons.jsx';
import { useEffect, useState } from 'react';
import * as kioscoApi from '../api/kiosco';
import * as sucursalesApi from '../api/sucursales';
import { useNotify } from '../context/NotifyContext.jsx';
import Modal from '../components/Modal.jsx';
import { confirmarAccion } from '../utils/confirmaciones.js';

const VACIO = { nombre: '', sucursalId: '', tipoControl: 'PANTALLA', modoLectura: 'LECTOR', enlace: '' };
// Igual que EnlacePantalla#normalizar en el backend: minusculas, sin acentos, letras/numeros/guiones.
const normalizarEnlace = (t) => (t || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+/, '').slice(0, 40);
const MODO_LECTURA = { LECTOR: 'Lector de QR', CAMARA: 'Cámara del equipo' };

function fechaHora(v) {
  return v ? new Date(v).toLocaleString('es-MX', { dateStyle: 'short', timeStyle: 'short' }) : '—';
}

/**
 * Pantallas de acceso (modo kiosco) de cada sucursal: el alumno escanea su QR en la entrada y
 * ve si puede pasar. Aqui se crean y se vinculan con un codigo de un solo uso.
 */
export default function DispositivosAcceso() {
  const { notify, confirmDialog } = useNotify();
  const [dispositivos, setDispositivos] = useState([]);
  const [sucursales, setSucursales] = useState([]);
  const [modal, setModal] = useState(null); // { editing, form }
  const [cargando, setCargando] = useState(true);
  const origen = window.location.origin;
  const urlDe = (enlace) => `${origen}/${enlace}`;

  async function copiar(texto) {
    try {
      await navigator.clipboard.writeText(texto);
      notify('Enlace copiado', 'success');
    } catch {
      notify(texto, 'info');
    }
  }

  async function load() {
    try {
      const { data } = await kioscoApi.listarDispositivos();
      setDispositivos(data.data);
    } catch (err) {
      notify(err.response?.data?.message || 'No se pudieron cargar los dispositivos', 'error');
    } finally {
      setCargando(false);
    }
  }

  useEffect(() => {
    load();
    sucursalesApi.listSucursalesActivas().then(({ data }) => setSucursales(data.data)).catch(() => {});
  }, []);

  function abrirNuevo() {
    setModal({ editing: null, form: { ...VACIO, sucursalId: sucursales.length === 1 ? sucursales[0].id : '' } });
  }

  async function guardar(e) {
    e.preventDefault();
    const { editing, form } = modal;
    try {
      if (editing) {
        await kioscoApi.actualizarDispositivo(editing, form);
        notify('Dispositivo actualizado', 'success');
      } else {
        await kioscoApi.crearDispositivo(form);
        notify('Dispositivo creado: usa su código para vincular la pantalla', 'success');
      }
      setModal(null);
      load();
    } catch (err) {
      notify(err.response?.data?.message || 'No se pudo guardar', 'error');
    }
  }

  async function nuevoCodigo(d) {
    if (d.vinculado && !(await confirmarAccion(confirmDialog,
      `La pantalla "${d.nombre}" dejará de funcionar hasta que escribas el código nuevo en ella. ¿Continuar?`))) return;
    try {
      await kioscoApi.regenerarCodigo(d.id);
      load();
    } catch (err) {
      notify(err.response?.data?.message || 'No se pudo generar el código', 'error');
    }
  }

  async function darDeBaja(d) {
    if (!(await confirmarAccion(confirmDialog, `¿Dar de baja "${d.nombre}"? La pantalla dejará de funcionar de inmediato.`,
      { danger: true, confirmLabel: 'Dar de baja' }))) return;
    try {
      await kioscoApi.revocarDispositivo(d.id);
      notify('Dispositivo dado de baja', 'success');
      load();
    } catch (err) {
      notify(err.response?.data?.message || 'No se pudo dar de baja', 'error');
    }
  }

  const set = (campo) => (e) => setModal((m) => ({ ...m, form: { ...m.form, [campo]: e.target.value } }));

  return (
    <div>
      <div className="flex items-center justify-between mb-2">
        <h1 className="text-xl font-bold text-gray-800">Pantalla de acceso</h1>
        <button className="btn-primary" onClick={abrirNuevo}>+ Nuevo dispositivo</button>
      </div>
      <p className="text-sm text-gray-500 mb-6 max-w-3xl">
        Una pantalla o tableta en la entrada donde el alumno escanea su QR y ve en grande si puede pasar.
        Cada pantalla tiene su propio enlace (p. ej. <b className="font-mono">{urlDe('plaza')}</b>): ábrelo en ese equipo y escribe el código del dispositivo.
        Cada entrada y cada rechazo te llegan como aviso en la campana ✅ de la parte superior.
      </p>

      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-gray-500 border-b"><th className="py-2">Dispositivo</th><th>Sucursal</th><th>Estado</th><th>Último uso</th><th /></tr>
          </thead>
          <tbody>
            {cargando && <tr><td colSpan={5} className="text-center text-gray-400 py-6">Cargando…</td></tr>}
            {!cargando && dispositivos.length === 0 && (
              <tr><td colSpan={5} className="text-center text-gray-400 py-6">Aún no hay pantallas de acceso.</td></tr>
            )}
            {dispositivos.map((d) => (
              <tr key={d.id} className={"border-b last:border-0 " + (d.activo ? "" : "opacity-50")}>
                <td className="py-3">
                  <p className="font-medium text-gray-800">{d.nombre}</p>
                  <p className="text-xs text-gray-500">{MODO_LECTURA[d.modoLectura] || d.modoLectura}</p>
                  {d.activo && d.enlace && (
                    <div className="flex items-center gap-2 mt-1.5">
                      <a href={urlDe(d.enlace)} target="_blank" rel="noopener noreferrer"
                        className="font-mono text-xs text-brand-700 bg-brand-50 border border-brand-200 rounded-lg px-2.5 py-1 hover:bg-brand-100 truncate max-w-[16rem]">
                        {urlDe(d.enlace).replace(/^https?:\/\//, '')}
                      </a>
                      <button type="button" className="btn-chip-neutro" title="Copiar enlace" aria-label="Copiar enlace"
                        onClick={() => copiar(urlDe(d.enlace))}>📋</button>
                    </div>
                  )}
                  {d.tipoControl === 'TORNIQUETE' && <p className="text-xs text-gray-500">Con torniquete (integración pendiente)</p>}
                </td>
                <td>{d.sucursalNombre}</td>
                <td className="py-3">
                  {!d.activo && <span className="text-gray-500">Dado de baja</span>}
                  {d.activo && d.vinculado && <span className="text-emerald-700">● Vinculado</span>}
                  {d.activo && !d.vinculado && d.codigoVinculacion && (
                    <div>
                      <p className="text-xs text-gray-500">Código para vincular</p>
                      <p className="font-mono text-2xl font-bold tracking-widest text-brand-700">{d.codigoVinculacion}</p>
                      <p className="text-xs text-gray-400">Vence {fechaHora(d.codigoExpiraEn)}</p>
                    </div>
                  )}
                  {d.activo && !d.vinculado && !d.codigoVinculacion && <span className="text-amber-700">Código vencido</span>}
                </td>
                <td className="text-gray-500">{fechaHora(d.ultimoUso)}</td>
                <td className="text-right">
                  {d.activo && (
                    <div className="inline-flex gap-1.5 justify-end">
                      <IconButton icon={PencilIcon} label="Editar" variant="primary"
                        onClick={() => setModal({ editing: d.id, form: { nombre: d.nombre, sucursalId: d.sucursalId, tipoControl: d.tipoControl, modoLectura: d.modoLectura, enlace: d.enlace || '' } })} />
                      <IconButton icon={RefreshIcon} label={d.vinculado ? 'Cambiar equipo (nuevo código)' : 'Nuevo código'} onClick={() => nuevoCodigo(d)} />
                      <IconButton icon={ArchiveIcon} label="Dar de baja" variant="danger" onClick={() => darDeBaja(d)} />
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {modal && (
        <Modal title={modal.editing ? 'Editar dispositivo' : 'Nuevo dispositivo'} onClose={() => setModal(null)}>
          <form onSubmit={guardar} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Nombre</label>
              <input className="input" value={modal.form.nombre} onChange={set('nombre')} maxLength={80} required
                placeholder="Entrada principal" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Sucursal</label>
              <select className="input" value={modal.form.sucursalId} onChange={set('sucursalId')} required>
                <option value="">Selecciona…</option>
                {sucursales.map((s) => <option key={s.id} value={s.id}>{s.nombre}</option>)}
              </select>
              <p className="text-xs text-gray-500 mt-1">Solo se registran clases de esta sucursal.</p>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Enlace de la pantalla</label>
              <div className="flex items-stretch rounded-lg border border-gray-300 focus-within:ring-2 focus-within:ring-brand-500 overflow-hidden">
                <span className="px-3 flex items-center bg-gray-50 text-gray-500 text-sm border-r border-gray-300 whitespace-nowrap">{origen.replace(/^https?:\/\//, '')}/</span>
                <input className="flex-1 px-3 py-2 text-sm font-mono outline-none" maxLength={40}
                  placeholder={normalizarEnlace(sucursales.find((s) => String(s.id) === String(modal.form.sucursalId))?.nombre) || 'plaza'}
                  value={modal.form.enlace}
                  onChange={(e) => setModal((m) => ({ ...m, form: { ...m.form, enlace: normalizarEnlace(e.target.value) } }))} />
              </div>
              <p className="text-xs text-gray-500 mt-1">
                Por ejemplo <b>plaza</b> o el nombre de la sucursal. Vacío = se usa el nombre de la sucursal.
                Si lo cambias, la pantalla tendrá que abrirse en el enlace nuevo.
              </p>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Cómo se escanea el QR</label>
              <select className="input" value={modal.form.modoLectura} onChange={set('modoLectura')}>
                <option value="LECTOR">Lector de QR (USB)</option>
                <option value="CAMARA">Cámara del equipo</option>
              </select>
              <p className="text-xs text-gray-500 mt-1">
                Con cámara, la pantalla muestra la imagen para que el alumno acerque su QR. Si la pantalla ya está encendida, el cambio se aplica en menos de un minuto.
              </p>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Controla</label>
              <select className="input" value={modal.form.tipoControl} onChange={set('tipoControl')}>
                <option value="PANTALLA">Solo la pantalla</option>
                <option value="TORNIQUETE">Pantalla y torniquete (integración pendiente)</option>
              </select>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" className="btn-secondary" onClick={() => setModal(null)}>Cancelar</button>
              <button className="btn-primary">Guardar</button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
