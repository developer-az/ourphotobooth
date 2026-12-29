/** Reject flat or invalid confidence maps. An empty one is fine: nobody is there, and none of the room shows. Above 98% foreground require a visible border or corner gap and continuity; above 99.5% there is too little background to trust. */
export function usableMatte(mask: Float32Array, width: number, height: number, previous?: Float32Array | null) {
  if (mask.length !== width * height) return false;
  let low = 1, high = 0, room = 0;
  for (const v of mask) {
    if (!(v >= 0 && v <= 1)) return false;
    low = Math.min(low, v);
    high = Math.max(high, v);
    if (v < 0.5) room++;
  }
  if (high < 0.05) return true;
  if (high - low < 0.05 || room < mask.length * 0.005) return false;
  if (room >= mask.length * 0.02) return true;

  let edge = 0, corner = 0, changed = 0;
  for (let i = 0; i < mask.length; i++) {
    if (previous && Math.abs(previous[i] - mask[i]) > 0.7) changed++;
    if (mask[i] >= 0.5) continue;
    const x = (i % width + 0.5) / width;
    const y = (Math.floor(i / width) + 0.5) / height;
    const dx = Math.min(x, 1 - x), dy = Math.min(y, 1 - y);
    if (Math.min(dx, dy) < 1 / 32) edge++;
    if (Math.max(dx, dy) < 1 / 8) corner++;
  }
  return changed < mask.length * 0.15 && Math.max(edge, corner) >= mask.length * 0.001;
}

/** Both models saw the same instant. A fine edge must not replace a large piece of room or person. */
export function agreesWithLive(alpha: Float32Array, live: Float32Array) {
  let changed = 0, room = 0, added = 0;
  for (let i = 0; i < live.length; i++) {
    if (Math.abs(alpha[i] - live[i]) > 0.6) changed++;
    if (live[i] < 0.1) {
      room++;
      if (alpha[i] > 0.8) added++;
    }
  }
  return changed < live.length * 0.18 && added <= room * 0.5;
}
