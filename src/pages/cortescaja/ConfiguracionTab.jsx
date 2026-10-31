import { useEffect, useState } from 'react';
import * as cajasApi from '../../api/cajasRegistradoras';
import { useNotify } from '../../context/NotifyContext.jsx';
import { confirmarAccion } from '../../utils/confirmaciones.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_EMAILS = 10;

// Pestaña "Configuración" (Encargado/Dueño), homologada con DemoPV#ReportRecipientsCard: a quién
// le llega el reporte de "Corte de fin de día". El dueño lo recibe por default; él (o un
// SUPER_ADMIN) puede sumar usuarios del centro y correos libres. Un encargado solo lo ve.
export default function ConfiguracionTab() {
  const { notify, confirmDialog } = useNotify();
  const [config, setConfig] = useState(null);
  const [alDueno, setAlDueno] = useState(true);
  const [usuarioIds, setUsuarioIds] = useState([]);
  const [emails, setEmails] = useState([]);
  const [nuevo, setNuevo] = useState('');
  const [errorEmail, setErrorEmail] = useState('');
  const [personas, setPersonas] = useState([]);
  const [guardando, setGuardando] = useState(false);

  function aplicar(c) {
    setConfig(c);
    setAlDueno(c.alDueno);
    setUsuarioIds(c.usuarios.map((u) => u.id));
    setEmails(c.emails);
  }

  useEffect(() => {
    cajasApi.getDestinatariosReporte().then(({ data }) => aplicar(data.data)).catch(() => setConfig(false));
    cajasApi.listPersonasCaja().then(({ data }) => setPersonas(data.data)).catch(() => setPersonas([]));
  }, []);

  if (config === null) return <p className="text-sm text-gray-400">Cargando...</p>;
  if (config === false) return <p className="text-sm text-gray-400">No se pudo cargar la configuración.</p>;
  const duenoIds = config.duenos.map((d) => d.id);
  const seleccionables = personas.filter((p) => !duenoIds.includes(p.id));

  function agregarEmail() {
    const e = nuevo.trim().toLowerCase();
    if (!e) return;
    if (e.length > 150) { setErrorEmail('El correo no puede tener más de 150 caracteres'); return; }
    if (!EMAIL_RE.test(e)) { setErrorEmail('El correo no tiene un formato válido'); return; }
    if (emails.includes(e)) { setErrorEmail('Ese correo ya está en la lista'); return; }
    if (emails.length >= MAX_EMAILS) { setErrorEmail(`Máximo ${MAX_EMAILS} correos adicionales`); return; }
    setEmails([...emails, e]);
    setNuevo('');
    setErrorEmail('');
  }

  async function guardar() {
    if (!(await confirmarAccion(confirmDialog, '¿Guardar los destinatarios del reporte de fin de día?',
      { title: 'Confirmar destinatarios', confirmLabel: 'Sí, guardar' }))) return;
    setGuardando(true);
    try {
      const { data } = await cajasApi.updateDestinatariosReporte({ alDueno, usuarioIds, emails });
      aplicar(data.data);
      notify('Destinatarios guardados', 'success');
    } catch (err) {
      notify(err.response?.data?.message || 'No se pudieron guardar los destinatarios', 'error');
    } finally {
      setGuardando(false);
    }
  }

  return (
    <div className="card space-y-4 max-w-3xl">
      <div>
        <h3 className="font-semibold text-gray-800">Reporte de corte de fin de día</h3>
        <p className="text-sm text-gray-500">
          Cada vez que una caja hace su corte de fin de día se envía un correo con el Excel de sus cortes del día.
          Si el centro tiene hora de cierre automático, a esa hora también se reportan las cajas que no lo hicieron.
        </p>
      </div>

      {!config.puedeEditar ? (
        <div className="text-sm">
          <p className="text-gray-600 mb-1">Se envía a:</p>
          {config.efectivos.length > 0
            ? <ul className="list-disc list-inside text-gray-800">{config.efectivos.map((e) => <li key={e}>{e}</li>)}</ul>
            : <p className="text-gray-500">Nadie todavía.</p>}
          <p className="text-xs text-gray-500 mt-2">Solo el dueño del centro puede cambiar los destinatarios.</p>
        </div>
      ) : (
        <>
          {config.duenos.length > 0 ? (
            <label className="flex items-start gap-2 text-sm cursor-pointer">
              <input type="checkbox" className="mt-0.5" checked={alDueno} onChange={(e) => setAlDueno(e.target.checked)} />
              <span>Enviarlo al dueño: <strong>{config.duenos.map((d) => `${d.nombre} (${d.email})`).join(', ')}</strong></span>
            </label>
          ) : (
            <p className="text-sm text-amber-800 bg-amber-50 rounded-lg p-2">Este centro no tiene dueño asignado.</p>
          )}

          <div>
            <p className="text-sm font-medium text-gray-700 mb-1">Usuarios del centro</p>
            <div className="flex flex-wrap gap-x-5 gap-y-2">
              {seleccionables.map((p) => (
                <label key={p.id} className="flex items-center gap-2 text-sm cursor-pointer">
                  <input type="checkbox" checked={usuarioIds.includes(p.id)}
                    onChange={() => setUsuarioIds((prev) => prev.includes(p.id) ? prev.filter((x) => x !== p.id) : [...prev, p.id])} />
                  {p.nombre}
                </label>
              ))}
              {seleccionables.length === 0 && <span className="text-sm text-gray-400">Sin usuarios</span>}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Correos adicionales (personas sin acceso al sistema)</label>
            <div className="flex gap-2 max-w-md">
              <input maxLength={150} className="input" inputMode="email" placeholder="contador@correo.com" value={nuevo}
                onChange={(e) => { setNuevo(e.target.value); setErrorEmail(''); }}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); agregarEmail(); } }} />
              <button type="button" className="btn-secondary whitespace-nowrap" onClick={agregarEmail}>Agregar</button>
            </div>
            {errorEmail && <p className="text-red-600 text-xs mt-1">{errorEmail}</p>}
            {emails.length > 0 && (
              <ul className="mt-2 flex flex-wrap gap-2">
                {emails.map((e) => (
                  <li key={e} className="flex items-center gap-2 bg-gray-100 rounded-full pl-3 pr-1 py-1 text-sm">
                    {e}
                    <button type="button" aria-label={`Quitar ${e}`} className="w-6 h-6 rounded-full text-gray-500 hover:bg-gray-200"
                      onClick={() => setEmails(emails.filter((x) => x !== e))}>✕</button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-gray-500">
              Hoy se envía a: {config.efectivos.length > 0 ? config.efectivos.join(', ') : 'nadie'}. Si no queda nadie configurado, se envía a los encargados del centro.
            </p>
            <button type="button" className="btn-primary" onClick={guardar} disabled={guardando}>{guardando ? 'Guardando...' : 'Guardar destinatarios'}</button>
          </div>
        </>
      )}
    </div>
  );
}
