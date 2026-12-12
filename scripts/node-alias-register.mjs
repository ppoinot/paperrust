import { register } from "node:module";
import { pathToFileURL } from "node:url";

register("./node-alias-hooks.mjs", import.meta.url);
