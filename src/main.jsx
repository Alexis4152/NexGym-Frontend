import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { loadLanguage } from './i18n';
import './index.css';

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
