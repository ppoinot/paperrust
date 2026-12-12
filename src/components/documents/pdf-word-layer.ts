/**
 * Highlight stored word boxes. The boxes are fractions of the displayed page.
 * The words themselves are not put in the page: a text span is what makes the
 * ordinary selection miss part of a line. A drag hits the boxes. Copy reads
 * the hit words from left to right, one line at a time.
 */

export type WordBox = {
  t: string;
  x: number;
  y: number;
  w: number;
  h: number;
};

export type DragBox = {
  x: number;
  y: number;
  w: number;
  h: number;
};

export function normalizeDrag(drag: DragBox): DragBox {
  return {
    x: drag.w < 0 ? drag.x + drag.w : drag.x,
    y: drag.h < 0 ? drag.y + drag.h : drag.y,
    w: Math.abs(drag.w),
    h: Math.abs(drag.h),
  };
}

function overlaps(word: WordBox, drag: DragBox): boolean {
  return word.x < drag.x + drag.w && word.x + word.w > drag.x && word.y < drag.y + drag.h && word.y + word.h > drag.y;
}

function containsPoint(word: WordBox, x: number, y: number): boolean {
  return x >= word.x && x <= word.x + word.w && y >= word.y && y <= word.y + word.h;
}

/** Words touched by the drag, in stored order. A click selects the word under it. */
export function hitWords(words: readonly WordBox[], drag: DragBox): WordBox[] {
  const box = normalizeDrag(drag);
  const click = box.w < 0.001 && box.h < 0.001;
  return words.filter((word) => (click ? containsPoint(word, box.x, box.y) : overlaps(word, box)));
}

export function sameLine(previous: WordBox, word: WordBox): boolean {
  const gap = Math.abs(word.y - previous.y);
  const line = Math.max(previous.h, word.h, 0) * 0.6;
  return gap <= Math.max(line, 0.004);
}

/** Hit words in reading order: top to bottom, then left to right on each line. */
export function readingOrder(words: readonly WordBox[]): WordBox[] {
  const sorted = [...words].sort((a, b) => a.y - b.y || a.x - b.x);
  const lines: WordBox[][] = [];
  for (const word of sorted) {
    const line = lines.at(-1);
    if (line && sameLine(line[0], word)) line.push(word);
    else lines.push([word]);
  }
  for (const line of lines) line.sort((a, b) => a.x - b.x);
  return lines.flat();
}

/** Selected words joined in reading order: a space, or a new line. */
export function selectionText(words: readonly WordBox[]): string {
  let out = "";
  let previous: WordBox | undefined;
  for (const word of readingOrder(words)) {
    if (previous) out += sameLine(previous, word) ? " " : "\n";
    out += word.t;
    previous = word;
  }
  return out;
}

function isWordBox(value: unknown): value is WordBox {
  if (!value || typeof value !== "object") return false;
  const word = value as Partial<WordBox>;
  return (
    typeof word.t === "string" &&
    word.t.length > 0 &&
    [word.x, word.y, word.w, word.h].every((n) => typeof n === "number" && Number.isFinite(n))
  );
}

export async function fetchPageWords(
  docId: number,
  page: number,
  fileRevision: number | undefined,
  signal: AbortSignal,
): Promise<WordBox[]> {
  const version = fileRevision && fileRevision > 0 ? `?v=${encodeURIComponent(String(fileRevision))}` : "";
  const response = await fetch(`/api/documents/${docId}/pages/${page}/words${version}`, {
    credentials: "include",
    signal,
  });
  if (!response.ok) return [];
  const body = (await response.json()) as { words?: unknown };
  if (!Array.isArray(body.words)) return [];
  return body.words.filter(isWordBox);
}

function pointInHost(host: HTMLElement, event: PointerEvent): { x: number; y: number } {
  const rect = host.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) / (rect.width || 1),
    y: (event.clientY - rect.top) / (rect.height || 1),
  };
}

/**
 * Cover `host` and select by rectangle. Highlights are empty boxes.
 * Returns the cleanup called when the page leaves the screen.
 */
export function mountWordLayer(host: HTMLElement, words: readonly WordBox[]): () => void {
  host.replaceChildren();
  host.style.position = "absolute";
  host.style.inset = "0";
  host.style.cursor = "text";
  host.style.userSelect = "none";
  host.tabIndex = 0;
  let selected: WordBox[] = [];
  let start: { x: number; y: number } | null = null;
  // The page has no text selection, so the browser would not fire `copy`.
  // This field holds the words and is the selection the copy command reads.
  const sink = document.createElement("textarea");
  sink.readOnly = true;
  sink.tabIndex = -1;
  sink.setAttribute("aria-hidden", "true");
  sink.style.position = "fixed";
  sink.style.left = "0";
  sink.style.top = "0";
  sink.style.width = "1px";
  sink.style.height = "1px";
  sink.style.opacity = "0";
  sink.style.pointerEvents = "none";
  document.body.appendChild(sink);

  const paint = (hits: readonly WordBox[]) => {
    host.replaceChildren();
    for (const word of hits) {
      const mark = document.createElement("div");
      mark.style.position = "absolute";
      mark.style.left = `${word.x * 100}%`;
      mark.style.top = `${word.y * 100}%`;
      mark.style.width = `${word.w * 100}%`;
      mark.style.height = `${word.h * 100}%`;
      mark.style.background = "rgba(250, 204, 21, 0.45)";
      mark.style.pointerEvents = "none";
      host.appendChild(mark);
    }
  };

  const onDown = (event: PointerEvent) => {
    if (event.button !== 0) return;
    host.setPointerCapture(event.pointerId);
    start = pointInHost(host, event);
    selected = [];
    paint(selected);
    event.preventDefault();
  };
  const onMove = (event: PointerEvent) => {
    if (!start) return;
    const point = pointInHost(host, event);
    paint(hitWords(words, { x: start.x, y: start.y, w: point.x - start.x, h: point.y - start.y }));
  };
  const onUp = (event: PointerEvent) => {
    if (!start) return;
    const point = pointInHost(host, event);
    selected = hitWords(words, { x: start.x, y: start.y, w: point.x - start.x, h: point.y - start.y });
    start = null;
    paint(selected);
    const text = selectionText(selected);
    sink.value = text;
    if (text) {
      sink.focus({ preventScroll: true });
      sink.select();
    }
  };
  const onCopy = (event: ClipboardEvent) => {
    if (event.target !== sink && event.target !== host) return;
    const text = selectionText(selected);
    if (!text || !event.clipboardData) return;
    event.preventDefault();
    event.clipboardData.setData("text/plain", text);
  };

  host.addEventListener("pointerdown", onDown);
  host.addEventListener("pointermove", onMove);
  host.addEventListener("pointerup", onUp);
  host.addEventListener("pointercancel", onUp);
  sink.addEventListener("copy", onCopy);
  return () => {
    host.removeEventListener("pointerdown", onDown);
    host.removeEventListener("pointermove", onMove);
    host.removeEventListener("pointerup", onUp);
    host.removeEventListener("pointercancel", onUp);
    sink.removeEventListener("copy", onCopy);
    sink.remove();
  };
}
