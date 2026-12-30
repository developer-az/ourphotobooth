"""Building blocks for the booth rooms: true-size parts, real materials, light, cameras.

Metres. The visitor's eyes are at (0, 0, EYE), looking towards -Y at the booth's
camera. The wall behind the visitor is at +Y.
"""
import math
import os

import bpy
from mathutils import Matrix, Vector

EYE = 1.5
ASSETS = os.environ.get("ROOM_ASSETS", "")
# Set while measuring light: lamps then show their full strength.
METER = False
# Lamps turned up or down for one picture, by the first words of their name. See `station.PASSES`.
LEVEL = {}
FONT = os.path.join(ASSETS, "GothicA1-Regular.ttf")


def fresh():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    world = bpy.data.worlds.new("void")
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[0].default_value = (0, 0, 0, 1)
    scene.world = world
    return scene


# ---------------------------------------------------------------- materials

class Mat:
    """A Principled material and a few short cuts for wiring it."""

    def __init__(self, name):
        self.mat = bpy.data.materials.new(name)
        self.mat.use_nodes = True
        self.t = self.mat.node_tree
        self.bsdf = self.t.nodes["Principled BSDF"]

    def node(self, kind, inputs=None, **props):
        n = self.t.nodes.new(kind)
        for k, v in props.items():
            setattr(n, k, v)
        for k, v in (inputs or {}).items():
            self.put(n.inputs[k], v)
        return n

    def put(self, socket, value):
        if isinstance(value, bpy.types.NodeSocket):
            self.t.links.new(value, socket)
        else:
            if socket.type == "RGBA" and len(value) == 3:
                value = (*value, 1)
            socket.default_value = value

    def set(self, **inputs):
        for k, v in inputs.items():
            self.put(self.bsdf.inputs[k.replace("_", " ")], v)
        return self

    def math(self, op, a, b=0.0, c=0.0, clamp=False):
        return self.node("ShaderNodeMath", {0: a, 1: b, 2: c}, operation=op, use_clamp=clamp).outputs[0]

    def span(self, value, a, b, c, d):
        return self.node("ShaderNodeMapRange", {0: value, 1: a, 2: b, 3: c, 4: d}).outputs[0]

    def mix(self, f, a, b, blend="MIX"):
        n = self.node("ShaderNodeMix", data_type="RGBA", blend_type=blend)
        self.put(n.inputs[0], f)
        self.put(n.inputs[6], a)
        self.put(n.inputs[7], b)
        return n.outputs[2]

    def where(self):
        """Position in the room, so textures have true size everywhere."""
        return self.node("ShaderNodeNewGeometry").outputs["Position"]

    def flat(self, axis, size=1.0, turn=0.0, shift=(0, 0, 0)):
        """Room position laid flat for images. `axis` is the way the surface faces."""
        rot = {"x": (0, -math.pi / 2, -math.pi / 2), "y": (-math.pi / 2, 0, 0), "z": (0, 0, 0)}[axis]
        p = self.node("ShaderNodeVectorRotate", {"Vector": self.where(), "Rotation": rot}, rotation_type="EULER_XYZ").outputs[0]
        return self.node("ShaderNodeMapping", {"Vector": p, "Location": shift, "Rotation": (0, 0, turn), "Scale": (1 / size,) * 3}).outputs[0]

    def noise(self, vector, scale, detail=2.0, rough=0.5, stretch=(1, 1, 1), distort=0.0):
        v = self.node("ShaderNodeMapping", {"Vector": vector, "Scale": stretch}).outputs[0]
        return self.node("ShaderNodeTexNoise", {"Vector": v, "Scale": scale, "Detail": detail, "Roughness": rough, "Distortion": distort}).outputs[0]

    def image(self, asset, part, vector, colour=False):
        path = next(p for p in (os.path.join(ASSETS, "acg", asset, f"{asset}_2K-JPG_{part}.{e}") for e in ("jpg", "png")) if os.path.exists(p))
        img = bpy.data.images.load(path, check_existing=True)
        img.colorspace_settings.name = "sRGB" if colour else "Non-Color"
        return self.node("ShaderNodeTexImage", {"Vector": vector}, image=img).outputs[0]

    def bump(self, height, distance, strength=1.0, under=None):
        n = self.node("ShaderNodeBump", {"Height": height, "Distance": distance, "Strength": strength})
        if under is not None:
            self.put(n.inputs["Normal"], under)
        return n.outputs[0]


def steel(name, axis, rough=0.27, tone=0.56, tint=(1.0, 0.995, 0.98), smudge=1.0, wave=0.0005, brush="h", aniso=0.78, seed=0.0):
    """Brushed stainless sheet. The sheet is never quite flat, which is what bends its reflections."""
    m = Mat(name)
    p = m.node("ShaderNodeVectorMath", {0: m.where(), 1: (seed, seed * 1.7, seed * 0.6)}, operation="ADD").outputs[0]
    along, across = 1.4, 620.0
    if brush == "h":
        stretch = (along, along, across)
        spread = (0, 0, 1)
    else:
        stretch = (across, along, along) if axis == "y" else (along, across, along)
        spread = (1, 0, 0) if axis == "y" else (0, 1, 0)
    hair = m.noise(p, 1.0, 3, 0.62, stretch)
    band = m.noise(p, 1.0, 2, 0.5, tuple(s * (0.045 if s > 10 else 0.3) for s in stretch))
    uv = m.flat(axis, 1.1, 0.0, (seed, seed * 2, 0))
    prints = m.image("Fingerprints007", "Opacity", uv)
    wiped = m.image("Smear002", "Opacity", m.flat(axis, 1.9, 1.2, (seed * 3, seed, 0))) if os.path.exists(os.path.join(ASSETS, "acg/Smear002/Smear002_2K-JPG_Opacity.jpg")) else m.image("Smear002", "Roughness", m.flat(axis, 1.9, 1.2, (seed * 3, seed, 0)))
    scratch = m.image("Scratches005", "Opacity", m.flat(axis, 0.8, 0.0 if brush == "h" else math.pi / 2, (seed, 0, 0)))
    # Hands reach between the hip and the head. Above and below, the metal stays cleaner.
    z = m.node("ShaderNodeSeparateXYZ", {0: m.where()}).outputs[2]
    reach = m.math("MULTIPLY", m.span(z, 0.7, 1.05, 0.25, 1), m.span(z, 1.5, 1.95, 1, 0.3))
    patchy = m.span(m.noise(p, 2.1, 3, 0.6), 0.42, 0.68, 0.0, 1.0)
    grease = m.math("MULTIPLY", m.math("MULTIPLY", prints, reach), m.math("MULTIPLY", patchy, 0.17 * smudge))
    r = m.math("ADD", rough, m.math("MULTIPLY_ADD", hair, 0.12, -0.06))
    r = m.math("ADD", r, m.math("MULTIPLY_ADD", band, 0.10, -0.05))
    r = m.math("ADD", r, grease)
    r = m.math("ADD", r, m.math("MULTIPLY", wiped, 0.045 * smudge))
    r = m.math("ADD", r, m.math("MULTIPLY", scratch, 0.10), clamp=True)
    shade = m.math("MULTIPLY_ADD", hair, 0.34, tone - 0.17)
    shade = m.math("ADD", shade, m.math("MULTIPLY_ADD", band, 0.08, -0.04))
    shade = m.math("SUBTRACT", shade, m.math("MULTIPLY", grease, 0.22))
    colour = m.node("ShaderNodeCombineColor", {0: m.math("MULTIPLY", shade, tint[0]), 1: m.math("MULTIPLY", shade, tint[1]), 2: m.math("MULTIPLY", shade, tint[2])}).outputs[0]
    buckle = m.bump(m.noise(p, 1.0, 1.5, 0.45, (2.3, 2.3, 1.5), 0.4), wave * 10)
    buckle = m.bump(m.noise(p, 7.0, 2, 0.5), wave * 0.5, under=buckle)
    lines = m.bump(hair, 0.00002, 0.6, under=buckle)
    m.set(Base_Color=colour, Metallic=1.0, Roughness=r, Anisotropic=aniso, Tangent=m.node("ShaderNodeCombineXYZ", {0: spread[0], 1: spread[1], 2: spread[2]}).outputs[0], Normal=lines)
    return m.mat


def plain(name, colour, rough=0.5, metal=0.0, mottled=0.04, bump=0.0, coat=0.0, spec=0.5, bump_scale=900):
    """Plastic, paint or rubber: one colour that is never entirely even."""
    m = Mat(name)
    p = m.where()
    n = m.noise(p, 9, 4, 0.6)
    uneven = 0.07 if rough >= 0.02 else 0  # Anything smoother is a mirror.
    c = m.mix(m.span(n, 0.3, 0.7, 0, 1), tuple(v * (1 - mottled) for v in colour), tuple(min(1, v * (1 + mottled)) for v in colour))
    m.set(Base_Color=c, Metallic=metal, Roughness=m.span(m.noise(p, 26, 4, 0.65), 0.3, 0.7, max(0.02 if uneven else rough, rough - uneven), min(1, rough + uneven)), Coat_Weight=coat, Coat_Roughness=0.08, Specular_IOR_Level=spec)
    if bump:
        m.set(Normal=m.bump(m.noise(p, bump_scale, 2, 0.5), bump))
    return m.mat


def glow(name, colour, strength, centre=None, size=None, falloff=0.0, grain=0.0, seen=None, base=0.8):
    """A lit diffuser. Real ones are brighter in the middle and slightly uneven."""
    m = Mat(name)
    strength *= next((k for start, k in LEVEL.items() if name.startswith(start)), 1)
    power = strength
    if centre is not None and falloff:
        d = m.node("ShaderNodeVectorMath", {0: m.where(), 1: centre}, operation="SUBTRACT").outputs[0]
        d = m.node("ShaderNodeVectorMath", {0: d, 1: tuple(1 / s if s else 0 for s in size)}, operation="MULTIPLY").outputs[0]
        d = m.node("ShaderNodeVectorMath", {0: d}, operation="LENGTH").outputs["Value"]
        power = m.span(d, 0.0, 1.25, strength, strength * (1 - falloff))
    if grain:
        power = m.math("MULTIPLY", power, m.span(m.noise(m.where(), 14, 3), 0.3, 0.7, 1 - grain, 1 + grain))
    if seen is not None and not METER:
        # A camera would burn out on the lamp itself. This shows it as a shorter exposure would.
        ray = m.node("ShaderNodeLightPath").outputs["Is Camera Ray"]
        power = m.math("MULTIPLY", power, m.span(ray, 0, 1, 1.0, seen))
    m.set(Base_Color=(base,) * 3, Roughness=0.45, Specular_IOR_Level=0.5 if base else 0.0, Emission_Color=colour, Emission_Strength=power)
    return m.mat


def cloth(name, colour, asset="Fabric030", size=0.35, sheen=0.3):
    m = Mat(name)
    uv = m.node("ShaderNodeMapping", {"Vector": m.node("ShaderNodeTexCoord").outputs["UV"], "Scale": (1 / size,) * 3}).outputs[0]
    weave = m.image(asset, "Color", uv, True)
    grey = m.node("ShaderNodeRGBToBW", {0: weave}).outputs[0]
    c = m.mix(1.0, m.node("ShaderNodeCombineColor", {0: m.math("MULTIPLY", grey, 8), 1: m.math("MULTIPLY", grey, 8), 2: m.math("MULTIPLY", grey, 8)}).outputs[0], colour, "MULTIPLY")
    m.set(Base_Color=c, Roughness=0.92, Sheen_Weight=sheen, Normal=m.bump(m.image(asset, "Displacement", uv), 0.0006), Specular_IOR_Level=0.2)
    return m.mat


# ---------------------------------------------------------------- parts

def link(obj, mat=None, smooth=False):
    bpy.context.scene.collection.objects.link(obj)
    if mat:
        obj.data.materials.append(mat)
    if smooth and obj.type == "MESH":
        obj.data.shade_smooth()
    return obj


def mesh(name, verts, faces, mat=None, smooth=False, uvs=None):
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    if uvs:
        layer = me.uv_layers.new()
        for loop in me.loops:
            layer.data[loop.index].uv = uvs[loop.vertex_index]
    me.update()
    return link(bpy.data.objects.new(name, me), mat, smooth)


def box(name, lo, hi, mat, bevel=0.0015):
    (a, y0, c), (d, y1, f) = lo, hi
    v = [(x, y, z) for x in (a, d) for y in (y0, y1) for z in (c, f)]
    o = mesh(name, v, [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)], mat)
    if bevel:
        b = o.modifiers.new("edge", "BEVEL")
        b.width = min(bevel, 0.45 * min(d - a, y1 - y0, f - c))
        b.segments = 3
        b.harden_normals = False
        o.data.shade_smooth()
        w = o.modifiers.new("faces", "WEIGHTED_NORMAL")
        w.keep_sharp = True
    return o


def turned(name, profile, at, mat, axis="z", segments=64, angle=40):
    """Spins (radius, height) points around an axis: buttons, knobs, lenses, rods."""
    v, f = [], []
    n = len(profile)
    for i in range(segments):
        a = 2 * math.pi * i / segments
        v += [(r * math.cos(a), r * math.sin(a), h) for r, h in profile]
        for k in range(n - 1):
            j = (i + 1) % segments
            f.append((i * n + k, j * n + k, j * n + k + 1, i * n + k + 1))
    o = mesh(name, v, f, mat, True)
    o.data.set_sharp_from_angle(angle=math.radians(angle))
    turn = {"z": Matrix(), "-y": Matrix.Rotation(math.pi / 2, 4, "X"), "y": Matrix.Rotation(-math.pi / 2, 4, "X"), "x": Matrix.Rotation(math.pi / 2, 4, "Y"), "-x": Matrix.Rotation(-math.pi / 2, 4, "Y"), "-z": Matrix.Rotation(math.pi, 4, "X")}[axis]
    o.matrix_world = Matrix.Translation(at) @ turn
    return o


def disc(name, r, h, at, mat, axis="z", edge=0.0015):
    return turned(name, [(0.00001, h), (r - edge, h), (r - edge * 0.3, h - edge * 0.3), (r, h - edge), (r, 0)], at, mat, axis)


def tube(name, points, r, mat, smooth=True):
    c = bpy.data.curves.new(name, "CURVE")
    c.dimensions = "3D"
    c.bevel_depth = r
    c.bevel_resolution = 8
    c.use_fill_caps = True
    c.resolution_u = 16
    s = c.splines.new("NURBS" if smooth else "POLY")
    s.points.add(len(points) - 1)
    for pt, co in zip(s.points, points):
        pt.co = (*co, 1)
    if smooth:
        s.use_endpoint_u = True
        s.order_u = 4
    return link(bpy.data.objects.new(name, c), mat)


def coil(name, a, b, sag, r, wire, turns, mat):
    """Curly cable hanging between two points."""
    a, b = Vector(a), Vector(b)
    pts = []
    n = turns * 14
    for i in range(n + 1):
        t = i / n
        mid = a.lerp(b, t) - Vector((0, 0, 4 * sag * t * (1 - t)))
        way = (b - a - Vector((0, 0, 4 * sag * (1 - 2 * t)))).normalized()
        side = way.cross(Vector((0.3, 1, 0.1))).normalized()
        up = way.cross(side)
        ease = min(1, t * 14, (1 - t) * 14)
        ang = 2 * math.pi * turns * t
        pts.append(mid + (side * math.cos(ang) + up * math.sin(ang)) * r * ease)
    return tube(name, pts, wire, mat)


def words(text, size, at, mat, facing="-y", align="CENTER", weight=0, depth=0.0002):
    c = bpy.data.curves.new(text, "FONT")
    c.body = text
    c.size = size
    c.align_x = align
    c.align_y = "CENTER"
    c.extrude = depth
    c.offset = weight
    c.font = bpy.data.fonts.load(FONT, check_existing=True)
    o = link(bpy.data.objects.new("text " + text, c), mat)
    turn = {"z": Matrix(),
            "-y": Matrix.Rotation(math.pi / 2, 4, "X"),
            "y": Matrix.Rotation(math.pi, 4, "Z") @ Matrix.Rotation(math.pi / 2, 4, "X"),
            "x": Matrix.Rotation(math.pi / 2, 4, "Z") @ Matrix.Rotation(math.pi / 2, 4, "X"),
            "-x": Matrix.Rotation(-math.pi / 2, 4, "Z") @ Matrix.Rotation(math.pi / 2, 4, "X")}[facing]
    o.matrix_world = Matrix.Translation(at) @ turn
    return o


def curtain(name, a, b, top, bottom, mat, folds=11, depth=0.045, seed=1):
    """Heavy cloth on a rail between two floor points, with uneven folds that open towards the hem."""
    import random
    rnd = random.Random(seed)
    a, b = Vector((*a, 0)), Vector((*b, 0))
    way = b - a
    out = Vector((-way.y, way.x, 0)).normalized()
    nu, nv = folds * 40, 80
    # Pleats of uneven width: `phase` is where each one ends along the rail.
    phase = [0.0]
    for _ in range(folds):
        phase.append(phase[-1] + rnd.uniform(0.6, 1.5))
    amp = [rnd.uniform(0.45, 1.3) for _ in range(folds + 1)]
    v, f, uv = [], [], []
    for j in range(nv + 1):
        t = j / nv
        z = top + (bottom - top) * t
        for i in range(nu + 1):
            u = i / nu
            along = u * phase[-1]
            i0 = max(0, min(folds - 1, next((q for q in range(folds) if phase[q + 1] >= along), folds - 1)))
            k = i0 + (along - phase[i0]) / (phase[i0 + 1] - phase[i0])
            lean = 0.18 * math.sin(k * 1.7 + 2.2 * t + seed)
            s = math.sin(2 * math.pi * k + lean * t * 3)
            size = amp[i0] + (amp[i0 + 1] - amp[i0]) * (k - i0)
            fold = s * size * (1 + 0.25 * math.sin(2 * math.pi * k * 0.5 + seed))
            reach = depth * (0.55 + 0.5 * t)
            sway = 0.014 * math.sin(3.1 * k + 4 * t) + 0.004 * math.sin(9.3 * k + 6.5 * t + seed) + 0.002 * math.sin(21 * k - 9 * t)
            p = a + way * (u + 0.35 / folds * math.sin(4 * math.pi * k + 0.4) * 0.22) + out * (fold * reach + sway * t)
            v.append((p.x, p.y, z + 0.004 * math.sin(k * 2.1)))
            uv.append((u * way.length * 2.0, z))
    w = nu + 1
    for j in range(nv):
        for i in range(nu):
            f.append((j * w + i, j * w + i + 1, (j + 1) * w + i + 1, (j + 1) * w + i))
    o = mesh(name, v, f, mat, True, uv)
    o.modifiers.new("thick", "SOLIDIFY").thickness = 0.0016
    return o


def prop(name, at, turn=0.0, scale=1.0, tilt=(0, 0)):
    """A Poly Haven model, moved as one piece."""
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(ASSETS, "ph", name, f"{name}.gltf"))
    new = [o for o in bpy.data.objects if o not in before]
    m = Matrix.Translation(at) @ Matrix.Rotation(turn, 4, "Z") @ Matrix.Rotation(tilt[0], 4, "X") @ Matrix.Rotation(tilt[1], 4, "Y") @ Matrix.Scale(scale, 4)
    for o in new:
        if o.parent is None:
            o.matrix_world = m @ o.matrix_world
    return new


def lamp(name, at, to, size, power, colour=(1, 1, 1), seen=False):
    d = bpy.data.lights.new(name, "AREA")
    d.shape = "RECTANGLE"
    d.size, d.size_y = size
    d.energy = power
    d.color = colour
    o = link(bpy.data.objects.new(name, d))
    o.location = at
    o.rotation_euler = (Vector(to) - Vector(at)).to_track_quat("-Z", "Y").to_euler()
    o.visible_camera = seen
    o.visible_glossy = seen
    return o


def screen(y, z0, z1, tint):
    """What a guest sees under the lens while posing: a live view, a countdown and the shots so far."""
    def lit(name, colour, strength):
        return glow("ui " + name, colour, strength, base=0.0)

    m = Mat("ui")
    m.set(Base_Color=(0, 0, 0), Roughness=0.1, Emission_Color=(0.80, 0.86, 0.93), Emission_Strength=0.95)
    box("ui", (-0.175, y, z0), (0.175, y + 0.0013, z1), m.mat, 0)
    white, ink = lit("white", (1, 1, 1), 1.5), lit("ink", (0.02, 0.03, 0.05), 0.4)
    f = y + 0.0015
    top, low = z1 - 0.036, z0 + 0.052
    box("ui view", (-0.165, f, low), (0.075, f + 0.0001, top), lit("view", tuple(c * 0.55 for c in tint), 0.9), 0)
    # The posing guide: a dotted outline of a head and shoulders.
    cz = (low + top) / 2 + 0.035
    dots = [(-0.045 + 0.042 * math.cos(a), cz + 0.052 * math.sin(a)) for a in [i / 26 * 2 * math.pi for i in range(26)]]
    dots += [(-0.045 + s * (0.030 + 0.055 * math.sin(t)), cz - 0.066 - 0.055 * (1 - math.cos(t))) for s in (-1, 1) for t in [i / 9 * math.pi / 2 for i in range(10)]]
    for dx, dz in dots:
        box("ui dot", (dx - 0.0018, f + 0.0001, dz - 0.0018), (dx + 0.0018, f + 0.0002, dz + 0.0018), white, 0)
    words("5", 0.055, (0.045, f + 0.0003, top - 0.036), white, "y", weight=0.0003, depth=0)
    step = (top - low + 0.006) / 4
    for i in range(4):
        zt = top - step * i
        box("ui slot", (0.088, f, zt - step + 0.006), (0.165, f + 0.0001, zt), lit("taken", tuple(c * 0.8 for c in tint), 0.8) if i < 2 else white, 0)
    words("촬영  2 / 8", 0.016, (0, f + 0.0002, z1 - 0.018), ink, "y", weight=0.0005, depth=0)
    words("리모컨을 눌러 주세요", 0.018, (0, f + 0.0002, z0 + 0.026), ink, "y", weight=0.0005, depth=0)


def cabinet(back, f, lacquer, tint, half=0.27, top=2.02, dark_remote=False):
    """The camera cabinet: lens behind glass, live screen, shelf with the remote on its curly cable, print slot."""
    black = plain("cabinet black", (0.014, 0.014, 0.016), 0.36, bump=0.00002)
    glass = plain("cabinet glass", (0.006, 0.006, 0.008), 0.05, coat=1.0, mottled=0)
    white = plain("cabinet white", (0.74, 0.74, 0.72), 0.38)
    dark = plain("cabinet gap", (0.015, 0.015, 0.016), 0.7)
    grip = black if dark_remote else white
    box("cabinet", (-half, back, 0.0), (half, f, top), lacquer, 0.010)
    box("cabinet seam", (-half - 0.001, back, 0.918), (half + 0.001, f + 0.0006, 0.9205), dark, 0)
    box("face", (-0.215, f - 0.004, 0.99), (0.215, f + 0.004, 1.70), glass, 0.006)
    turned("lens barrel", [(0.030, 0), (0.044, 0), (0.044, 0.044), (0.041, 0.050), (0.036, 0.050), (0.033, 0.040), (0.027, 0.036), (0.027, 0.01)], (0, f + 0.003, EYE), black, "y")
    turned("lens", [(0.00001, 0.033), (0.012, 0.0315), (0.021, 0.027), (0.028, 0.020)], (0, f + 0.003, EYE), plain("lens", (0.01, 0.006, 0.03), 0.02, coat=1, mottled=0, spec=1.0), "y")
    turned("lens ring", [(0.0405, 0.0501), (0.0412, 0.0506), (0.0419, 0.0501)], (0, f + 0.003, EYE), white, "y")
    disc("tally", 0.0032, 0.001, (0.075, f + 0.004, EYE + 0.035), glow("tally light", (1, 0.03, 0.02), 9), "y", 0.0004)
    words("여기를 보세요", 0.018, (0, f + 0.0043, EYE + 0.088), glow("etched", (0.8, 0.86, 0.95), 0.6, base=0), "y", depth=0)
    screen(f + 0.0035, 1.02, 1.375, tint)
    box("shelf", (-half, f, 0.895), (half, f + 0.13, 0.917), lacquer, 0.004)
    box("reader", (0.09, f + 0.012, 0.917), (0.175, f + 0.098, 0.960), black, 0.006)
    box("reader light", (0.112, f + 0.0985, 0.937), (0.153, f + 0.099, 0.940), glow("reader led", (0.1, 1, 0.35), 2.5), 0)
    turned("remote", [(0.00001, 0.0), (0.012, 0.002), (0.0155, 0.01), (0.0145, 0.06), (0.0125, 0.088), (0.009, 0.094), (0.00001, 0.095)], (-0.12, f + 0.068, 0.9175), grip, "z")
    disc("remote button", 0.0075, 0.005, (-0.12, f + 0.068, 1.0115), plain("red button", (0.55, 0.03, 0.03), 0.35), "z")
    coil("cable", (-half + 0.002, f + 0.012, 0.80), (-0.135, f + 0.066, 0.922), 0.16, 0.0085, 0.0019, 34, grip)
    box("slot rim", (-0.10, f - 0.002, 0.655), (0.10, f + 0.006, 0.765), black, 0.004)
    box("slot", (-0.085, f + 0.0055, 0.675), (0.085, f + 0.0066, 0.745), dark, 0)
    words("사진 나오는 곳", 0.017, (0, f + 0.0008, 0.79), white if dark_remote else plain("cabinet ink", (0.03, 0.045, 0.09), 0.5), "y", depth=0.0002)


# ---------------------------------------------------------------- cameras

def booth_camera(at=(0, -0.8, EYE), yaw=0.0, pitch=0.0, tall=52.0, stop=4.0, focus=0.8):
    c = bpy.data.cameras.new("booth")
    c.sensor_fit = "VERTICAL"
    c.sensor_height = 24
    c.lens = 12 / math.tan(math.radians(tall) / 2)
    c.clip_start = 0.01
    c.dof.use_dof = True
    c.dof.focus_distance = focus
    c.dof.aperture_fstop = stop
    o = link(bpy.data.objects.new("booth", c))
    o.location = at
    o.rotation_euler = (math.pi / 2 + math.radians(pitch), 0, math.radians(yaw))
    return o


def sphere_camera(at=(0, 0, EYE)):
    c = bpy.data.cameras.new("sphere")
    c.type = "PANO"
    c.panorama_type = "EQUIRECTANGULAR"
    c.clip_start = 0.01
    o = link(bpy.data.objects.new("sphere", c))
    o.location = at
    # The middle of the picture looks at the booth's camera wall.
    o.rotation_euler = (math.pi / 2, 0, math.pi)
    return o
