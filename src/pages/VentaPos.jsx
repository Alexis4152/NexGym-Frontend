import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import * as inventarioApi from '../api/inventario';
import * as ventasApi from '../api/ventas';
import * as cortesCajaApi from '../api/cortesCaja';
import * as planesApi from '../api/membresiaPlanes';
import * as alumnosApi from '../api/alumnos';
import { useNotify } from '../context/NotifyContext.jsx';
import { printVentaTicket } from '../utils/printer';
import Modal from '../components/Modal.jsx';
import RegistrarMembresiaForm from '../components/RegistrarMembresiaForm.jsx';
import PanelCreditoPos, { errorCredito } from '../components/PanelCreditoPos.jsx';
import { getCentroActual } from '../api/centros';
import { describirPlan, planLleno, textoCupo } from '../utils/planes.js';
import { useAuth } from '../context/AuthContext.jsx';
import { maximoDescuento, textoTope, tieneTope } from '../utils/descuentos.js';

const SCAN_GAP_MS = 50;
const MIN_CODE_LENGTH = 3;
// Un QR de alumno leido por el lector "escribe" el token completo + Enter; un nombre
// tecleado a mano nunca llega a esta longitud (ver misma nota en Asistencia.jsx).
const LARGO_MINIMO_QR = 20;

const METODOS_PAGO = [
  { value: 'EFECTIVO', label: '💵 Efectivo' },
  { value: 'TARJETA', label: '💳 Tarjeta' },
  { value: 'TRANSFERENCIA', label: '🏦 Transfer.' },
  { value: 'OTRO', label: '🔖 Otro' },
];

// Topes iguales a los del cobro en el backend (NUMERIC(12,2) y VentaRequest.ItemRequest.cantidad).
const MAX_DINERO = 9999999999.99;
const MAX_PIEZAS = 9999999;
const TICKET_KEY = 'nexorasport_pos_tipo_ticket';
const fmt = (n) => `$${Number(n || 0).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** Tope absoluto de piezas de una linea: nunca mas de MAX_PIEZAS ni un importe mayor a MAX_DINERO (DemoPV#hardMaxQty). */
function topePiezas(item) {
  const precio = Number(item.precioUnitario) || 0;
  return precio > 0 ? Math.min(MAX_PIEZAS, Math.floor(MAX_DINERO / precio)) : MAX_PIEZAS;
}

const TIPOS_TICKET = [
  { value: 'NINGUNO', label: 'Sin ticket' },
  { value: 'FISICO', label: '🖨️ Fisico' },
  { value: 'DIGITAL', label: '📧 Digital' },
  { value: 'AMBOS', label: '🖨️📧 Ambos' },
];

function lineGross(item) {
  return item.precioUnitario * item.cantidad;
}
function lineDescuento(item) {
  const d = Number(item.descuento || 0);
  // Nunca pasa del tope del articulo (el backend lo valida de nuevo).
  return Math.min(Math.max(d, 0), maximoDescuento(item.precioUnitario, item.cantidad, item.descuentoMaximoMonto, item.descuentoMaximoPorcentaje));
}
function lineSubtotal(item) {
  return lineGross(item) - lineDescuento(item);
}

export default function VentaPos() {
  const [tab, setTab] = useState('productos');
  const { hasPermiso, actingSucursalId } = useAuth();
  const puedeDescontar = hasPermiso('DESCUENTOS_APLICAR');
  const [planes, setPlanes] = useState([]);
  const [planSeleccionado, setPlanSeleccionado] = useState(null);
  const [modalRegistrarMembresia, setModalRegistrarMembresia] = useState(false);
  const [successMembresia, setSuccessMembresia] = useState(null);
  const [corteAbierto, setCorteAbierto] = useState(null);
  const [loadingCorte, setLoadingCorte] = useState(true);
  // Se vende el inventario de la sucursal de la caja del corte abierto (o, sin corte, la
  // sucursal activa). Sin esto un dueño veia el inventario sumado de todas sus sucursales.
  const sucursalVenta = corteAbierto?.cajaSucursalId ?? actingSucursalId ?? '';
  // Creditos (fiado): con el modulo activo en el centro, "Otro" se vuelve "Credito" (solo para
  // quien tiene permiso de otorgarlo). Se vuelve a leer si cambian la configuracion del centro.
  const [creditosActivo, setCreditosActivo] = useState(false);
  useEffect(() => {
    const cargar = () => getCentroActual().then(({ data }) => setCreditosActivo(!!data.data?.creditosActivo)).catch(() => {});
    cargar();
    window.addEventListener('centro-actualizado', cargar);
    return () => window.removeEventListener('centro-actualizado', cargar);
  }, []);
  const CREDITO_VACIO = { qr: '', cuenta: null, abono: '', metodoAbono: 'EFECTIVO', recibido: '' };
  const [credito, setCredito] = useState(CREDITO_VACIO);
  const metodosPago = creditosActivo
    ? [...METODOS_PAGO.filter((m) => m.value !== 'OTRO'), ...(hasPermiso('CREDITOS_OTORGAR') ? [{ value: 'CREDITO', label: '📒 Crédito' }] : [])]
    : METODOS_PAGO;
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  // Texto con el que se pidieron los resultados que se ven: si no coincide con lo escrito, la
  // lista todavia es la de la busqueda anterior (la nueva sale 250 ms despues).
  const [resultsQuery, setResultsQuery] = useState(null);
  const [highlighted, setHighlighted] = useState(0);
  const [categorias, setCategorias] = useState([]);
  const [categoriaId, setCategoriaId] = useState('');
  // Se incrementa al hacer click en un chip de categoria (incluso el que ya esta activo)
  // para forzar una recarga del catalogo, igual que en DemoPV.
  const [browseRefresh, setBrowseRefresh] = useState(0);
  // 'list': fila de texto. 'images': cuadricula con la imagen del articulo (usa
  // ArticuloInventarioDto.imagenUrl, ya existente). Se recuerda entre sesiones.
  const [viewMode, setViewMode] = useState(() => localStorage.getItem('nexorasport_pos_view_mode') || 'list');
  const [cart, setCart] = useState([]);
  const [metodoPago, setMetodoPago] = useState('EFECTIVO');
  const [montoRecibido, setMontoRecibido] = useState('');
  const [clienteNombre, setClienteNombre] = useState('');
  const [clienteEmail, setClienteEmail] = useState('');
  // El tipo de ticket se recuerda entre ventas (y entre sesiones de esta caja), como en DemoPV.
  const [tipoTicket, setTipoTicketState] = useState(() => {
    const guardado = localStorage.getItem(TICKET_KEY);
    return TIPOS_TICKET.some((t) => t.value === guardado) ? guardado : 'NINGUNO';
  });
  function setTipoTicket(valor) {
    setTipoTicketState(valor);
    localStorage.setItem(TICKET_KEY, valor);
  }
  // "Sumar billetes": cada boton suma un billete a lo recibido (paga con varios billetes).
  const [sumarBilletes, setSumarBilletes] = useState(false);
  // Ticket, cliente y correo van plegados en "Mas opciones": son opcionales y empujaban el
  // metodo de pago y el monto fuera de la pantalla.
  const [masOpciones, setMasOpciones] = useState(false);
  const [loading, setLoading] = useState(false);
  // Ultima venta cobrada: aviso arriba del carrito (folio, cambio, reimprimir) SIN bloquear el
  // POS; se quita al agregar el primer producto de la siguiente venta o con su ✕.
  const [success, setSuccess] = useState(null);
  const [printing, setPrinting] = useState(false);
  const searchInputRef = useRef(null);
  const scanBufferRef = useRef('');
  const scanLastTimeRef = useRef(0);
  const { notify, confirmDialog } = useNotify();
  // Un solo aviso de descuento aunque se siga tecleando: el mismo mensaje no se repite en 3 s.
  const ultimoAvisoDescuento = useRef({ msg: '', at: 0 });

  // El aviso de la venta anterior se quita solo en cuanto empieza la siguiente.
  useEffect(() => { if (cart.length > 0) setSuccess(null); }, [cart.length]);

  useEffect(() => {
    cargarCorte();
    inventarioApi.listCategoriasInventario().then(({ data }) => setCategorias(data.data));
    planesApi.listMembresiaPlanesActivos().then(({ data }) => setPlanes(data.data));
  }, []);

  function handleMembresiaRegistrada(membresia) {
    setModalRegistrarMembresia(false);
    setPlanSeleccionado(null);
    setSuccessMembresia(membresia);
  }

  function nuevaMembresia() {
    setSuccessMembresia(null);
  }

  async function handleClienteKeyDown(e) {
    if (e.key !== 'Enter' || clienteNombre.trim().length < LARGO_MINIMO_QR) return;
    e.preventDefault();
    try {
      const { data } = await alumnosApi.buscarAlumnoPorQr(clienteNombre.trim());
      setClienteNombre(data.data.nombre);
      if (data.data.email) setClienteEmail(data.data.email);
      notify(`Cliente identificado: ${data.data.nombre}`, 'success');
    } catch {
      notify('Ningun alumno tiene ese codigo QR', 'error');
    }
  }

  function seleccionarPlanPos(p) {
    if (planLleno(p)) {
      notify('Este plan ya alcanzo su cupo maximo de alumnos', 'error');
      return;
    }
    setPlanSeleccionado(p);
  }

  function cargarCorte() {
    setLoadingCorte(true);
    cortesCajaApi.getCorteAbierto()
      .then(({ data }) => setCorteAbierto(data.data))
      .finally(() => setLoadingCorte(false));
  }

  // Busqueda/catalogo con debounce: con texto se piden hasta 8 (autocompletar); sin
  // texto se navega el catalogo completo (hasta 50), opcionalmente filtrado por
  // categoria -- igual que el punto de venta de DemoPV.
  useEffect(() => {
    const t = setTimeout(() => {
      inventarioApi.listArticulos(query, 0, query.trim() ? 8 : 50, categoriaId, false, sucursalVenta).then(({ data }) => {
        // Sin sucursal (dueño sin sucursal elegida) el inventario llega sumado entre sucursales,
        // con id vacio: esas filas no son un articulo que se pueda vender.
        setResults(data.data.content.filter((a) => a.vendible && a.activo && a.id != null));
        setResultsQuery(query.trim());
        setHighlighted(0);
      });
    }, 250);
    return () => clearTimeout(t);
  }, [query, categoriaId, browseRefresh, sucursalVenta]);

  function selectCategory(id) {
    setCategoriaId(id);
    setBrowseRefresh((n) => n + 1);
    searchInputRef.current?.focus();
  }

  function changeViewMode(mode) {
    setViewMode(mode);
    localStorage.setItem('nexorasport_pos_view_mode', mode);
  }

  // Deteccion de escaneo: un lector de codigo de barras "escribe" muy rapido y termina con Enter
  useEffect(() => {
    function onKeyDown(e) {
      if (successMembresia || tab !== 'productos' || e.ctrlKey || e.metaKey || e.altKey) return;
      // Cualquier campo de texto enfocado (busqueda de producto, cliente, monto...)
      // maneja su propio Enter -- el listener global solo debe actuar cuando el foco
      // esta "suelto" (nada que escriba), si no compite con el campo Cliente/QR de abajo.
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      const now = Date.now();
      if (e.key === 'Enter') {
        const gap = now - scanLastTimeRef.current;
        const buffer = scanBufferRef.current;
        scanBufferRef.current = '';
        if (buffer.length >= MIN_CODE_LENGTH && gap < SCAN_GAP_MS) {
          buscarPorCodigo(buffer);
        }
        return;
      }
      if (e.key.length === 1) {
        scanBufferRef.current += e.key;
        scanLastTimeRef.current = now;
      }
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [successMembresia, tab]); // eslint-disable-line react-hooks/exhaustive-deps

  async function buscarPorCodigo(codigo) {
    try {
      const { data } = await inventarioApi.buscarArticuloPorCodigoBarras(codigo, sucursalVenta);
      if (data.data) {
        addToCart(data.data);
      } else {
        notify(`Codigo "${codigo}" no encontrado`, 'error');
      }
    } catch {
      notify(`Codigo "${codigo}" no encontrado`, 'error');
    }
  }

  function handleSearchKeyDown(e) {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlighted((h) => Math.min(h + 1, results.length - 1));
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlighted((h) => Math.max(h - 1, 0));
      return;
    }
    if (e.key === 'Escape') {
      setResults([]);
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      const texto = query.trim();
      if (!texto) {
        if (results[highlighted]) addToCart(results[highlighted]);
        return;
      }
      // Con la lista todavia de la busqueda anterior (se dio Enter antes de que llegara la
      // nueva) NO se toma de ahi: se agregaba el producto anterior. Se busca lo escrito.
      const vigentes = resultsQuery === texto ? results : null;
      const porTexto = async () => {
        if (vigentes) return vigentes[highlighted] || null;
        const { data } = await inventarioApi.listArticulos(texto, 0, 8, categoriaId, false, sucursalVenta);
        return data.data.content.find((a) => a.vendible && a.activo && a.id != null) || null;
      };
      (async () => {
        try {
          if (!texto.includes(' ')) {
            const { data } = await inventarioApi.buscarArticuloPorCodigoBarras(texto, sucursalVenta);
            if (data.data) { addToCart(data.data); return; }
          }
        } catch { /* no es un codigo: se busca por nombre */ }
        try {
          const articulo = await porTexto();
          if (articulo) addToCart(articulo);
          else notify(`No se encontró "${texto}"`, 'error');
        } catch {
          notify('No se pudo buscar el producto', 'error');
        }
      })();
    }
  }

  function addToCart(articulo) {
    if (articulo.id == null) {
      notify('Elige la sucursal en la que vendes para agregar productos', 'error');
      return;
    }
    if (articulo.stock <= 0) {
      notify(`"${articulo.nombre}" no tiene stock disponible`, 'error');
      return;
    }
    setCart((prev) => {
      const existente = prev.find((i) => i.articuloId === articulo.id);
      if (existente) {
        if (existente.cantidad + 1 > articulo.stock) {
          notify(`Ya tienes el maximo disponible de "${articulo.nombre}" en el carrito`, 'error');
          return prev;
        }
        if (existente.cantidad + 1 > topePiezas(existente)) {
          notify(`La cantidad máxima de "${articulo.nombre}" es ${topePiezas(existente).toLocaleString('es-MX')} piezas`, 'error');
          return prev;
        }
        return prev.map((i) => (i.articuloId === articulo.id ? { ...i, cantidad: i.cantidad + 1 } : i));
      }
      return [...prev, {
        articuloId: articulo.id, nombre: articulo.nombre, precioUnitario: Number(articulo.precioVenta || 0),
        cantidad: 1, stock: articulo.stock, descuento: 0,
        descuentoMaximoMonto: articulo.descuentoMaximoMonto, descuentoMaximoPorcentaje: articulo.descuentoMaximoPorcentaje,
      }];
    });
    notify(`"${articulo.nombre}" agregado`, 'success');
    // Solo se limpia la busqueda por texto: navegando por categoria (sin texto) el
    // catalogo debe permanecer visible tras agregar, igual que en DemoPV.
    if (query.trim()) {
      setQuery('');
      setResults([]);
    }
    searchInputRef.current?.focus();
  }

  function updateCantidad(articuloId, nuevaCantidad) {
    const linea = cart.find((i) => i.articuloId === articuloId);
    if (linea && nuevaCantidad > topePiezas(linea) && topePiezas(linea) < linea.stock) {
      notify(`La cantidad máxima de "${linea.nombre}" es ${topePiezas(linea).toLocaleString('es-MX')} piezas`, 'error');
    }
    setCart((prev) => prev.map((i) => {
      if (i.articuloId !== articuloId) return i;
      const cantidad = Math.max(1, Math.min(nuevaCantidad, i.stock, topePiezas(i)));
      return { ...i, cantidad };
    }));
  }

  function avisarDescuentoUnaVez(msg) {
    const ahora = Date.now();
    if (ultimoAvisoDescuento.current.msg === msg && ahora - ultimoAvisoDescuento.current.at < 3000) return;
    ultimoAvisoDescuento.current = { msg, at: ahora };
    notify(msg, 'error');
  }

  // Si pasa del tope se ajusta al maximo y se avisa una sola vez (DemoPV#notifyDiscountOnce).
  // El aviso va fuera de setCart: dentro del actualizador React lo puede ejecutar dos veces.
  function updateDescuento(articuloId, valor) {
    const item = cart.find((i) => i.articuloId === articuloId);
    if (!item) return;
    let descuento = valor;
    const maximo = maximoDescuento(item.precioUnitario, item.cantidad, item.descuentoMaximoMonto, item.descuentoMaximoPorcentaje);
    if (Number(valor) > maximo + 0.001) {
      avisarDescuentoUnaVez(`Descuento máximo de "${item.nombre}": ${textoTope(item.descuentoMaximoMonto, item.descuentoMaximoPorcentaje, true)}. En esta línea, hasta ${fmt(maximo)}.`);
      descuento = Math.round(maximo * 100) / 100;
    }
    setCart((prev) => prev.map((i) => (i.articuloId === articuloId ? { ...i, descuento } : i)));
  }

  async function removeItem(articuloId) {
    const linea = cart.find((i) => i.articuloId === articuloId);
    const ok = await confirmDialog(`¿Quitar "${linea?.nombre || 'este artículo'}" del carrito?`, { confirmLabel: 'Sí, quitar', danger: true });
    if (!ok) return;
    setCart((prev) => prev.filter((i) => i.articuloId !== articuloId));
  }

  async function clearCart() {
    if (cart.length === 0) return;
    const ok = await confirmDialog('Vaciar el carrito?', { danger: true });
    if (!ok) return;
    setCart([]);
  }

  const subtotal = cart.reduce((sum, i) => sum + lineSubtotal(i), 0);
  const montoRecibidoNum = Number(montoRecibido || 0);
  const cambio = montoRecibidoNum - subtotal;
  const cashAmountMissing = metodoPago === 'EFECTIVO' && (montoRecibido === '' || montoRecibidoNum < subtotal);
  const digitalEmailMissing = (tipoTicket === 'DIGITAL' || tipoTicket === 'AMBOS') && !clienteEmail.trim();
  const descuentoTotal = cart.reduce((sum, i) => sum + lineDescuento(i), 0);

  function cambiarMetodo(valor) {
    setMetodoPago(valor);
    if (valor !== 'EFECTIVO') setMontoRecibido('');
  }

  // Botones de billetes para "¿Con cuanto paga?" (DemoPV#cashBills): "Exacto" + el total
  // redondeado hacia arriba a 10, 50, 100, 500 y 1000 (p. ej. $137 → 140, 150, 200, 500, 1000).
  // En "Sumar billetes" cada boton suma esa denominacion a lo ya recibido, sin pasar del tope.
  const totalRedondeado = Math.round(subtotal * 100) / 100;
  const billetes = (() => {
    if (sumarBilletes) {
      return [20, 50, 100, 200, 500, 1000].map((v) => ({
        key: `+${v}`, label: `+ $${v.toLocaleString('es-MX')}`,
        elegir: () => {
          const base = montoRecibido !== '' && Number.isFinite(montoRecibidoNum) && montoRecibidoNum >= 0 && montoRecibidoNum <= MAX_DINERO
            ? montoRecibidoNum : 0;
          const siguiente = Math.round((base + v) * 100) / 100;
          if (siguiente > MAX_DINERO) { notify('El monto recibido ya es demasiado grande', 'error'); return; }
          setMontoRecibido(String(siguiente));
        },
      }));
    }
    if (!(totalRedondeado > 0)) return [];
    const valores = new Set();
    for (const paso of [10, 50, 100, 500, 1000]) {
      let v = Math.ceil(totalRedondeado / paso) * paso;
      if (v <= totalRedondeado) v += paso;
      valores.add(v);
    }
    const sugeridos = [...valores].sort((a, b) => a - b).slice(0, 5);
    return [
      { key: 'exacto', label: 'Exacto', valor: totalRedondeado, exacto: true },
      ...sugeridos.map((v) => ({ key: String(v), label: `$${v.toLocaleString('es-MX')}`, valor: v })),
    ].map((b) => ({ ...b, elegido: montoRecibido !== '' && montoRecibidoNum === b.valor, elegir: () => setMontoRecibido(String(b.valor)) }));
  })();

  // "Mas opciones" se abre solo si alguno de sus campos tiene error, para no esconderlo.
  const masOpcionesAbierto = masOpciones || digitalEmailMissing;
  const resumenOpciones = [
    TIPOS_TICKET.find((t) => t.value === tipoTicket)?.label.replace(/^[^A-Za-zÁ-ú]+/, '') || 'Sin ticket',
    clienteNombre.trim() || 'sin cliente',
  ].join(' · ');

  async function handleCheckout() {
    if (cart.length === 0) {
      notify('Agrega al menos un articulo', 'error');
      return;
    }
    if (!corteAbierto) {
      notify('Debes abrir un corte de caja antes de vender', 'error');
      return;
    }
    if (cashAmountMissing) {
      notify('Ingresa el monto recibido en efectivo', 'error');
      return;
    }
    if (digitalEmailMissing) {
      notify('El correo del cliente es obligatorio para el ticket digital', 'error');
      return;
    }
    const esCredito = metodoPago === 'CREDITO';
    if (esCredito) {
      const err = errorCredito(credito, subtotal);
      if (err) { notify(err, 'error'); return; }
    }
    const abonoCredito = esCredito && credito.abono !== '' ? Number(credito.abono) : 0;
    const ok = await confirmDialog(esCredito
      ? `¿Vender a crédito a ${credito.cuenta.nombre} por ${fmt(subtotal)}?${abonoCredito > 0 ? ` Deja ${fmt(abonoCredito)}.` : ''} Quedará debiendo ${fmt(Number(credito.cuenta.saldo) + subtotal - abonoCredito)}.`
      : `Registrar venta por ${subtotal.toFixed(2)}?`);
    if (!ok) return;

    setLoading(true);
    try {
      const payload = {
        clienteNombre: clienteNombre || null,
        clienteEmail: clienteEmail || null,
        metodoPago,
        tipoTicket,
        montoRecibido: metodoPago === 'EFECTIVO' ? montoRecibidoNum
          : esCredito && abonoCredito > 0 && credito.metodoAbono === 'EFECTIVO' ? Number(credito.recibido) : null,
        creditoQr: esCredito ? credito.qr : null,
        creditoAbono: esCredito ? abonoCredito : null,
        creditoMetodoAbono: esCredito && abonoCredito > 0 ? credito.metodoAbono : null,
        items: cart.map((i) => ({ articuloId: i.articuloId, cantidad: i.cantidad, descuento: lineDescuento(i) })),
      };
      const { data } = await ventasApi.createVenta(payload);
      const venta = data.data;
      notify('Venta registrada', 'success');

      if (venta.tipoTicket === 'FISICO' || venta.tipoTicket === 'AMBOS') {
        setPrinting(true);
        try {
          await printVentaTicket(venta.id);
        } catch (err) {
          notify(err.message || 'No se pudo imprimir el ticket', 'error');
        } finally {
          setPrinting(false);
        }
      }

      setSuccess(venta);
      setCart([]);
      setMontoRecibido('');
      setClienteNombre('');
      setClienteEmail('');
      // El tipo de ticket se queda como lo dejo el cajero; el metodo regresa a efectivo, que es
      // lo mas comun en mostrador.
      setMetodoPago('EFECTIVO');
      setSumarBilletes(false);
      setCredito(CREDITO_VACIO);
      cargarCorte();
      searchInputRef.current?.focus();
    } catch (err) {
      notify(err.response?.data?.message || 'No se pudo registrar la venta', 'error');
    } finally {
      setLoading(false);
    }
  }

  async function handleReimprimir() {
    if (!success) return;
    setPrinting(true);
    try {
      await printVentaTicket(success.id);
      notify('Ticket enviado a la impresora', 'success');
    } catch (err) {
      notify(err.message || 'No se pudo imprimir el ticket', 'error');
    } finally {
      setPrinting(false);
    }
  }

  if (loadingCorte) {
    return <p className="text-sm text-gray-400">Cargando...</p>;
  }

  if (successMembresia) {
    return (
      <div className="max-w-md mx-auto card text-center">
        <p className="text-4xl mb-2">✅</p>
        <h2 className="text-lg font-bold text-gray-800 mb-1">Membresia registrada</h2>
        <p className="text-sm text-gray-500 mb-4">{successMembresia.alumnoNombre}</p>
        <div className="text-left text-sm space-y-1 mb-4 border-t border-b border-gray-100 py-3">
          <div className="flex justify-between"><span>Plan</span><strong>{successMembresia.planNombre}</strong></div>
          <div className="flex justify-between"><span>Total</span><strong>${Number(successMembresia.precioFinal).toFixed(2)}</strong></div>
          <div className="flex justify-between text-gray-500"><span>Pagado</span><span>${Number(successMembresia.totalPagado).toFixed(2)}</span></div>
          {Number(successMembresia.saldo) > 0 && (
            <div className="flex justify-between text-amber-600"><span>Saldo pendiente</span><span>${Number(successMembresia.saldo).toFixed(2)}</span></div>
          )}
        </div>
        <button className="btn-primary w-full" onClick={nuevaMembresia}>Registrar otra membresia</button>
      </div>
    );
  }

  return (
    <div>
      <div className="flex gap-1 bg-gray-100 rounded-full p-1 w-fit mb-4">
        <button
          type="button"
          className={'px-4 py-1.5 rounded-full text-sm font-medium transition-colors ' + (tab === 'productos' ? 'bg-white text-brand-700 shadow-sm' : 'text-gray-500 hover:text-gray-700')}
          onClick={() => setTab('productos')}
        >
          🛒 Productos
        </button>
        <button
          type="button"
          className={'px-4 py-1.5 rounded-full text-sm font-medium transition-colors ' + (tab === 'membresias' ? 'bg-white text-brand-700 shadow-sm' : 'text-gray-500 hover:text-gray-700')}
          onClick={() => setTab('membresias')}
        >
          🎫 Membresias y planes
        </button>
      </div>

      {tab === 'membresias' ? (
        <div>
          {!corteAbierto && (
            <div className="bg-red-50 border border-red-200 text-red-800 text-sm rounded-lg px-4 py-3 mb-4">
              ⚠️ No hay corte de caja abierto. Debes <Link to="/cortes-caja" className="underline font-semibold">abrir un corte</Link> antes de poder registrar una membresía.
            </div>
          )}
          <div className="grid lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2">
            <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3">
              {planes.map((p) => {
                const lleno = planLleno(p);
                return (
                  <button
                    type="button"
                    key={p.id}
                    onClick={() => seleccionarPlanPos(p)}
                    className={
                      'card text-left transition-all ' +
                      (lleno ? 'opacity-50 cursor-not-allowed' : planSeleccionado?.id === p.id ? 'ring-2 ring-brand-500' : 'hover:shadow-md')
                    }
                  >
                    {p.imagenUrl && (
                      <img src={p.imagenUrl} alt="" className="-mx-6 -mt-6 mb-3 w-[calc(100%+3rem)] max-w-none h-28 object-cover rounded-t-xl" />
                    )}
                    <h3 className="font-semibold text-gray-800">{p.nombre}</h3>
                    <p className="text-2xl font-bold text-brand-700 my-1">${Number(p.precio).toFixed(2)}</p>
                    <p className="text-xs text-gray-500">
                      {p.tipoPlan === 'PERIODO' && `${p.duracionCantidad} ${p.duracionUnidad?.toLowerCase()}(s)`}
                      {p.tipoPlan === 'POR_CLASES' && `${p.numeroClasesIncluidas} clases`}
                      {p.tipoPlan === 'PASE' && '1 clase individual'}
                      {p.tipoPlan === 'PERSONALIZADO' && 'Personalizado'}
                    </p>
                    {textoCupo(p) && (
                      <p className={'text-xs mt-1 font-medium ' + (lleno ? 'text-red-500' : 'text-emerald-600')}>{textoCupo(p)}</p>
                    )}
                  </button>
                );
              })}
              {planes.length === 0 && <p className="text-sm text-gray-500">Aun no hay planes de membresia activos.</p>}
            </div>
          </div>

          <div className="card h-fit sticky top-4 space-y-3">
            <h3 className="font-semibold text-gray-700">Plan seleccionado</h3>
            {planSeleccionado ? (
              <>
                <div>
                  <p className="font-medium text-gray-800">{planSeleccionado.nombre}</p>
                  <p className="text-2xl font-bold text-brand-700 my-1">${Number(planSeleccionado.precio).toFixed(2)}</p>
                  <p className="text-xs text-gray-500">{describirPlan(planSeleccionado)}</p>
                  {textoCupo(planSeleccionado) && (
                    <p className={'text-xs mt-1 font-medium ' + (planLleno(planSeleccionado) ? 'text-red-500' : 'text-emerald-600')}>
                      {textoCupo(planSeleccionado)}
                    </p>
                  )}
                </div>
                <button className="btn-primary w-full" disabled={planLleno(planSeleccionado) || !corteAbierto} onClick={() => setModalRegistrarMembresia(true)}>
                  {planLleno(planSeleccionado) ? 'Cupo lleno' : !corteAbierto ? 'Abre un corte primero' : 'Registrar membresia'}
                </button>
              </>
            ) : (
              <p className="text-sm text-gray-400">Selecciona un plan de la lista para ver su informacion.</p>
            )}
          </div>
          </div>
        </div>
      ) : (
      <div className="grid lg:grid-cols-3 gap-4">
      {/* En pantalla grande la columna ocupa el alto visible: solo el catalogo hace scroll y el
          carrito queda fijo abajo, para que no se pierda con muchos productos. En celular el
          carrito se pega al borde inferior mientras se recorre el catalogo. */}
      <div className="lg:col-span-2 flex flex-col gap-3 lg:h-[calc(100vh-7rem)] lg:min-h-[32rem]">
        {success && (
          <div role="status" className="rounded-xl border-2 border-emerald-300 bg-emerald-50 px-4 py-3">
            <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
              <div className="min-w-0">
                <p className="font-bold text-emerald-900">✅ Venta #{success.id} registrada · {fmt(success.total)}</p>
                <p className="text-sm text-emerald-800">
                  {success.creditoAlumnoNombre && <>A crédito de {success.creditoAlumnoNombre} · </>}
                  {success.montoRecibido != null && <>Recibido {fmt(success.montoRecibido)} · </>}
                  {Number(success.descuento) > 0 && <>Descuento -{fmt(success.descuento)} · </>}
                  {success.tipoTicket === 'NINGUNO' ? 'Sin ticket'
                    : success.tipoTicket === 'FISICO' ? 'Ticket físico'
                      : success.clienteEmail ? `Ticket enviado a ${success.clienteEmail}` : 'Ticket digital'}
                </p>
              </div>
              {success.creditoSaldoDespues != null && (
                <div className="flex items-baseline gap-2 sm:border-l sm:border-emerald-200 sm:pl-6">
                  <span className="text-xs font-bold text-amber-700 uppercase tracking-wide">Debe ahora</span>
                  <span className="text-3xl font-extrabold text-amber-700">{fmt(success.creditoSaldoDespues)}</span>
                </div>
              )}
              {success.montoRecibido != null && (
                <div className="flex items-baseline gap-2 sm:border-l sm:border-emerald-200 sm:pl-6">
                  <span className="text-xs font-bold text-emerald-700 uppercase tracking-wide">Cambio</span>
                  <span className="text-3xl font-extrabold text-emerald-700">{fmt(success.cambio)}</span>
                </div>
              )}
              <div className="flex items-center gap-2 ml-auto">
                <button type="button" disabled={printing} onClick={handleReimprimir}
                  className="px-3 py-2 rounded-lg text-sm font-semibold border border-emerald-300 bg-white text-emerald-800 hover:bg-emerald-100 disabled:opacity-50">
                  🖨️ {printing ? 'Imprimiendo...' : 'Reimprimir'}
                </button>
                <button type="button" aria-label="Cerrar aviso" onClick={() => setSuccess(null)}
                  className="w-10 h-10 rounded-lg border border-emerald-300 bg-white text-emerald-800 text-lg hover:bg-emerald-100">✕</button>
              </div>
            </div>
          </div>
        )}

        {!corteAbierto && (
          <div className="bg-red-50 border border-red-200 text-red-800 text-sm rounded-lg px-4 py-3">
            ⚠️ No hay corte de caja abierto. Debes <Link to="/cortes-caja" className="underline font-semibold">abrir un corte</Link> antes de poder registrar ventas.
          </div>
        )}
        {!sucursalVenta && (
          <div className="bg-amber-50 border border-amber-200 text-amber-800 text-sm rounded-lg px-4 py-3">
            Los productos se muestran de la sucursal de tu caja: abre tu corte de caja (o elige una sucursal arriba) para verlos.
          </div>
        )}

        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex gap-2 flex-wrap">
            <button
              type="button"
              className={'px-3 py-1.5 rounded-full text-xs font-medium border ' + (!categoriaId ? 'bg-brand-600 text-white border-brand-600' : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50')}
              onClick={() => selectCategory('')}
            >
              Todas
            </button>
            {categorias.map((c) => (
              <button
                type="button"
                key={c.id}
                className={'px-3 py-1.5 rounded-full text-xs font-medium border ' + (String(categoriaId) === String(c.id) ? 'bg-brand-600 text-white border-brand-600' : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50')}
                onClick={() => selectCategory(c.id)}
              >
                {c.nombre}
              </button>
            ))}
          </div>
          <div className="flex gap-1 bg-gray-100 rounded-full p-1 shrink-0">
            <button
              type="button"
              title="Vista de lista"
              className={'px-3 py-1 rounded-full text-xs font-medium transition-colors ' + (viewMode === 'list' ? 'bg-white text-brand-700 shadow-sm' : 'text-gray-500 hover:text-gray-700')}
              onClick={() => changeViewMode('list')}
            >
              📋 Lista
            </button>
            <button
              type="button"
              title="Vista con imagenes"
              className={'px-3 py-1 rounded-full text-xs font-medium transition-colors ' + (viewMode === 'images' ? 'bg-white text-brand-700 shadow-sm' : 'text-gray-500 hover:text-gray-700')}
              onClick={() => changeViewMode('images')}
            >
              🖼️ Imagenes
            </button>
          </div>
        </div>

        <div className="flex flex-col flex-1 min-h-0">
          <input
            ref={searchInputRef}
            className="input"
            placeholder="Buscar por nombre o escanear codigo de barras..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleSearchKeyDown}
          />
          {results.length > 0 && (
            viewMode === 'images' ? (
              <div className="bg-white border border-gray-200 rounded-lg shadow-sm mt-1 flex-1 min-h-0 max-h-[60vh] lg:max-h-none overflow-y-auto p-3">
                <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3">
                  {results.map((r) => (
                    <button
                      type="button"
                      key={r.id}
                      className="flex flex-col text-left rounded-xl border border-gray-200 hover:border-brand-300 hover:shadow-md transition-all overflow-hidden bg-white"
                      onClick={() => addToCart(r)}
                    >
                      <div className="aspect-square bg-gray-50 flex items-center justify-center overflow-hidden">
                        {r.imagenUrl ? (
                          <img src={r.imagenUrl} alt="" className="w-full h-full object-cover" />
                        ) : (
                          <span className="text-3xl text-gray-300">🖼️</span>
                        )}
                      </div>
                      <div className="p-2.5">
                        <p className="font-medium text-gray-900 text-sm leading-snug line-clamp-2">{r.nombre}</p>
                        <div className="flex items-center justify-between mt-1">
                          <span className="font-bold text-brand-700 text-sm">${Number(r.precioVenta || 0).toFixed(2)}</span>
                          <span className={'text-xs ' + (r.stock <= r.stockMinimo ? 'text-red-500' : 'text-gray-400')}>
                            Disp: {r.stock}
                          </span>
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="bg-white border border-gray-200 rounded-lg shadow-sm mt-1 flex-1 min-h-0 max-h-[60vh] lg:max-h-none overflow-y-auto">
                {results.map((r, idx) => (
                  <button
                    type="button"
                    key={r.id}
                    className={'flex justify-between w-full text-left px-3 py-2 text-sm ' + (idx === highlighted ? 'bg-brand-50 text-brand-700' : 'hover:bg-gray-50')}
                    onClick={() => addToCart(r)}
                  >
                    <span>{r.nombre}</span>
                    <span className="text-gray-400">${Number(r.precioVenta || 0).toFixed(2)} · stock {r.stock}</span>
                  </button>
                ))}
              </div>
            )
          )}
        </div>

        <div className="card overflow-auto shrink-0 lg:max-h-[45%] !pt-0">
          <div className="flex items-center justify-between py-2 sticky top-0 bg-white z-10">
            <h3 className="font-semibold text-gray-700">Carrito{cart.length > 0 ? ` (${cart.reduce((n, i) => n + i.cantidad, 0)})` : ''}</h3>
            {cart.length > 0 && (
              <button className="btn-danger text-xs !px-3 !py-1.5" onClick={clearCart}>Vaciar carrito</button>
            )}
          </div>
          <table className="w-full text-sm">
            <thead className="sticky top-10 bg-white z-10">
              <tr className="text-left text-gray-500 border-b border-gray-100">
                <th className="py-2">Producto</th>
                <th>Precio</th>
                <th>Cantidad</th>
                <th>Descuento</th>
                <th>Subtotal</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {cart.map((item) => (
                <tr key={item.articuloId} className="border-b border-gray-50">
                  <td className="py-2 font-medium text-gray-800">{item.nombre}</td>
                  <td className="text-gray-600">${item.precioUnitario.toFixed(2)}</td>
                  <td>
                    <div className="flex items-center gap-1">
                      <button type="button" className="w-6 h-6 rounded bg-gray-100 hover:bg-gray-200" onClick={() => updateCantidad(item.articuloId, item.cantidad - 1)}>-</button>
                      <input maxLength={9}
                        className="w-12 text-center border border-gray-200 rounded text-sm"
                        value={item.cantidad}
                        onChange={(e) => updateCantidad(item.articuloId, Number(e.target.value) || 1)}
                      />
                      <button type="button" className="w-6 h-6 rounded bg-gray-100 hover:bg-gray-200" onClick={() => updateCantidad(item.articuloId, item.cantidad + 1)}>+</button>
                    </div>
                    <p className="text-xs text-gray-400">disp. {item.stock}</p>
                  </td>
                  <td>
                    {puedeDescontar && tieneTope(item.descuentoMaximoMonto, item.descuentoMaximoPorcentaje) ? (
                      <>
                        <input max="9999999999.99"
                          type="number" min="0" step="0.01"
                          className="w-20 border border-gray-200 rounded text-sm px-1 py-0.5"
                          value={item.descuento}
                          onChange={(e) => updateDescuento(item.articuloId, Number(e.target.value) || 0)}
                        />
                        <p className={'text-xs ' + (Number(item.descuento || 0) > lineDescuento(item) ? 'text-red-500' : 'text-gray-400')}>
                          {Number(item.descuento || 0) > lineDescuento(item)
                            ? `máx. $${lineDescuento(item).toFixed(2)}`
                            : textoTope(item.descuentoMaximoMonto, item.descuentoMaximoPorcentaje, true)}
                        </p>
                      </>
                    ) : (
                      <span className="text-xs text-gray-400" title={puedeDescontar ? 'El dueño no le ha fijado un tope de descuento' : 'No tienes permiso para aplicar descuentos'}>
                        {puedeDescontar ? 'Sin descuento' : '—'}
                      </span>
                    )}
                  </td>
                  <td className="font-medium text-gray-800">${lineSubtotal(item).toFixed(2)}</td>
                  <td>
                    <button type="button" className="text-red-600" onClick={() => removeItem(item.articuloId)}>✕</button>
                  </td>
                </tr>
              ))}
              {cart.length === 0 && (
                <tr><td colSpan={6} className="py-6 text-center text-gray-400">Busca o escanea un producto para agregarlo</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Orden pensado para cobrar rapido (DemoPV 2.0.6): total → metodo → billetes y cambio →
          Cobrar. Lo opcional (ticket, cliente, correo) queda plegado abajo. */}
      <div className="card h-fit sticky top-4 space-y-3 lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto">
        <div className="rounded-xl bg-brand-50 px-4 py-3">
          <div className="flex justify-between text-sm text-gray-600"><span>Subtotal</span><span>{fmt(subtotal + descuentoTotal)}</span></div>
          {descuentoTotal > 0 && (
            <div className="flex justify-between text-sm text-emerald-700"><span>Descuento</span><span>-{fmt(descuentoTotal)}</span></div>
          )}
          <div className="flex justify-between items-baseline mt-1">
            <span className="font-bold text-brand-900">Total</span>
            <span className="text-3xl font-extrabold text-brand-700 break-all">{fmt(subtotal)}</span>
          </div>
        </div>

        <div>
          <p className="text-xs font-medium text-gray-600 mb-1">Método de pago</p>
          <div className="grid grid-cols-2 gap-2">
            {metodosPago.map((m) => (
              <button key={m.value} type="button" aria-pressed={metodoPago === m.value} onClick={() => cambiarMetodo(m.value)}
                className={'py-2.5 rounded-lg text-sm font-semibold border-2 transition-colors ' + (metodoPago === m.value
                  ? 'bg-brand-600 text-white border-brand-600' : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50')}>
                {m.label}
              </button>
            ))}
          </div>
        </div>

        {metodoPago === 'CREDITO' && (
          <PanelCreditoPos total={subtotal} valor={credito} onChange={setCredito} deshabilitado={cart.length === 0} />
        )}

        {metodoPago === 'EFECTIVO' && (
          <div>
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-gray-600">¿Con cuánto paga el cliente?</p>
              <button type="button" aria-pressed={sumarBilletes} title="Para cuando paga con varios billetes: cada botón suma"
                onClick={() => { setSumarBilletes((v) => !v); setMontoRecibido(''); }}
                className={'px-2.5 py-1 rounded-full text-xs font-semibold border transition-colors ' + (sumarBilletes
                  ? 'bg-brand-100 text-brand-800 border-brand-400' : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50')}>
                {sumarBilletes ? 'Sumando billetes' : 'Sumar billetes'}
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2 mt-2">
              {billetes.map((b) => (
                <button key={b.key} type="button" disabled={cart.length === 0} onClick={b.elegir}
                  className={'py-2.5 rounded-lg text-sm font-bold border-2 transition-colors disabled:opacity-40 disabled:cursor-not-allowed ' + (b.elegido
                    ? 'bg-brand-600 text-white border-brand-600'
                    : b.exacto ? 'bg-emerald-50 text-emerald-700 border-emerald-300 hover:bg-emerald-100'
                      : 'bg-white text-gray-800 border-gray-200 hover:bg-gray-50')}>
                  {b.label}
                </button>
              ))}
            </div>
            {sumarBilletes && montoRecibido !== '' && (
              <div className="flex justify-between items-start gap-2 text-sm text-gray-600 mt-2">
                <span className="min-w-0 break-all">Recibido: <strong className="text-gray-900">{fmt(montoRecibidoNum)}</strong></span>
                <button type="button" className="shrink-0 text-brand-700 font-semibold px-1" onClick={() => setMontoRecibido('')}>Limpiar</button>
              </div>
            )}
            <label className="text-xs font-medium text-gray-500 block mt-2">Otro monto</label>
            <input min="0" max="9999999999.99" type="number" step="0.01" className="input mt-1" value={montoRecibido}
              onChange={(e) => setMontoRecibido(e.target.value)} />
            {montoRecibido !== '' && cart.length > 0 && (
              cambio < 0 ? (
                <p className="text-sm mt-1 text-red-600">Falta por cobrar: {fmt(Math.abs(cambio))}</p>
              ) : (
                <div className="flex justify-between items-baseline mt-2 rounded-lg bg-emerald-50 px-3 py-2">
                  <span className="text-xs font-bold text-emerald-700 uppercase tracking-wide">Cambio</span>
                  <span className="text-2xl font-extrabold text-emerald-700">{fmt(cambio)}</span>
                </div>
              )
            )}
          </div>
        )}

        <button className="btn-primary w-full py-3 text-base" disabled={loading || !corteAbierto || cart.length === 0} onClick={handleCheckout}>
          {loading ? 'Registrando...' : !corteAbierto ? 'Abre un corte para cobrar'
            : cart.length === 0 ? 'Agrega productos'
              : metodoPago === 'CREDITO' ? `Registrar a crédito ${fmt(subtotal)}` : `Cobrar ${fmt(subtotal)}`}
        </button>

        <div className="border-t border-gray-100 pt-2">
          <button type="button" aria-expanded={masOpcionesAbierto} onClick={() => setMasOpciones((v) => !v)}
            className="w-full flex items-center justify-between gap-2 py-2 text-sm font-semibold text-gray-700">
            <span>{masOpcionesAbierto ? '▾' : '▸'} Más opciones</span>
            <span className="text-xs font-normal text-gray-500 truncate">{masOpcionesAbierto ? 'Ocultar' : resumenOpciones}</span>
          </button>
          {masOpcionesAbierto && (
            <div className="space-y-3 mt-1">
              <div>
                <p className="text-xs font-medium text-gray-600 mb-1">Ticket</p>
                <div className="grid grid-cols-2 gap-2">
                  {TIPOS_TICKET.map((t) => (
                    <button key={t.value} type="button" onClick={() => setTipoTicket(t.value)}
                      className={'py-2 rounded-lg text-xs font-semibold border ' + (tipoTicket === t.value ? 'bg-brand-600 text-white border-brand-600' : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50')}>
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Cliente (opcional, o escanea su QR)</label>
                <input maxLength={150} className="input" placeholder="Nombre del cliente o escanea su QR" value={clienteNombre}
                  onChange={(e) => setClienteNombre(e.target.value)} onKeyDown={handleClienteKeyDown} />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">
                  Correo para enviar el ticket {tipoTicket === 'DIGITAL' || tipoTicket === 'AMBOS' ? '*' : '(opcional)'}
                </label>
                <input maxLength={150} className="input" placeholder="cliente@correo.com" value={clienteEmail} onChange={(e) => setClienteEmail(e.target.value)} />
                {digitalEmailMissing && <p className="text-xs text-red-500 mt-1">El ticket digital necesita el correo del cliente</p>}
              </div>
            </div>
          )}
        </div>
      </div>
      </div>
      )}

      {modalRegistrarMembresia && planSeleccionado && (
        <Modal title="Registrar membresia" onClose={() => setModalRegistrarMembresia(false)}>
          <RegistrarMembresiaForm
            planFijo={planSeleccionado}
            onSuccess={handleMembresiaRegistrada}
            onCancel={() => setModalRegistrarMembresia(false)}
          />
        </Modal>
      )}
    </div>
  );
}
