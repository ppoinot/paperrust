import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  applyAtelierTheme,
  ATELIER_THEME_KEY,
  DEFAULT_ATELIER_THEME,
  readStoredAtelierThemeId,
} from "@/lib/atelier-themes";
import {
  applyTheme,
  readStoredTheme,
  resolveTheme,
  THEME_STORAGE_KEY,
  type ThemeMode,
} from "@/lib/theme";

type ThemeContextValue = {
  theme: ThemeMode;
  setTheme: (mode: ThemeMode) => void;
  toggleTheme: () => void;
  atelierThemeId: string;
  setAtelierTheme: (id: string) => void;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<ThemeMode>("light");
  const [atelierThemeId, setAtelierThemeId] = useState(DEFAULT_ATELIER_THEME);

  useEffect(() => {
    const initialMode = resolveTheme(readStoredTheme());
    const initialPalette = readStoredAtelierThemeId();
    setThemeState(initialMode);
    setAtelierThemeId(initialPalette);
    applyTheme(initialMode);
    applyAtelierTheme(initialPalette, initialMode);
  }, []);

  const setTheme = useCallback(
    (mode: ThemeMode) => {
      setThemeState(mode);
      applyTheme(mode);
      applyAtelierTheme(atelierThemeId, mode);
      try {
        localStorage.setItem(THEME_STORAGE_KEY, mode);
      } catch {
        /* ignore */
      }
    },
    [atelierThemeId],
  );

  const setAtelierTheme = useCallback(
    (id: string) => {
      setAtelierThemeId(id);
      applyAtelierTheme(id, theme);
      try {
        localStorage.setItem(ATELIER_THEME_KEY, id);
      } catch {
        /* ignore */
      }
    },
    [theme],
  );

  const toggleTheme = useCallback(() => {
    setTheme(theme === "dark" ? "light" : "dark");
  }, [setTheme, theme]);

  const value = useMemo(
    () => ({ theme, setTheme, toggleTheme, atelierThemeId, setAtelierTheme }),
    [theme, setTheme, toggleTheme, atelierThemeId, setAtelierTheme],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error("useTheme must be used within ThemeProvider");
  }
  return ctx;
}
