/** Reject flat or invalid confidence maps. An empty one is fine: nobody is there, and none of the room shows. Above 98% foreground require a visible border or corner gap and continuity; above 99.5% there is too little background to trust. */
export function usableMatte(mask: Float32Array, width: number, height: number, previous?: Float32Array | null) {
  if (mask.length !== width * height) return false;
  let low = 1, high = 0, room = 0;
  for (let i = 0; i < mask.length; i++) {
    const v = mask[i];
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

/** A model can bridge straight across the space between hair and shoulder.
 * Follow uniform room colour a short way into that edge, stopping at the
 * first strand. Require a distinct person colour beyond it, so a grey
 * sleeve against a grey wall doesn't disappear just for matching the wall. */
export function trimSpill(alpha: Float32Array, data: Uint8ClampedArray, width: number) {
  const reach = Math.round(width * 0.06);
  for (let i = 1; i < alpha.length; i++) {
    if ((alpha[i] < 0.04) === (alpha[i - 1] < 0.04)) continue;
    const x = i % width;
    if (x < 3 || x > width - 3) continue;
    const step = alpha[i] < 0.04 ? -1 : 1;
    const start = step === 1 ? i : i - 1;
    const seed = start - 3 * step;
    if (alpha[seed] > 0.02) continue;
    const limit = Math.min(reach, (step === 1 ? width - x : x) - 2);
    const k = seed * 4;
    const distance = (j: number) => Math.max(
      Math.abs(data[j * 4] - data[k]),
      Math.abs(data[j * 4 + 1] - data[k + 1]),
      Math.abs(data[j * 4 + 2] - data[k + 2]),
    );
    if (distance(start - step) > 14) continue;
    let n = 0;
    while (n < limit && distance(start + n * step) < 24) n++;
    const edge = start + n * step;
    if (!n || n >= limit || alpha[edge] < 0.5 || distance(edge + step) < 40) continue;
    for (let j = start; j !== edge; j += step) alpha[j] *= Math.max(0, (distance(j) - 8) / 16);
  }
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
