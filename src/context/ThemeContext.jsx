import { createContext, useCallback, useContext, useEffect, useState } from 'react';

// Modo claro/oscuro (traido de nexora-hotel, context/ThemeContext.jsx): preferencia de cada
// persona en SU navegador, no un dato del centro. Por defecto claro, como siempre se ha visto.
const STORAGE_KEY = 'nexorasport_theme';

const ThemeContext = createContext(null);

function leerPreferencia() {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'dark';
  } catch {
    return false;
  }
}

export function ThemeProvider({ children }) {
  const [dark, setDark] = useState(leerPreferencia);

  const toggle = useCallback(() => {
    setDark((d) => {
      try {
        localStorage.setItem(STORAGE_KEY, d ? 'light' : 'dark');
      } catch {
        /* almacenamiento bloqueado: el cambio aplica solo a esta visita */
      }
      return !d;
    });
  }, []);

  return <ThemeContext.Provider value={{ dark, toggle }}>{children}</ThemeContext.Provider>;
}

export const useTheme = () => useContext(ThemeContext);

/**
 * Aplica el modo oscuro a <html> mientras el componente que lo llama este montado (el Layout
 * del portal). Al salir (login, kiosco, tienda en linea, Mis clases) se quita: esas pantallas
 * siempre se ven claras.
 */
export function useModoOscuroDelPortal() {
  const { dark } = useTheme();
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    return () => document.documentElement.classList.remove('dark');
  }, [dark]);
}
