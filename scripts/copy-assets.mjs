import { copyFileSync, mkdirSync } from "node:fs";
import path from "node:path";

mkdirSync("dist/wasm", { recursive: true });
copyFileSync("src/wasm/rubberband-wasm.js", "dist/wasm/rubberband-wasm.js");
copyFileSync("src/wasm/rubberband-wasm.wasm", "dist/wasm/rubberband-wasm.wasm");
