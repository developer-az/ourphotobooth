import { loadPicture } from "./rooms";

const VERTEX = "attribute vec2 p; varying vec2 v; void main(){ v = p; gl_Position = vec4(p, 0., 1.); }";
const FRAGMENT = `precision highp float; varying vec2 v; uniform sampler2D t; uniform vec2 look; uniform vec2 lens;
void main(){
  vec3 d = normalize(vec3(v * lens, 1.));
  float c = cos(look.y), s = sin(look.y);
  d = vec3(d.x, d.y * c + d.z * s, d.z * c - d.y * s);
  float lon = atan(d.x, d.z) + look.x;
  gl_FragColor = texture2D(t, vec2(fract(lon / 6.2831853 + .5), .5 - asin(clamp(d.y, -1., 1.)) / 3.14159265));
}`;

/** Field of view along the longer side, in degrees. The still pictures are square with the same view, so nothing jumps. */
const VIEW = 78;
const RADIANS = Math.PI / 180;

/** Which way the back of a phone points, from what its sensors say. */
function facing({ alpha, beta, gamma }: DeviceOrientationEvent) {
  if (alpha === null || beta === null || gamma === null) return null;
  const [a, b, c] = [alpha * RADIANS, beta * RADIANS, gamma * RADIANS];
  const east = -(Math.cos(a) * Math.sin(c) + Math.sin(a) * Math.sin(b) * Math.cos(c));
  const north = -(Math.sin(a) * Math.sin(c) - Math.cos(a) * Math.sin(b) * Math.cos(c));
  return [Math.atan2(east, north), Math.asin(Math.max(-1, Math.min(1, -Math.cos(b) * Math.cos(c))))];
}

/** iPhones ask the visitor before they share how the phone moves. Must be called from a tap. */
export async function allowTilt() {
  const event = DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> };
  return !event.requestPermission || (await event.requestPermission()) === "granted";
}

export interface Sphere {
  /** Shows a room and starts at this look, in degrees. Rejects if its picture does not load. */
  show(files: { large: string; small: string }, look: [number, number], signal: AbortSignal): Promise<void>;
  tilt(on: boolean): void;
  close(): void;
}

/** Looks around inside a 360 degree picture. Null without WebGL. `onMove` hears about the visitor's first move, `onLost` about a lost graphics card. */
export function openSphere(canvas: HTMLCanvasElement, onMove: () => void, onLost: () => void): Sphere | null {
  const gl = canvas.getContext("webgl", { antialias: false, powerPreference: "low-power" });
  if (!gl || gl.isContextLost()) return null;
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
  const lookAt = gl.getUniformLocation(program, "look");
  const lens = gl.getUniformLocation(program, "lens");
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
  for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR);

  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const stop = new AbortController();
  const { signal } = stop;
  let yaw = 0;
  let pitch = 0;
  let speed = [0, 0];
  let drag: { id: number; x: number; y: number } | null = null;
  let filled = false;
  let queued = 0;
  let before = 0;

  const draw = (now: number) => {
    queued = 0;
    if (!filled) return;
    if (!drag && (speed[0] || speed[1])) {
      // Glides on after a flick, equally far on slow and fast screens.
      const frames = Math.min(4, (now - before) / 16.7);
      yaw += speed[0] * frames;
      pitch += speed[1] * frames;
      speed = speed.map((s) => (calm.matches || Math.abs(s) < 1e-4 ? 0 : s * 0.9 ** frames));
    }
    before = now;
    pitch = Math.max(-1.45, Math.min(1.45, pitch));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.round(canvas.clientWidth * dpr);
    const h = Math.round(canvas.clientHeight * dpr);
    if (!w || !h) return;
    if (canvas.width !== w || canvas.height !== h) Object.assign(canvas, { width: w, height: h });
    gl.viewport(0, 0, w, h);
    const tall = Math.tan((VIEW * RADIANS) / 2) / Math.max(1, w / h);
    gl.uniform2f(lookAt, yaw, pitch);
    gl.uniform2f(lens, (tall * w) / h, tall);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    canvas.dataset.look = `${yaw.toFixed(3)} ${pitch.toFixed(3)}`;
    if (!drag && (speed[0] || speed[1])) ask();
  };
  const ask = () => {
    if (queued) return;
    if (!speed[0] && !speed[1]) before = performance.now();
    queued = requestAnimationFrame(draw);
  };

  canvas.addEventListener("pointerdown", (event) => {
    if (drag || event.button) return;
    canvas.setPointerCapture(event.pointerId);
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
    speed = [0, 0];
  }, { signal });
  let moved = 0;
  canvas.addEventListener("pointermove", (event) => {
    if (event.pointerId !== drag?.id) return;
    const k = (VIEW * RADIANS) / Math.max(canvas.clientWidth, canvas.clientHeight);
    speed = [(drag.x - event.clientX) * k, (event.clientY - drag.y) * k];
    yaw += speed[0];
    pitch += speed[1];
    drag.x = event.clientX;
    drag.y = event.clientY;
    moved = performance.now();
    onMove();
    ask();
  }, { signal });
  const drop = (event: PointerEvent) => {
    if (event.pointerId !== drag?.id) return;
    drag = null;
    // Held still before letting go: that is a stop, not a flick.
    if (performance.now() - moved > 80) speed = [0, 0];
    before = performance.now();
    ask();
  };
  canvas.addEventListener("pointerup", drop, { signal });
  canvas.addEventListener("pointercancel", drop, { signal });
  canvas.addEventListener("keydown", (event) => {
    const step = { ArrowLeft: [-0.12, 0], ArrowRight: [0.12, 0], ArrowUp: [0, 0.1], ArrowDown: [0, -0.1] }[event.key];
    if (!step || event.altKey || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    if (calm.matches) {
      yaw += step[0];
      pitch += step[1];
    } else speed = step.map((s) => s * 0.3);
    before = performance.now();
    onMove();
    ask();
  }, { signal });
  canvas.addEventListener("webglcontextlost", onLost, { signal });
  const sizes = new ResizeObserver(ask);
  sizes.observe(canvas);

  let tilting: AbortController | null = null;
  const tilt = (on: boolean) => {
    tilting?.abort();
    tilting = on ? new AbortController() : null;
    let last: number[] | null = null;
    if (tilting) window.addEventListener("deviceorientation", (event) => {
      const now = facing(event);
      if (!now) return;
      if (last && !drag) {
        const turn = now[0] - last[0];
        yaw += Math.atan2(Math.sin(turn), Math.cos(turn));
        pitch += now[1] - last[1];
        ask();
      }
      last = now;
    }, { signal: tilting.signal });
  };

  return {
    async show(files, look, asked) {
      filled = false;
      const large = gl.getParameter(gl.MAX_TEXTURE_SIZE) >= 6144 && Math.max(screen.width, screen.height) > 1000;
      const picture = await loadPicture(large ? files.large : files.small, asked);
      if (asked.aborted || signal.aborted) return picture.close();
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, picture);
      picture.close();
      [yaw, pitch] = look.map((v) => v * RADIANS);
      speed = [0, 0];
      filled = true;
      draw(performance.now());
    },
    tilt,
    close() {
      stop.abort();
      tilt(false);
      sizes.disconnect();
      cancelAnimationFrame(queued);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}
