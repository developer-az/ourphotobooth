// Proof of the 360 degree view and of the background with depth. No library.
const VERTEX = `attribute vec2 p; varying vec2 v; void main(){ v = p; gl_Position = vec4(p, 0., 1.); }`;

const SPHERE = `precision highp float; varying vec2 v; uniform sampler2D t; uniform vec2 look; uniform vec2 lens;
void main(){
  vec3 d = normalize(vec3(v * lens, 1.));
  float c = cos(look.y), s = sin(look.y);
  d = vec3(d.x, d.y * c + d.z * s, d.z * c - d.y * s);
  float lon = atan(d.x, d.z) + look.x;
  gl_FragColor = texture2D(t, vec2(fract(lon / 6.2831853 + .5), .5 - asin(clamp(d.y, -1., 1.)) / 3.14159265));
}`;

// The picture is taken apart by distance: near things shift more than far ones.
const DEPTH = `precision highp float; varying vec2 v; uniform sampler2D t; uniform sampler2D far; uniform vec2 head; uniform vec2 crop; uniform vec3 near;
void main(){
  vec2 uv = vec2(.5) + v * vec2(.5, -.5) * crop;
  vec2 at = uv;
  for (int i = 0; i < 5; i++) { float inv = mix(near.y, near.x, texture2D(far, at).r); at = uv + head * (inv - near.z); }
  gl_FragColor = texture2D(t, at);
}`;

function program(gl, fragment) {
  const make = (kind, source) => {
    const s = gl.createShader(kind);
    gl.shaderSource(s, source);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  };
  const p = gl.createProgram();
  gl.attachShader(p, make(gl.VERTEX_SHADER, VERTEX));
  gl.attachShader(p, make(gl.FRAGMENT_SHADER, fragment));
  gl.linkProgram(p);
  gl.useProgram(p);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.bindAttribLocation(p, 0, "p");
  gl.vertexAttribPointer(gl.getAttribLocation(p, "p"), 2, gl.FLOAT, false, 0, 0);
  return (name) => gl.getUniformLocation(p, name);
}

async function texture(gl, unit, url) {
  const image = await createImageBitmap(await (await fetch(url)).blob());
  gl.activeTexture(gl.TEXTURE0 + unit);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, image);
  for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
  for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR);
  const { width, height } = image;
  image.close();
  return { width, height };
}

function fit(canvas) {
  const dpr = Math.min(devicePixelRatio || 1, 2);
  const w = Math.round(canvas.clientWidth * dpr);
  const h = Math.round(canvas.clientHeight * dpr);
  if (canvas.width !== w || canvas.height !== h) Object.assign(canvas, { width: w, height: h });
  canvas.getContext("webgl").viewport(0, 0, w, h);
  return w / h;
}

/** Returns null without WebGL; the page then keeps its still picture. */
export async function sphere(canvas, urls, { yaw = 0, pitch = 0, onframe = () => {} } = {}) {
  const gl = canvas.getContext("webgl", { antialias: false, powerPreference: "low-power" });
  if (!gl) return null;
  const at = program(gl, SPHERE);
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  await texture(gl, 0, gl.getParameter(gl.MAX_TEXTURE_SIZE) >= 6144 && Math.max(screen.width, screen.height) > 1000 ? urls.large : urls.small);
  const see = { yaw, pitch, fov: 78 };
  let speed = [0, 0];
  let queued = 0;
  const draw = () => {
    queued = 0;
    if (!drag) {
      see.yaw += speed[0];
      see.pitch += speed[1];
      speed = speed.map((s) => (calm.matches || Math.abs(s) < 1e-4 ? 0 : s * 0.93));
    }
    see.pitch = Math.max(-1.45, Math.min(1.45, see.pitch));
    const ratio = fit(canvas);
    // The field of view holds on the longer side, so tall screens do not look through a keyhole.
    const tall = Math.tan((see.fov * Math.PI) / 360) / Math.max(1, ratio);
    gl.uniform2f(at("look"), see.yaw, see.pitch);
    gl.uniform2f(at("lens"), tall * ratio, tall);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    onframe(see);
    if (speed[0] || speed[1]) ask();
  };
  const ask = () => { queued ||= requestAnimationFrame(draw); };
  let drag = null;
  canvas.addEventListener("pointerdown", (e) => { canvas.setPointerCapture(e.pointerId); drag = [e.clientX, e.clientY]; speed = [0, 0]; });
  canvas.addEventListener("pointermove", (e) => {
    if (!drag) return;
    const k = (see.fov * Math.PI) / 180 / Math.max(canvas.clientWidth, canvas.clientHeight);
    speed = [(drag[0] - e.clientX) * k, (e.clientY - drag[1]) * k];
    see.yaw += speed[0];
    see.pitch += speed[1];
    drag = [e.clientX, e.clientY];
    ask();
  });
  const drop = () => { drag = null; ask(); };
  canvas.addEventListener("pointerup", drop);
  canvas.addEventListener("pointercancel", drop);
  canvas.addEventListener("keydown", (e) => {
    const step = { ArrowLeft: [-0.12, 0], ArrowRight: [0.12, 0], ArrowUp: [0, 0.1], ArrowDown: [0, -0.1] }[e.key];
    if (!step) return;
    e.preventDefault();
    if (calm.matches) { see.yaw += step[0]; see.pitch += step[1]; } else speed = step.map((s) => s * 0.3);
    ask();
  });
  new ResizeObserver(ask).observe(canvas);
  /** Must be called from a tap: iPhones ask the visitor first. */
  const tilt = async () => {
    const ask1 = window.DeviceOrientationEvent?.requestPermission;
    if (ask1 && (await ask1.call(DeviceOrientationEvent)) !== "granted") return false;
    let last = null;
    addEventListener("deviceorientation", (e) => {
      if (e.alpha === null) return;
      const now = [e.alpha, e.beta];
      if (last && !drag) {
        see.yaw -= ((((now[0] - last[0] + 540) % 360) - 180) * Math.PI) / 180;
        see.pitch += ((now[1] - last[1]) * Math.PI) / 180;
        ask();
      }
      last = now;
    });
    return true;
  };
  draw();
  return { see, ask, tilt, draw };
}

/** The room behind the visitor. `head` is how far the visitor is from the middle, -1 to 1. */
export async function backdrop(canvas, { picture, depth, inverse }) {
  const gl = canvas.getContext("webgl", { antialias: false });
  if (!gl) return null;
  const at = program(gl, DEPTH);
  const size = await texture(gl, 0, picture);
  await texture(gl, 1, depth);
  return (x, y) => {
    const ratio = fit(canvas);
    const own = size.width / size.height;
    const keep = 0.92;
    gl.uniform1i(at("t"), 0);
    gl.uniform1i(at("far"), 1);
    gl.uniform2f(at("crop"), ratio > own ? keep : (keep * ratio) / own, ratio > own ? (keep * own) / ratio : keep);
    // A head 12 cm aside, seen through the booth's lens.
    const f = 1 / (2 * Math.tan((52 * Math.PI) / 360));
    gl.uniform2f(at("head"), (x * 0.12 * f) / own, y * 0.08 * f);
    gl.uniform3f(at("near"), inverse.near, inverse.far, inverse.still);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
}
