/** Same mark height on Accueil, Documents, and collapsed rail. */
export const BRAND_MARK_SIZE = "h-9 w-auto";
export const BRAND_MARK_SIZE_COMPACT = "h-8 w-auto";

export function BrandMark({
  className,
  alt = "Paperrust",
}: {
  className?: string;
  alt?: string;
}) {
  return <img src="/brand/mark.webp" alt={alt} className={className} />;
}

export function Wordmark({ className }: { className?: string }) {
  return <img src="/brand/wordmark.webp" alt="" className={className} />;
}
