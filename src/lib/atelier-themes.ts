import type { ThemeMode } from "@/lib/theme";

export type AtelierTokens = {
  // Core
  "--color-bg": string;
  "--color-fg": string;
  "--color-surface": string;
  "--color-surface-2": string;
  "--color-muted": string;
  "--color-faint": string;
  "--color-border": string;
  "--color-primary": string;
  "--color-primary-fg": string;
  "--color-primary-hover": string;
  "--color-sidebar": string;
  "--color-sidebar-fg": string;
  "--color-sidebar-muted": string;
  "--color-sidebar-hover": string;
  "--color-sidebar-active": string;
  "--color-ring": string;
  // Atelier dashboard
  "--atelier-bg": string;
  "--atelier-fg": string;
  "--atelier-card": string;
  "--atelier-card-hover": string;
  "--atelier-muted": string;
  "--atelier-faint": string;
  "--atelier-border": string;
  "--atelier-border-strong": string;
  "--atelier-row": string;
  "--atelier-pill": string;
  "--atelier-pill-fg": string;
  "--atelier-track": string;
  "--atelier-accent": string;
  "--atelier-sidebar": string;
  "--atelier-nav-hover": string;
  "--atelier-thumb": string;
  "--atelier-search-border": string;
};

export type AtelierTheme = {
  id: string;
  name: string;
  /** Trois pastilles : fond, accent, texte */
  swatch: [string, string, string];
  light: AtelierTokens;
  dark: AtelierTokens;
};

export const ATELIER_THEME_KEY = "paperrust-atelier-theme";
export const DEFAULT_ATELIER_THEME = "atelier";

function pack(
  bg: string,
  fg: string,
  card: string,
  cardHover: string,
  muted: string,
  faint: string,
  border: string,
  borderStrong: string,
  row: string,
  pill: string,
  pillFg: string,
  accent: string,
  sidebar: string,
  navHover: string,
  thumb: string,
  searchBorder: string,
  primary: string,
  primaryFg: string,
  primaryHover: string,
  sideFg: string,
  sideMuted: string,
  sideHover: string,
  sideActive: string,
  surface2: string,
): AtelierTokens {
  return {
    "--color-bg": bg,
    "--color-fg": fg,
    "--color-surface": card,
    "--color-surface-2": surface2,
    "--color-muted": muted,
    "--color-faint": faint,
    "--color-border": border,
    "--color-primary": primary,
    "--color-primary-fg": primaryFg,
    "--color-primary-hover": primaryHover,
    "--color-sidebar": sidebar,
    "--color-sidebar-fg": sideFg,
    "--color-sidebar-muted": sideMuted,
    "--color-sidebar-hover": sideHover,
    "--color-sidebar-active": sideActive,
    "--color-ring": accent,
    "--atelier-bg": bg,
    "--atelier-fg": fg,
    "--atelier-card": card,
    "--atelier-card-hover": cardHover,
    "--atelier-muted": muted,
    "--atelier-faint": faint,
    "--atelier-border": border,
    "--atelier-border-strong": borderStrong,
    "--atelier-row": row,
    "--atelier-pill": pill,
    "--atelier-pill-fg": pillFg,
    "--atelier-track": pill,
    "--atelier-accent": accent,
    "--atelier-sidebar": sidebar,
    "--atelier-nav-hover": navHover,
    "--atelier-thumb": thumb,
    "--atelier-search-border": searchBorder,
  };
}

export const ATELIER_THEMES: AtelierTheme[] = [
  {
    id: "atelier",
    name: "Atelier",
    swatch: ["#F6F3EC", "#C9A45C", "#1C1915"],
    light: pack(
      "#F6F3EC", "#1C1915", "#FFFFFF", "#FFFCF7", "#9A9284", "#B0A898",
      "#EBE6DC", "#D4CDC0", "#EFEBE3", "#F0EBE1", "#8A7F6E", "#C9A45C",
      "#FFFFFF", "#F4F1EA", "#F3EFE6", "#E5E0D6",
      "#2C4A3E", "#F4F1EA", "#243E34", "#1C1915", "#9A9284", "#F4F1EA", "#EFEBE3", "#ECE6D9",
    ),
    dark: pack(
      "#12100E", "#F0EBE3", "#1C1915", "#24201A", "#9A9284", "#7A7368",
      "#2E2922", "#4A4338", "#2A2620", "#2A2620", "#C4B8A4", "#C9A45C",
      "#161310", "#24201A", "#2A2620", "#3A342C",
      "#C9A45C", "#1C1915", "#D4B36E", "#F0EBE3", "#8A8478", "#1C1915", "#2A241C", "#2A2620",
    ),
  },
  {
    // Extrait du mark.webp : feuilles crème #EAE0CC, crabe #A76643 / #704B2D, taupe #BFB096
    id: "marque",
    name: "Marque",
    swatch: ["#EAE0CC", "#A76643", "#704B2D"],
    light: pack(
      "#F3EBE0", "#2A1C14", "#FFF9F2", "#F7EDE4", "#8A7360", "#B09A88",
      "#E0D4C4", "#C8B8A4", "#E8DCD0", "#EAE0CC", "#7A6454", "#A76643",
      "#FFF9F2", "#F0E6DA", "#EAE0CC", "#D6CCB3",
      "#704B2D", "#FFF9F2", "#5A3A22", "#2A1C14", "#8A7360", "#F0E6DA", "#E8DCD0", "#E0D4C4",
    ),
    dark: pack(
      "#120E0A", "#EAE0CC", "#1A1410", "#241C16", "#A89078", "#7A6858",
      "#32281E", "#4A3C30", "#241C16", "#241C16", "#D6CCB3", "#C4845C",
      "#0E0A08", "#241C16", "#241C16", "#3E3228",
      "#C4845C", "#120E0A", "#D4946C", "#EAE0CC", "#8A7868", "#1A1410", "#32281E", "#241C16",
    ),
  },
  {
    id: "parchemin",
    name: "Parchemin",
    swatch: ["#F3E6D0", "#A67C52", "#3B2A1A"],
    light: pack(
      "#F3E6D0", "#3B2A1A", "#FFF8EC", "#FFF1D9", "#8A7358", "#B09A78",
      "#E6D4B8", "#D0B896", "#EBDBC4", "#EFE0C8", "#7A6248", "#A67C52",
      "#FFF8EC", "#F5E6CE", "#EFE0C8", "#E0CCB0",
      "#6A4A2E", "#FFF8EC", "#563A24", "#3B2A1A", "#8A7358", "#F5E6CE", "#EAD8BC", "#E8D4B4",
    ),
    dark: pack(
      "#1A140E", "#F0E4D2", "#261C14", "#302418", "#A89078", "#7A6858",
      "#3A2E22", "#5A4838", "#2E241C", "#2E241C", "#C4B098", "#C49A6A",
      "#140F0A", "#302418", "#2E241C", "#4A3A2C",
      "#C49A6A", "#1A140E", "#D4AA7A", "#F0E4D2", "#8A7868", "#261C14", "#3A2E22", "#302418",
    ),
  },
  {
    id: "ristretto",
    name: "Ristretto",
    swatch: ["#1A1210", "#E07A5F", "#F2E8E4"],
    light: pack(
      "#F7F0EE", "#2A1814", "#FFFFFF", "#FFF8F6", "#8A7068", "#B09890",
      "#E8D8D2", "#D0BCB4", "#EFE4E0", "#F0E6E2", "#7A5E56", "#C45C45",
      "#FFFFFF", "#F5EAE6", "#F0E6E2", "#E2D2CC",
      "#8B3A2E", "#FFF8F6", "#732E24", "#2A1814", "#8A7068", "#F5EAE6", "#EFE4E0", "#E8D8D2",
    ),
    dark: pack(
      "#140E0C", "#F2E8E4", "#1E1614", "#2A1E1A", "#A89088", "#7A6860",
      "#3A2C28", "#5A443C", "#2A201C", "#2A201C", "#C4B0A8", "#E07A5F",
      "#100C0A", "#2A1E1A", "#2A201C", "#4A3832",
      "#E07A5F", "#140E0C", "#EB8A72", "#F2E8E4", "#8A7870", "#1E1614", "#3A2C28", "#2A1E1A",
    ),
  },
  {
    id: "sauge",
    name: "Sauge",
    swatch: ["#EEF2EC", "#5F7A66", "#1C241E"],
    light: pack(
      "#EEF2EC", "#1C241E", "#FAFCFA", "#F4F8F4", "#6E7A70", "#98A498",
      "#DCE4DC", "#C4D0C4", "#E4EBE4", "#E8EEE8", "#5E6A60", "#5F7A66",
      "#FAFCFA", "#EAF0EA", "#E8EEE8", "#D4DED4",
      "#3D5A4C", "#FAFCFA", "#324A3E", "#1C241E", "#6E7A70", "#EAF0EA", "#E4EBE4", "#DCE4DC",
    ),
    dark: pack(
      "#101410", "#E6EEE6", "#181E18", "#222A22", "#8A9A8A", "#687868",
      "#2A342A", "#445044", "#222A22", "#222A22", "#B0C0B0", "#7A9A7A",
      "#0C100C", "#222A22", "#222A22", "#3A463A",
      "#7A9A7A", "#101410", "#8AAA8A", "#E6EEE6", "#7A8A7A", "#181E18", "#2A342A", "#222A22",
    ),
  },
  {
    id: "ardoise",
    name: "Ardoise",
    swatch: ["#EEF1F4", "#5A6E7A", "#1A2228"],
    light: pack(
      "#EEF1F4", "#1A2228", "#FAFBFC", "#F4F6F8", "#6E7A84", "#96A0A8",
      "#DCE2E8", "#C4CED6", "#E4EAEF", "#E8EEF2", "#5E6A74", "#5A6E7A",
      "#FAFBFC", "#EAEFF3", "#E8EEF2", "#D4DCE4",
      "#3A4E5A", "#FAFBFC", "#2E3E48", "#1A2228", "#6E7A84", "#EAEFF3", "#E4EAEF", "#DCE2E8",
    ),
    dark: pack(
      "#0E1216", "#E4EAEF", "#161C22", "#1E262E", "#8A96A0", "#687078",
      "#2A343E", "#44505A", "#1E262E", "#1E262E", "#B0BAC4", "#7A9AAA",
      "#0A0E12", "#1E262E", "#1E262E", "#3A4650",
      "#7A9AAA", "#0E1216", "#8AAABA", "#E4EAEF", "#78848E", "#161C22", "#2A343E", "#1E262E",
    ),
  },
  {
    id: "terracotta",
    name: "Terracotta",
    swatch: ["#F6EDE6", "#C45C3A", "#2A1810"],
    light: pack(
      "#F6EDE6", "#2A1810", "#FFF9F5", "#FFF2EA", "#8A6E60", "#B09888",
      "#E8D8CC", "#D0BCAE", "#EFE4DC", "#F0E6DE", "#7A5E50", "#C45C3A",
      "#FFF9F5", "#F5EAE2", "#F0E6DE", "#E2D2C6",
      "#8B3A22", "#FFF9F5", "#732E1A", "#2A1810", "#8A6E60", "#F5EAE2", "#EFE4DC", "#E8D8CC",
    ),
    dark: pack(
      "#160E0A", "#F2E6DE", "#221610", "#2E1E16", "#A88878", "#7A6050",
      "#3A2A20", "#5A4234", "#2A1E16", "#2A1E16", "#C4A898", "#E07A55",
      "#100A08", "#2E1E16", "#2A1E16", "#4A3628",
      "#E07A55", "#160E0A", "#EB8A68", "#F2E6DE", "#8A7060", "#221610", "#3A2A20", "#2E1E16",
    ),
  },
  {
    id: "indigo",
    name: "Indigo",
    swatch: ["#12131C", "#7B8CDE", "#E8EAF4"],
    light: pack(
      "#F0F1F8", "#1A1C2A", "#FAFBFE", "#F4F5FC", "#6E7288", "#989CB0",
      "#DCDFEA", "#C4C8D8", "#E4E6F0", "#E8EAF2", "#5E6278", "#5B6BC4",
      "#FAFBFE", "#EAECF6", "#E8EAF2", "#D4D8E6",
      "#3A4A9A", "#FAFBFE", "#2E3A7E", "#1A1C2A", "#6E7288", "#EAECF6", "#E4E6F0", "#DCDFEA",
    ),
    dark: pack(
      "#0C0E16", "#E8EAF4", "#14161E", "#1C1E2A", "#8A8EA4", "#686C80",
      "#2A2E3E", "#44485A", "#1C1E2A", "#1C1E2A", "#B0B4C8", "#7B8CDE",
      "#080A12", "#1C1E2A", "#1C1E2A", "#3A3E50",
      "#7B8CDE", "#0C0E16", "#8B9CEE", "#E8EAF4", "#787C90", "#14161E", "#2A2E3E", "#1C1E2A",
    ),
  },
  {
    id: "lavande",
    name: "Lavande",
    swatch: ["#F4F0F8", "#7A6B9A", "#221C2A"],
    light: pack(
      "#F4F0F8", "#221C2A", "#FCFAFE", "#F8F4FC", "#786E88", "#A098B0",
      "#E4DCEE", "#CEC4D8", "#ECE6F2", "#F0EAF4", "#685E78", "#7A6B9A",
      "#FCFAFE", "#F0EAF6", "#F0EAF4", "#DAD2E4",
      "#5A4A7A", "#FCFAFE", "#483A64", "#221C2A", "#786E88", "#F0EAF6", "#ECE6F2", "#E4DCEE",
    ),
    dark: pack(
      "#120E16", "#EEE8F4", "#1A1620", "#241E2C", "#968CA8", "#706880",
      "#322A3C", "#4A4058", "#241E2C", "#241E2C", "#B8AEC4", "#9A8ABA",
      "#0C0A12", "#241E2C", "#241E2C", "#3E364C",
      "#9A8ABA", "#120E16", "#AA9ACA", "#EEE8F4", "#807890", "#1A1620", "#322A3C", "#241E2C",
    ),
  },
  {
    id: "foret",
    name: "Forêt",
    swatch: ["#0E1610", "#6DB892", "#E4F0E8"],
    light: pack(
      "#EAF2EC", "#142018", "#F6FAF7", "#EEF6F0", "#5E7264", "#8A9E90",
      "#D2E0D6", "#B8CCBE", "#DEEAE2", "#E2EEE6", "#4E6254", "#2F5D45",
      "#F6FAF7", "#E6F0EA", "#E2EEE6", "#C8D8CE",
      "#2F5D45", "#F6FAF7", "#244A36", "#142018", "#5E7264", "#E6F0EA", "#DEEAE2", "#D2E0D6",
    ),
    dark: pack(
      "#0A120C", "#E4F0E8", "#121A14", "#1A241C", "#849E8C", "#5E7868",
      "#243028", "#3A4A3E", "#1A241C", "#1A241C", "#A8C0B0", "#6DB892",
      "#060E08", "#1A241C", "#1A241C", "#344038",
      "#6DB892", "#0A120C", "#7DC8A2", "#E4F0E8", "#6E8676", "#121A14", "#243028", "#1A241C",
    ),
  },
  {
    id: "nord",
    name: "Mer du Nord",
    swatch: ["#E8EEF0", "#4A7A8A", "#142028"],
    light: pack(
      "#E8EEF0", "#142028", "#F6FAFB", "#EEF4F6", "#5E7278", "#8A9EA4",
      "#D0DCE0", "#B4C4CA", "#DCE6EA", "#E0EAEE", "#4E6268", "#4A7A8A",
      "#F6FAFB", "#E6F0F2", "#E0EAEE", "#C6D4D8",
      "#2E5A68", "#F6FAFB", "#244850", "#142028", "#5E7278", "#E6F0F2", "#DCE6EA", "#D0DCE0",
    ),
    dark: pack(
      "#0A1014", "#E0EAEF", "#12181C", "#1A2228", "#8498A0", "#5E7078",
      "#283238", "#3E4E56", "#1A2228", "#1A2228", "#A8BCC4", "#5A9AAA",
      "#060C10", "#1A2228", "#1A2228", "#344048",
      "#5A9AAA", "#0A1014", "#6AAABA", "#E0EAEF", "#6E828A", "#12181C", "#283238", "#1A2228",
    ),
  },
  {
    id: "sepia",
    name: "Sépia",
    swatch: ["#EDE4D4", "#8B6914", "#2A2010"],
    light: pack(
      "#EDE4D4", "#2A2010", "#FAF6EE", "#F4ECDC", "#7A6A4E", "#A89878",
      "#DDD0B8", "#C4B494", "#E6DAC4", "#EAE0CC", "#6A5A3E", "#8B6914",
      "#FAF6EE", "#F0E6D4", "#EAE0CC", "#D4C8AE",
      "#5A4210", "#FAF6EE", "#48340C", "#2A2010", "#7A6A4E", "#F0E6D4", "#E6DAC4", "#DDD0B8",
    ),
    dark: pack(
      "#14100A", "#EDE4D4", "#1E1810", "#2A2216", "#A09070", "#746850",
      "#3A3224", "#544834", "#2A2216", "#2A2216", "#C4B490", "#C4A04A",
      "#100C08", "#2A2216", "#2A2216", "#4A4030",
      "#C4A04A", "#14100A", "#D4B05A", "#EDE4D4", "#887858", "#1E1810", "#3A3224", "#2A2216",
    ),
  },
  {
    id: "graphite",
    name: "Graphite",
    swatch: ["#111213", "#A0A4A8", "#E8EAEC"],
    light: pack(
      "#F0F1F2", "#18191A", "#FAFBFC", "#F4F5F6", "#6E7276", "#989CA0",
      "#DCDEE0", "#C4C6C8", "#E4E6E8", "#E8EAEC", "#5E6266", "#4A4E52",
      "#FAFBFC", "#EAECED", "#E8EAEC", "#D4D6D8",
      "#2A2E32", "#FAFBFC", "#1E2226", "#18191A", "#6E7276", "#EAECED", "#E4E6E8", "#DCDEE0",
    ),
    dark: pack(
      "#0C0D0E", "#E8EAEC", "#161718", "#1E1F20", "#8A8E92", "#686C70",
      "#2A2C2E", "#424446", "#1E1F20", "#1E1F20", "#B0B4B8", "#A0A4A8",
      "#08090A", "#1E1F20", "#1E1F20", "#383A3C",
      "#A0A4A8", "#0C0D0E", "#B0B4B8", "#E8EAEC", "#787C80", "#161718", "#2A2C2E", "#1E1F20",
    ),
  },
  {
    id: "lichen",
    name: "Lichen",
    swatch: ["#F0F2EA", "#7A8B6E", "#1E2418"],
    light: pack(
      "#F0F2EA", "#1E2418", "#FAFBF7", "#F4F6EE", "#6E7664", "#98A088",
      "#DEE2D4", "#C6CCB6", "#E6EAD8", "#EAEEE0", "#5E6654", "#7A8B6E",
      "#FAFBF7", "#EEF2E6", "#EAEEE0", "#D6DAC8",
      "#4A5E3F", "#FAFBF7", "#3A4A30", "#1E2418", "#6E7664", "#EEF2E6", "#E6EAD8", "#DEE2D4",
    ),
    dark: pack(
      "#10140C", "#E8EEE0", "#181E14", "#222A1A", "#8A9680", "#687060",
      "#2A3424", "#445038", "#222A1A", "#222A1A", "#B0BC9C", "#8AAA6E",
      "#0C1008", "#222A1A", "#222A1A", "#3A4630",
      "#8AAA6E", "#10140C", "#9ABA7E", "#E8EEE0", "#788068", "#181E14", "#2A3424", "#222A1A",
    ),
  },
  {
    id: "cuivre",
    name: "Cuivre",
    swatch: ["#F7EFE6", "#B87333", "#2A1C10"],
    light: pack(
      "#F7EFE6", "#2A1C10", "#FFF9F2", "#FFF3E8", "#8A7058", "#B09878",
      "#E8D8C4", "#D0BC9E", "#EFE4D4", "#F0E6D8", "#7A5E44", "#B87333",
      "#FFF9F2", "#F5EAE0", "#F0E6D8", "#E2D2BC",
      "#8A4A18", "#FFF9F2", "#703A12", "#2A1C10", "#8A7058", "#F5EAE0", "#EFE4D4", "#E8D8C4",
    ),
    dark: pack(
      "#140E08", "#F2E6D8", "#1E1610", "#2A1E14", "#A88868", "#7A6048",
      "#3A2C1E", "#5A4430", "#2A1E14", "#2A1E14", "#C4A888", "#D4924A",
      "#0E0A06", "#2A1E14", "#2A1E14", "#4A3824",
      "#D4924A", "#140E08", "#E4A25A", "#F2E6D8", "#8A7050", "#1E1610", "#3A2C1E", "#2A1E14",
    ),
  },
  {
    id: "encre",
    name: "Encre",
    swatch: ["#0F1419", "#D4A05A", "#E8EEF2"],
    light: pack(
      "#F2F4F6", "#14181C", "#FAFBFC", "#F4F6F8", "#6A727A", "#949CA4",
      "#DCE0E4", "#C4CAD0", "#E4E8EC", "#E8ECF0", "#5A626A", "#8A5A22",
      "#FAFBFC", "#EAEEF2", "#E8ECF0", "#D4DAE0",
      "#2A3540", "#FAFBFC", "#1E2830", "#14181C", "#6A727A", "#EAEEF2", "#E4E8EC", "#DCE0E4",
    ),
    dark: pack(
      "#0F1419", "#E8EEF2", "#171C22", "#1F262E", "#8A949E", "#66707A",
      "#2C343C", "#46505A", "#1F262E", "#1F262E", "#B0BAC4", "#D4A05A",
      "#0A0E12", "#1F262E", "#1F262E", "#3A444E",
      "#D4A05A", "#0F1419", "#E0B06A", "#E8EEF2", "#78828C", "#171C22", "#2C343C", "#1F262E",
    ),
  },
];

export function getAtelierTheme(id: string | null | undefined): AtelierTheme {
  return ATELIER_THEMES.find((t) => t.id === id) ?? ATELIER_THEMES[0]!;
}

export function readStoredAtelierThemeId(): string {
  try {
    const v = localStorage.getItem(ATELIER_THEME_KEY);
    if (v && ATELIER_THEMES.some((t) => t.id === v)) return v;
  } catch {
    /* ignore */
  }
  return DEFAULT_ATELIER_THEME;
}

const TOKEN_KEYS = Object.keys(ATELIER_THEMES[0]!.light) as (keyof AtelierTokens)[];

export function applyAtelierTheme(id: string, mode: ThemeMode): void {
  const theme = getAtelierTheme(id);
  const tokens = mode === "dark" ? theme.dark : theme.light;
  const root = document.documentElement;
  root.dataset.atelier = theme.id;
  for (const key of TOKEN_KEYS) {
    root.style.setProperty(key, tokens[key]);
  }
  // Shadow tokens for dark/light surfaces
  if (mode === "dark") {
    root.style.setProperty(
      "--atelier-shadow",
      "0 1px 2px rgb(0 0 0 / 0.35), 0 10px 28px rgb(0 0 0 / 0.35)",
    );
    root.style.setProperty(
      "--shadow-border",
      "0px 0px 0px 1px rgb(255 255 255 / 0.06), 0px 1px 2px -1px rgb(0 0 0 / 0.4), 0px 2px 4px 0px rgb(0 0 0 / 0.3)",
    );
  } else {
    root.style.setProperty(
      "--atelier-shadow",
      "0 1px 2px rgb(28 25 21 / 0.04), 0 8px 24px rgb(28 25 21 / 0.04)",
    );
    root.style.setProperty(
      "--shadow-border",
      "0px 0px 0px 1px rgb(28 25 21 / 0.06), 0px 1px 2px -1px rgb(28 25 21 / 0.06), 0px 2px 4px 0px rgb(28 25 21 / 0.04)",
    );
  }
}
