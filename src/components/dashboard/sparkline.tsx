/** Decorative peach sparkline for stat cards (design mock). */
export function Sparkline({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 120 40"
      className={className}
      aria-hidden
      preserveAspectRatio="none"
    >
      <path
        d="M0 28 C18 26, 22 18, 36 20 C50 22, 52 12, 66 14 C80 16, 84 8, 98 10 C108 11, 114 6, 120 8"
        fill="none"
        stroke="#C9A45C"
        strokeWidth="2"
        strokeLinecap="round"
        opacity="0.55"
      />
      <path
        d="M0 28 C18 26, 22 18, 36 20 C50 22, 52 12, 66 14 C80 16, 84 8, 98 10 C108 11, 114 6, 120 8 L120 40 L0 40 Z"
        fill="#C9A45C"
        opacity="0.12"
      />
    </svg>
  );
}
