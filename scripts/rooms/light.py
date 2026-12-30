"""blender -b --factory-startup -P light.py -- SPHERE.exr OUT.json [balance=r,g,b] [exposure=0]

Reads the light that reaches the visitor's head out of the 360 degree render.
Axes: x to the picture's right as the booth camera sees it, y up, z towards the
camera. Irradiance for a surface facing `n` is the sum of sh[i] * basis_i(n),
already divided by pi, so a white card facing n has that linear colour.
"""
import json
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.dont_write_bytecode = True
import numpy as np

from develop import read, smaller

src, out, *opts = sys.argv[sys.argv.index("--") + 1:]
o = dict(x.split("=", 1) for x in opts)
rgb = read(src)
rgb = np.maximum(smaller(np.maximum(rgb, 0), 512, 256), 0)
rgb *= np.array([float(v) for v in o.get("balance", "1,1,1").split(",")]) * 2 ** float(o.get("exposure", 0))
h, w, _ = rgb.shape
lat = (0.5 - (np.arange(h) + 0.5) / h) * math.pi
lon = ((np.arange(w) + 0.5) / w - 0.5) * 2 * math.pi
lon, lat = np.meshgrid(lon, lat)
# The picture's middle looks at the camera; its right half is the camera's left.
x, y, z = -np.sin(lon) * np.cos(lat), np.sin(lat), np.cos(lon) * np.cos(lat)
area = np.cos(lat) * (math.pi / h) * (2 * math.pi / w)
basis = np.stack([0.282095 * np.ones_like(x), 0.488603 * y, 0.488603 * z, 0.488603 * x, 1.092548 * x * y, 1.092548 * y * z, 0.315392 * (3 * z * z - 1), 1.092548 * x * z, 0.546274 * (x * x - y * y)])
band = np.array([1, 2 / 3, 2 / 3, 2 / 3, 0.25, 0.25, 0.25, 0.25, 0.25])
sh = np.einsum("khw,hwc,hw->kc", basis, rgb, area) * band[:, None]
luma = rgb @ np.array([0.2126, 0.7152, 0.0722])


def facing(n):
    a, b, c = np.array(n) / np.linalg.norm(n)
    k = np.array([0.282095, 0.488603 * b, 0.488603 * c, 0.488603 * a, 1.092548 * a * b, 1.092548 * b * c, 0.315392 * (3 * c * c - 1), 1.092548 * a * c, 0.546274 * (a * a - b * b)])
    return k @ sh


# The key light: everything clearly brighter than the room, that reaches a face looking at the camera.
hot = luma > 4 * np.median(luma)
part = luma * area * np.clip(z * 0.8 + 0.45, 0, 1)
power = part * hot
aim = np.array([(power * a).sum() for a in (x, y, z)])
aim /= np.linalg.norm(aim)
cos = np.clip(x * aim[0] + y * aim[1] + z * aim[2], -1, 1)
spread = math.degrees(math.sqrt((power * np.arccos(cos) ** 2).sum() / power.sum()))
colour = (rgb * power[:, :, None]).sum((0, 1))
colour /= colour.max()
fill = (rgb * (area * ~hot)[:, :, None]).sum((0, 1))
fill /= fill.max()
r = lambda v, n=4: [round(float(a), n) for a in np.ravel(v)]
data = {
    "sh": [r(c) for c in sh],
    "key": {"direction": r(aim, 3), "colour": r(colour, 3), "spreadDegrees": round(spread, 1), "share": round(float(power.sum() / part.sum()), 3)},
    "ambient": r(fill, 3),
    "card": {k: r(facing(n)) for k, n in {"camera": (0, 0, 1), "left": (-1, 0, 0), "right": (1, 0, 0), "up": (0, 1, 0), "down": (0, -1, 0), "back": (0, 0, -1)}.items()},
}
json.dump(data, open(out, "w"), indent=1)
print("DONE", json.dumps(data["key"]), data["ambient"], json.dumps(data["card"]))
