import type { BoothId } from "./booths";
import elevator from "./rooms/elevator-station.json";

/**
 * The camera station of the Shoot step: photoreal pictures from `scripts/rooms/station.py`,
 * and a small WebGL picture that switches their lamps, presses their buttons,
 * fires the flash and lets the room behind the monitor shift with the visitor.
 *
 * All places are shares of the picture's width and height. A spot is its middle and its two radii.
 */
export type Shape = "desktop" | "portrait" | "landscape";
export type ButtonId = "out" | "sound" | "cam" | "t3" | "t5" | "t8" | "stop";
type Point = number[];
type Box = { from: number[]; to: number[] };

export interface StationShape {
  ratio: number;
  /** Width and height of the monitor's picture, in metres. */
  screen: number[];
  /** Its corners: top left, top right, bottom right, bottom left. */
  quad: Point[];
  lens: Point;
  tally: Point;
  pod: Point[];
  deck: Point[];
  buttons: Record<ButtonId, Point>;
  /** Where the lit lens, the lit console and the pressed console are in the picture and in the parts file. */
  parts: Box[];
}
export interface StationInfo {
  id: Exclude<BoothId, "own">;
  shapes: Record<Shape, StationShape>;
}

const STATIONS: Partial<Record<BoothId, StationInfo>> = { elevator: { id: "elevator", shapes: elevator } };

/** The booth's rendered station, or null for a booth that does not have one yet. */
export const stationOf = (booth: BoothId) => STATIONS[booth] ?? null;

export const stationFile = (id: string, name: `${Shape}${"" | "-light" | "-parts"}` | "remote" | "cloth") => `/rooms/${id}/station/${name}.webp`;

/** The fit-out for a stage of this size. Sideways phones have the lens beside the monitor, where their own camera is. */
export const shapeFor = (width: number, height: number): Shape => (width / height < 0.86 ? "portrait" : height < 480 && width / height > 1.5 ? "landscape" : "desktop");

/** Everything that must stay visible: from the pod to the console's foot. */
export function contentOf(shape: StationShape) {
  const xs = [...shape.quad, ...shape.pod, ...shape.deck].map((p) => p[0]);
  const ys = [...shape.quad, ...shape.pod, ...shape.deck].map((p) => p[1]);
  return { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(shape.lens[1] - shape.lens[3] * 1.15, ...ys), bottom: Math.max(...ys) };
}

/** The CSS matrix that lays a flat w × h box onto four corners, so that it has the perspective of the thing behind it. */
export function onto(w: number, h: number, [a, b, c, d]: Point[]) {
  const dx1 = b[0] - c[0], dx2 = d[0] - c[0], dx3 = a[0] - b[0] + c[0] - d[0];
  const dy1 = b[1] - c[1], dy2 = d[1] - c[1], dy3 = a[1] - b[1] + c[1] - d[1];
  const det = dx1 * dy2 - dx2 * dy1;
  const g = (dx3 * dy2 - dx2 * dy3) / det;
  const k = (dx1 * dy3 - dx3 * dy1) / det;
  const m = [
    (b[0] - a[0] + g * b[0]) / w, (b[1] - a[1] + g * b[1]) / w, 0, g / w,
    (d[0] - a[0] + k * d[0]) / h, (d[1] - a[1] + k * d[1]) / h, 0, k / h,
    0, 0, 1, 0, a[0], a[1], 0, 1,
  ];
  return `matrix3d(${m.map((v) => +v.toFixed(9)).join(",")})`;
}

/** How the station looks at one moment. Everything runs from 0 to 1. */
export interface Mood {
  /** The soft lights left and right, and all the light with them. */
  lamps: [number, number];
  /** Light through the open curtain. */
  door: number;
  /** The monitor's light on what is around it, and its colour. */
  screen: number;
  tint: number[];
  flash: number;
  /** How much of the ring around the lens is lit, and how brightly. */
  ring: number;
  ringLevel: number;
  tally: number;
  lit: Record<ButtonId, number>;
  down: Record<ButtonId, number>;
  head: [number, number];
}

export const BUTTONS: ButtonId[] = ["out", "sound", "cam", "t3", "t5", "t8", "stop"];

const VERTEX = "attribute vec2 p; varying vec2 v; void main(){ v = p * vec2(.5, -.5) + .5; gl_Position = vec4(p, 0., 1.); }";
const FRAGMENT = `precision highp float; varying vec2 v;
uniform sampler2D room, light, parts;
uniform vec4 view; uniform vec2 size, lamps, head; uniform float door, screen, flash; uniform vec3 tint;
uniform vec4 lens, tally, ringing; uniform vec4 spots[7]; uniform vec2 keys[7];
uniform vec4 from[3]; uniform vec4 to[3];
vec3 lin(vec3 c){ return pow(c, vec3(2.2)); }
vec3 tile(vec2 at, vec2 which){ return texture2D(light, (clamp(at, size, 1. - size) + which) * .5).rgb; }
vec3 part(vec2 at, vec4 a, vec4 b){ return lin(texture2D(parts, mix(b.xy, b.zw, clamp((at - a.xy) / (a.zw - a.xy), 0., 1.))).rgb); }
float near(vec2 at, vec4 s, float a, float b){ return 1. - smoothstep(a, b, length((at - s.xy) / s.zw)); }
void main(){
  vec2 at = view.xy + v * view.zw, to0 = at;
  for (int i = 0; i < 3; i++) at = to0 + head * tile(at, vec2(1., 1.)).r;
  vec3 plain = lin(texture2D(room, at).rgb);
  float side = smoothstep(.4, .6, at.x), on = mix(lamps.x, lamps.y, side);
  vec3 c = plain * (.035 + .965 * on) + lin(tile(at, vec2(0., 0.)).rgb) * door;
  // The lens: a ring that fills clockwise, and the recording lamp.
  if (at.y < from[0].w && at.y > from[0].y && at.x > from[0].x && at.x < from[0].z) {
    vec3 more = max(part(at, from[0], to[0]) - plain, 0.);
    vec2 d = (at - lens.xy) / lens.zw;
    float turn = fract(atan(d.x, -d.y) / 6.2831853 + 1.);
    float swept = ringing.x > .995 ? 1. : smoothstep(ringing.x + .012, ringing.x - .012, turn) * step(.001, ringing.x);
    c += more * near(at, lens, 1.18, 1.34) * mix(ringing.x * .5, swept, smoothstep(.74, .8, length(d))) * ringing.y;
    c = mix(c + more * near(at, tally, .9, 2.) * ringing.z * vec3(1., .25, .2), vec3(1., .05, .03), near(at, tally, .28, .42) * ringing.z);
  }
  if (at.y < from[1].w && at.y > from[1].y) for (int i = 0; i < 7; i++) {
    float m = near(at, spots[i], 1.02, 1.32);
    if (m <= 0.) continue;
    c += max(part(at, from[1], to[1]) - plain, 0.) * keys[i].x * m * (1. - keys[i].y);
    c = mix(c, part(at, from[2], to[2]) * (.1 + .9 * on), keys[i].y * near(at, spots[i], .98, 1.06));
    // The film curve bleaches a lit ring. This gives it back the amber of a lift button.
    float d = length((at - spots[i].xy) / spots[i].zw);
    vec3 ring = part(at, from[1], to[1]);
    c = mix(c, ring.r * vec3(1.15, .36, .05), keys[i].x * smoothstep(.735, .775, d) * (1. - smoothstep(.85, .885, d)));
    c *= mix(vec3(1.), vec3(1.05, .88, .72), keys[i].x * smoothstep(.885, .9, d) * m);
  }
  c += lin(tile(at, vec2(0., 1.)).rgb) * tint * screen;
  c = mix(c, lin(tile(at, vec2(1., 0.)).rgb) * 1.12, flash);
  gl_FragColor = vec4(pow(c, vec3(1. / 2.2)), 1.);
}`;

export interface Stage {
  /** Draws the part of the picture that `view` shows: left, top, width and height in shares of it. */
  draw(mood: Mood, view: number[]): void;
  close(): void;
}

/** Null without WebGL: the plain picture of the station then stays. */
export function openStage(canvas: HTMLCanvasElement, shape: StationShape, [room, light, parts]: HTMLImageElement[], onLost: () => void): Stage | null {
  const gl = canvas.getContext("webgl", { antialias: false, alpha: false, powerPreference: "low-power" });
  if (!gl || gl.isContextLost() || gl.getParameter(gl.MAX_TEXTURE_SIZE) < room.naturalWidth) return null;
  const program = gl.createProgram();
  for (const [kind, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
    const shader = gl.createShader(kind);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const corner = gl.getAttribLocation(program, "p");
  gl.enableVertexAttribArray(corner);
  gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
  const at = (name: string) => gl.getUniformLocation(program, name);
  ([["room", room], ["light", light], ["parts", parts]] as const).forEach(([name, image], i) => {
    gl.activeTexture(gl.TEXTURE0 + i);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, image);
    gl.uniform1i(at(name), i);
  });
  gl.uniform2f(at("size"), 1.5 / (light.naturalWidth / 2), 1.5 / (light.naturalHeight / 2));
  gl.uniform4fv(at("lens"), shape.lens);
  gl.uniform4fv(at("tally"), shape.tally);
  gl.uniform4fv(at("spots"), BUTTONS.flatMap((id) => shape.buttons[id]));
  gl.uniform4fv(at("from"), shape.parts.flatMap((part) => part.from));
  gl.uniform4fv(at("to"), shape.parts.flatMap((part) => part.to));
  const spot = Object.fromEntries(["view", "lamps", "head", "door", "screen", "flash", "tint", "ringing", "keys"].map((name) => [name, at(name)]));
  canvas.addEventListener("webglcontextlost", onLost);

  return {
    draw(mood, view) {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform4fv(spot.view, view);
      gl.uniform2fv(spot.lamps, mood.lamps);
      gl.uniform2f(spot.head, mood.head[0] * 0.011, mood.head[1] * 0.007 * shape.ratio);
      gl.uniform1f(spot.door, mood.door);
      gl.uniform1f(spot.screen, mood.screen);
      gl.uniform1f(spot.flash, mood.flash);
      gl.uniform3fv(spot.tint, mood.tint);
      gl.uniform4f(spot.ringing, mood.ring, mood.ringLevel, mood.tally, 0);
      gl.uniform2fv(spot.keys, BUTTONS.flatMap((id) => [mood.lit[id], mood.down[id]]));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    close() {
      canvas.removeEventListener("webglcontextlost", onLost);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}
