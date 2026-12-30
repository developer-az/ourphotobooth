"""The camera station as the visitor sees it while shooting, one fit-out per screen shape.

Everything on a plate is built flat first: x to the visitor's right, y up the
plate, z towards the visitor. `stand` then puts the plate in the room.
"""
import json
import math

import bpy
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Matrix, Vector

import kit
from kit import EYE, Mat, box, coil, disc, glow, link, mesh, plain, steel, tube, turned, words

# Metres and degrees. `eye` is where the visitor stands (y), `pitch` how far they look down.
# `spare` is what the picture shows beyond the pod's top and the console's foot, and its shape:
# screens differ, so the site crops it. All of it in shares of the height between those two.
SHAPES = {
    # A wide monitor with the lens above it and a sloping console below.
    "desktop": dict(
        eye=0.10, screen=(0.72, 0.494), at=(0, -0.70, 1.178), tilt=15, pitch=-20, spare=(0.06, 0.12, 1.95), panels=(0.72, 0.115),
        lens=(0, 0.326), pod=(0.27, 0.112), deck=dict(size=(0.80, 0.100), at=(0, -0.592, 0.872), tilt=46),
        buttons=dict(out=(-0.268, 0.010), sound=(-0.194, 0.010), cam=(-0.120, 0.010), t3=(-0.030, 0.010), t5=(0.036, 0.010), t8=(0.102, 0.010), stop=(0.186, 0.010)), size=0.0235,
        reader=(-0.352, 0.002), socket=(0.243, 0.012)),
    # A tall monitor. Two rows of buttons left, room for the remote right.
    "portrait": dict(
        eye=0.22, screen=(0.40, 0.594), at=(0, -0.70, 1.127), tilt=15, pitch=-20, spare=(0.05, 0.16, 0.86), panels=(0.285, 0.075),
        lens=(0, 0.374), pod=(0.25, 0.112), deck=dict(size=(0.43, 0.152), at=(0, -0.560, 0.765), tilt=42),
        buttons=dict(t3=(-0.170, 0.041), t5=(-0.108, 0.041), t8=(-0.046, 0.041), stop=(0.022, 0.041), out=(-0.170, -0.030), sound=(-0.108, -0.030), cam=(-0.046, -0.030)), size=0.0235,
        reader=None, socket=(0.082, 0.045)),
    # A phone on its side has its own camera at one end, so the booth's lens is at the side too.
    "landscape": dict(
        eye=0.10, screen=(0.62, 0.380), at=(0.0, -0.70, 1.32), tilt=9, pitch=-12, spare=(0.04, 0.06, 2.75), panels=(0.74, 0.10),
        lens=(-0.387, 0.02), pod=(0.108, 0.30), deck=dict(size=(0.165, 0.412), at=(-0.418, -0.70, 1.32), tilt=9),
        buttons=dict(t3=(-0.037, 0.142), t5=(-0.037, 0.070), t8=(-0.037, -0.002), stop=(-0.037, -0.098), out=(0.037, 0.142), sound=(0.037, 0.070), cam=(0.037, -0.002)), size=0.0255,
        reader=None, socket=(0.037, -0.165)),
}
NAMES = dict(t3=("3", None), t5=("5", None), t8=("8", None), stop=(None, "STOP 정지"), out=("◀▶", "OUT 나가기"), sound=(None, "SOUND 소리"), cam=(None, "CAMERA"))

# Which lamps are on in which picture. Everything not named keeps its strength.
PASSES = {
    "room": {"soft light": 1.0, "lit": 0},
    "dim": {"soft light": 0, "led": 0.10, "lit": 0},
    "flash": {"soft light": 9.0, "lit": 0},
    "glow": {"soft light": 0, "led": 0, "tally": 0, "etched": 0, "reader": 0, "lit": 0, "screen": 0, "monitor": 1},
    "lit": {"lit": 1},
    "press": {"lit": 1},
}


def stand(before, at, tilt, turn=0.0, roll=0.0):
    """Moves everything built since `before` into the room. Returns the matrix."""
    t = math.radians(tilt)
    m = Matrix(((-1, 0, 0, 0), (0, -math.sin(t), math.cos(t), 0), (0, math.cos(t), math.sin(t), 0), (0, 0, 0, 1)))
    m = Matrix.Translation(at) @ Matrix.Rotation(turn, 4, "Z") @ m @ Matrix.Rotation(roll, 4, "Z")
    bpy.context.view_layer.update()
    for o in bpy.data.objects:
        if o.name not in before and o.parent is None:
            o.matrix_world = m @ o.matrix_world
    return m


names = lambda: {o.name for o in bpy.data.objects}


def shape(name, points, z, mat, thick=0.0002):
    """A flat sign cut from a polygon."""
    n = len(points)
    return mesh(name, [(x, y, z) for x, y in points] + [(x, y, z + thick) for x, y in points],
                [tuple(range(n, 2 * n))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)], mat)


def arc(name, centre, r, a, b, wide, z, mat):
    pts = [(centre[0] + q * math.cos(t), centre[1] + q * math.sin(t)) for q, ts in ((r - wide / 2, range(17)), (r + wide / 2, range(16, -1, -1))) for t in [math.radians(a + (b - a) * i / 16) for i in ts]]
    shape(name, pts, z, mat)


def sign(which, at, z, s, mat):
    x, y = at
    if which == "sound":
        shape("sign", [(x - 0.42 * s, y - 0.16 * s), (x - 0.42 * s, y + 0.16 * s), (x - 0.22 * s, y + 0.16 * s), (x + 0.04 * s, y + 0.40 * s), (x + 0.04 * s, y - 0.40 * s), (x - 0.22 * s, y - 0.16 * s)][::-1], z, mat)
        arc("sign", (x + 0.05 * s, y), 0.24 * s, -48, 48, 0.09 * s, z, mat)
        arc("sign", (x + 0.05 * s, y), 0.44 * s, -48, 48, 0.09 * s, z, mat)
    elif which == "cam":
        w, h, q = 0.46 * s, 0.30 * s, 0.075 * s
        for a, b, c, d in ((-w, -h, w, -h + q), (-w, h - q, w, h), (-w, -h, -w + q, h), (w - q, -h, w, h), (-0.18 * s, h, 0.18 * s, h + 0.11 * s)):
            box("sign", (x + a, y + b, z), (x + c, y + d, z + 0.0002), mat, 0)
        arc("sign", (x, y), 0.155 * s, 0, 359.9, 0.08 * s, z, mat)
    elif which == "stop":
        box("sign", (x - 0.24 * s, y - 0.24 * s, z), (x + 0.24 * s, y + 0.24 * s, z + 0.0002), mat, 0)


def button(which, at, r, m, down, brief, legend):
    """A lift button: steel cap in a ring that lights up."""
    x, y = at
    stop = which == "stop"
    disc("collar", r * 1.17, 0.0030, (x, y, 0), m["chrome"], "z", 0.0012)
    disc("halo", r * 1.03, 0.0034, (x, y, 0), m["halo"], "z", 0.0004)
    drop = 0.0030 if down else 0
    disc("well", r * 0.90, 0.00355, (x, y, 0), m["dark"], "z", 0.0002)
    top = 0.0076 - drop
    turned("cap", [(0.00001, top), (r * 0.60, top - 0.0001), (r * 0.80, top - 0.0006), (r * 0.865, top - 0.0016), (r * 0.875, top - 0.0030), (r * 0.875, 0)], (x, y, 0), m["stop cap" if stop else "cap"], "z")
    big, small = NAMES[which]
    ink = m["mark"]
    if big:
        words(big, r * (1.05 if which[0] == "t" else 0.62), (x, y, top + 0.00005), ink, "z", weight=0.0007 if which[0] == "t" else 0.0003, depth=0.0001)
    else:
        sign(which, (x, y), top, r * 0.92, ink)
    if small:
        words(small.split()[0] if brief else small, r * legend, (x, y - r * (1.29 + legend / 2), 0.0001), m["ink"], "z", weight=0.0003, depth=0.0001)


def optics(at, m, wide, seat):
    """The lens in its pod, a ring that counts down, and the recording lamp."""
    x, y = at
    turned("light ring bed", [(0.0600, 0), (0.0600, 0.0052), (0.0590, 0.0062), (0.0500, 0.0062), (0.0490, 0.0052), (0.0490, 0)], (x, y, seat), m["black"], "z", 96)
    turned("light ring", [(0.0585, 0.0060), (0.0580, 0.0068), (0.0510, 0.0068), (0.0505, 0.0060)], (x, y, seat), m["ring"], "z", 96)
    turned("lens barrel", [(0.0300, 0), (0.0455, 0), (0.0455, 0.030), (0.0440, 0.034), (0.0385, 0.034), (0.0350, 0.026), (0.0290, 0.023), (0.0290, 0.01)], (x, y, seat), m["black"], "z", 96)
    for i in range(3):
        turned("lens groove", [(0.0457, 0.010 + i * 0.006), (0.0460, 0.0115 + i * 0.006), (0.0457, 0.013 + i * 0.006)], (x, y, seat), m["dark"], "z", 96)
    turned("lens", [(0.00001, 0.0205), (0.012, 0.0195), (0.021, 0.0165), (0.0295, 0.0120)], (x, y, seat), plain("lens", (0.012, 0.006, 0.035), 0.02, coat=1, mottled=0, spec=1.0), "z", 96)
    turned("lens inner", [(0.0165, 0.0196), (0.0172, 0.0199), (0.0178, 0.0194)], (x, y, seat), plain("lens coating", (0.05, 0.02, 0.12), 0.1, coat=1, mottled=0), "z", 96)
    turned("lens line", [(0.0421, 0.0341), (0.0426, 0.0345), (0.0431, 0.0341)], (x, y, seat), m["white"], "z", 96)
    tx, ty = (x + 0.088, y) if wide else (x, y - 0.088)
    disc("tally rim", 0.0062, 0.0014, (tx, ty, seat), m["chrome"], "z", 0.0006)
    disc("tally", 0.0044, 0.0024, (tx, ty, seat), m["tally"], "z", 0.0012)
    lx, ly = (x - 0.094, y) if wide else (x, y + 0.085)
    words("여기를", 0.0125, (lx, ly + 0.008, seat + 0.0002), m["etched"], "z", weight=0.0002, depth=0)
    words("보세요", 0.0125, (lx, ly - 0.008, seat + 0.0002), m["etched"], "z", weight=0.0002, depth=0)


def materials(cap):
    m = dict(
        black=plain("station black", (0.014, 0.014, 0.016), 0.36, bump=0.00002), dark=plain("station gap", (0.012, 0.012, 0.013), 0.6),
        glass=plain("monitor glass", (0.004, 0.004, 0.005), 0.035, coat=1.0, mottled=0), chrome=plain("station polished", (0.75, 0.75, 0.74), 0.11, metal=1.0, mottled=0.01),
        white=plain("station white", (0.72, 0.72, 0.70), 0.4), ink=plain("station ink", (0.016, 0.016, 0.018), 0.5), cap=cap,
        halo=glow("lit halo", (1, 0.25, 0.022), 1.9, base=0.42), mark=plain("station mark", (0.012, 0.012, 0.013), 0.5), ring=glow("lit ring", (1, 0.95, 0.86), 6.0, base=0.36),
        tally=glow("lit tally", (1, 0.03, 0.02), 5, base=0.10), etched=glow("etched", (0.8, 0.84, 0.9), 0.7, base=0))
    m["halo red"] = glow("lit halo red", (1, 0.012, 0.006), 1.0, base=0.10)
    # Amber like a lift's alarm. The only red button is the one on the remote.
    m["stop cap"] = plain("stop cap", (0.80, 0.40, 0.015), 0.28, coat=0.6)
    return m


def finish(body, colour, trim=None):
    enamel = plain("enamel", colour, 0.26, coat=0.4)
    cap = steel("button cap", "y", 0.17, 0.62, wave=0, seed=6, smudge=0.7)
    return dict(body=body, trim=trim or enamel, panel=enamel, cap=cap, colour=colour)


def fit(shape_name, skin, down=False):
    """Builds the station into the room. `skin` brings the booth's own steel, paint or lacquer. Returns what `measure` needs."""
    s = SHAPES[shape_name]
    m = materials(skin["cap"])
    if "colour" in skin:
        if skin["colour"][1] < 0.4:
            m["ink"] = m["etched"]
        box("spine", (-0.14, -1.05, 0), (0.14, -0.79, 1.53), skin["body"], 0.014)
        if shape_name != "portrait":
            for k in (-1, 1):
                x = k * 0.51
                box("wing", (x - 0.086, -1.06, 0.55), (x + 0.086, -0.92, 1.88), skin["panel"], 0.026)
                for j in range(8):
                    z = 1.34 + j * 0.012
                    box("vent", (x - 0.046, -0.923, z), (x + 0.046, -0.919, z + 0.004), m["black"], 0.001)
    W, H = s["screen"]
    side = shape_name == "landscape"
    b = names()
    e = 0.013  # black glass around the picture
    # Monitor: one sheet of glass in a slim steel frame, on a deep cabinet.
    box("monitor frame", (-W / 2 - e - 0.005, -H / 2 - e - 0.005, -0.030), (W / 2 + e + 0.005, H / 2 + e + 0.005, 0.0015), skin["trim"], 0.004)
    box("monitor border", (-W / 2 - e, -H / 2 - e, -0.02), (W / 2 + e, H / 2 + e, 0.0030), m["glass"], 0.0012)
    live = Mat("monitor live")
    live.set(Base_Color=(0.004, 0.004, 0.005), Roughness=0.035, Coat_Weight=1.0, Emission_Color=(1, 1, 1), Emission_Strength=1.6 * kit.LEVEL.get("monitor", 0))
    box("monitor picture", (-W / 2, -H / 2, 0.0028), (W / 2, H / 2, 0.0031), live.mat, 0)
    low = 0.2 if side else 0.0
    box("cabinet", (-W / 2 - 0.028, -H / 2 - 0.030 - low, -0.34), (W / 2 + 0.028, H / 2 + 0.030, -0.028), skin["body"], 0.006)
    lx, ly = s["lens"]
    pw, ph = s["pod"]
    box("pod", (lx - pw / 2, ly - ph / 2, -0.10), (lx + pw / 2, ly + ph / 2, 0.004), skin["body"], 0.010)
    box("pod glass", (lx - pw / 2 + 0.006, ly - ph / 2 + 0.006, -0.01), (lx + pw / 2 - 0.006, ly + ph / 2 - 0.006, 0.0062), m["glass"], 0.007)
    optics((lx, ly), m, not side, 0.0062)
    face = stand(b, s["at"], s["tilt"])

    # The console with the buttons.
    d = s["deck"]
    b = names()
    dw, dh = d["size"]
    box("deck", (-dw / 2, -dh / 2, -0.05 if side else -0.30), (dw / 2, dh / 2, 0), skin["panel"], 0.004)
    for x in (-dw / 2 + 0.009, dw / 2 - 0.009):
        for y in (-dh / 2 + 0.009, dh / 2 - 0.009):
            disc("screw", 0.0036, 0.0010, (x, y, 0), m["chrome"], "z", 0.0005)
            box("screw slot", (x - 0.0022, y - 0.0004, 0.0009), (x + 0.0022, y + 0.0004, 0.00105), m["dark"], 0)
    r = s["size"]
    # How large the words under the buttons are, as a share of a button. A sideways console has no room for more.
    legend = dict(desktop=0.68, portrait=0.58, landscape=0.46)[shape_name]
    for which, at in s["buttons"].items():
        button(which, at, r, m, down, shape_name == "portrait", legend)
    three, eight = s["buttons"]["t3"], s["buttons"]["t8"]
    if side:
        words("TIMER 초", r * legend, (three[0], three[1] + r * 1.50, 0.0001), m["ink"], "z", weight=0.00016, depth=0.0001)
    else:
        words("TIMER 타이머 · 초", r * legend, ((three[0] + eight[0]) / 2, three[1] - r * (1.29 + legend / 2), 0.0001), m["ink"], "z", weight=0.0003, depth=0.0001)
    sx, sy = s["socket"]
    disc("socket", 0.0105, 0.004, (sx, sy, 0), m["chrome"], "z", 0.001)
    disc("plug", 0.0075, 0.020, (sx, sy, 0), m["black"], "z", 0.002)
    if side:
        # Speaker holes where the last button would be.
        for i in range(-4, 5):
            for k in range(-4, 5):
                if i * i + k * k < 18:
                    disc("hole", 0.0019, 0.0002, (0.036 + i * 0.0056, -0.090 + k * 0.0056, 0), m["dark"], "z", 0.0001)
    if s["reader"]:
        x, y = s["reader"]
        box("reader", (x - 0.030, y - 0.034, -0.002), (x + 0.030, y + 0.034, 0.016), m["black"], 0.006)
        box("reader pad", (x - 0.024, y - 0.014, 0.0155), (x + 0.024, y + 0.028, 0.0164), m["glass"], 0.0006)
        for i in range(3):
            arc("reader wave", (x - 0.008, y + 0.006), 0.005 + i * 0.0045, -42, 42, 0.0013, 0.0165, m["white"])
        box("reader led", (x - 0.010, y - 0.024, 0.0155), (x + 0.010, y - 0.0215, 0.0164), glow("reader led", (0.1, 1, 0.35), 2.5), 0)
    deck = stand(b, d["at"], d["tilt"])
    # The remote's curly cable, from its plug down to the visitor's hand below the picture.
    start = deck @ Vector((sx, sy, 0.018))
    coil("cable", start, start + Vector((0.0 if side else -0.03, 0.17, -0.24)), 0.05, 0.0075, 0.0017, 30, m["black"])

    # Two tall soft lights in the wall behind. In a flash they are the strobes.
    px, pw = s["panels"]
    front = -1.0
    for k in (-1, 1):
        box("light frame", (k * px - pw - 0.016, front - 0.03, 0.62), (k * px + pw + 0.016, front + 0.010, 2.10), m["black"], 0.003)
        box("light", (k * px - pw, front + 0.004, 0.636), (k * px + pw, front + 0.013, 2.084), glow("soft light %d" % k, (1.0, 0.955, 0.90), 5.0, (k * px, front, 1.36), (pw * 1.15, 0, 0.80), 0.78, 0.04, 0.30), 0.002)
    return dict(shape=shape_name, face=face, deck=deck)


def eye(info, width):
    """The visitor's view: a camera whose picture runs from just above the pod to just below the console."""
    s = SHAPES[info["shape"]]
    c = bpy.data.cameras.new("eye")
    c.sensor_fit = "HORIZONTAL"
    c.sensor_width = 36
    c.clip_start = 0.02
    o = link(bpy.data.objects.new("eye", c))
    o.location = (0, s["eye"], EYE)
    o.rotation_euler = (math.pi / 2 + math.radians(s["pitch"]), 0, math.pi)
    bpy.context.view_layer.update()
    into = o.matrix_world.inverted()

    def seen(m, x, y):
        v = into @ (m @ Vector((x, y, 0)))
        return v.x / -v.z, v.y / -v.z

    (lx, ly), (pw, ph), (dw, dh), (W, H) = s["lens"], s["pod"], s["deck"]["size"], s["screen"]
    marks = [seen(info["face"], lx - pw / 2, ly + ph / 2), seen(info["face"], -W / 2, H / 2 + 0.018), seen(info["face"], -W / 2, -H / 2 - 0.018), seen(info["deck"], dw / 2, -dh / 2), seen(info["deck"], -dw / 2, -dh / 2)]
    high, low = max(y for _, y in marks), min(y for _, y in marks)
    tall = high - low
    above, below, ratio = s["spare"]
    high, low = high + above * tall, low - below * tall
    middle = (min(x for x, _ in marks) + max(x for x, _ in marks)) / 2
    tall = high - low
    wide = tall * ratio
    c.lens = 36 / wide
    c.shift_x = middle / wide
    c.shift_y = (high + low) / 2 / wide
    return o, round(width / ratio / 2) * 2


def measure(cam, info, width, height, out):
    """Where everything the site needs is in the picture, in shares of its width and height."""
    s = SHAPES[info["shape"]]
    scene = bpy.context.scene
    scene.render.resolution_x, scene.render.resolution_y = width, height
    bpy.context.view_layer.update()

    def at(m, x, y, z=0.0):
        v = world_to_camera_view(scene, cam, m @ Vector((x, y, z)))
        return [round(v.x, 5), round(1 - v.y, 5)]

    def spot(m, x, y, z, r):
        c = at(m, x, y, z)
        return c + [round(math.dist(c, at(m, x + r, y, z)), 5), round(math.dist(c, at(m, x, y + r, z)), 5)]

    W, H = s["screen"]
    f, d = info["face"], info["deck"]
    dw, dh = s["deck"]["size"]
    lx, ly = s["lens"]
    pw, ph = s["pod"]
    data = {
        "ratio": round(width / height, 5), "screen": [W, H],
        "quad": [at(f, x * W / 2, y * H / 2, 0.0031) for x, y in ((-1, 1), (1, 1), (1, -1), (-1, -1))],
        "lens": spot(f, lx, ly, 0.013, 0.0545), "tally": spot(f, *((lx + 0.088, ly) if info["shape"] != "landscape" else (lx, ly - 0.088)), 0.008, 0.012),
        "pod": [at(f, lx + x * pw / 2, ly + y * ph / 2, 0.004) for x, y in ((-1, 1), (1, -1))],
        "deck": [at(d, x * dw / 2, y * dh / 2) for x, y in ((-1, 1), (1, 1), (1, -1), (-1, -1))],
        "buttons": {k: spot(d, x, y, 0.004, s["size"] * 1.17) for k, (x, y) in s["buttons"].items()},
    }
    json.dump(data, open(out, "w"), indent=1)


# ---------------------------------------------------------------- what the visitor holds

def parked(skin):
    deck = fit("desktop", skin)["deck"]
    box("plinth", (-0.35, -1.01, 0), (0.35, -0.68, 0.85), skin["body"], 0.014)
    sx, sy = SHAPES["desktop"]["socket"]
    end = deck @ Vector((sx, sy, 0.018)) + Vector((-0.03, 0.17, -0.24))
    remote(skin, hook=end)


def remote(skin, down=False, hook=None):
    """The wired remote, held in front of the visitor. Rendered alone, in the light of the room."""
    m = materials(skin["cap"])
    b = names()
    body = plain("remote body", (0.016, 0.016, 0.018), 0.42, bump=0.00003, bump_scale=2600)
    # Rounded like something made for a palm.
    pts, faces = [], []
    n, rows = 72, 40
    for j in range(rows + 1):
        t = j / rows
        y = 0.066 - 0.150 * t
        wide = 0.0265 - 0.0045 * math.sin(math.pi * min(1, t * 1.2)) ** 2 + 0.001 * t
        cap = math.sqrt(max(0.0, 1 - max(0.0, 1 - t / 0.13) ** 2.4))
        for i in range(n):
            a = 2 * math.pi * i / n
            c, q = math.cos(a), math.sin(a)
            p = 0.62
            pts.append((wide * cap * math.copysign(abs(c) ** p, c), y, 0.0125 * (0.35 + 0.65 * cap) * math.copysign(abs(q) ** p, q)))
        if j:
            faces += [((j - 1) * n + i, (j - 1) * n + (i + 1) % n, j * n + (i + 1) % n, j * n + i) for i in range(n)]
    faces.append(tuple(range(n)))
    o = mesh("remote", pts, faces, body, True)
    o.modifiers.new("soft", "SUBSURF").render_levels = 1
    y, top = 0.026, 0.0122
    turned("remote collar", [(0.0150, 0), (0.0196, 0), (0.0196, 0.0014), (0.0188, 0.0024), (0.0168, 0.0024), (0.0160, 0.0008)], (0, y, top), m["chrome"], "z", 96)
    turned("remote halo", [(0.0163, 0.0006), (0.0160, 0.0016), (0.0142, 0.0016), (0.0140, 0.0004)], (0, y, top), m["halo red"], "z", 96)
    drop = 0.0034 if down else 0
    red = plain("remote button", (0.56, 0.018, 0.016), 0.24, coat=0.7, mottled=0.02)
    turned("remote key", [(0.00001, 0.0074 - drop), (0.005, 0.0072 - drop), (0.010, 0.0062 - drop), (0.0128, 0.0046 - drop), (0.0137, 0.0028 - drop), (0.0138, -0.002)], (0, y, top), red, "z", 96)
    words("촬영", 0.0074, (0, y - 0.0275, top + 0.0002), m["white"], "z", weight=0.0001, depth=0.0001)
    words("SHOOT", 0.0042, (0, y - 0.0350, top + 0.0002), m["white"], "z", weight=0.00005, depth=0.0001)
    disc("remote lamp", 0.0016, 0.0006, (0, y + 0.0262, top - 0.0004), m["tally"], "z", 0.0003)
    if hook is None:
        stand(b, (-0.22, -0.40, 1.13), 38, turn=0.10, roll=0.12)
    else:
        stand(b, hook - Vector((0, 0, 0.065)), 0)


def remote_camera():
    c = bpy.data.cameras.new("hand")
    c.sensor_fit = "VERTICAL"
    c.lens = 135
    c.clip_start = 0.02
    c.dof.use_dof = False
    o = link(bpy.data.objects.new("hand", c))
    to = Vector((-0.223, -0.405, 1.123))
    o.location = (0, 0, EYE)
    o.rotation_euler = (to - Vector(o.location)).to_track_quat("-Z", "Y").to_euler()
    c.sensor_height = 2 * c.lens * 0.068 / (to - Vector(o.location)).length
    return o


# ---------------------------------------------------------------- the way in

def doorway():
    """Shop light through the open curtain, on the visitor's right."""
    lamp = kit.lamp("shop light", (-0.62, 0.55, 1.35), (0.25, -1.0, 1.1), (0.10, 1.7), 9, (1.0, 0.86, 0.70))
    lamp.visible_glossy = True


def cloth():
    kit.curtain("cloth", (0.62, -0.55), (-0.30, -0.55), 2.6, 0.2, kit.cloth("entrance cloth", (0.050, 0.054, 0.066)), 6, 0.05, 11)
    kit.lamp("cloth light", (0.5, 0.2, 2.2), (0, -0.55, 1.4), (0.5, 0.5), 20, (1.0, 0.95, 0.88))


def cloth_camera():
    c = bpy.data.cameras.new("cloth")
    c.sensor_fit = "VERTICAL"
    c.sensor_height, c.lens = 24, 24
    c.clip_start = 0.02
    o = link(bpy.data.objects.new("cloth", c))
    o.location, o.rotation_euler = (0, 0.75, EYE + 0.12), (math.pi / 2, 0, math.pi)
    return o
