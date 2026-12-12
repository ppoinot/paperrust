import { useQuery } from "@tanstack/react-query";
import { ClientOnly, createFileRoute, Link } from "@tanstack/react-router";
import { Menu } from "lucide-react";
import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { Sparkline } from "@/components/dashboard/sparkline";
import { UploadDropzone } from "@/components/documents/upload-dropzone";
import { DocThumb } from "@/components/documents/thumb";
import { TagChip } from "@/components/documents/tag-chip";
import { CommandPalette } from "@/components/layout/command-palette";
import { LightSidebar } from "@/components/layout/light-sidebar";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { isAuthRequired } from "@/lib/auth/auth-required";
import { fetchDashboard } from "@/lib/paperless/actions";
import { formatDate, ocrStatusLabel, sortTagsForGrid } from "@/lib/paperless/format";
import type { DashboardStats, DocumentListItem } from "@/lib/paperless/types";
import { cn } from "@/lib/utils";

const MonthlyChart = lazy(() =>
  import("@/components/dashboard/monthly-chart.client").then((m) => ({ default: m.MonthlyChart })),
);

type MonthPeriod = 3 | 6 | 12 | "all";

const MONTH_PERIOD_KEY = "paperrust-month-period";
const MONTH_PERIODS: { id: MonthPeriod; label: string }[] = [
  { id: 3, label: "3 mois" },
  { id: 6, label: "6 mois" },
  { id: 12, label: "12 mois" },
  { id: "all", label: "Tout" },
];

function readMonthPeriod(): MonthPeriod {
  try {
    const raw = localStorage.getItem(MONTH_PERIOD_KEY);
    if (raw === "3" || raw === "6" || raw === "12") return Number(raw) as MonthPeriod;
    if (raw === "all") return "all";
  } catch {
    /* ignore */
  }
  return 6;
}

function sliceByMonthPeriod(
  series: { month: string; count: number }[],
  period: MonthPeriod,
): { month: string; count: number }[] {
  const sorted = [...series].sort((a, b) => a.month.localeCompare(b.month));
  if (period === "all") return sorted;
  return sorted.slice(-period);
}

export const Route = createFileRoute("/")({
  loader: async () => {
    try {
      return await fetchDashboard();
    } catch (err) {
      if (isAuthRequired(err)) return null;
      console.error("[paperrust] dashboard loader", err);
      return null;
    }
  },
  component: Dashboard,
});

function StatCard({
  label,
  value,
  hint,
  spark,
}: {
  label: string;
  value: string;
  hint?: string;
  spark?: boolean;
}) {
  return (
    <div className="relative overflow-hidden rounded-2xl bg-[var(--atelier-card)] px-5 pt-4 pb-5 shadow-[var(--atelier-shadow)]">
      <p className="text-[13px] text-[var(--atelier-muted)] lowercase">{label}</p>
      <p className="mt-2 font-sans text-[28px] leading-none tracking-tight text-[var(--atelier-fg)] tabular-nums">
        {value}
      </p>
      {hint ? <p className="mt-1.5 text-xs text-[var(--atelier-faint)]">{hint}</p> : null}
      {spark ? (
        <Sparkline className="pointer-events-none absolute right-2 bottom-1 h-12 w-[55%] max-w-[140px]" />
      ) : null}
    </div>
  );
}

function VenturePill({ doc }: { doc: DocumentListItem }) {
  const tag = doc.tags[0];
  const label = tag?.name ?? "Tags";
  const color = tag?.color;
  return (
    <span
      className={cn(
        "inline-flex max-w-[120px] truncate rounded-full px-2.5 py-1 text-[11px] font-medium",
        !color && "bg-[var(--atelier-pill)] text-[var(--atelier-pill-fg)]",
      )}
      style={
        color
          ? {
              background: `color-mix(in oklab, ${color} 22%, var(--atelier-card))`,
              color: `color-mix(in oklab, ${color} 72%, var(--atelier-fg))`,
              boxShadow: `inset 0 0 0 1px color-mix(in oklab, ${color} 28%, transparent)`,
            }
          : undefined
      }
      title={label}
    >
      {label}
    </span>
  );
}

function Dashboard() {
  const initial = Route.useLoaderData();
  const { data, isLoading } = useQuery({
    queryKey: ["dashboard"],
    queryFn: () => fetchDashboard(),
    ...(initial ? { initialData: initial } : {}),
  });

  const [monthPeriod, setMonthPeriod] = useState<MonthPeriod>(6);
  useEffect(() => {
    setMonthPeriod(readMonthPeriod());
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem(MONTH_PERIOD_KEY, String(monthPeriod));
    } catch {
      /* ignore */
    }
  }, [monthPeriod]);

  const [navOpen, setNavOpen] = useState(false);
  const stats: DashboardStats | undefined = data ?? undefined;
  const storageLabel = stats
    ? String(Math.round(stats.storageBytes / (1024 * 1024)))
    : "—";
  const maxType = Math.max(1, ...(stats?.byType.map((t) => t.count) ?? [1]));
  const monthSeries = useMemo(
    () => sliceByMonthPeriod(stats?.byMonth ?? [], monthPeriod),
    [stats?.byMonth, monthPeriod],
  );
  const monthTotal = useMemo(
    () => monthSeries.reduce((n, m) => n + m.count, 0),
    [monthSeries],
  );

  return (
    <div className="flex min-h-dvh bg-[var(--atelier-bg)] text-[var(--atelier-fg)]">
      <LightSidebar inbox={stats?.inbox ?? 0} />
      <Sheet open={navOpen} onOpenChange={setNavOpen}>
        <SheetContent
          side="left"
          className="w-[min(20rem,88vw)] border-r border-[var(--atelier-border)] bg-[var(--atelier-sidebar)] p-0 text-[var(--atelier-fg)]"
        >
          <LightSidebar
            inbox={stats?.inbox ?? 0}
            variant="drawer"
            onNavigate={() => setNavOpen(false)}
          />
        </SheetContent>
      </Sheet>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex flex-wrap items-center justify-between gap-4 px-5 pt-7 pb-2 sm:px-6 lg:px-8 xl:px-10">
          <div className="flex min-w-0 items-start gap-2">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="mt-1 md:hidden"
              onClick={() => setNavOpen(true)}
              aria-label="Ouvrir le menu"
            >
              <Menu className="size-5" />
            </Button>
            <div className="min-w-0">
            <h1 className="font-display text-[40px] leading-none tracking-tight md:text-[46px]">
              Archive personnelle
            </h1>
            <p className="mt-2 max-w-xl text-sm text-[var(--atelier-muted)]">
              « Écris cela pour mémoire dans un livre. » — Exode 17:14
            </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2.5 self-center">
            <CommandPalette />
            <ThemeToggle />
          </div>
        </header>

        <main className="w-full flex-1 space-y-5 px-5 py-5 sm:px-6 lg:px-8 xl:px-10">
          <UploadDropzone appearance="atelier" />

          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="documents"
              value={stats ? String(stats.documents) : "—"}
              hint={stats ? `${stats.pages} pages` : undefined}
            />
            <StatCard
              label="à traiter"
              value={stats ? `#${stats.inbox}` : "—"}
              hint="Inbox"
              spark
            />
            <StatCard
              label="OCR en cours"
              value={stats ? String(stats.ocrPending) : "—"}
              hint={stats ? `${stats.ocrDone} terminés` : undefined}
              spark
            />
            <StatCard
              label="stockage"
              value={storageLabel}
              hint={stats ? `${stats.tags} étiquettes` : undefined}
              spark
            />
          </div>

          <div className="grid items-stretch gap-4 lg:grid-cols-[1.35fr_1fr]">
            <div className="rounded-2xl bg-[var(--atelier-card)] p-4 shadow-[var(--atelier-shadow)]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] font-medium tracking-[0.14em] text-[var(--atelier-muted)] uppercase">
                  Entrées par mois
                </p>
                <div className="flex items-center gap-2">
                  {monthSeries.length ? (
                    <p className="text-[12px] text-[var(--atelier-faint)] tabular-nums">
                      {monthTotal} sur la période
                    </p>
                  ) : null}
                  <div
                    role="group"
                    aria-label="Période du graphique"
                    className="flex rounded-full border border-[var(--atelier-border)] bg-[var(--atelier-bg)] p-0.5"
                  >
                    {MONTH_PERIODS.map((p) => (
                      <button
                        key={String(p.id)}
                        type="button"
                        onClick={() => setMonthPeriod(p.id)}
                        aria-pressed={monthPeriod === p.id}
                        className={cn(
                          "rounded-full px-2 py-1 text-[11px] transition-colors",
                          monthPeriod === p.id
                            ? "bg-[var(--atelier-card)] font-medium text-[var(--atelier-fg)] shadow-sm"
                            : "text-[var(--atelier-muted)] hover:text-[var(--atelier-fg)]",
                        )}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
              <div
                id="dashboard-month-chart"
                data-dashboard="month-chart"
                className="dashboard-month-chart mt-3 overflow-hidden"
                style={{ height: 168, maxHeight: 168 }}
              >
                {monthSeries.length ? (
                  <ClientOnly fallback={<div className="h-full animate-pulse rounded-md bg-[var(--atelier-thumb)]" />}>
                    <Suspense fallback={<div className="h-full animate-pulse rounded-md bg-[var(--atelier-thumb)]" />}>
                      <MonthlyChart data={monthSeries} />
                    </Suspense>
                  </ClientOnly>
                ) : (
                  <p className="pt-10 text-center text-sm text-[var(--atelier-muted)]">
                    {isLoading ? "Chargement…" : "Pas encore de série"}
                  </p>
                )}
              </div>
            </div>

            <div className="flex max-h-[220px] flex-col rounded-2xl bg-[var(--atelier-card)] p-4 shadow-[var(--atelier-shadow)]">
              <p className="shrink-0 text-[11px] font-medium tracking-[0.14em] text-[var(--atelier-muted)] uppercase">
                Par type
              </p>
              <ul className="atelier-scroll mt-3 min-h-0 flex-1 space-y-2 overflow-x-hidden overflow-y-auto pr-0.5">
                {(stats?.byType ?? []).map((row) => {
                  const bar = (
                    <>
                      <span className="w-[36%] min-w-0 shrink-0 truncate" title={row.name}>
                        {row.name}
                      </span>
                      <span className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-[var(--atelier-track)]">
                        <span
                          className="block h-full max-w-full rounded-full bg-[var(--atelier-accent)]"
                          style={{ width: `${Math.min(100, (row.count / maxType) * 100)}%` }}
                        />
                      </span>
                      <span className="tabular w-8 shrink-0 text-right text-[var(--atelier-muted)]">
                        {row.count}
                      </span>
                    </>
                  );
                  return (
                    <li key={row.id ?? row.name} className="min-w-0">
                      {row.id ? (
                        <Link
                          to="/documents"
                          search={{ type: String(row.id) }}
                          className="-mx-1 flex min-w-0 items-center gap-2.5 rounded-lg px-1 py-0.5 text-sm text-[var(--atelier-fg)] transition-colors hover:bg-[var(--atelier-card-hover)] hover:text-[var(--atelier-accent)]"
                        >
                          {bar}
                        </Link>
                      ) : (
                        <div className="flex min-w-0 items-center gap-2.5 text-sm text-[var(--atelier-fg)]">
                          {bar}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>

          <section>
            <div className="mb-3 flex items-end justify-between gap-3">
              <h2 className="font-display text-2xl tracking-tight">Documents récents</h2>
              <Link
                to="/documents"
                search={{}}
                className="text-sm text-[var(--atelier-accent)] hover:underline"
              >
                Tout voir
              </Link>
            </div>

            <div className="mb-4 grid gap-3 sm:grid-cols-3">
              {(stats?.recent ?? []).slice(0, 3).map((d) => (
                <Link
                  key={`card-${d.id}`}
                  to="/documents/$id"
                  params={{ id: String(d.id) }}
                  className="flex gap-3 rounded-2xl bg-[var(--atelier-card)] p-3 shadow-[var(--atelier-shadow)] transition-colors hover:bg-[var(--atelier-card-hover)]"
                >
                  <DocThumb
                    documentId={d.id}
                    svg={d.thumbnailSvg}
                    alt=""
                    className="h-[72px] w-14 shrink-0 rounded-lg bg-[var(--atelier-thumb)]"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium text-[var(--atelier-fg)]">{d.title}</p>
                    <p className="mt-0.5 truncate text-xs text-[var(--atelier-muted)]">
                      {d.correspondentName ?? "Sans correspondant"} · {formatDate(d.createdDate)}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1">
                      {sortTagsForGrid(d.tags)
                        .slice(0, 2)
                        .map((t) => (
                          <TagChip key={t.id} tag={t} />
                        ))}
                    </div>
                  </div>
                </Link>
              ))}
            </div>

            <div className="overflow-hidden rounded-2xl bg-[var(--atelier-card)] shadow-[var(--atelier-shadow)]">
              <div className="grid grid-cols-[minmax(0,1fr)_120px_140px] gap-4 border-b border-[var(--atelier-row)] px-4 py-2.5 text-[12px] text-[var(--atelier-muted)]">
                <span>Document</span>
                <span>Venture</span>
                <span>Tags</span>
              </div>
              <ul>
                {(stats?.recent ?? []).map((d, i) => (
                  <li key={d.id}>
                    <Link
                      to="/documents/$id"
                      params={{ id: String(d.id) }}
                      className={cn(
                        "grid grid-cols-[minmax(0,1fr)_120px_140px] items-center gap-4 px-4 py-3 transition-colors hover:bg-[var(--atelier-card-hover)]",
                        i > 0 && "border-t border-[var(--atelier-row)]",
                      )}
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <DocThumb
                          documentId={d.id}
                          svg={d.thumbnailSvg}
                          alt=""
                          className="size-9 shrink-0 rounded-md bg-[var(--atelier-thumb)]"
                        />
                        <span className="truncate text-[14px] text-[var(--atelier-fg)]">{d.title}</span>
                      </div>
                      <VenturePill doc={d} />
                      <p className="truncate text-[13px] text-[var(--atelier-muted)]">
                        {d.correspondentName ?? formatDate(d.createdDate) ?? "—"}
                      </p>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </section>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="rounded-2xl bg-[var(--atelier-card)] p-4 shadow-[var(--atelier-shadow)]">
              <p className="text-[11px] font-medium tracking-[0.14em] text-[var(--atelier-muted)] uppercase">
                File d&apos;OCR
              </p>
              <ul className="mt-3 space-y-2">
                {(stats?.jobs ?? []).map((j) => (
                  <li key={j.id} className="flex items-center gap-2 text-sm">
                    <span
                      className={
                        j.status === "success"
                          ? "size-1.5 rounded-full bg-ok"
                          : j.status === "failed"
                            ? "size-1.5 rounded-full bg-danger"
                            : "size-1.5 rounded-full bg-[var(--atelier-accent)]"
                      }
                    />
                    <span className="flex-1 truncate" title={j.filename}>
                      {j.filename}
                    </span>
                    <span className="text-xs text-[var(--atelier-faint)]">
                      {ocrStatusLabel(j.status, j.message)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="rounded-2xl bg-[var(--atelier-card)] p-4 shadow-[var(--atelier-shadow)]">
              <p className="text-[11px] font-medium tracking-[0.14em] text-[var(--atelier-muted)] uppercase">
                Vues
              </p>
              <ul className="mt-3 space-y-1">
                {(stats?.views ?? []).map((v) => (
                  <li key={v.id}>
                    <Link
                      to="/documents"
                      search={{ view: String(v.id) }}
                      className="block rounded-lg px-2 py-2 text-sm text-[var(--atelier-fg)] hover:bg-[var(--atelier-nav-hover)]"
                    >
                      {v.name}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
