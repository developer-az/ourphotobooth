"""blender -b --factory-startup -P mock.py -- ROOM.exr PERSON.exr LIGHT.json OUT.png [exposure=0] [balance=..] [colour=1] [web=1] [relight=1] [cut=1]

Stands a cut-out in the booth using only what the app has too: the picture, its
outline and the room's exported light. The shape of the body is guessed from
the outline, so this is a fair preview and not a second render.
"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.dont_write_bytecode = True
import numpy as np
import OpenImageIO as oiio

from develop import blur, develop, glare, read, smaller

room, person, light, out, *opts = sys.argv[sys.argv.index("--") + 1:]
o = dict(x.split("=", 1) for x in opts)
back = read(room)
h, w, _ = back.shape
balance = np.array([float(v) for v in o.get("balance", "1,1,1").split(",")], np.float32)
i = oiio.ImageInput.open(person)
names = list(i.spec().channelnames)
px = i.read_image(oiio.FLOAT)
cut = np.stack([px[:, :, next(k for k, n in enumerate(names) if n.endswith("Combined." + c))] for c in "RGBA"], -1)
cut = np.clip(smaller(cut, w, h), 0, None)
rgb, a = cut[:, :, :3], np.clip(cut[:, :, 3:], 0, 1)

if o.get("relight", "1") == "1":
    data = json.load(open(light))
    sh = np.array(data["sh"], np.float32)
    # Inflate the outline: flat in the middle, turning away towards the edge.
    lw = 400
    lh = round(h * lw / w)
    low = smaller(np.repeat(a, 3, 2), lw, lh)
    pad = np.pad(low, ((60, 60), (60, 60), (0, 0)), mode="edge")
    swell = sum(blur(pad, s) for s in (4, 10, 22))[60:-60, 60:-60, 0] / 3
    dy, dx = np.gradient(np.sqrt(np.clip(swell, 0, 1)))
    k = 26.0
    nx, ny, nz = -dx * k, dy * k, np.ones_like(dx)
    size = np.sqrt(nx * nx + ny * ny + nz * nz)
    nx, ny, nz = nx / size, ny / size, nz / size
    basis = np.stack([0.282095 * np.ones_like(nx), 0.488603 * ny, 0.488603 * nz, 0.488603 * nx, 1.092548 * nx * ny, 1.092548 * ny * nz, 0.315392 * (3 * nz * nz - 1), 1.092548 * nx * nz, 0.546274 * (nx * nx - ny * ny)], -1)
    field = np.clip(smaller((basis @ sh).astype(np.float32), w, h), 0, None)
    rgb = rgb * field / float(o.get("web", 1))
if "cut" in o:
    back = np.where(a > 0.02, rgb / np.maximum(a, 0.02), 0)
    a_out, a = a, np.ones_like(a)
    rgb = back
both = back * (1 - a) + rgb
both = glare(both, 0.035, False) * balance
grey = (both @ np.array([0.2126, 0.7152, 0.0722], np.float32))[:, :, None]
both = np.maximum(grey + (both - grey) * float(o.get("colour", 1)), 0)
develop(both, out, float(o.get("exposure", 0)))
if "cut" in o:
    # The lit visitor alone, with a see-through surround.
    flat = oiio.ImageBuf(out).get_pixels(oiio.FLOAT)[:, :, :3]
    b = oiio.ImageBuf(np.ascontiguousarray(np.concatenate([flat, a_out], -1).astype(np.float32)))
    b.set_write_format(oiio.UINT8)
    b.write(out)
print("DONE", out)
