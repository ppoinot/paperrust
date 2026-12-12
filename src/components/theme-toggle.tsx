import { Moon, Sun } from "lucide-react";
import { useTheme } from "@/components/theme-provider";
import { cn } from "@/lib/utils";

export function ThemeToggle({ className }: { className?: string }) {
  const { theme, toggleTheme } = useTheme();
  const dark = theme === "dark";

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={dark ? "Passer en thème clair" : "Passer en thème sombre"}
      title={dark ? "Thème clair" : "Thème sombre"}
      className={cn(
        "flex size-11 shrink-0 items-center justify-center rounded-full border border-[var(--atelier-border)] bg-[var(--atelier-card)] text-[var(--atelier-muted)] shadow-[var(--atelier-shadow)] transition-colors hover:text-[var(--atelier-fg)]",
        className,
      )}
    >
      {dark ? <Sun className="size-[18px]" strokeWidth={1.6} /> : <Moon className="size-[18px]" strokeWidth={1.6} />}
    </button>
  );
}
