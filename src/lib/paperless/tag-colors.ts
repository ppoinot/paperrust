/** Palette d’étiquettes — tons maturés qui tiennent clair et sombre atelier. */
export const TAG_COLOR_PALETTE: readonly string[] = [
  "#C9A45C", // or atelier
  "#B8956A", // miel
  "#A67C52", // bronze
  "#8B7355", // chêne
  "#9A8260", // blé
  "#9A4A28", // terracotta
  "#C47A5A", // argile
  "#B86B4A", // rouille
  "#D4A07A", // sable
  "#A67A6A", // rose poussière
  "#8B6B7A", // mauve
  "#5B4E6A", // prune
  "#6B7F8A", // ardoise
  "#4A5A6A", // acier
  "#5A6E7A", // bleu brume
  "#3D5A4C", // sapin
  "#5F7A66", // mousse
  "#7A8B6E", // sauge
  "#4A5E3F", // olivier
  "#6A5340", // cacao
  "#7A6B4E", // khaki
  "#6E5A4A", // taupe
  "#57534E", // pierre
  "#4E5A52", // vert charbon
] as const;

export const DEFAULT_TAG_COLOR = TAG_COLOR_PALETTE[0]!;

export function normalizeTagColor(color: string | undefined | null): string {
  if (!color) return DEFAULT_TAG_COLOR;
  const hex = color.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(hex)) return hex.toUpperCase();
  if (/^#[0-9a-fA-F]{3}$/.test(hex)) {
    const [, a, b, c] = hex;
    return `#${a}${a}${b}${b}${c}${c}`.toUpperCase();
  }
  return DEFAULT_TAG_COLOR;
}
