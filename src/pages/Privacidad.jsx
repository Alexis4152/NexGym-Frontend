import { Link } from 'react-router-dom';
import PaginaLegal from '../components/PaginaLegal.jsx';

const OPCIONES = [
  ['/arco', '🛡️', 'Ejerce tus derechos', 'Pide saber qué datos tenemos de ti, corregirlos, cancelarlos, oponerte a un uso, revocar un consentimiento o limitar su uso.', 'Hacer una solicitud →', 'hover:border-brand-400 hover:bg-brand-50/40', 'text-brand-600'],
  ['/eliminar-cuenta', '🗑️', 'Eliminar tus datos', 'Si ya no quieres que conservemos tu información, pide que se eliminen tus datos personales.', 'Pedir que se eliminen →', 'hover:border-red-400 hover:bg-red-50/40', 'text-red-600'],
  ['/aviso-de-privacidad', '📄', 'Aviso de privacidad', 'Lee con detalle qué datos tratamos, para qué los usamos y cuánto tiempo los conservamos.', 'Leer el aviso completo →', 'hover:border-blue-400 hover:bg-blue-50/40', 'text-blue-600'],
  ['/terminos', '📋', 'Términos y condiciones', 'Reglas generales de uso del sistema y de la tienda en línea de los centros.', 'Ver términos →', 'hover:border-gray-400 hover:bg-gray-50', 'text-gray-600'],
];

// "Cómo cuidamos tu privacidad" (/privacidad): punto de entrada en lenguaje sencillo, desde
// el pie de página, a todo lo de privacidad.
export default function Privacidad() {
  return (
    <PaginaLegal
      titulo="Cómo cuidamos tu privacidad"
      subtitulo="Tus datos personales son tuyos. Aquí te explicamos qué puedes hacer con ellos y cómo pedírnoslo."
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {OPCIONES.map(([to, icono, titulo, texto, accion, hover, color]) => (
          <Link key={to} to={to} className={`block rounded-xl border-2 border-gray-200 transition-colors p-5 !no-underline ${hover}`}>
            <p className="text-2xl mb-2">{icono}</p>
            <p className="font-semibold text-gray-900 mb-1">{titulo}</p>
            <p className="text-sm text-gray-500">{texto}</p>
            <p className={`text-sm font-medium mt-2 ${color}`}>{accion}</p>
          </Link>
        ))}
      </div>
    </PaginaLegal>
  );
}
