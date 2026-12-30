"""blender -b --factory-startup -P export.py -- DEPTH.exr LIGHT.json OUT_DIR

Writes depth.png (8 bit, 1/distance, white is near) and room.json for the app.
"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.dont_write_bytecode = True
import numpy as np
import OpenImageIO as oiio

from develop import blur, read, smaller

src, light, out = sys.argv[sys.argv.index("--") + 1:]
far = read(src)[:, :, 0]
h, w = far.shape
inv = 1 / np.clip(far, 0.3, 6)
b = oiio.ImageBuf(np.ascontiguousarray(np.repeat(inv[:, :, None], 3, 2).astype(np.float32)))
inv = smaller(oiio.ImageBufAlgo.median_filter(b, 3, 3).get_pixels(oiio.FLOAT), 640, round(h * 640 / w))
inv = blur(inv, 1.2)[:, :, 0]
low, high = float(np.percentile(inv, 0.2)), float(np.percentile(inv, 99.8))
g = np.clip((inv - low) / (high - low), 0, 1)
o = oiio.ImageBuf(np.ascontiguousarray(np.repeat(g[:, :, None], 3, 2).astype(np.float32)))
o.set_write_format(oiio.UINT8)
o.write(os.path.join(out, "depth.png"))
middle = float(np.median(inv[h * 640 // w // 3: 2 * (h * 640 // w) // 3, 240:400]))
json.dump({"camera": {"eye": 1.5, "distance": 0.8, "verticalFov": 52}, "inverseDepth": {"near": round(high, 4), "far": round(low, 4), "still": round(middle, 4)}, "light": json.load(open(light))}, open(os.path.join(out, "room.json"), "w"), indent=1)
print("DONE", low, high, middle)
