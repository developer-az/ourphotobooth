"""blender -b --factory-startup --disable-autoexec -P pack.py -- IN_DIR SHAPE OUT_DIR WIDTH [exposure=0.45]

Turns the passes of one station shape (IN_DIR/SHAPE-PASS.exr and SHAPE-room.json)
into the pictures the Shoot step loads: SHAPE.png, the station as it stands there;
SHAPE-light.png, four half-size tiles (doorway light, flash, the monitor's own
glow, and how far behind the monitor things are); SHAPE-parts.png, the lens and
the console with everything lit, and the console with everything lit and pressed.
"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.dont_write_bytecode = True
import numpy as np
import OpenImageIO as oiio

from develop import blur, develop, glare, read, smaller

src, shape, out, width, *opts = sys.argv[sys.argv.index("--") + 1:]
width = int(width)
o = dict(x.split("=", 1) for x in opts)
info = json.load(open(f"{src}/{shape}-room.json"))
height = round(width / info["ratio"] / 2) * 2


def picture(name, w, h):
    path = f"{out}/{shape}-{name}.tmp.png"
    develop(glare(np.maximum(smaller(read(f"{src}/{shape}-{name}.exr"), w, h), 0), 0.03, False), path, float(o.get("exposure", 0.45)), depth="8")
    px = oiio.ImageBuf(path).get_pixels(oiio.FLOAT)[:, :, :3]
    os.remove(path)
    return px


def write(px, name):
    b = oiio.ImageBuf(np.ascontiguousarray(px.astype(np.float32)))
    b.set_write_format(oiio.UINT8)
    b.write(f"{out}/{shape}{name}.png")


write(picture("room", width, height), "")

tw, th = width // 2, height // 2
inv = 1 / np.clip(smaller(read(f"{src}/{shape}-depth.exr")[:, :, :1].repeat(3, 2), 480, round(480 * height / width))[:, :, 0], 0.2, 6)
dh, dw = inv.shape
marks = info["quad"] + info["pod"] + info["deck"]
at = [inv[min(dh - 1, max(0, round(y * dh))), min(dw - 1, max(0, round(x * dw)))] for x, y in marks]
middle = [inv[round(((1 - t) * info["quad"][0][1] + t * info["quad"][3][1]) * dh), dw // 2] for t in (0.05, 0.5, 0.95)]
still = min(middle) * 0.985
far = float(np.percentile(inv, 1))
behind = np.clip((still - inv) / (still - far), 0, 1)
behind = blur(np.repeat(behind[:, :, None], 3, 2), 1.6)
tiles = [picture("dim", tw, th), picture("flash", tw, th), picture("glow", tw, th), np.clip(smaller(behind, tw, th), 0, 1)]
if "ambient" in o:
    # Studio softboxes stay on in the glow pass. Only add what the monitor contributes.
    tiles[2] = np.maximum(tiles[2] ** 2.2 - tiles[0] ** 2.2, 0) ** (1 / 2.2)
    tiles[0] *= float(o["ambient"])
write(np.concatenate([np.concatenate(tiles[:2], 1), np.concatenate(tiles[2:], 1)], 0), "-light")

lit, press = picture("lit", width, height), picture("press", width, height)


def around(points, pad):
    xs, ys = [p[0] for p in points], [p[1] for p in points]
    px = pad * width
    return [max(0, int(min(xs) * width - px)), max(0, int(min(ys) * height - px)), min(width, int(max(xs) * width + px)), min(height, int(max(ys) * height + px))]


def cut(px, r):
    return px[r[1]:r[3], r[0]:r[2]]


spots = list(info["buttons"].values())
deck = around([(x + s * a * 1.4, y + s * b * 1.4) for x, y, a, b in spots for s in (-1, 1)], 0)
x, y, a, b = info["lens"]
tx, ty, ta, tb = info["tally"]
lens = around([(x - a * 1.35, y - b * 1.35), (x + a * 1.35, y + b * 1.35), (tx - 2 * ta, ty - 2 * tb), (tx + 2 * ta, ty + 2 * tb)], 0)
rows = [cut(lit, lens), cut(lit, deck), cut(press, deck)]
w = max(r.shape[1] for r in rows)
sheet = np.concatenate([np.pad(r, ((0, 2), (0, w - r.shape[1]), (0, 0)), mode="edge") for r in rows], 0)
write(sheet, "-parts")
tall = sheet.shape[0]
info["parts"], top = [], 0
for r, box in zip(rows, (lens, deck, deck)):
    info["parts"].append({"from": [round(box[0] / width, 6), round(box[1] / height, 6), round(box[2] / width, 6), round(box[3] / height, 6)],
                          "to": [0, round(top / tall, 6), round(r.shape[1] / w, 6), round((top + r.shape[0]) / tall, 6)]})
    top += r.shape[0] + 2
json.dump(info, open(f"{out}/{shape}.json", "w"))
print("DONE", shape, width, height, sheet.shape)
