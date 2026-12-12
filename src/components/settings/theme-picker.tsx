import { Check, Moon, Sun } from "lucide-react";
import { useTheme } from "@/components/theme-provider";
import { ATELIER_THEMES, getAtelierTheme } from "@/lib/atelier-themes";
import { cn } from "@/lib/utils";

/** Choix de palette + variante clair/sombre — page Réglages. */
export function ThemePicker() {
  const { theme, setTheme, atelierThemeId, setAtelierTheme } = useTheme();
  const current = getAtelierTheme(atelierThemeId);
  const preview = theme === "dark" ? current.dark : current.light;

  return (
    <div className="space-y-6">
      {/* Preview strip + mode */}
      <div className="overflow-hidden rounded-xl border border-border">
        <div
          className="flex h-16 items-end justify-between gap-3 px-4 py-3"
          style={{
            background: `linear-gradient(135deg, ${preview["--atelier-bg"]} 0%, ${preview["--atelier-card"]} 55%, ${preview["--atelier-accent"]}33 100%)`,
          }}
        >
          <div>
            <p
              className="text-[11px] tracking-[0.14em] uppercase"
              style={{ color: preview["--atelier-muted"] }}
            >
              Aperçu
            </p>
            <p
              className="mt-0.5 text-sm font-medium"
              style={{ color: preview["--atelier-fg"] }}
            >
              {current.name}
              <span className="ml-1.5 font-normal opacity-70">
                · {theme === "dark" ? "sombre" : "clair"}
              </span>
            </p>
          </div>
          <div
            role="group"
            aria-label="Clair ou sombre"
            className="flex rounded-full p-0.5"
            style={{
              background: preview["--atelier-track"],
              boxShadow: `inset 0 0 0 1px ${preview["--atelier-border"]}`,
            }}
          >
            {(
              [
                { id: "light" as const, label: "Clair", icon: Sun },
                { id: "dark" as const, label: "Sombre", icon: Moon },
              ] as const
            ).map(({ id, label, icon: Icon }) => {
              const active = theme === id;
              return (
                <button
                  key={id}
                  type="button"
                  aria-pressed={active}
                  title={label}
                  onClick={() => setTheme(id)}
                  className={cn(
                    "flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-[11px] transition-colors",
                    active ? "font-medium" : "opacity-70 hover:opacity-100",
                  )}
                  style={
                    active
                      ? {
                          background: preview["--atelier-card"],
                          color: preview["--atelier-fg"],
                          boxShadow: `0 0 0 1px ${preview["--atelier-accent"]}`,
                        }
                      : { color: preview["--atelier-muted"] }
                  }
                >
                  <Icon className="size-3.5" strokeWidth={1.75} />
                  {label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Palette grid */}
      <div>
        <p className="mb-2.5 text-sm font-medium text-fg">Palette</p>
        <div
          role="listbox"
          aria-label="Palettes"
          className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6"
        >
          {ATELIER_THEMES.map((t) => {
            const active = t.id === atelierThemeId;
            return (
              <button
                key={t.id}
                type="button"
                role="option"
                aria-selected={active}
                aria-label={`Thème ${t.name}`}
                title={t.name}
                onClick={() => setAtelierTheme(t.id)}
                className={cn(
                  "group relative overflow-hidden rounded-lg border text-left transition-all",
                  active
                    ? "border-[var(--atelier-accent)] ring-1 ring-[var(--atelier-accent)]"
                    : "border-border/70 hover:border-[var(--atelier-border-strong,#d4cdc0)]",
                )}
              >
                <span className="flex h-9" aria-hidden>
                  {t.swatch.map((c, i) => (
                    <span
                      key={`${t.id}-${c}-${i}`}
                      className="h-full flex-1"
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </span>
                <span className="flex items-center justify-between gap-1 px-2 py-1.5">
                  <span
                    className={cn(
                      "truncate text-[11px]",
                      active ? "font-medium text-fg" : "text-muted group-hover:text-fg",
                    )}
                  >
                    {t.name}
                  </span>
                  {active ? (
                    <Check
                      className="size-3 shrink-0 text-[var(--atelier-accent)]"
                      strokeWidth={2.5}
                      aria-hidden
                    />
                  ) : null}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
