"""The navy booth: a darker, deeper studio. One lamp makes a pool of light on wide navy paper, the rest falls away."""
import math

from kit import *
from sky import band, seamless, softbox

L, R = -1.45, 1.30
BACK, FRONT = 2.05, -1.12
TOP = 2.75
NAVY = (0.024, 0.037, 0.132)


def rough_paint(name, colour, axis, rough=0.6):
    m = Mat(name)
    uv = m.flat(axis, 1.7)
    p = m.where()
    f = m.math("MULTIPLY", m.span(m.noise(p, 1.6, 4), 0.3, 0.7, 0.86, 1.12), m.span(m.noise(p, 40, 3), 0.3, 0.7, 0.95, 1.05))
    c = m.node("ShaderNodeCombineColor", {i: m.math("MULTIPLY", f, colour[i]) for i in range(3)}).outputs[0]
    m.set(Base_Color=c, Roughness=m.span(m.noise(p, 5, 3), 0.3, 0.7, rough - 0.06, rough + 0.06), Normal=m.bump(m.image("PaintedPlaster017", "Displacement", uv), 0.0015, under=m.bump(m.noise(p, 230, 3, 0.6), 0.0004)), Specular_IOR_Level=0.4)
    return m.mat


def build(station=None):
    wall_x = rough_paint("charcoal x", (0.060, 0.063, 0.072), "x")
    wall_y = rough_paint("charcoal y", (0.060, 0.063, 0.072), "y")
    black = plain("black plastic", (0.014, 0.014, 0.016), 0.36, bump=0.00002)
    nylon = plain("black nylon", (0.012, 0.012, 0.014), 0.7, bump=0.0001)
    metal = plain("stand metal", (0.03, 0.03, 0.032), 0.3, metal=0.4)
    chrome = plain("polished", (0.75, 0.75, 0.74), 0.12, metal=1.0, mottled=0.01)
    lacquer = plain("cabinet", (0.022, 0.026, 0.045), 0.28, mottled=0.02, coat=0.3)
    brass = plain("brass", (0.72, 0.48, 0.20), 0.24, metal=1.0, mottled=0.05)
    white = plain("white plastic", (0.70, 0.70, 0.68), 0.4)

    box("wall back", (L - 0.1, BACK, 0), (R + 0.1, BACK + 0.1, TOP), wall_y, 0)
    box("wall left", (L - 0.1, FRONT - 0.1, 0), (L, BACK, TOP), wall_x, 0)
    split = 0.05
    box("wall right", (R, split, 0), (R + 0.1, BACK, TOP), wall_x, 0)
    box("wall right top", (R, FRONT, 2.22), (R + 0.1, split, TOP), wall_x, 0)
    box("beyond", (R + 0.5, FRONT - 0.1, 0), (R + 0.6, split + 0.5, TOP), wall_x, 0)
    box("wall front", (L - 0.1, FRONT - 0.1, 0), (R + 0.6, FRONT, TOP), wall_y, 0)
    box("ceiling", (L - 0.1, FRONT - 0.1, TOP), (R + 0.6, BACK + 0.1, TOP + 0.1), plain("black ceiling", (0.022, 0.022, 0.025), 0.85, bump=0.0004, bump_scale=120), 0)
    for a, b in (((L, FRONT, 0), (L + 0.013, BACK, 0.09)), ((R - 0.013, split, 0), (R, BACK, 0.09)), ((L, FRONT, 0), (R, FRONT + 0.013, 0.09)), ((L, BACK - 0.013, 0), (R, BACK, 0.09))):
        box("skirting", a, b, lacquer, 0.003)

    # Smoothed concrete floor, sealed, with scuffs
    m = Mat("floor")
    uv = m.flat("z", 2.3, 0.3)
    grey = m.node("ShaderNodeRGBToBW", {0: m.image("Concrete036", "Color", uv, True)}).outputs[0]
    v = m.span(grey, 0.05, 0.42, 0.065, 0.20)
    m.set(Base_Color=m.node("ShaderNodeCombineColor", {0: v, 1: m.math("MULTIPLY", v, 0.99), 2: m.math("MULTIPLY", v, 0.98)}).outputs[0], Roughness=m.math("ADD", m.span(grey, 0.05, 0.4, 0.36, 0.22), m.math("MULTIPLY", m.image("SurfaceImperfections003", "Opacity", m.flat("z", 1.5)), 0.4)), Normal=m.bump(grey, 0.0006))
    box("floor", (L - 0.1, FRONT - 0.1, -0.05), (R + 0.6, BACK + 0.1, 0), m.mat, 0)

    # ---- the paper, on two poles that stand free of the wall
    m = Mat("paper")
    uv = m.node("ShaderNodeTexCoord").outputs["UV"]
    p = m.where()
    fibre = m.noise(p, 420, 3, 0.7)
    walked = m.span(m.node("ShaderNodeSeparateXYZ", {0: uv}).outputs[1], 2.35, 2.9, 0, 1)
    # Dust shows on dark paper as something lighter.
    dust = m.math("MULTIPLY", m.math("MULTIPLY", m.image("Smear002", "Roughness", m.node("ShaderNodeMapping", {"Vector": uv, "Scale": (0.9, 0.9, 0.9)}).outputs[0]), walked), 0.05)
    f = m.math("MULTIPLY", m.span(fibre, 0.3, 0.7, 0.96, 1.04), m.span(m.noise(p, 1.4, 3), 0.3, 0.7, 0.94, 1.05))
    c = m.node("ShaderNodeCombineColor", {i: m.math("ADD", m.math("MULTIPLY", f, NAVY[i]), dust) for i in range(3)}).outputs[0]
    m.set(Base_Color=c, Roughness=0.74, Specular_IOR_Level=0.32, Sheen_Weight=0.08, Normal=m.bump(m.image("Paper001", "Displacement", m.node("ShaderNodeMapping", {"Vector": uv, "Scale": (2.2, 2.2, 2.2)}).outputs[0]), 0.0004, under=m.bump(fibre, 0.00006)))
    x0, x1, wall, drop, front = seamless(m.mat, -0.60, 1.16, 1.36, 2.56, -0.30)
    ry = wall + 0.045
    turned("roll", [(0.030, 0), (0.050, 0), (0.050, x1 - x0), (0.030, x1 - x0)], (x0, ry, drop + 0.028), m.mat, "x", 96)
    tube("bar", [(x0 - 0.12, ry, drop + 0.028), (x1 + 0.05, ry, drop + 0.028)], 0.0145, chrome, False)
    for x in (x0 - 0.10, x1 + 0.04):
        tube("pole", [(x, ry, 0.02), (x, ry, 1.35)], 0.0165, metal, False)
        tube("pole upper", [(x, ry, 1.3), (x, ry, drop + 0.06)], 0.0125, metal, False)
        disc("collar", 0.024, 0.055, (x, ry, 1.32), black, "z", 0.004)
        disc("knob", 0.015, 0.032, (x - 0.022, ry, 1.345), black, "-x", 0.003)
        box("cup", (x - 0.022, ry - 0.03, drop), (x + 0.022, ry + 0.025, drop + 0.045), black, 0.004)
        for i in range(3):
            t = 2 * math.pi * i / 3 + 0.4
            tube("foot", [(x, ry, 0.36), (x + 0.22 * math.cos(t), ry + 0.22 * math.sin(t), 0.012)], 0.0095, metal, False)
    tape = plain("tape", (0.02, 0.02, 0.02), 0.7, bump=0.0003, bump_scale=500)
    for tx, turn in ((x0 + 0.07, 0.04), (0.25, -0.03), (x1 - 0.08, 0.05)):
        o = box("tape", (-0.10, -0.025, 0), (0.10, 0.025, 0.0009), tape, 0.0002)
        o.matrix_world = Matrix.Translation((tx, front, 0.0012)) @ Matrix.Rotation(turn, 4, "Z")

    # ---- light: a big soft key, a weak fill, and a small spot that paints the pool on the paper
    softbox((-0.74, -0.66, 1.98), (0.05, 0.2, 1.42), 0.62, 0.80, 19.0, nylon, metal, (1, 0.965, 0.92))
    softbox((0.86, -0.78, 1.80), (0.0, 0.3, 1.40), 0.34, 0.90, 4.2, nylon, metal, (1, 0.975, 0.95))
    tube("rail", [(-1.2, 0.25, TOP - 0.03), (1.15, 0.25, TOP - 0.03)], 0.014, black, False)
    at, aim = Vector((-0.12, 0.25, TOP - 0.17)), Vector((0.10, wall, 1.70))
    way = (aim - at).to_track_quat("Z", "Y").to_matrix().to_4x4()
    for part, mat in (([(0.00001, -0.10), (0.040, -0.10), (0.046, -0.09), (0.046, 0.06), (0.040, 0.06), (0.036, 0.0)], black), ([(0.00001, 0.012), (0.034, 0.012)], glow("spot face", (1, 0.95, 0.88), 6))):
        o = turned("spot", part, (0, 0, 0), mat)
        o.matrix_world = Matrix.Translation(at) @ way
    tube("spot arm", [tuple(at + Vector((0, 0, 0.03))), (at.x, at.y, TOP - 0.03)], 0.007, metal, False)
    d = bpy.data.lights.new("pool", "SPOT")
    d.energy, d.spot_size, d.spot_blend, d.shadow_soft_size, d.color = 30, math.radians(80), 1.0, 0.12, (1, 0.95, 0.90)
    o = link(bpy.data.objects.new("pool", d))
    o.location = at + (aim - at).normalized() * 0.09
    o.rotation_euler = (aim - at).to_track_quat("-Z", "Y").to_euler()
    # A dim warm lamp far back, beside the paper
    shade = plain("lamp shade", (0.62, 0.50, 0.34), 0.8)
    turned("lamp shade", [(0.085, 0.0), (0.060, 0.15), (0.058, 0.15), (0.083, 0.0)], (-1.02, 1.80, 1.36), shade, "z")
    disc("bulb", 0.028, 0.06, (-1.02, 1.80, 1.39), glow("bulb", (1, 0.62, 0.30), 30, seen=0.5), "z", 0.02)
    tube("lamp stem", [(-1.02, 1.80, 0.0), (-1.02, 1.80, 1.40)], 0.008, brass, False)
    disc("lamp foot", 0.12, 0.018, (-1.02, 1.80, 0), brass, "z", 0.006)

    if station:
        from station import finish
        skin = finish(lacquer, (0.035, 0.065, 0.19), brass)
        # Polished steel reflects the unlit black wall over the engraved digits.
        skin["cap"] = plain("porcelain", (0.87, 0.81, 0.68), 0.28, coat=0.35)
        station(skin)
    else:
        cabinet(FRONT, -0.86, lacquer, (0.045, 0.065, 0.20), dark_remote=True)

    # ---- left wall: a dressing table mirror with bulbs, a shelf and things to wear
    my, mz = 0.02, 1.52
    vanity = set(bpy.data.objects)
    oak = plain("walnut", (0.13, 0.065, 0.032), 0.4, mottled=0.25, coat=0.15)
    box("mirror frame", (L, my - 0.36, mz - 0.44), (L + 0.035, my + 0.36, mz + 0.44), oak, 0.005)
    box("mirror", (L + 0.03, my - 0.27, mz - 0.35), (L + 0.0365, my + 0.27, mz + 0.35), plain("silver", (0.93, 0.94, 0.94), 0.004, metal=1.0, mottled=0), 0.002)
    bulb = glow("mirror bulb", (1, 0.72, 0.42), 7.5, seen=0.4)
    for s in (-1, 1):
        for i in range(5):
            place = (L + 0.035, my + s * 0.315, mz - 0.34 + i * 0.17)
            disc("socket", 0.018, 0.014, place, brass, "x", 0.003)
            turned("mirror bulb", [(0.012, 0.012), (0.022, 0.024), (0.0265, 0.038), (0.023, 0.053), (0.012, 0.063), (0.00001, 0.066)], place, bulb, "x")
    # Swing the vanity toward the camera. From the panorama origin the glass
    # now looks past the visitor, who isn't present in the empty room render.
    hinge = Matrix.Translation((L, my - 0.36, mz))
    turn = hinge @ Matrix.Rotation(math.radians(-16), 4, "Z") @ hinge.inverted()
    for o in set(bpy.data.objects) - vanity:
        o.matrix_world = turn @ o.matrix_world
    box("table", (L, my - 0.45, 0.86), (L + 0.27, my + 0.45, 0.895), oak, 0.004)
    for y in (my - 0.40, my + 0.40):
        box("table bracket", (L, y - 0.012, 0.62), (L + 0.018, y + 0.012, 0.86), brass, 0.002)
        box("table bracket", (L, y - 0.012, 0.842), (L + 0.21, y + 0.012, 0.86), brass, 0.002)
    prop("round_spectacles", (L + 0.15, my - 0.22, 0.895), 1.4, 1.0)
    turned("brush cup", [(0.034, 0), (0.036, 0.004), (0.036, 0.10), (0.033, 0.10), (0.032, 0.006), (0.00001, 0.006)], (L + 0.10, my + 0.25, 0.895), brass)
    for i, (dx, dy) in enumerate(((0.012, 0.01), (-0.014, 0.008), (0.002, -0.016))):
        tube("brush", [(L + 0.10 + dx * 0.4, my + 0.25 + dy * 0.4, 0.90), (L + 0.10 + dx * 2, my + 0.25 + dy * 2, 1.065)], 0.0035, black, False)
        disc("brush hair", 0.010, 0.03, (L + 0.10 + dx * 2, my + 0.25 + dy * 2, 1.06), plain("brush hair", (0.10, 0.05, 0.03), 0.9), "z", 0.008)
    box("peg rail", (L, 0.62, 1.66), (L + 0.018, 1.30, 1.73), oak, 0.003)
    for i in range(4):
        turned("peg", [(0.007, 0), (0.007, 0.05), (0.0125, 0.055), (0.0125, 0.066), (0.010, 0.070), (0.00001, 0.071)], (L + 0.018, 0.71 + i * 0.165, 1.695), brass, "x")
    band(L + 0.055, 0.71, 1.695, plain("ribbon white", (0.75, 0.74, 0.70), 0.8, bump=0.0002), bow=True)
    band(L + 0.055, 0.875, 1.695, plain("ribbon navy", (0.03, 0.045, 0.16), 0.8, bump=0.0002), ears=True)

    # ---- right: the way in, a heavy grey curtain
    tube("curtain rail", [(R - 0.035, FRONT, 2.255), (R - 0.035, split + 0.06, 2.255)], 0.0115, brass, False)
    disc("rail end", 0.02, 0.024, (R - 0.035, split + 0.06, 2.255), brass, "y")
    curtain("curtain", (R - 0.037, FRONT + 0.04), (R - 0.037, split + 0.035), 2.228, 0.03, cloth("velvet", (0.10, 0.11, 0.135), "Fabric030", 0.35, 0.6), 9, 0.040, 11)
    for i in range(12):
        bpy.ops.mesh.primitive_torus_add(major_radius=0.0195, minor_radius=0.0018, location=(R - 0.035, FRONT + 0.07 + i * 0.099, 2.246), rotation=(math.pi / 2, 0, 0.2 * math.sin(i * 7)))
        bpy.context.object.data.materials.append(brass)
    prop("korean_fire_extinguisher_01", (R - 0.16, 1.62, 0.0), 2.6)
    # Reflector board leaning by the wall, and a stool
    o = box("board", (-0.02, -0.25, 0), (0.0, 0.25, 1.4), plain("foam board", (0.74, 0.74, 0.73), 0.7), 0.002)
    o.matrix_world = Matrix.Translation((R - 0.17, 0.375, 0.0)) @ Matrix.Rotation(0.09, 4, "Y")
    sx, sy = -0.98, -0.42
    turned("seat", [(0.00001, 0.482), (0.10, 0.480), (0.150, 0.474), (0.165, 0.462), (0.166, 0.440), (0.158, 0.430), (0.00001, 0.428)], (sx, sy, 0), plain("black leather", (0.018, 0.018, 0.020), 0.42, bump=0.0004, bump_scale=300), "z", 96)
    for i in range(4):
        t = i * math.pi / 2 + 0.5
        tube("stool leg", [(sx + 0.10 * math.cos(t), sy + 0.10 * math.sin(t), 0.435), (sx + 0.17 * math.cos(t), sy + 0.17 * math.sin(t), 0.002)], 0.0095, chrome, False)
    disc("alarm base", 0.05, 0.03, (0.45, 0.7, TOP), white, "-z", 0.01)
    return {"camera": dict(at=(0, -0.8, EYE))}
