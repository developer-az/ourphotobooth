import { download } from "./download";

const SHA256 = "25f165da9bfd30830a575f1f0490f1acd995975cb349bc02f3d79332e1fe5cf6";
const MODEL = `/matte/modnet.onnx?v=${SHA256.slice(0, 12)}`;

async function valid(bytes: ArrayBuffer) {
  if (bytes.byteLength !== 12_984_781) return false;
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return Array.from(hash, (byte) => byte.toString(16).padStart(2, "0")).join("") === SHA256;
}

export async function loadModnet() {
  const url = new URL(MODEL, self.location.origin).href;
  let cache: Cache | undefined;
  try {
    cache = await caches.open("booth-models");
    const saved = await cache.match(url);
    if (saved) {
      const bytes = await saved.arrayBuffer().catch(() => null);
      if (bytes && await valid(bytes)) return bytes;
      await cache.delete(url);
    }
  } catch {
    // Private browsing can deny access even to the caches property.
  }
  const bytes = await (await download(url, { cache: "reload" })).arrayBuffer();
  if (!await valid(bytes)) throw new Error("Invalid MODNet file");
  await cache?.put(url, new Response(bytes)).catch(() => {});
  return bytes;
}
