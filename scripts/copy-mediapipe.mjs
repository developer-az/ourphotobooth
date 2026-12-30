// Copies the MediaPipe runtime out of node_modules so it is served from this
// site. Nothing is fetched from a CDN while a visitor is in the booth.
import { cp, mkdir, rm } from "node:fs/promises";

const from = new URL("../node_modules/@mediapipe/tasks-vision/", import.meta.url);
const to = new URL("../public/mediapipe/wasm/", import.meta.url);

await rm(to, { recursive: true, force: true });
await mkdir(to, { recursive: true });
for (const build of ["vision_wasm_internal", "vision_wasm_nosimd_internal"]) {
  for (const ext of ["js", "wasm"]) {
    await cp(new URL(`wasm/${build}.${ext}`, from), new URL(`${build}.${ext}`, to));
  }
}
