import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const output = path.join(root, "src", "wasm");
const cache = path.join(root, ".cache", "emscripten");
mkdirSync(output, { recursive: true });
mkdirSync(cache, { recursive: true });

const exports = [
  "_malloc",
  "_free",
  "_rubberband_new",
  "_rubberband_delete",
  "_rubberband_reset",
  "_rubberband_get_engine_version",
  "_rubberband_set_time_ratio",
  "_rubberband_set_pitch_scale",
  "_rubberband_set_expected_input_duration",
  "_rubberband_set_max_process_size",
  "_rubberband_get_samples_required",
  "_rubberband_get_preferred_start_pad",
  "_rubberband_get_start_delay",
  "_rubberband_study",
  "_rubberband_process",
  "_rubberband_available",
  "_rubberband_retrieve"
];

execFileSync("em++", [
  path.join(root, "native/rubberband/single/RubberBandSingle.cpp"),
  "-I", path.join(root, "native/rubberband"),
  "-std=c++17",
  "-O3",
  "-DNDEBUG",
  "-sMODULARIZE=1",
  "-sEXPORT_ES6=1",
  "-sEXPORT_NAME=createRubberBandModule",
  "-sENVIRONMENT=web,worker,node",
  "-sALLOW_MEMORY_GROWTH=1",
  "-sFILESYSTEM=0",
  "-sNO_EXIT_RUNTIME=1",
  "-sMALLOC=emmalloc",
  `-sEXPORTED_FUNCTIONS=${JSON.stringify(exports)}`,
  `-sEXPORTED_RUNTIME_METHODS=${JSON.stringify(["HEAPF32", "HEAPU32"])}`,
  "-o", path.join(output, "rubberband-wasm.js")
], {
  cwd: root,
  stdio: "inherit",
  env: { ...process.env, EM_CACHE: cache }
});
