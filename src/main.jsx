import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { loadLanguage } from './i18n';
import './index.css';

// La rueda del mouse no debe cambiar el valor de los campos numericos: todo lo escribe el usuario.
// Listener global (passive:false para poder cancelar) que anula el scroll solo cuando la rueda cae
// sobre un input numerico enfocado; el scroll de la pagina sigue igual cuando no lo esta.
document.addEventListener(
  'wheel',
  (e) => {
    const el = document.activeElement;
    if (el && el.type === 'number' && el === e.target) e.preventDefault();
  },
  { passive: false }
);

// El diccionario se carga ANTES de importar la app (igual que nexora-hotel): las constantes de
// cada pantalla (menu, etiquetas) se traducen al evaluarse su modulo. En español no descarga nada.
loadLanguage().then(async () => {
  const [{ default: App }, { AuthProvider }, { NotifyProvider }, { ThemeProvider }] = await Promise.all([
    import('./App.jsx'),
    import('./context/AuthContext.jsx'),
    import('./context/NotifyContext.jsx'),
    import('./context/ThemeContext.jsx'),
  ]);
  ReactDOM.createRoot(document.getElementById('root')).render(
    <React.StrictMode>
      <BrowserRouter>
        <ThemeProvider>
          <NotifyProvider>
            <AuthProvider>
              <App />
            </AuthProvider>
          </NotifyProvider>
        </ThemeProvider>
      </BrowserRouter>
    </React.StrictMode>
  );
});
