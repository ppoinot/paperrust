import { useState } from "react";
import { cn } from "@/lib/utils";

function FallbackThumb({ className, alt }: { className?: string; alt: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 84 112"
      className={cn("paper-thumb paper-thumb--fallback", className)}
      role={alt ? "img" : "presentation"}
      aria-label={alt || undefined}
      aria-hidden={alt ? undefined : true}
    >
      <rect width="84" height="112" rx="4" className="fill-[var(--atelier-thumb)]" />
      <rect
        x="12"
        y="14"
        width="60"
        height="84"
        rx="2"
        className="fill-[var(--atelier-card)] stroke-[var(--atelier-border-strong)]"
        strokeWidth="1.25"
      />
      <path
        d="M24 40h36M24 52h36M24 64h22"
        className="stroke-[var(--atelier-muted)]"
        strokeWidth="2"
        strokeLinecap="round"
        fill="none"
        opacity="0.55"
      />
    </svg>
  );
}

function rasterHref(fileData?: string | null): string | null {
  if (!fileData) return null;
  if (fileData.startsWith("data:image/png") || fileData.startsWith("data:image/jpeg")) {
    return fileData;
  }
  return null;
}

export function DocThumb({
  svg,
  fileData,
  mimeType,
  className,
  alt,
  documentId,
}: {
  svg?: string | null;
  fileData?: string | null;
  mimeType?: string;
  className?: string;
  alt: string;
  documentId?: number;
}) {
  const [broken, setBroken] = useState(false);
  void svg;
  void mimeType;
  const previewSrc = documentId && !broken ? `/api/documents/${documentId}/preview?page=1` : null;
  const src = previewSrc ?? rasterHref(fileData);

  if (!src) {
    return <FallbackThumb className={className} alt={alt} />;
  }

  return (
    <img
      src={src}
      alt={alt}
      className={cn("paper-thumb object-cover object-top", className)}
      onError={() => {
        if (documentId && !broken) setBroken(true);
      }}
    />
  );
}
