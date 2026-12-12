import { useCallback, useSyncExternalStore } from "react";

const WIDTH_KEY = "paperrust-sidebar-width";
const COLLAPSED_KEY = "paperrust-sidebar-collapsed";

export const SIDEBAR_MIN_W = 180;
export const SIDEBAR_MAX_W = 360;
export const SIDEBAR_DEFAULT_W = 220;
export const SIDEBAR_COLLAPSED_W = 68;

type Snapshot = { width: number; collapsed: boolean };

function clampWidth(n: number): number {
  return Math.min(SIDEBAR_MAX_W, Math.max(SIDEBAR_MIN_W, Math.round(n)));
}

function readWidth(): number {
  try {
    const n = Number(localStorage.getItem(WIDTH_KEY));
    if (Number.isFinite(n) && n >= SIDEBAR_MIN_W && n <= SIDEBAR_MAX_W) {
      return Math.round(n);
    }
  } catch {
    /* ignore */
  }
  return SIDEBAR_DEFAULT_W;
}

function readCollapsed(): boolean {
  try {
    return localStorage.getItem(COLLAPSED_KEY) === "1";
  } catch {
    return false;
  }
}

/** In-memory singleton — Accueil and AppShell share the same rail state. */
let snapshot: Snapshot =
  typeof window === "undefined"
    ? { width: SIDEBAR_DEFAULT_W, collapsed: false }
    : { width: readWidth(), collapsed: readCollapsed() };

const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

function persist() {
  try {
    localStorage.setItem(WIDTH_KEY, String(snapshot.width));
    localStorage.setItem(COLLAPSED_KEY, snapshot.collapsed ? "1" : "0");
  } catch {
    /* ignore */
  }
}

function subscribe(onStoreChange: () => void) {
  listeners.add(onStoreChange);
  const onStorage = (e: StorageEvent) => {
    if (e.key !== WIDTH_KEY && e.key !== COLLAPSED_KEY && e.key !== null) return;
    snapshot = { width: readWidth(), collapsed: readCollapsed() };
    onStoreChange();
  };
  if (typeof window !== "undefined") {
    window.addEventListener("storage", onStorage);
  }
  return () => {
    listeners.delete(onStoreChange);
    if (typeof window !== "undefined") {
      window.removeEventListener("storage", onStorage);
    }
  };
}

function getSnapshot(): Snapshot {
  return snapshot;
}

function getServerSnapshot(): Snapshot {
  return { width: SIDEBAR_DEFAULT_W, collapsed: false };
}

export function useSidebarLayout() {
  const state = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  const setWidth = useCallback((next: number | ((prev: number) => number)) => {
    const value = typeof next === "function" ? next(snapshot.width) : next;
    const width = clampWidth(value);
    if (width === snapshot.width) return;
    snapshot = { ...snapshot, width };
    persist();
    emit();
  }, []);

  const setCollapsed = useCallback((next: boolean | ((prev: boolean) => boolean)) => {
    const collapsed = typeof next === "function" ? next(snapshot.collapsed) : next;
    if (collapsed === snapshot.collapsed) return;
    snapshot = { ...snapshot, collapsed };
    persist();
    emit();
  }, []);

  const toggleCollapsed = useCallback(() => {
    snapshot = { ...snapshot, collapsed: !snapshot.collapsed };
    persist();
    emit();
  }, []);

  return {
    width: state.width,
    collapsed: state.collapsed,
    setWidth,
    setCollapsed,
    toggleCollapsed,
  };
}
