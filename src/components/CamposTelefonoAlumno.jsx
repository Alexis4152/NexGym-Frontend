import PhoneInput from './PhoneInput.jsx';
import { tx } from '../i18n';

/** true si con esa fecha de nacimiento (aaaa-mm-dd) todavia no cumple 18 años. */
export function esMenor(fechaNacimiento) {
  if (!fechaNacimiento) return false;
  const [a, m, d] = fechaNacimiento.split('-').map(Number);
  return new Date(a + 18, m - 1, d) > new Date();
}

/**
 * Telefono obligatorio del alumno. Un menor de edad usa el de su padre o tutor, y solo el puede
 * compartirlo con otro alumno de su familia. valor = { telefono, menorDeEdad, tutorNombre, telefonoCompartido }.
 */
export default function CamposTelefonoAlumno({ valor, onChange, errors = {} }) {
  const { menorDeEdad } = valor;
  const error = (campo) => errors[campo] && <p className="text-xs text-red-600 mt-1">{errors[campo]}</p>;
  return (
    <div className="space-y-3">
      <div>
        <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
          <input type="checkbox" className="w-4 h-4" checked={!!menorDeEdad}
            onChange={(e) => onChange({ menorDeEdad: e.target.checked, ...(e.target.checked ? {} : { tutorNombre: '', tutorFechaNacimiento: '', telefonoCompartido: false }) })} />
          {tx('Es menor de edad')}
        </label>
        {error('menorDeEdad')}
      </div>
      {menorDeEdad && (
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">{tx('Nombre del padre o tutor')} *</label>
            <input maxLength={150} className="input" aria-label={tx('Nombre del padre o tutor')} value={valor.tutorNombre || ''}
              onChange={(e) => onChange({ tutorNombre: e.target.value })} />
            {error('tutorNombre')}
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">{tx('Fecha de nacimiento del padre o tutor')}</label>
            <input type="date" className="input" aria-label={tx('Fecha de nacimiento del padre o tutor')} value={valor.tutorFechaNacimiento || ''}
              onChange={(e) => onChange({ tutorFechaNacimiento: e.target.value })} />
            {error('tutorFechaNacimiento')}
          </div>
        </div>
      )}
      <div className="grid gap-3">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">{menorDeEdad ? tx('Teléfono del padre o tutor') : tx('Teléfono')} *</label>
          <PhoneInput value={valor.telefono} onChange={(v) => onChange({ telefono: v })} />
          {error('telefono')}
        </div>
      </div>
      {menorDeEdad && (
        <label className="flex items-start gap-2 text-sm text-gray-700 cursor-pointer">
          <input type="checkbox" className="w-4 h-4 mt-0.5" checked={!!valor.telefonoCompartido} onChange={(e) => onChange({ telefonoCompartido: e.target.checked })} />
          <span>{tx('Comparte este teléfono con otro alumno de su familia')}
            <span className="block text-xs text-gray-500">{tx('Márcala solo si su hermano o su papá ya está registrado con este número.')}</span>
          </span>
        </label>
      )}
    </div>
  );
}

/** Lo que falta capturar, o {} si esta completo. */
export function erroresTelefonoAlumno(v) {
  const e = {};
  if (!v.telefono) e.telefono = v.menorDeEdad ? tx('El teléfono del padre o tutor es obligatorio') : tx('El teléfono es obligatorio');
  if (v.menorDeEdad && !v.tutorNombre?.trim()) e.tutorNombre = tx('Captura el nombre del padre o tutor');
  return e;
}
