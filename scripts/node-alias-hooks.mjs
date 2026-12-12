import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const src = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../src");

function fileFor(base) {
  if (existsSync(base) && !base.endsWith("/")) return pathToFileURL(base).href;
  for (const ext of [".ts", ".tsx", ".js", ".mjs", ".json"]) {
    if (existsSync(base + ext)) return pathToFileURL(base + ext).href;
  }
  for (const index of ["index.ts", "index.tsx", "index.js"]) {
    const candidate = path.join(base, index);
    if (existsSync(candidate)) return pathToFileURL(candidate).href;
  }
  return null;
}

export async function resolve(specifier, context, nextResolve) {
  if (specifier.startsWith("@/")) {
    const hit = fileFor(path.join(src, specifier.slice(2)));
    if (hit) return nextResolve(hit, context);
  }
  if ((specifier.startsWith("./") || specifier.startsWith("../")) && context.parentURL) {
    const parent = fileURLToPath(context.parentURL);
    const hit = fileFor(path.resolve(path.dirname(parent), specifier));
    if (hit) return nextResolve(hit, context);
  }
  return nextResolve(specifier, context);
}
