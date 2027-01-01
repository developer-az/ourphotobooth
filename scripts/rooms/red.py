"""The red box: a very small room, padded in red vinyl from floor to head height, seen into its corner."""
import math
import random

from kit import *
from sky import band

SIDE = 2.0
TOP = 2.42
CORNER = (-0.34, 1.34)  # where the two walls behind the visitor meet
TURN = math.radians(43)
RED = (0.43, 0.022, 0.030)
PAD = 0.40
LOW, HIGH = 0.10, 2.10


def cushion(rnd, mat, w, h):
    """One stuffed square: pulled in at the seams and by a button in the middle."""
    n = 40
    v, f, uv = [], [], []
    a, b = rnd.uniform(-0.06, 0.06), rnd.uniform(-0.06, 0.06)
    fat = rnd.uniform(0.88, 1.10)
    for j in range(n + 1):
        for i in range(n + 1):
            x, y = 2 * i / n - 1, 2 * j / n - 1
            r = math.hypot(x - a * 0.3, y - b * 0.3)
            dome = ((1 - abs(x) ** 3.2) * (1 - abs(y) ** 3.2)) ** 0.55
            pull = 0.62 * math.exp(-(r / 0.20) ** 1.25)
            # Folds run from the button to the corners, and small ones along the seams.
            ang = math.atan2(y, x)
            fold = 0.075 * math.cos(4 * ang + math.pi) * math.exp(-((r - 0.45) / 0.33) ** 2)
            seam = 0.05 * math.sin(x * 23 + a * 90) * abs(y) ** 9 + 0.05 * math.sin(y * 21 + b * 90) * abs(x) ** 9
            z = 0.052 * fat * max(0.0, dome * (1 - pull) + (fold + seam) * dome)
            v.append((x * w / 2, y * h / 2, z))
            uv.append((x, y))
    k = n + 1
    for j in range(n):
        for i in range(n):
            f.append((j * k + i, j * k + i + 1, (j + 1) * k + i + 1, (j + 1) * k + i))
    return mesh("cushion", v, f, mat, True, uv)


def build(station=None):
    vinyl = Mat("red vinyl")
    p = vinyl.where()
    grain = vinyl.node("ShaderNodeTexVoronoi", {"Vector": p, "Scale": 520}).outputs[0]
    crease = vinyl.noise(p, 17, 3, 0.5)
    worn = vinyl.noise(p, 3.1, 4, 0.6)
    vinyl.set(Base_Color=vinyl.mix(vinyl.span(worn, 0.3, 0.7, 0, 1), tuple(c * 0.86 for c in RED), tuple(c * 1.08 for c in RED)),
              Roughness=vinyl.span(vinyl.noise(p, 11, 4, 0.65), 0.3, 0.7, 0.30, 0.46), Specular_IOR_Level=0.5,
              Normal=vinyl.bump(grain, 0.00018, under=vinyl.bump(crease, 0.0016)))
    vinyl = vinyl.mat
    paint = plain("red paint", (0.40, 0.022, 0.030), 0.42, mottled=0.06, bump=0.0003, bump_scale=240)
    deep = plain("red seam", (0.16, 0.004, 0.007), 0.6)
    chrome = plain("polished", (0.75, 0.75, 0.74), 0.12, metal=1.0, mottled=0.01)
    black = plain("black plastic", (0.014, 0.014, 0.016), 0.36, bump=0.00002)
    rnd = random.Random(8)

    # ---- the box, built square and then turned so the visitor stands before a corner
    before = set(bpy.data.objects)
    S = SIDE
    # Local: the corner is the origin, the walls run along +u and +v, the room lies between them.
    door0, door1 = 0.42, 1.42

    def wall(place, holes=()):
        """`place(a, z)` puts a point of the wall into the room, facing inwards."""
        n = round(S / PAD)
        rows = round((HIGH - LOW) / PAD)
        for i in range(n):
            for j in range(rows):
                a, z = (i + 0.5) * PAD, LOW + (j + 0.5) * PAD
                if any(h0 < a < h1 for h0, h1 in holes):
                    continue
                c = cushion(rnd, vinyl, PAD - 0.004, PAD - 0.004)
                c.matrix_world = place(a, z, 0.012)
                b = turned("button", [(0.00001, 0.0065), (0.008, 0.0055), (0.0125, 0.002), (0.0135, -0.003)], (0, 0, 0), vinyl, "z", 32)
                b.matrix_world = place(a, z, 0.0325)

    def u_wall(a, z, out):  # along u at v = 0, facing +v
        return Matrix.Translation((a, out, z)) @ Matrix.Rotation(math.pi / 2, 4, "X") @ Matrix.Rotation(math.pi, 4, "Y")

    def v_wall(a, z, out):  # along v at u = 0, facing +u
        return Matrix.Translation((out, a, z)) @ Matrix.Rotation(math.pi / 2, 4, "Z") @ Matrix.Rotation(math.pi / 2, 4, "X")

    def u_far(a, z, out):
        return Matrix.Translation((a, S - out, z)) @ Matrix.Rotation(math.pi / 2, 4, "X")

    def v_far(a, z, out):
        return Matrix.Translation((S - out, a, z)) @ Matrix.Rotation(math.pi / 2, 4, "Z") @ Matrix.Rotation(math.pi / 2, 4, "X") @ Matrix.Rotation(math.pi, 4, "Y")

    wall(u_wall)
    wall(v_wall)
    wall(v_far)
    wall(u_far, [(0.4, 1.6)])
    t = 0.1
    box("back u", (-t, -t, 0), (S + t, 0.0, TOP), paint, 0)
    box("back v", (-t, -t, 0), (0.0, S + t, TOP), paint, 0)
    box("back v far", (S, -t, 0), (S + t, S + t, TOP), paint, 0)
    box("back u far a", (-t, S, 0), (0.40, S + t, TOP), paint, 0)
    box("back u far b", (1.60, S, 0), (S + t, S + t, TOP), paint, 0)
    box("back u far top", (0.40, S, 2.10), (1.60, S + t, TOP), paint, 0)
    box("behind curtain", (-t, S + 0.35, 0), (S + t, S + 0.4, TOP), paint, 0)
    # Piping in every seam, a rail on top of the padding, a kick board below
    pipe = 0.0042
    for a in [i * PAD for i in range(1, round(S / PAD))]:
        tube("pipe", [(a, 0.013, LOW), (a, 0.013, HIGH)], pipe, vinyl, False)
        tube("pipe", [(0.013, a, LOW), (0.013, a, HIGH)], pipe, vinyl, False)
        tube("pipe", [(S - 0.013, a, LOW), (S - 0.013, a, HIGH)], pipe, vinyl, False)
    for j in range(1, round((HIGH - LOW) / PAD)):
        z = LOW + j * PAD
        tube("pipe", [(0, 0.013, z), (S, 0.013, z)], pipe, vinyl, False)
        tube("pipe", [(0.013, 0, z), (0.013, S, z)], pipe, vinyl, False)
        tube("pipe", [(S - 0.013, 0, z), (S - 0.013, S, z)], pipe, vinyl, False)
    for lo, hi in (((0, 0, HIGH), (S, 0.030, HIGH + 0.022)), ((0, 0, HIGH), (0.030, S, HIGH + 0.022)), ((S - 0.030, 0, HIGH), (S, S, HIGH + 0.022))):
        box("cap", lo, hi, paint, 0.004)
    for lo, hi in (((0, 0, 0), (S, 0.022, LOW)), ((0, 0, 0), (0.022, S, LOW)), ((S - 0.022, 0, 0), (S, S, LOW))):
        box("kick", lo, hi, paint, 0.004)
    # Floor: red sheet rubber, dusty where people stand; ceiling with one large flat light
    m = Mat("floor")
    p = m.where()
    dust = m.image("SurfaceImperfections003", "Opacity", m.flat("z", 1.2))
    m.set(Base_Color=m.mix(m.math("MULTIPLY", dust, 0.22), (0.25, 0.014, 0.019), (0.34, 0.17, 0.16)), Roughness=m.math("ADD", 0.42, m.math("MULTIPLY", dust, 0.3)), Specular_IOR_Level=0.25, Normal=m.bump(m.noise(p, 340, 3, 0.6), 0.0005))
    box("floor", (-t, -t, -0.05), (S + t, S + 0.5, 0), m.mat, 0)
    box("ceiling", (-t, -t, TOP), (S + t, S + 0.5, TOP + 0.1), paint, 0)
    c0, h = S * 0.50, 0.46
    box("light frame", (c0 - h - 0.025, c0 - h - 0.025, TOP - 0.05), (c0 + h + 0.025, c0 + h + 0.025, TOP), paint, 0.004)
    # Vent and speaker
    for i in range(6):
        box("vent", (0.16, 0.30 + i * 0.03, TOP - 0.006), (0.42, 0.318 + i * 0.03, TOP + 0.002), deep, 0.001)
    # Two hooks with headbands and a small round mirror on the wall to the visitor's side
    for i, a in enumerate((1.20, 1.40)):
        disc("hook rose", 0.019, 0.006, (S - 0.062, a, 1.70), chrome, "-x")
        tube("hook", [(S - 0.065, a, 1.70), (S - 0.115, a, 1.695), (S - 0.122, a, 1.715)], 0.005, chrome)
    band(S - 0.118, 1.20, 1.70, plain("ribbon black", (0.02, 0.018, 0.02), 0.8, bump=0.0002), ears=True)
    band(S - 0.118, 1.40, 1.70, plain("ribbon white", (0.75, 0.73, 0.69), 0.8, bump=0.0002), bow=True)
    # The way in: a red velvet curtain
    tube("curtain rail", [(0.34, S - 0.03, 2.13), (1.66, S - 0.03, 2.13)], 0.011, chrome, False)
    curtain("curtain", (1.63, S - 0.032), (0.37, S - 0.032), 2.108, 0.025, cloth("red velvet", (0.25, 0.012, 0.018), "Fabric030", 0.35, 0.25), 11, 0.036, 21)
    for i in range(12):
        bpy.ops.mesh.primitive_torus_add(major_radius=0.0185, minor_radius=0.0018, location=(0.42 + i * 0.105, S - 0.03, 2.122), rotation=(0, math.pi / 2, 0.2 * math.sin(i * 5)))
        bpy.context.object.data.materials.append(chrome)

    # Turn it: the walls run from the corner towards the camera, left and right of the visitor.
    into = Matrix.Translation((*CORNER, 0)) @ Matrix.Rotation(-math.pi / 2 - TURN, 4, "Z")
    for o in set(bpy.data.objects) - before:
        o.matrix_world = into @ o.matrix_world

    mid = into @ Vector((c0, c0, TOP - 0.052))
    g = glow("ceiling light", (1, 0.965, 0.93), 6.5, tuple(mid), (0.45, 0.45, 0.45), 0.35, 0.02, 0.3)
    o = box("ceiling light", (c0 - h, c0 - h, TOP - 0.053), (c0 + h, c0 + h, TOP - 0.047), g, 0.002)
    o.matrix_world = into @ o.matrix_world

    # A red cube to sit on
    o = box("cube", (-0.19, -0.19, 0.0), (0.19, 0.19, 0.42), vinyl, 0.022)
    o.matrix_world = Matrix.Translation((0.72, 0.30, 0)) @ Matrix.Rotation(0.5, 4, "Z")
    # ---- camera cabinet across the opposite corner, with a ring light around the lens
    f = -0.86
    lacquer = plain("red lacquer", (0.36, 0.018, 0.026), 0.22, mottled=0.02, coat=0.6)
    if station:
        from station import finish
        station(finish(lacquer, (0.53, 0.018, 0.024)))
        return {"camera": dict(at=(0, -0.8, EYE))}
    cabinet(f - 0.17, f, lacquer, (0.62, 0.03, 0.05), half=0.27, top=2.02, dark_remote=True)
    for s in (-1, 1):
        x = s * 0.325
        box("strip frame", (x - 0.052, f - 0.10, 0.98), (x + 0.052, f + 0.012, 1.98), black, 0.004)
        box("strip", (x - 0.043, f + 0.010, 0.99), (x + 0.043, f + 0.0145, 1.97), glow("strip %d" % s, (1, 0.96, 0.92), 21 if s < 0 else 13, (x, f, 1.48), (0.2, 0, 0.5), 0.35, 0.02, 0.10), 0.002)
    return {"camera": dict(at=(0, -0.8, EYE))}
