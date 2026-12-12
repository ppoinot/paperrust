import { Link, useRouter, useRouterState } from "@tanstack/react-router";
import { ChevronLeft, ChevronRight } from "lucide-react";
import {
  useCallback,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { BrandMark, BRAND_MARK_SIZE, BRAND_MARK_SIZE_COMPACT } from "./brand-mark";
import { AUTOMATION, MANAGE, NAV } from "./nav-config";
import {
  SIDEBAR_COLLAPSED_W,
  SIDEBAR_MAX_W,
  SIDEBAR_MIN_W,
  useSidebarLayout,
} from "./use-sidebar-layout";
import { useSessionIdentity } from "@/lib/auth/session-identity";
import { useCatalog } from "@/lib/paperless/use-catalog";
import { cn } from "@/lib/utils";

function NavLink({
  to,
  label,
  icon: Icon,
  badge,
  exact,
  collapsed,
  onNavigate,
}: {
  to: string;
  label: string;
  icon: (typeof NAV)[0]["icon"];
  badge?: number;
  exact?: boolean;
  collapsed?: boolean;
  onNavigate?: () => void;
}) {
  const router = useRouter();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const pathOnly = to.split("?")[0] ?? to;
  const active = exact
    ? pathname === pathOnly
    : pathname === pathOnly || pathname.startsWith(`${pathOnly}/`);

  return (
    <a
      href={to}
      title={collapsed ? label : undefined}
      aria-label={label}
      onClick={(e) => {
        e.preventDefault();
        router.history.push(to);
        onNavigate?.();
      }}
      className={cn(
        "relative flex h-10 items-center gap-2.5 rounded-xl text-sm text-[var(--atelier-muted)] transition-colors hover:bg-[var(--atelier-nav-hover)] hover:text-[var(--atelier-fg)]",
        collapsed ? "justify-center px-0" : "px-2.5",
        active && "bg-[var(--atelier-nav-hover)] font-medium text-[var(--atelier-fg)]",
      )}
    >
      {active ? (
        <span className="absolute top-1/2 left-0 h-5 w-[3px] -translate-y-1/2 rounded-full bg-[var(--atelier-accent)]" />
      ) : null}
      <Icon className="size-4 shrink-0" strokeWidth={1.6} />
      {!collapsed ? (
        <>
          <span className="flex-1 truncate">{label}</span>
          {typeof badge === "number" && badge > 0 ? (
            <span className="tabular min-w-5 rounded-full bg-[color-mix(in_oklab,var(--atelier-accent)_18%,transparent)] px-1.5 text-center text-[11px] text-[var(--atelier-accent)]">
              {badge}
            </span>
          ) : null}
        </>
      ) : typeof badge === "number" && badge > 0 ? (
        <span className="absolute top-1 right-1 size-1.5 rounded-full bg-[var(--atelier-accent)]" />
      ) : null}
    </a>
  );
}

export function LightSidebar({
  inbox = 0,
  variant = "rail",
  onNavigate,
}: {
  inbox?: number;
  variant?: "rail" | "drawer";
  onNavigate?: () => void;
}) {
  const catalog = useCatalog();
  const views = catalog.data?.savedViews.filter((v) => v.showInSidebar) ?? [];
  const { data: me } = useSessionIdentity();
  const { width, collapsed, setWidth, toggleCollapsed } = useSidebarLayout();

  const [dragging, setDragging] = useState(false);
  const dragStart = useRef<{ x: number; w: number } | null>(null);

  const onResizeStart = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      if (collapsed) return;
      e.preventDefault();
      dragStart.current = { x: e.clientX, w: width };
      setDragging(true);
      e.currentTarget.setPointerCapture(e.pointerId);
    },
    [collapsed, width],
  );

  const onResizeMove = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      if (!dragStart.current) return;
      const next = dragStart.current.w + (e.clientX - dragStart.current.x);
      setWidth(Math.min(SIDEBAR_MAX_W, Math.max(SIDEBAR_MIN_W, Math.round(next))));
    },
    [setWidth],
  );

  const onResizeEnd = useCallback((e: ReactPointerEvent<HTMLDivElement>) => {
    dragStart.current = null;
    setDragging(false);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
  }, []);

  const drawer = variant === "drawer";
  const folded = drawer ? false : collapsed;
  const shellWidth = folded ? SIDEBAR_COLLAPSED_W : width;

  return (
    <aside
      className={cn(
        "relative shrink-0 flex-col border-[var(--atelier-border)] bg-[var(--atelier-sidebar)]",
        drawer
          ? "flex h-full w-full"
          : "sticky top-0 hidden h-dvh border-r md:flex",
        dragging && "select-none",
      )}
      style={drawer ? undefined : { width: shellWidth }}
      data-collapsed={folded ? "true" : "false"}
    >
      <div
        className={cn(
          "flex items-center pt-5 pb-3",
          folded ? "justify-center px-2" : "px-3",
        )}
      >
        {!folded ? (
          <div className="flex min-w-0 flex-1 items-center gap-2.5 px-1">
            <BrandMark className={`${BRAND_MARK_SIZE} shrink-0`} />
            <div className="min-w-0">
              <p className="font-display text-lg leading-none text-[var(--atelier-fg)]">Paperrust</p>
              <p className="mt-0.5 text-[11px] tracking-wide text-[var(--atelier-muted)] uppercase">
                Archive
              </p>
            </div>
          </div>
        ) : (
          <BrandMark className={BRAND_MARK_SIZE_COMPACT} />
        )}
      </div>

      <nav
        className={cn(
          "atelier-scroll flex-1 space-y-5 overflow-y-auto pb-4",
          folded ? "px-2" : "px-3",
        )}
      >
        <div className="space-y-0.5">
          {NAV.map((item) => (
            <NavLink
              key={item.to}
              {...item}
              collapsed={folded}
              onNavigate={onNavigate}
              badge={item.badge === "inbox" ? inbox : undefined}
            />
          ))}
        </div>
        {!folded ? (
          <>
            <div>
              <p className="px-2.5 pb-1.5 text-[11px] font-medium tracking-[0.14em] text-[var(--atelier-faint)] uppercase">
                Classement
              </p>
              <div className="space-y-0.5">
                {MANAGE.map((item) => (
                  <NavLink key={item.to} {...item} onNavigate={onNavigate} />
                ))}
              </div>
            </div>
            {views.length > 0 ? (
              <div>
                <p className="px-2.5 pb-1.5 text-[11px] font-medium tracking-[0.14em] text-[var(--atelier-faint)] uppercase">
                  Vues
                </p>
                <div className="space-y-0.5">
                  {views.map((v) => (
                    <NavLink
                      key={v.id}
                      to={`/documents?view=${v.id}`}
                      label={v.name}
                      icon={NAV[2]!.icon}
                      onNavigate={onNavigate}
                    />
                  ))}
                </div>
              </div>
            ) : null}
            <div>
              <p className="px-2.5 pb-1.5 text-[11px] font-medium tracking-[0.14em] text-[var(--atelier-faint)] uppercase">
                Automatisation
              </p>
              <div className="space-y-0.5">
                {AUTOMATION.map((item) => (
                  <NavLink key={item.to} {...item} onNavigate={onNavigate} />
                ))}
              </div>
            </div>
          </>
        ) : (
          <div className="space-y-0.5">
            {MANAGE.map((item) => (
              <NavLink key={item.to} {...item} collapsed onNavigate={onNavigate} />
            ))}
            {AUTOMATION.filter((i) => i.to === "/settings").map((item) => (
              <NavLink key={item.to} {...item} collapsed onNavigate={onNavigate} />
            ))}
          </div>
        )}
      </nav>

      {!folded ? (
        <div className="border-t border-[var(--atelier-border)] px-4 py-3 text-[11px] text-[var(--atelier-muted)]">
          {me ? (
            <p className="truncate text-[var(--atelier-fg)]">{me.name || me.email}</p>
          ) : (
            <div className="flex items-center justify-between gap-2">
              <span>Non connecté</span>
              <Link to="/login" className="text-[var(--atelier-accent)] hover:underline">
                Connexion
              </Link>
            </div>
          )}
          <p className="mt-1.5">OCR local · Postgres</p>
        </div>
      ) : null}

      {!drawer && !folded ? (
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="Redimensionner la barre latérale"
          title="Glisser pour redimensionner"
          onPointerDown={onResizeStart}
          onPointerMove={onResizeMove}
          onPointerUp={onResizeEnd}
          onPointerCancel={onResizeEnd}
          className={cn(
            "absolute top-0 right-0 z-20 h-full w-1.5 cursor-col-resize touch-none",
            "after:absolute after:inset-y-0 after:right-0 after:w-px after:bg-transparent after:transition-colors",
            "hover:after:bg-[var(--atelier-accent)]",
            dragging && "after:bg-[var(--atelier-accent)]",
          )}
        />
      ) : null}
      {!drawer ? (
        <button
          type="button"
          onClick={toggleCollapsed}
          aria-label={folded ? "Déplier la barre latérale" : "Replier la barre latérale"}
          title={folded ? "Déplier" : "Replier"}
          className={cn(
            "absolute top-1/2 right-0 z-30 flex size-5 -translate-y-1/2 translate-x-1/2 items-center justify-center",
            "rounded-full border border-[var(--atelier-border)] bg-[var(--atelier-sidebar)]",
            "text-[var(--atelier-muted)] shadow-sm transition-colors",
            "hover:border-[var(--atelier-accent)] hover:text-[var(--atelier-accent)]",
            "focus-visible:ring-2 focus-visible:ring-[var(--atelier-accent)] focus-visible:outline-none",
          )}
        >
          {folded ? (
            <ChevronRight className="size-3" strokeWidth={2} />
          ) : (
            <ChevronLeft className="size-3" strokeWidth={2} />
          )}
        </button>
      ) : null}
    </aside>
  );
}
