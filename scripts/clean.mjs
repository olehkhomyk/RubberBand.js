import { rmSync } from "node:fs";

rmSync("dist", { recursive: true, force: true });
rmSync("src/wasm/rubberband-wasm.js", { force: true });
rmSync("src/wasm/rubberband-wasm.wasm", { force: true });
