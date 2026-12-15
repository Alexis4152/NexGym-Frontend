import IconButton from '../components/IconButton.jsx';
import { SearchIcon, SlidersIcon, PencilIcon, ArchiveIcon } from '../components/icons.jsx';
import { useEffect, useState } from 'react';
import * as inventarioApi from '../api/inventario';
import * as disciplinasApi from '../api/disciplinas';
import * as sucursalesApi from '../api/sucursales';
import { useNotify } from '../context/NotifyContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import Modal from '../components/Modal.jsx';
import Pagination from '../components/Pagination.jsx';
import { confirmarAccion, confirmarGuardado } from '../utils/confirmaciones.js';
import CamposTopeDescuento from '../components/CamposTopeDescuento.jsx';
import MovimientosInventario from '../components/MovimientosInventario.jsx';
import FaltantesPorIngresar from '../components/FaltantesPorIngresar.jsx';
import { prepararImagen, errorSubirImagen, TIPOS_IMAGEN, MAX_IMAGE_MB } from '../utils/imagenes.js';

const emptyForm = {
  sucursalId: '', categoriaIds: [], nombre: '', tipo: 'EQUIPO', codigoBarras: '', stock: 0, stockMinimo: 0,
  costo: '', precioVenta: '', vendible: false, reservable: false, descuentoApartadoPorcentaje: '',
  descuentoMaximoMonto: '', descuentoMaximoPorcentaje: '',
  disciplinaIds: [],
};

const MAXIMO_FOTOS = 3;

export default function Inventario() {
  const [tab, setTab] = useState('articulos');
  const [pageData, setPageData] = useState({ content: [], totalPages: 0 });
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(20);
  const [q, setQ] = useState('');
  const [categoriaFiltro, setCategoriaFiltro] = useState('');
  const [soloStockBajo, setSoloStockBajo] = useState(false);
  const [sucursalFiltro, setSucursalFiltro] = useState('');
  const [sucursales, setSucursales] = useState([]);
  const [scanCode, setScanCode] = useState('');
  const [categorias, setCategorias] = useState([]);
  const [disciplinas, setDisciplinas] = useState([]);
  const [modal, setModal] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [imagenes, setImagenes] = useState([]);
  const [subiendoImagen, setSubiendoImagen] = useState(false);
  // Alta de un articulo nuevo: todavia no hay id al que subir, asi que las fotos elegidas se
  // guardan en memoria con su vista previa y se suben al crear el articulo (DemoPV#pendingImages).
  const [pendientes, setPendientes] = useState([]);
  const [modalAjuste, setModalAjuste] = useState(null);
  const [ajusteDelta, setAjusteDelta] = useState(1);
  const [ajusteRazon, setAjusteRazon] = useState('');
  const [nuevaCategoria, setNuevaCategoria] = useState('');
  const [modalOtrasSucursales, setModalOtrasSucursales] = useState(null);
  const [buscandoOtrasSucursales, setBuscandoOtrasSucursales] = useState(false);
  const { notify, confirmDialog } = useNotify();
  const { hasPermiso, isSupervisor, isSuperAdmin } = useAuth();
  const puedeCrear = hasPermiso('INVENTARIO_CREAR');
  const puedeEditar = hasPermiso('INVENTARIO_EDITAR');
  const puedeAjustar = hasPermiso('INVENTARIO_ENTRADA') || hasPermiso('INVENTARIO_AJUSTE_NEGATIVO');
  // Solo un Dueno/SUPER_ADMIN ve todas las sucursales a la vez (ver TenantScope#sucursalesPermitidas):
  // un Encargado/Recepcion ya queda limitado a la suya por su sesion, sin necesitar este filtro.
  const veTodasLasSucursales = isSupervisor || isSuperAdmin;

  useEffect(() => {
    loadCategorias();
    disciplinasApi.listDisciplinasActivas().then(({ data }) => setDisciplinas(data.data));
    if (veTodasLasSucursales) {
      sucursalesApi.listSucursalesActivas().then(({ data }) => setSucursales(data.data));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, page, categoriaFiltro, soloStockBajo, sucursalFiltro, size]);

  function load() {
    inventarioApi.listArticulos(q, page, size, categoriaFiltro, soloStockBajo, sucursalFiltro).then(({ data }) => setPageData(data.data));
  }

  async function handleBuscarOtrasSucursales(a) {
    setBuscandoOtrasSucursales(true);
    setModalOtrasSucursales({ nombre: a.nombre, resultados: null });
    try {
      const { data } = await inventarioApi.buscarEnOtrasSucursales(a.nombre);
      setModalOtrasSucursales({ nombre: a.nombre, resultados: data.data });
    } catch {
      setModalOtrasSucursales({ nombre: a.nombre, resultados: [] });
    } finally {
      setBuscandoOtrasSucursales(false);
    }
  }

  async function handleScan(e) {
    if (e.key !== 'Enter' || !scanCode.trim()) return;
    try {
      const { data } = await inventarioApi.buscarArticuloPorCodigoBarras(scanCode.trim());
      if (data.data) {
        openEdit(data.data);
        notify(`Articulo encontrado: ${data.data.nombre}`, 'success');
      } else {
        notify('Ningun articulo tiene ese codigo de barras', 'error');
      }
    } catch {
      notify('Ningun articulo tiene ese codigo de barras', 'error');
    } finally {
      setScanCode('');
    }
  }
  function loadCategorias() {
    inventarioApi.listCategoriasInventario().then(({ data }) => setCategorias(data.data));
  }
  function loadImagenes(articuloId) {
    inventarioApi.listImagenesArticulo(articuloId).then(({ data }) => setImagenes(data.data));
  }

  function limpiarPendientes() {
    setPendientes((prev) => { prev.forEach((p) => URL.revokeObjectURL(p.preview)); return []; });
  }

  function openCreate() {
    setForm({ ...emptyForm, sucursalId: sucursalFiltro || '' });
    setImagenes([]);
    limpiarPendientes();
    setModal({ editing: null });
  }
  function openEdit(a) {
    setForm({
      sucursalId: a.sucursalId || '',
      categoriaIds: a.categoriaIds ? [...a.categoriaIds] : [], nombre: a.nombre, tipo: a.tipo, codigoBarras: a.codigoBarras || '',
      stock: a.stock, stockMinimo: a.stockMinimo, costo: a.costo ?? '', precioVenta: a.precioVenta ?? '',
      vendible: a.vendible, reservable: a.reservable, descuentoApartadoPorcentaje: a.descuentoApartadoPorcentaje ?? '',
      descuentoMaximoMonto: a.descuentoMaximoMonto ?? '', descuentoMaximoPorcentaje: a.descuentoMaximoPorcentaje ?? '',
      disciplinaIds: a.disciplinaIds || [],
    });
    setModal({ editing: a.id });
    loadImagenes(a.id);
  }

  function toggleDisciplina(id) {
    setForm((f) => ({ ...f, disciplinaIds: f.disciplinaIds.includes(id) ? f.disciplinaIds.filter((x) => x !== id) : [...f.disciplinaIds, id] }));
  }

  function toggleCategoria(id) {
    setForm((f) => ({ ...f, categoriaIds: f.categoriaIds.includes(id) ? f.categoriaIds.filter((x) => x !== id) : [...f.categoriaIds, id] }));
  }

  async function handleCrearCategoria() {
    if (!nuevaCategoria.trim()) return;
    if (!(await confirmarGuardado(confirmDialog, { editando: false, que: 'la categoría', nombre: nuevaCategoria }))) return;
    try {
      const { data } = await inventarioApi.createCategoriaInventario({ nombre: nuevaCategoria });
      setNuevaCategoria('');
      loadCategorias();
      setForm((f) => ({ ...f, categoriaIds: [...f.categoriaIds, data.data.id] }));
    } catch (err) {
      notify(err.response?.data?.message || 'No se pudo crear la categoria', 'error');
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!form.nombre.trim()) {
      notify('El nombre es obligatorio', 'error');
      return;
    }
    if (!modal.editing && veTodasLasSucursales && !form.sucursalId) {
      notify('Selecciona la sucursal para este articulo', 'error');
      return;
    }
    const payload = {
      ...form,
      sucursalId: form.sucursalId || null,
      stock: Number(form.stock),
      stockMinimo: Number(form.stockMinimo),
      costo: form.costo === '' ? null : Number(form.costo),
      precioVenta: form.precioVenta === '' ? null : Number(form.precioVenta),
      descuentoApartadoPorcentaje: form.descuentoApartadoPorcentaje === '' ? null : Number(form.descuentoApartadoPorcentaje),
      descuentoMaximoMonto: form.descuentoMaximoMonto === '' ? null : Number(form.descuentoMaximoMonto),
      descuentoMaximoPorcentaje: form.descuentoMaximoPorcentaje === '' ? null : Number(form.descuentoMaximoPorcentaje),
    };
    if (!(await confirmarGuardado(confirmDialog, { editando: !!modal.editing, que: 'el artículo', nombre: form.nombre }))) return;
    try {
      if (modal.editing) {
        await inventarioApi.updateArticulo(modal.editing, payload);
        notify('Articulo actualizado', 'success');
        setModal(null);
      } else {
        const { data } = await inventarioApi.createArticulo(payload);
        const id = data.data.id;
        let fallidas = 0;
        for (const p of pendientes) {
          try {
            await inventarioApi.subirImagenArticulo(id, p.file);
          } catch {
            fallidas++;
          }
        }
        limpiarPendientes();
        if (fallidas > 0) {
          notify(`Artículo creado, pero ${fallidas === 1 ? 'una foto no se pudo subir' : `${fallidas} fotos no se pudieron subir`}. Puedes agregarlas al editarlo.`, 'error');
          setModal({ editing: id });
          loadImagenes(id);
        } else {
          notify('Artículo creado', 'success');
          setModal(null);
        }
      }
      load();
    } catch (err) {
      notify(err.response?.data?.message || 'No se pudo guardar el articulo', 'error');
    }
  }

  async function handleSubirImagen(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!(await confirmarAccion(confirmDialog, `¿Agregar la foto "${file.name}" a "${form.nombre}"?`))) {
      e.target.value = '';
      return;
    }
    setSubiendoImagen(true);
    try {
      await inventarioApi.subirImagenArticulo(modal.editing, await prepararImagen(file));
      loadImagenes(modal.editing);
      load();
    } catch (err) {
      notify(errorSubirImagen(err, 'No se pudo subir la foto'), 'error');
    } finally {
      setSubiendoImagen(false);
      e.target.value = '';
    }
  }

  async function elegirPendiente(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const listo = await prepararImagen(file);
      setPendientes((prev) => (prev.length >= MAXIMO_FOTOS ? prev : [...prev, { file: listo, preview: URL.createObjectURL(listo) }]));
    } catch (err) {
      notify(errorSubirImagen(err), 'error');
    }
  }

  function quitarPendiente(i) {
    setPendientes((prev) => {
      URL.revokeObjectURL(prev[i].preview);
      return prev.filter((_, idx) => idx !== i);
    });
  }

  async function marcarPrincipal(imagenId) {
    if (!(await confirmarAccion(confirmDialog, '¿Usar esta foto como la principal del artículo?'))) return;
    await inventarioApi.marcarImagenPrincipal(modal.editing, imagenId);
    loadImagenes(modal.editing);
    load();
  }

  async function eliminarImagen(imagenId) {
    const ok = await confirmDialog('Quitar esta foto?', { danger: true });
    if (!ok) return;
    await inventarioApi.eliminarImagenArticulo(modal.editing, imagenId);
    loadImagenes(modal.editing);
    load();
  }

  async function handleDeactivate(a) {
    const ok = await confirmDialog(`Desactivar "${a.nombre}"?`, { danger: true });
    if (!ok) return;
    await inventarioApi.deactivateArticulo(a.id);
    notify('Articulo desactivado', 'success');
    load();
  }

  async function handleAjuste(e) {
    e.preventDefault();
    const delta = Number(ajusteDelta);
    if (!(await confirmarAccion(confirmDialog,
      `¿${delta >= 0 ? 'Sumar' : 'Restar'} ${Math.abs(delta)} pieza(s) al stock de "${modalAjuste.nombre}"?`,
      { title: 'Confirmar ajuste de stock', confirmLabel: 'Sí, ajustar' }))) return;
    try {
      await inventarioApi.ajustarStock(modalAjuste.id, delta, ajusteRazon);
      notify('Stock actualizado', 'success');
      setModalAjuste(null);
      setAjusteDelta(1);
      setAjusteRazon('');
      load();
    } catch (err) {
      notify(err.response?.data?.message || 'No se pudo ajustar el stock', 'error');
    }
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-xl font-bold text-gray-800">Inventario</h1>
        {tab === 'articulos' && puedeCrear && <button className="btn-primary" onClick={openCreate}>+ Nuevo articulo</button>}
      </div>

      <div className="flex gap-1 mb-6 border-b border-gray-200">
        {[{ id: 'articulos', label: 'Artículos' }, { id: 'faltantes', label: 'Faltantes por ingresar' }, { id: 'movimientos', label: 'Movimientos' }].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={'px-4 py-2 text-sm font-medium -mb-px border-b-2 transition-colors ' +
              (tab === t.id ? 'border-brand-600 text-brand-700' : 'border-transparent text-gray-500 hover:text-gray-700')}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'movimientos' && (
        <MovimientosInventario sucursales={sucursales} veTodasLasSucursales={veTodasLasSucursales} />
      )}

      {tab === 'faltantes' && (
        <FaltantesPorIngresar
          sucursales={sucursales}
          veTodasLasSucursales={veTodasLasSucursales}
          puedeIngresar={hasPermiso('INVENTARIO_ENTRADA')}
          onIngresado={load}
        />
      )}

      {tab === 'articulos' && (
      <>
      <div className="relative mb-4 max-w-md">
        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 text-sm pointer-events-none">📷</span>
        <input
          className="input pl-9"
          placeholder="Escanear codigo de barras (busca y abre el articulo)"
          value={scanCode}
          onChange={(e) => setScanCode(e.target.value)}
          onKeyDown={handleScan}
        />
      </div>

      <div className="flex flex-wrap gap-3 mb-4 items-center">
        <input className="input flex-1 min-w-[220px]" placeholder="Buscar por nombre o codigo..." value={q}
          onChange={(e) => { setPage(0); setQ(e.target.value); }} />
        <select className="input w-52" value={categoriaFiltro} onChange={(e) => { setPage(0); setCategoriaFiltro(e.target.value); }}>
          <option value="">Todas las categorias</option>
          {categorias.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
        </select>
        {veTodasLasSucursales && (
          <select className="input w-52" value={sucursalFiltro} onChange={(e) => { setPage(0); setSucursalFiltro(e.target.value); }}>
            <option value="">Todas las sucursales</option>
            {sucursales.map((s) => <option key={s.id} value={s.id}>{s.nombre}</option>)}
          </select>
        )}
        <button
          type="button"
          className={'px-3 py-2 rounded-lg text-sm font-medium border transition-colors ' +
            (soloStockBajo ? 'bg-red-600 text-white border-red-600' : 'bg-white text-gray-600 border-gray-300 hover:bg-gray-50')}
          onClick={() => { setPage(0); setSoloStockBajo((v) => !v); }}
        >
          ⚠️ Stock bajo
        </button>
        {(q || categoriaFiltro || soloStockBajo || sucursalFiltro) && (
          <button type="button" className="btn-secondary text-sm" onClick={() => { setPage(0); setQ(''); setCategoriaFiltro(''); setSoloStockBajo(false); setSucursalFiltro(''); }}>
            Limpiar filtros
          </button>
        )}
      </div>

      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-gray-500 border-b border-gray-100">
              <th className="py-2">Articulo</th>
              {veTodasLasSucursales && <th>Sucursal</th>}
              <th>Tipo</th>
              <th>Disciplinas</th>
              <th>Stock</th>
              <th>Tienda</th>
              <th>Apartable</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {pageData.content.map((a) => {
              const agregada = a.sucursalId == null;
              return (
              <tr key={a.id ?? `agregado-${a.nombre}`} className={'border-b border-gray-50 ' + (a.stock <= a.stockMinimo ? 'bg-red-50/50' : '')}>
                <td className="py-2 font-medium text-gray-800">{a.nombre}</td>
                {veTodasLasSucursales && (
                  <td className="text-gray-600">
                    {agregada ? <span className="text-brand-700 font-medium">Todas ({a.sucursalesCount})</span> : a.sucursalNombre}
                  </td>
                )}
                <td className="text-gray-600">{a.tipo}</td>
                <td className="text-gray-600">{a.disciplinaNombres?.join(', ') || '-'}</td>
                <td className={a.stock <= a.stockMinimo ? 'text-red-600 font-medium' : 'text-gray-700'}>{a.stock}</td>
                <td>{a.vendible ? <span className="text-emerald-600">Si · ${a.precioVenta ?? 0}</span> : <span className="text-gray-400">No</span>}</td>
                <td>{a.reservable ? <span className="text-emerald-600">Si</span> : <span className="text-gray-400">No</span>}</td>
                <td className="text-right whitespace-nowrap">
                  {agregada ? (
                    <span className="text-xs text-gray-400">Elige una sucursal para editar</span>
                  ) : (
                    <div className="inline-flex gap-1.5 justify-end">
                      {!veTodasLasSucursales && a.stock === 0 && (
                        <IconButton icon={SearchIcon} label="Buscar en otras sucursales" variant="warning" onClick={() => handleBuscarOtrasSucursales(a)} />
                      )}
                      {puedeAjustar && <IconButton icon={SlidersIcon} label="Ajustar existencias" variant="primary" onClick={() => setModalAjuste(a)} />}
                      {puedeEditar && <IconButton icon={PencilIcon} label="Editar" variant="primary" onClick={() => openEdit(a)} />}
                      {puedeEditar && <IconButton icon={ArchiveIcon} label="Desactivar" variant="danger" onClick={() => handleDeactivate(a)} />}
                    </div>
                  )}
                </td>
              </tr>
              );
            })}
            {pageData.content.length === 0 && (
              <tr><td colSpan={veTodasLasSucursales ? 8 : 7} className="py-6 text-center text-gray-400">Sin resultados</td></tr>
            )}
          </tbody>
        </table>
        <Pagination
          page={page} totalPages={pageData.totalPages} onChange={setPage}
          size={size} onSizeChange={(n) => { setPage(0); setSize(n); }} totalElements={pageData.totalElements}
        />
      </div>
      </>
      )}

      {modal && (
        <Modal title={modal.editing ? 'Editar articulo' : 'Nuevo articulo'} onClose={() => setModal(null)} wide>
          <form onSubmit={handleSubmit} className="space-y-3">
            {modal.editing && veTodasLasSucursales && (
              <p className="text-xs text-gray-500">Sucursal: <strong>{form.sucursalId ? sucursales.find((s) => String(s.id) === String(form.sucursalId))?.nombre : '-'}</strong> (no se puede cambiar de sucursal)</p>
            )}
            {!modal.editing && veTodasLasSucursales && !sucursalFiltro && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Sucursal</label>
                <select className="input" value={form.sucursalId} onChange={(e) => setForm({ ...form, sucursalId: e.target.value })}>
                  <option value="">Selecciona una sucursal...</option>
                  {sucursales.map((s) => <option key={s.id} value={s.id}>{s.nombre}</option>)}
                </select>
              </div>
            )}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Nombre</label>
                <input maxLength={150} className="input" value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Tipo</label>
                <select className="input" value={form.tipo} onChange={(e) => setForm({ ...form, tipo: e.target.value })}>
                  <option value="EQUIPO">Equipo / herramienta</option>
                  <option value="ROPA">Ropa</option>
                  <option value="CONSUMIBLE">Consumible</option>
                  <option value="OTRO">Otro</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Fotos (hasta {MAXIMO_FOTOS}, se ven en la tienda/apartados en linea)</label>
              {modal.editing ? (
                <div className="flex flex-wrap gap-2">
                  {imagenes.map((img) => (
                    <div key={img.id} className="relative w-20 h-20 rounded-lg overflow-hidden group border border-gray-200">
                      <img src={img.ruta} alt="" className="w-full h-full object-cover" />
                      {img.esPrincipal && (
                        <span className="absolute top-0 left-0 bg-brand-600 text-white text-[10px] px-1 rounded-br">Portada</span>
                      )}
                      <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 flex flex-col items-center justify-center gap-1 transition-opacity">
                        {!img.esPrincipal && (
                          <button type="button" className="text-white text-[10px]" onClick={() => marcarPrincipal(img.id)}>⭐ Portada</button>
                        )}
                        <button type="button" className="text-white text-[10px]" onClick={() => eliminarImagen(img.id)}>✕ Quitar</button>
                      </div>
                    </div>
                  ))}
                  {imagenes.length < MAXIMO_FOTOS && (
                    <label className="w-20 h-20 rounded-lg border-2 border-dashed border-gray-300 flex items-center justify-center cursor-pointer text-gray-400 hover:border-brand-400 hover:text-brand-500 text-xs text-center">
                      {subiendoImagen ? '...' : '+ Foto'}
                      <input type="file" accept={TIPOS_IMAGEN} className="hidden" onChange={handleSubirImagen} disabled={subiendoImagen} />
                    </label>
                  )}
                </div>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {pendientes.map((p, i) => (
                    <div key={p.preview} className="relative w-20 h-20 rounded-lg overflow-hidden group border border-gray-200">
                      <img src={p.preview} alt="" className="w-full h-full object-cover" />
                      {i === 0 && <span className="absolute top-0 left-0 bg-brand-600 text-white text-[10px] px-1 rounded-br">Portada</span>}
                      <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                        <button type="button" className="text-white text-[10px]" onClick={() => quitarPendiente(i)}>✕ Quitar</button>
                      </div>
                    </div>
                  ))}
                  {pendientes.length < MAXIMO_FOTOS && (
                    <label className="w-20 h-20 rounded-lg border-2 border-dashed border-gray-300 flex items-center justify-center cursor-pointer text-gray-400 hover:border-brand-400 hover:text-brand-500 text-xs text-center">
                      + Foto
                      <input type="file" accept={TIPOS_IMAGEN} className="hidden" onChange={elegirPendiente} />
                    </label>
                  )}
                </div>
              )}
              <p className="text-xs text-gray-400 mt-1">PNG, JPG o WEBP de hasta {MAX_IMAGE_MB} MB; las fotos grandes se reducen solas antes de subirse.{!modal.editing && ' Se suben al guardar el artículo.'}</p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Categorias (una o varias)</label>
                <div className="flex flex-wrap gap-2 mb-2">
                  {categorias.map((c) => (
                    <button type="button" key={c.id} onClick={() => toggleCategoria(c.id)}
                      className={'px-3 py-1 rounded-full text-xs border ' + (form.categoriaIds.includes(c.id) ? 'bg-brand-600 text-white border-brand-600' : 'bg-white text-gray-600 border-gray-300')}>
                      {c.nombre}
                    </button>
                  ))}
                  {categorias.length === 0 && <p className="text-xs text-gray-400">Aun no hay categorias.</p>}
                </div>
                <div className="flex gap-2">
                  <input maxLength={100} className="input text-xs" placeholder="Nueva categoria" value={nuevaCategoria} onChange={(e) => setNuevaCategoria(e.target.value)} />
                  <button type="button" className="btn-secondary text-xs" onClick={handleCrearCategoria}>Agregar</button>
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Codigo de barras</label>
                <input maxLength={80} className="input" value={form.codigoBarras} onChange={(e) => setForm({ ...form, codigoBarras: e.target.value })} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Stock inicial</label>
                <input min="0" max="2147483647" type="number" className="input" value={form.stock} onChange={(e) => setForm({ ...form, stock: e.target.value })} disabled={!!modal.editing} />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Stock minimo</label>
                <input min="0" max="2147483647" type="number" className="input" value={form.stockMinimo} onChange={(e) => setForm({ ...form, stockMinimo: e.target.value })} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Costo</label>
                <input min="0" max="99999999.99" type="number" step="0.01" className="input" value={form.costo} onChange={(e) => setForm({ ...form, costo: e.target.value })} />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Precio de venta</label>
                <input min="0" max="99999999.99" type="number" step="0.01" className="input" value={form.precioVenta} onChange={(e) => setForm({ ...form, precioVenta: e.target.value })} />
              </div>
            </div>
            <CamposTopeDescuento porPieza monto={form.descuentoMaximoMonto} porcentaje={form.descuentoMaximoPorcentaje}
              onChange={({ monto, porcentaje }) => setForm({ ...form, descuentoMaximoMonto: monto, descuentoMaximoPorcentaje: porcentaje })} />
            <label className="flex items-center gap-2 text-sm text-gray-700">
              <input type="checkbox" checked={form.vendible} onChange={(e) => setForm({ ...form, vendible: e.target.checked })} />
              Mostrar en la tienda / catalogo publico
            </label>
            <label className="flex items-center gap-2 text-sm text-gray-700">
              <input type="checkbox" checked={form.reservable} onChange={(e) => setForm({ ...form, reservable: e.target.checked })} />
              Se puede apartar desde la tienda en linea
            </label>
            {form.reservable && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Descuento publico por apartado (%, opcional)</label>
                <input type="number" step="0.01" min="0" max="100" className="input" value={form.descuentoApartadoPorcentaje}
                  disabled={!hasPermiso('DESCUENTOS_CONFIGURAR')} title="Debe caber en el descuento maximo del articulo"
                  onChange={(e) => setForm({ ...form, descuentoApartadoPorcentaje: e.target.value })} />
              </div>
            )}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Disciplinas relacionadas</label>
              <div className="flex flex-wrap gap-2">
                {disciplinas.map((d) => (
                  <button type="button" key={d.id} onClick={() => toggleDisciplina(d.id)}
                    className={'px-3 py-1 rounded-full text-xs border ' + (form.disciplinaIds.includes(d.id) ? 'bg-brand-600 text-white border-brand-600' : 'bg-white text-gray-600 border-gray-300')}>
                    {d.icono} {d.nombre}
                  </button>
                ))}
              </div>
            </div>
            <button className="btn-primary w-full mt-2">{modal.editing ? 'Guardar cambios' : 'Crear articulo'}</button>
          </form>
        </Modal>
      )}

      {modalAjuste && (
        <Modal title={`Ajustar stock — ${modalAjuste.nombre}`} onClose={() => setModalAjuste(null)}>
          <form onSubmit={handleAjuste} className="space-y-3">
            <p className="text-sm text-gray-500">Stock actual: <strong>{modalAjuste.stock}</strong></p>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Cantidad (usa negativo para restar)</label>
              <input min="-2147483648" max="2147483647" type="number" className="input" value={ajusteDelta} onChange={(e) => setAjusteDelta(e.target.value)} />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Razon</label>
              <input maxLength={300} className="input" value={ajusteRazon} onChange={(e) => setAjusteRazon(e.target.value)} placeholder="Compra, perdida, prestamo..." />
            </div>
            <p className="text-sm text-gray-600">Nuevo stock: <strong>{modalAjuste.stock + Number(ajusteDelta || 0)}</strong></p>
            <button className="btn-primary w-full">Aplicar ajuste</button>
          </form>
        </Modal>
      )}

      {modalOtrasSucursales && (
        <Modal title={`"${modalOtrasSucursales.nombre}" en otras sucursales`} onClose={() => setModalOtrasSucursales(null)}>
          <p className="text-xs text-gray-500 mb-3">Solo informativo -- no se puede vender ni ajustar desde aqui, pasa por esa sucursal para recogerlo.</p>
          {buscandoOtrasSucursales ? (
            <p className="text-sm text-gray-400">Buscando...</p>
          ) : modalOtrasSucursales.resultados?.length ? (
            <div className="space-y-2">
              {modalOtrasSucursales.resultados.map((r) => (
                <div key={r.articuloId} className="flex items-center justify-between text-sm border-b border-gray-50 pb-2">
                  <span className="text-gray-700">{r.sucursalNombre}</span>
                  <span className="text-emerald-600 font-medium">{r.stock} en existencia</span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-gray-400">Ninguna otra sucursal tiene existencia de este articulo.</p>
          )}
        </Modal>
      )}
    </div>
  );
}
