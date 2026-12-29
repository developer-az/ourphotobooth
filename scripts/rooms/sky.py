"""The sky blue booth: a roll of seamless paper, two soft boxes and a white camera cabinet in a very small room."""
import math
import random

from kit import *

L, R = -1.08, 1.12
BACK, FRONT = 1.36, -1.08
TOP = 2.60
SKY = (0.365, 0.545, 0.81)


def seamless(mat):
    """Paper hanging off its roll, bending forward over the floor. It buckles a little, as paper does."""
    x0, x1 = -0.93, 0.97
    wall, drop, bend, front = BACK - 0.13, 2.43, 0.36, -0.36
    path = [(wall + 0.035 * math.exp(-(drop - z) * 14), z) for z in [drop - i * 0.02 for i in range(int((drop - bend) / 0.02) + 1)]]
    path += [(wall - bend + bend * math.cos(a), bend - bend * math.sin(a)) for a in [i / 30 * math.pi / 2 for i in range(1, 31)]]
    path += [(y, 0.0) for y in [wall - bend - i * 0.02 for i in range(1, int((wall - bend - front) / 0.02) + 1)]]
    n = 130
    v, f, uv = [], [], []
    run = 0
    for j, (y, z) in enumerate(path):
        if j:
            run += math.dist(path[j - 1], path[j])
        for i in range(n + 1):
            u = i / n
            x = x0 + (x1 - x0) * u
            edge = math.exp(-min(u, 1 - u) * 9)
            hang = min(1, run * 1.6)
            # Long soft buckles from the roll down, a little stronger at the loose edges.
            w = 0.0085 * math.sin(x * 7.1 + 0.5 * math.sin(run * 1.4) + 0.8) + 0.0045 * math.sin(x * 13.7 + run * 0.7 + 2)
            w += 0.0022 * math.sin(x * 31 + run * 1.9) * math.sin(run * 2.3 + 1)
            w += edge * (0.010 + 0.008 * math.sin(run * 3.1 + (4 if u > 0.5 else 0)))
            w *= hang
            on_floor = max(0.0, min(1.0, (run - 1.95) / 0.5))
            ny, nz = -1 + on_floor, on_floor
            v.append((x, y + ny * w * (1 - on_floor), z + nz * (abs(w) * 0.45 + 0.0008)))
            uv.append((x, run))
    k = n + 1
    for j in range(len(path) - 1):
        for i in range(n):
            f.append((j * k + i, (j + 1) * k + i, (j + 1) * k + i + 1, j * k + i + 1))
    o = mesh("seamless paper", v, f, mat, True, uv)
    o.modifiers.new("thick", "SOLIDIFY").thickness = 0.0003
    return x0, x1, wall, drop, front


def softbox(at, to, w, h, power, black, metal, tint=(1, 0.975, 0.94)):
    """A real one: cloth pyramid on a flash head, white front sunk behind a lip, on a stand."""
    at, to = Vector(at), Vector(to)
    q = (to - at).to_track_quat("-Z", "Y").to_matrix().to_4x4()
    place = Matrix.Translation(at) @ q

    def put(o):
        o.matrix_world = place @ o.matrix_world
        return o

    a, b, d = w / 2, h / 2, 0.30
    lip = 0.035
    v = [(-a, -b, -lip), (a, -b, -lip), (a, b, -lip), (-a, b, -lip), (-a, -b, 0.02), (a, -b, 0.02), (a, b, 0.02), (-a, b, 0.02), (-0.075, -0.075, d), (0.075, -0.075, d), (0.075, 0.075, d), (-0.075, 0.075, d)]
    f = []
    for r in (0, 4):
        f += [(r + i, r + (i + 1) % 4, r + 4 + (i + 1) % 4, r + 4 + i) for i in range(4)]
    s = put(mesh("softbox cloth", v, f, black))
    s.modifiers.new("thick", "SOLIDIFY").thickness = 0.003
    # The front cloth is pulled tight at the corners and bellies a little.
    n = 24
    v, f = [], []
    for j in range(n + 1):
        for i in range(n + 1):
            x, y = 2 * i / n - 1, 2 * j / n - 1
            v.append((x * a * 0.992, y * b * 0.992, -0.004 - 0.010 * (1 - x * x) * (1 - y * y)))
    for j in range(n):
        for i in range(n):
            f.append((j * (n + 1) + i, (j + 1) * (n + 1) + i, (j + 1) * (n + 1) + i + 1, j * (n + 1) + i + 1))
    m = glow("softbox front %.2f" % at.x, tint, power, tuple(at), (max(w, h) * 0.62,) * 3, 0.6, 0.02, 0.11)
    put(mesh("softbox front", v, f, m, True))
    put(turned("head", [(0.062, 0), (0.068, 0.01), (0.068, 0.2), (0.060, 0.215), (0.00001, 0.215)], (0, 0, d - 0.01), black, "z"))
    neck = place @ Vector((0, 0, d + 0.06))
    foot = Vector((neck.x, neck.y, 0))
    tube("stand", [tuple(foot + Vector((0, 0, 0.12))), (foot.x, foot.y, 1.15)], 0.0135, metal, False)
    tube("stand upper", [(foot.x, foot.y, 1.1), tuple(neck - Vector((0, 0, 0.03)))], 0.010, metal, False)
    disc("collar", 0.021, 0.05, (foot.x, foot.y, 1.12), black, "z", 0.004)
    disc("knob", 0.014, 0.03, (foot.x + 0.02, foot.y, 1.145), black, "x", 0.003)
    disc("joint", 0.026, 0.07, (neck.x, neck.y, neck.z - 0.085), black, "z", 0.004)
    for i in range(3):
        t = 2 * math.pi * i / 3 + 0.5
        end = (foot.x + 0.24 * math.cos(t), foot.y + 0.24 * math.sin(t), 0.012)
        tube("leg", [(foot.x, foot.y, 0.42), end], 0.0085, metal, False)
        tube("brace", [(foot.x, foot.y, 0.14), (foot.x + 0.15 * math.cos(t), foot.y + 0.15 * math.sin(t), 0.168)], 0.005, metal, False)
    disc("leg collar", 0.022, 0.04, (foot.x, foot.y, 0.405), black, "z", 0.004)
    return neck


def paint(name, colour, axis, rough=0.62):
    """Roller-painted plasterboard."""
    m = Mat(name)
    uv = m.flat(axis, 1.6)
    grey = m.node("ShaderNodeRGBToBW", {0: m.image("PaintedPlaster017", "Color", uv, True)}).outputs[0]
    p = m.where()
    f = m.math("MULTIPLY", m.span(grey, 0.35, 0.65, 0.95, 1.05), m.span(m.noise(p, 1.3, 3), 0.3, 0.7, 0.975, 1.02))
    c = m.node("ShaderNodeCombineColor", {i: m.math("MULTIPLY", f, colour[i]) for i in range(3)}).outputs[0]
    stipple = m.bump(m.noise(p, 260, 3, 0.6), 0.00035)
    stipple = m.bump(m.image("PaintedPlaster017", "Displacement", uv), 0.0012, under=stipple)
    m.set(Base_Color=c, Roughness=m.span(m.noise(p, 5, 3), 0.3, 0.7, rough - 0.05, rough + 0.06), Normal=stipple, Specular_IOR_Level=0.35)
    return m.mat


def build():
    white_x = paint("white wall x", (0.78, 0.775, 0.755), "x")
    white_y = paint("white wall y", (0.78, 0.775, 0.755), "y")
    blue_x = paint("blue wall x", tuple(c * 0.98 for c in SKY), "x")
    blue_y = paint("blue wall y", tuple(c * 0.98 for c in SKY), "y")
    black = plain("black plastic", (0.014, 0.014, 0.016), 0.36, bump=0.00002)
    cloth_b = plain("black nylon", (0.012, 0.012, 0.014), 0.7, bump=0.0001)
    metal = plain("stand metal", (0.03, 0.03, 0.032), 0.3, metal=0.4)
    chrome = plain("polished", (0.75, 0.75, 0.74), 0.12, metal=1.0, mottled=0.01)
    glass = plain("black glass", (0.006, 0.006, 0.008), 0.05, coat=1.0, mottled=0)
    lacquer = plain("cabinet", (0.80, 0.795, 0.775), 0.32, mottled=0.012, coat=0.15)
    plastic = plain("white plastic", (0.74, 0.74, 0.72), 0.38)
    dark = plain("gap", (0.015, 0.015, 0.016), 0.7)
    ink = plain("ink", (0.03, 0.045, 0.09), 0.5)

    # ---- shell
    box("wall back", (L - 0.1, BACK, 0), (R + 0.1, BACK + 0.1, TOP + 0.1), blue_y, 0)
    split = 0.12
    for x0, x1 in ((L - 0.1, L), (R, R + 0.1)):
        box("wall blue", (x0, split, 0), (x1, BACK, TOP + 0.1), blue_x, 0)
    box("wall left", (L - 0.1, FRONT - 0.1, 0), (L, split, TOP + 0.1), white_x, 0)
    box("wall front", (L - 0.1, FRONT - 0.1, 0), (R + 0.1, FRONT, TOP + 0.1), white_y, 0)
    m = Mat("ceiling")
    m.set(Base_Color=(0.80, 0.80, 0.785), Roughness=0.85, Normal=m.bump(m.noise(m.where(), 150, 3, 0.65), 0.0005))
    box("ceiling", (L - 0.1, FRONT - 0.1, TOP), (R + 0.6, BACK + 0.1, TOP + 0.1), m.mat, 0)
    for x, f in ((L, 1), (R, -1)):
        y0 = FRONT if f > 0 else split
        a, b = sorted((x, x + f * 0.012))
        box("skirting", (a, y0, 0), (b, BACK, 0.07), lacquer, 0.003)
    box("skirting", (L, FRONT, 0), (R, FRONT + 0.012, 0.07), lacquer, 0.003)
    box("skirting", (L, BACK - 0.012, 0), (R, BACK, 0.07), lacquer, 0.003)

    m = Mat("floor")
    uv = m.flat("z", 1.9, math.pi / 2)
    c = m.image("WoodFloor051", "Color", uv, True)
    c = m.mix(0.42, c, (0.62, 0.56, 0.48))
    dust = m.image("SurfaceImperfections003", "Opacity", m.flat("z", 1.4, 0.7))
    m.set(Base_Color=c, Roughness=m.math("ADD", m.math("MULTIPLY_ADD", m.image("WoodFloor051", "Roughness", uv), 0.5, 0.18), m.math("MULTIPLY", dust, 0.25)), Normal=m.bump(m.image("WoodFloor051", "Displacement", uv), 0.0008))
    box("floor", (L - 0.1, FRONT - 0.1, -0.05), (R + 0.6, BACK + 0.1, 0), m.mat, 0)

    # ---- the paper
    m = Mat("paper")
    uv = m.node("ShaderNodeTexCoord").outputs["UV"]
    sep = m.node("ShaderNodeSeparateXYZ", {0: uv})
    p = m.where()
    fibre = m.noise(p, 420, 3, 0.7)
    cloud = m.noise(p, 1.6, 3, 0.55)
    # Shoes leave faint grey marks where the paper lies on the floor.
    walked = m.span(sep.outputs[1], 2.15, 2.6, 0, 1)
    marks = m.math("MULTIPLY", m.math("MULTIPLY", m.image("Smear002", "Roughness", m.node("ShaderNodeMapping", {"Vector": uv, "Scale": (1.1, 1.1, 1.1)}).outputs[0]), walked), 0.16)
    f = m.math("SUBTRACT", m.math("MULTIPLY", m.span(fibre, 0.3, 0.7, 0.985, 1.015), m.span(cloud, 0.3, 0.7, 0.98, 1.02)), marks)
    c = m.node("ShaderNodeCombineColor", {i: m.math("MULTIPLY", f, SKY[i]) for i in range(3)}).outputs[0]
    grain = m.bump(m.image("Paper001", "Displacement", m.node("ShaderNodeMapping", {"Vector": uv, "Scale": (2.2, 2.2, 2.2)}).outputs[0]), 0.0004, under=m.bump(fibre, 0.00006))
    m.set(Base_Color=c, Roughness=0.78, Specular_IOR_Level=0.28, Normal=grain, Sheen_Weight=0.05)
    x0, x1, wall, drop, front = seamless(m.mat)
    # Roll, core, bar, wall hooks and the chain that turns it
    ry = wall + 0.045
    turned("roll", [(0.030, 0), (0.046, 0), (0.046, x1 - x0), (0.030, x1 - x0)], (x0, ry, drop + 0.028), m.mat, "x", 96)
    tube("bar", [(L + 0.03, ry, drop + 0.028), (R - 0.03, ry, drop + 0.028)], 0.0145, chrome, False)
    for x in (L + 0.05, R - 0.05):
        box("hook", (x - 0.012, ry - 0.03, drop - 0.03), (x + 0.012, BACK, drop + 0.0), black, 0.003)
        box("hook lip", (x - 0.012, ry - 0.034, drop - 0.03), (x + 0.012, ry - 0.024, drop + 0.03), black, 0.003)
    tube("chain", [(R - 0.085, ry - 0.03, drop + 0.03), (R - 0.083, ry - 0.035, 1.6), (R - 0.086, ry - 0.035, 1.02), (R - 0.080, ry - 0.02, 1.0), (R - 0.076, ry + 0.0, 1.03), (R - 0.078, ry + 0.02, 1.6), (R - 0.08, ry + 0.02, drop + 0.03)], 0.0022, plastic)
    tape = plain("tape", (0.72, 0.72, 0.69), 0.55, bump=0.0002, bump_scale=400)
    for i, (tx, turn) in enumerate(((x0 + 0.06, 0.05), (0.02, -0.04), (x1 - 0.07, 0.03))):
        o = box("tape", (-0.085, -0.024, 0), (0.085, 0.024, 0.0009), tape, 0.0002)
        o.matrix_world = Matrix.Translation((tx, front, 0.0012)) @ Matrix.Rotation(turn, 4, "Z")

    # ---- light
    softbox((-0.70, -0.70, 1.86), (0.05, 0.25, 1.42), 0.50, 0.70, 20.0, cloth_b, metal)
    softbox((0.70, -0.70, 1.92), (-0.05, 0.3, 1.40), 0.50, 0.70, 7.0, cloth_b, metal, (1, 0.98, 0.955))
    for (dx, dy, on) in ((-0.55, 0.30, 2.6), (0.55, 0.30, 2.2), (0.0, -0.42, 3.6)):
        turned("spot rim", [(0.040, 0), (0.052, 0), (0.054, 0.003), (0.044, 0.006), (0.040, 0.0)], (dx, dy, TOP), plastic, "-z")
        disc("spot", 0.0405, 0.0015, (dx, dy, TOP), glow("spot %.1f" % dx, (1, 0.93, 0.84), on * 7, seen=0.25), "-z")
    # Flat slot vent
    for i in range(6):
        box("vent", (0.62 + i * 0.03, -0.55, TOP - 0.006), (0.638 + i * 0.03, -0.15, TOP + 0.002), plastic, 0.001)

    # ---- camera cabinet
    f = -0.86
    box("cabinet", (-0.27, FRONT, 0.0), (0.27, f, 2.02), lacquer, 0.010)
    box("cabinet seam", (-0.271, FRONT, 0.918), (0.271, f + 0.0006, 0.9205), dark, 0)
    box("face", (-0.215, f - 0.004, 0.99), (0.215, f + 0.004, 1.70), glass, 0.006)
    turned("lens barrel", [(0.030, 0), (0.044, 0), (0.044, 0.044), (0.041, 0.050), (0.036, 0.050), (0.033, 0.040), (0.027, 0.036), (0.027, 0.01)], (0, f + 0.003, EYE), black, "y")
    turned("lens", [(0.00001, 0.033), (0.012, 0.0315), (0.021, 0.027), (0.028, 0.020)], (0, f + 0.003, EYE), plain("lens", (0.01, 0.006, 0.03), 0.02, coat=1, mottled=0, spec=1.0), "y")
    turned("lens ring", [(0.0405, 0.0501), (0.0412, 0.0506), (0.0419, 0.0501)], (0, f + 0.003, EYE), plastic, "y")
    disc("tally", 0.0032, 0.001, (0.075, f + 0.004, EYE + 0.035), glow("tally light", (1, 0.03, 0.02), 9), "y", 0.0004)
    words("여기를 보세요", 0.018, (0, f + 0.0043, EYE + 0.088), glow("etched", (0.8, 0.86, 0.95), 0.6, base=0), "y", depth=0)
    screen(f + 0.0035, 1.02, 1.375, (0.40, 0.60, 0.90))
    box("shelf", (-0.27, f, 0.895), (0.27, f + 0.13, 0.917), lacquer, 0.004)
    box("reader", (0.09, f + 0.012, 0.917), (0.175, f + 0.098, 0.960), black, 0.006)
    box("reader light", (0.112, f + 0.0985, 0.937), (0.153, f + 0.099, 0.940), glow("reader led", (0.1, 1, 0.35), 2.5), 0)
    red = plain("red button", (0.55, 0.03, 0.03), 0.35)
    white_c = plain("white cable", (0.70, 0.70, 0.68), 0.45)
    turned("remote", [(0.00001, 0.0), (0.012, 0.002), (0.0155, 0.01), (0.0145, 0.06), (0.0125, 0.088), (0.009, 0.094), (0.00001, 0.095)], (-0.12, f + 0.068, 0.9175), plastic, "z")
    disc("remote button", 0.0075, 0.005, (-0.12, f + 0.068, 1.0115), red, "z")
    coil("cable", (-0.268, f + 0.012, 0.80), (-0.135, f + 0.066, 0.922), 0.16, 0.0085, 0.0019, 34, white_c)
    # Print slot at hip height
    box("slot rim", (-0.10, f - 0.002, 0.655), (0.10, f + 0.006, 0.765), black, 0.004)
    box("slot", (-0.085, f + 0.0055, 0.675), (0.085, f + 0.0066, 0.745), dark, 0)
    words("사진 나오는 곳", 0.017, (0, f + 0.0008, 0.79), ink, "y", depth=0.0002)

    # ---- left wall: round mirror, peg rail with things to wear, a shelf
    turned("mirror rim", [(0.205, 0), (0.222, 0), (0.224, 0.012), (0.219, 0.018), (0.207, 0.016)], (L, -0.32, 1.52), plain("oak", (0.48, 0.32, 0.18), 0.45, mottled=0.12), "x", 128)
    disc("mirror", 0.21, 0.010, (L, -0.32, 1.52), plain("silver", (0.93, 0.94, 0.94), 0.015, metal=1.0, mottled=0), "x", 0.003)
    oak = Mat("oak board")
    grain_c = oak.image("WoodFloor051", "Color", oak.flat("x", 1.2, math.pi / 2), True)
    oak.set(Base_Color=oak.mix(0.3, grain_c, (0.6, 0.45, 0.3)), Roughness=0.5)
    box("peg rail", (L, -0.06, 1.60), (L + 0.018, 0.56, 1.67), oak.mat, 0.003)
    for i in range(4):
        turned("peg", [(0.007, 0), (0.007, 0.05), (0.0125, 0.055), (0.0125, 0.066), (0.010, 0.070), (0.00001, 0.071)], (L + 0.018, 0.02 + i * 0.155, 1.635), oak.mat, "x")
    band(L + 0.055, 0.02, 1.635, plain("ribbon pink", (0.75, 0.32, 0.40), 0.8, bump=0.0002), bow=True)
    band(L + 0.055, 0.175, 1.635, plain("ribbon cream", (0.78, 0.72, 0.60), 0.85, bump=0.0002), ears=True)
    prop("fishermans_hat", (L + 0.06, 0.40, 1.47), 0.4, 1.0, (0, math.radians(72)))
    box("shelf left", (L, -0.04, 1.02), (L + 0.16, 0.54, 1.042), oak.mat, 0.003)
    prop("potted_plant_04", (L + 0.085, 0.42, 1.042), 1.0, 0.75)
    prop("round_spectacles", (L + 0.085, 0.16, 1.042), 1.9, 1.0)
    # How it works, framed, between the mirror and the socket
    gy, gz = -0.72, 1.50
    box("guide frame", (L, gy - 0.115, gz - 0.16), (L + 0.014, gy + 0.115, gz + 0.16), black, 0.003)
    box("guide", (L + 0.012, gy - 0.105, gz - 0.15), (L + 0.0145, gy + 0.105, gz + 0.15), lacquer, 0)
    gx = L + 0.0148
    words("촬영 순서", 0.024, (gx, gy, gz + 0.112), ink, "x", weight=0.0004)
    for i, line in enumerate(("소품을 고르세요", "카메라를 보세요", "버튼을 누르세요", "네 컷을 고르세요")):
        z = gz + 0.052 - i * 0.05
        turned("step", [(0.00001, 0.0002), (0.0115, 0.0002), (0.0115, 0)], (gx - 0.0002, gy - 0.082, z), plain("step blue", (0.16, 0.34, 0.68), 0.6), "x")
        words(str(i + 1), 0.014, (gx + 0.0001, gy - 0.082, z), lacquer, "x", weight=0.0003)
        words(line, 0.0145, (gx, gy - 0.062, z), ink, "x", "LEFT")

    # ---- right wall: the way in, with a linen curtain
    box("wall right front", (R, FRONT - 0.1, 0), (R + 0.1, FRONT + 0.06, TOP + 0.1), white_x, 0)
    box("wall right top", (R, FRONT, 2.12), (R + 0.1, split, TOP + 0.1), white_x, 0)
    box("beyond", (R + 0.55, FRONT - 0.1, 0), (R + 0.6, split + 0.4, TOP), white_x, 0)
    tube("curtain rail", [(R - 0.035, FRONT + 0.0, 2.155), (R - 0.035, split + 0.06, 2.155)], 0.010, chrome, False)
    disc("rail end", 0.017, 0.02, (R - 0.035, split + 0.06, 2.155), chrome, "y")
    curtain("curtain", (R - 0.037, FRONT + 0.04), (R - 0.037, split + 0.035), 2.13, 0.035, cloth("linen", (0.66, 0.62, 0.54), "Fabric066", 0.30, 0.1), 10, 0.036, 6)
    for i in range(12):
        bpy.ops.mesh.primitive_torus_add(major_radius=0.018, minor_radius=0.0017, location=(R - 0.035, FRONT + 0.07 + i * 0.103, 2.147), rotation=(math.pi / 2, 0, 0.2 * math.sin(i * 7)))
        bpy.context.object.data.materials.append(chrome)

    # ---- small things on the floor and by the socket
    prop("korean_fire_extinguisher_01", (R - 0.13, 0.27, 0.0), 2.4)
    sx, sy = L + 0.27, -0.16
    turned("seat", [(0.00001, 0.452), (0.10, 0.450), (0.150, 0.446), (0.160, 0.438), (0.162, 0.428), (0.156, 0.420), (0.00001, 0.418)], (sx, sy, 0), lacquer, "z", 96)
    for i in range(4):
        t = math.pi / 4 + i * math.pi / 2 + 0.2
        c0, s0 = math.cos(t), math.sin(t)
        tube("stool leg", [(sx + 0.105 * c0, sy + 0.105 * s0, 0.425), (sx + 0.155 * c0, sy + 0.155 * s0, 0.002)], 0.0125, oak.mat, False)
        u = t + math.pi / 2
        tube("stool bar", [(sx + 0.135 * c0, sy + 0.135 * s0, 0.17), (sx + 0.135 * math.cos(u), sy + 0.135 * math.sin(u), 0.17)], 0.0075, oak.mat, False)
    box("switch", (R - 0.009, split + 0.13, 1.18), (R, split + 0.20, 1.30), plastic, 0.003)
    box("switch key", (R - 0.013, split + 0.145, 1.20), (R - 0.009, split + 0.185, 1.28), plastic, 0.002)
    turned("smoke alarm", [(0.055, 0), (0.055, 0.012), (0.046, 0.026), (0.030, 0.034), (0.00001, 0.036)], (-0.35, 0.75, TOP), plastic, "-z")
    box("socket", (L, -0.86, 0.26), (L + 0.009, -0.78, 0.34), plastic, 0.003)
    for d in (-0.012, 0.012):
        disc("pin hole", 0.0028, 0.0005, (L + 0.009, -0.82 + d, 0.30), dark, "x", 0.0002)
    tube("lead", [(L + 0.02, -0.80, 0.29), (L + 0.05, -0.79, 0.2), (L + 0.04, -0.76, 0.03), (L + 0.10, -0.86, 0.006), (L + 0.2, -0.94, 0.006), (L + 0.33, -0.93, 0.006)], 0.0035, plain("lead", (0.02, 0.02, 0.022), 0.5))
    return {"camera": dict(at=(0, -0.8, EYE))}


def band(x, y, z, mat, bow=False, ears=False):
    """A headband hung on a peg."""
    pts = [(x, y + 0.066 * math.cos(a), z - 0.066 + 0.075 * math.sin(a)) for a in [math.radians(-55 + i * 29) for i in range(11)]]
    tube("headband", pts, 0.0065, mat)
    if bow:
        for s in (-1, 1):
            o = turned("bow", [(0.00001, 0.0), (0.012, 0.004), (0.027, 0.032), (0.026, 0.052), (0.012, 0.060), (0.00001, 0.058)], (x + 0.004, y, z + 0.012), mat, "y" if s > 0 else "-y")
            o.matrix_world = o.matrix_world @ Matrix.Diagonal((0.55, 1, 1, 1))
        disc("bow knot", 0.011, 0.018, (x - 0.002, y, z + 0.012), mat, "x", 0.004)
    if ears:
        for s in (-1, 1):
            o = turned("ear", [(0.00001, 0), (0.024, 0.004), (0.030, 0.012), (0.024, 0.02), (0.00001, 0.024)], (x - 0.012, y + s * 0.045, z + 0.018), mat, "x")
