import { Link } from 'react-router-dom';
import { tx } from '../i18n';

// Pie de página legal de las pantallas públicas (login, tienda en línea, páginas legales).
// Las páginas a las que apunta son de la plataforma, iguales para todos los centros; solo
// el nombre del copyright cambia cuando se muestra dentro de la tienda de un centro.
// `oscuro`: sobre el fondo azul noche del pase de acceso (Login, Olvide y Restablecer).
export default function PublicFooter({ centroNombre, oscuro = false }) {
  const link = oscuro ? 'text-slate-300 hover:text-white transition-colors' : 'text-gray-500 hover:text-brand-600 transition-colors';
  return (
    <footer className={`px-4 py-6 text-center text-xs ${oscuro ? 'text-slate-400' : 'text-gray-400'}`}>
      <nav className="flex flex-wrap justify-center gap-x-5 gap-y-1.5 mb-2">
        <Link to="/terminos" className={link}>{tx('Términos y condiciones')}</Link>
        <Link to="/privacidad" className={link}>{tx('Cómo cuidamos tu privacidad')}</Link>
        <Link to="/aviso-de-privacidad" className={link}>{tx('Aviso de privacidad')}</Link>
        <Link to="/eliminar-cuenta" className={link}>{tx('Eliminar mis datos')}</Link>
      </nav>
      <p>
        Copyright © {new Date().getFullYear()} {centroNombre || 'NexoraSport'}. {tx('Todos los derechos reservados. Hecho con NexoraSport.')}
      </p>
    </footer>
  );
}
