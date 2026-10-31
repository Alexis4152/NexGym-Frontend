import { Link } from 'react-router-dom';
import PublicFooter from './PublicFooter.jsx';

// Marco común de las páginas legales públicas (aviso de privacidad, términos, privacidad).
// `actualizado` es una fecha fija a propósito: la de la última vez que cambió el texto.
export default function PaginaLegal({ titulo, subtitulo, actualizado, children }) {
  return (
    <div className="min-h-screen bg-gray-50 flex flex-col items-center px-4">
      <div className="card w-full max-w-2xl my-8 sm:p-8">
        <div className="text-center mb-6">
          <p className="text-sm font-bold text-brand-700">NexoraSport</p>
          <h1 className="text-2xl font-bold text-gray-900 mt-1">{titulo}</h1>
          {subtitulo && <p className="text-gray-500 text-sm mt-2 max-w-md mx-auto">{subtitulo}</p>}
          {actualizado && <p className="text-gray-400 text-xs mt-1">Última actualización: {actualizado}</p>}
        </div>
        <div className="text-sm text-gray-700 space-y-5 [&_h2]:text-base [&_h2]:font-bold [&_h2]:text-gray-900 [&_h2]:mb-1.5 [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:space-y-1 [&_a]:text-brand-600 [&_a:hover]:underline">
          {children}
        </div>
        <div className="text-center mt-8">
          <Link to="/login" className="text-sm text-gray-500 hover:text-gray-700">← Volver al inicio de sesión</Link>
        </div>
      </div>
      <PublicFooter />
    </div>
  );
}
