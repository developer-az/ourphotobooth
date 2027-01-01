// node scripts/check-matte.mjs (Node 24)
import assert from "node:assert/strict";
import { trimSpill, usableMatte } from "../src/lib/matte.ts";

// Two people, a narrow raised arm and a moving wedge of wall beside hair.
for (let shift = -3; shift <= 3; shift++) {
  const alpha = new Float32Array(200 * 30);
  const rgba = new Uint8ClampedArray(alpha.length * 4);
  const expected = alpha.slice();
  for (let i = 0; i < alpha.length; i++) {
    const x = i % 200 - shift;
    const wedge = 1 + Math.floor(i / 600);
    const person = (x >= 30 && x < 88) || (x >= 101 && x < 106) || (x >= 120 && x < 177);
    rgba.fill(person ? (x < 88 ? 32 : 215) : 150 + i % 5, i * 4, i * 4 + 3);
    expected[i] = Number(person);
    alpha[i] = Number(person || (x >= 30 - wedge && x < 30) || (x >= 177 && x < 177 + wedge));
  }
  trimSpill(alpha, rgba, 200);
  assert.deepEqual(alpha, expected);
  assert(usableMatte(alpha, 200, 30));
  assert(!usableMatte(alpha.fill(1), 200, 30));
  assert(!usableMatte(alpha.fill(NaN), 200, 30));
}
