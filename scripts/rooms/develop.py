"""blender -b --factory-startup -P develop.py -- IN.exr OUT.png [exposure=0] [balance=1,1,1] [bloom=0.03] [colour=1] [look=...] [size=W] [wrap] [cut]

Turns linear light into a picture: lens glare around lamps, white balance, exposure, film curve.
`cut` keeps a see-through surround.
"""
import sys

import bpy
import numpy as np
import OpenImageIO as oiio


def read(path, channels="RGB"):
    """Linear colour from a render."""
    i = oiio.ImageInput.open(path)
    spec = i.spec()
    px = i.read_image(oiio.FLOAT)
    names = list(spec.channelnames)
    pick = lambda end: px[:, :, next(k for k, n in enumerate(names) if n.endswith(end))]
    rgb = np.stack([pick("Combined." + c) for c in channels], -1)
    return np.nan_to_num(rgb, posinf=1000)


def smaller(a, w, h):
    b = oiio.ImageBuf(np.ascontiguousarray(a.astype(np.float32)))
    return oiio.ImageBufAlgo.resize(b, filtername="lanczos3", roi=oiio.ROI(0, w, 0, h, 0, 1, 0, a.shape[2])).get_pixels(oiio.FLOAT)


def blur(a, sigma):
    b = oiio.ImageBuf(np.ascontiguousarray(a.astype(np.float32)))
    k = oiio.ImageBufAlgo.make_kernel("gaussian", sigma * 3, sigma * 3)
    return oiio.ImageBufAlgo.convolve(b, k).get_pixels(oiio.FLOAT)


def glare(rgb, amount, wrap):
    """Light that scatters inside a lens: most of it near, a little of it far."""
    h, w, _ = rgb.shape
    lw = 480
    lh = round(h * lw / w)
    low = smaller(np.minimum(rgb, 30), lw, lh)
    pad = 120
    low = np.pad(low, ((pad, pad), (pad, pad), (0, 0)), mode="edge")
    if wrap:
        low[:, :pad] = low[:, -2 * pad:-pad]
        low[:, -pad:] = low[:, pad:2 * pad]
    halo = sum(share * blur(low, s) for s, share in ((2.5, 0.45), (8, 0.33), (26, 0.22)))
    return rgb * (1 - amount) + smaller(np.maximum(halo[pad:-pad, pad:-pad], 0), w, h) * amount


def develop(rgb, out, exposure=0.0, look="AgX - Medium High Contrast", depth="16"):
    h, w, _ = rgb.shape
    img = bpy.data.images.new("light", w, h, float_buffer=True, alpha=False)
    img.colorspace_settings.name = "Linear Rec.709"
    flat = np.ones((h, w, 4), np.float32)
    flat[:, :, :3] = rgb[::-1]
    img.pixels.foreach_set(flat.ravel())
    s = bpy.context.scene
    s.view_settings.view_transform = "AgX"
    s.view_settings.look = look
    s.view_settings.exposure = exposure
    r = s.render.image_settings
    r.file_format, r.color_mode, r.color_depth = "PNG", "RGB", depth
    img.save_render(out, scene=s)


if __name__ == "__main__":
    src, out, *opts = sys.argv[sys.argv.index("--") + 1:]
    o = dict(x.split("=", 1) if "=" in x else (x, "1") for x in opts)
    if "cut" in o:
        px = read(src, "RGBA")
        alpha = np.clip(px[:, :, 3:], 0, 1)
        develop(np.maximum(px[:, :, :3], 0) / np.maximum(alpha, 0.02), out, float(o.get("exposure", 0)), depth="8")
        flat = oiio.ImageBuf(out).get_pixels(oiio.FLOAT)[:, :, :3]
        b = oiio.ImageBuf(np.ascontiguousarray(np.concatenate([flat, alpha], -1).astype(np.float32)))
        b.set_write_format(oiio.UINT8)
        b.specmod().attribute("oiio:UnassociatedAlpha", 1)
        b.write(out)
        sys.exit()
    rgb = read(src)
    if "size" in o:
        w = int(o["size"])
        rgb = smaller(rgb, w, round(rgb.shape[0] * w / rgb.shape[1]))
    rgb = glare(np.maximum(rgb, 0), float(o.get("bloom", 0.03)), "wrap" in o)
    rgb = rgb * np.array([float(v) for v in o.get("balance", "1,1,1").split(",")])
    grey = (rgb @ np.array([0.2126, 0.7152, 0.0722], np.float32))[:, :, None]
    rgb = np.maximum(grey + (rgb - grey) * float(o.get("colour", 1)), 0)
    develop(rgb, out, float(o.get("exposure", 0)), o.get("look", "AgX - Medium High Contrast"))
