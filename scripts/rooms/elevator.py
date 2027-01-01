"""The elevator booth: a small stainless lift car with a camera where the mirror would be."""
import math
import random

from kit import *

L, R = -0.88, 0.96  # side walls
BACK, FRONT = 1.12, -1.0
TOP = 2.36


def build(station=None):
    """`station(skin)` builds another camera station in place of the plain one."""
    wall_b = steel("steel back", "y", 0.25, 0.60, wave=0.0005, seed=1.3)
    door_m = steel("steel door", "y", 0.23, 0.56, wave=0.0007, brush="v", seed=4.1, smudge=0.9)
    wall_s = steel("steel side", "x", 0.24, 0.58, wave=0.0006, seed=7.7)
    band_s = steel("steel band", "x", 0.13, 0.62, wave=0.0007, seed=2.9, smudge=0.5, aniso=0.7)
    band_y = steel("steel band y", "y", 0.14, 0.62, wave=0.0006, seed=5.2, smudge=0.5, aniso=0.7)
    trim = steel("steel trim", "y", 0.16, 0.66, wave=0.0001, seed=9.0, smudge=0.4)
    panel_m = steel("steel panel", "y", 0.2, 0.64, wave=0.00015, seed=3.3, smudge=1.4, brush="v")
    dark = plain("gap", (0.012, 0.012, 0.013), 0.6)
    rubber = plain("rubber", (0.02, 0.02, 0.021), 0.62)
    black = plain("black plastic", (0.014, 0.014, 0.016), 0.34, bump=0.00002)
    glass = plain("black glass", (0.006, 0.006, 0.008), 0.05, coat=1.0, mottled=0)
    chrome = plain("polished", (0.75, 0.75, 0.74), 0.09, metal=1.0, mottled=0.01)
    white = plain("white plastic", (0.72, 0.72, 0.70), 0.4)

    # The shell behind the cladding: whatever shows in a gap is dark.
    box("shell back", (L - 0.1, BACK + 0.03, 0), (R + 0.1, BACK + 0.08, 2.6), dark, 0)
    box("shell left", (L - 0.08, FRONT - 0.1, 0), (L - 0.03, BACK + 0.1, 2.6), dark, 0)
    box("shell right", (R + 0.03, FRONT - 0.1, 0), (R + 0.08, BACK + 0.1, 2.6), dark, 0)
    box("shell front", (L - 0.1, FRONT - 0.08, 0), (R + 0.1, FRONT - 0.03, 2.6), dark, 0)

    # ---- behind the visitor: return panel with the buttons, frame, two door leaves, header
    gap = 0.0015
    head = 2.12
    box("return", (L, BACK - 0.02, 0.10), (-0.205, BACK + 0.03, head), wall_b)
    box("header", (L, BACK - 0.02, head + 2 * gap), (R, BACK + 0.03, TOP), band_y)
    box("jamb left", (-0.202, BACK - 0.045, 0.0), (-0.160, BACK + 0.03, head), trim, 0.003)
    box("jamb top", (-0.158, BACK - 0.045, head - 0.045), (R, BACK + 0.03, head), trim, 0.003)
    mid = 0.40
    box("leaf left", (-0.157, BACK + 0.012, 0.012), (mid - 0.0025, BACK + 0.04, head - 0.047), door_m, 0.004)
    box("leaf right", (mid + 0.0025, BACK + 0.012, 0.012), (R, BACK + 0.04, head - 0.047), door_m, 0.004)
    box("door rubber", (mid - 0.004, BACK + 0.02, 0.012), (mid + 0.004, BACK + 0.042, head - 0.05), rubber, 0)
    box("sill", (-0.16, BACK - 0.05, -0.004), (R, BACK + 0.02, 0.004), chrome, 0.001)
    for i in range(4):
        box("sill groove", (-0.16, BACK - 0.042 + i * 0.016, 0.0035), (R, BACK - 0.036 + i * 0.016, 0.0046), dark, 0)

    # ---- operating panel
    cx = -0.475
    x0, x1, z0, z1 = cx - 0.125, cx + 0.125, 0.92, 1.985
    y = BACK - 0.02
    box("panel", (x0, y - 0.006, z0), (x1, y + 0.001, z1), panel_m, 0.0018)
    y -= 0.006
    for sx in (x0 + 0.012, x1 - 0.012):
        for sz in (z0 + 0.012, z1 - 0.012):
            disc("screw", 0.0038, 0.0012, (sx, y, sz), chrome, "-y")
            disc("screw hole", 0.0016, 0.00125, (sx, y, sz), dark, "-y", 0.0002)
    # The floor display: a bright blue screen, the one strong colour in the car.
    dz = 1.79
    box("screen bezel", (cx - 0.082, y - 0.004, dz - 0.135), (cx + 0.082, y + 0.001, dz + 0.135), glass, 0.0015)
    m = Mat("screen blue")
    zz = m.node("ShaderNodeSeparateXYZ", {0: m.where()}).outputs[2]
    blue = m.mix(m.span(zz, dz - 0.12, dz + 0.12, 0, 1), (0.004, 0.035, 0.42), (0.02, 0.16, 0.95))
    m.set(Base_Color=(0, 0, 0), Roughness=0.08, Emission_Color=blue, Emission_Strength=1.9)
    box("screen", (cx - 0.070, y - 0.0044, dz - 0.121), (cx + 0.070, y - 0.0035, dz + 0.121), m.mat, 0)
    lit = glow("screen white", (0.86, 0.94, 1), 3.2, base=0)
    ys = y - 0.0046
    words("4", 0.125, (cx + 0.018, ys, dz - 0.002), lit, weight=0.0012, depth=0)
    mesh("arrow", [(cx - 0.052, ys, dz - 0.012), (cx - 0.026, ys, dz - 0.012), (cx - 0.039, ys, dz + 0.02)], [(0, 1, 2)], lit)
    box("arrow stem", (cx - 0.0435, ys, dz - 0.03), (cx - 0.0345, ys + 0.0001, dz - 0.012), lit, 0)
    words("12.29  TUE", 0.013, (cx, ys, dz + 0.098), lit, depth=0)
    words("올라갑니다", 0.018, (cx, ys, dz - 0.088), lit, depth=0)
    # Buttons
    ink = plain("ink", (0.02, 0.02, 0.022), 0.5)
    cap = steel("button cap", "y", 0.17, 0.62, wave=0, seed=6, smudge=0.7)
    warm = glow("button lit", (1, 0.42, 0.10), 4.0)
    cold = glow("button idle", (0.75, 0.85, 1), 0.35)
    floors = ["7", "8", "5", "6", "3", "4", "1", "2", "B2", "B1"]
    for i, name in enumerate(floors):
        bx = cx + (-0.043 if i % 2 == 0 else 0.043)
        bz = 1.575 - (i // 2) * 0.062
        on = name == "7"
        disc("ring", 0.0235, 0.0024, (bx, y, bz), chrome, "-y")
        disc("ring glow", 0.0205, 0.0027, (bx, y, bz), warm if on else dark, "-y", 0.0004)
        disc("cap", 0.0188, 0.0045, (bx, y, bz), cap, "-y", 0.0012)
        words(name, 0.018, (bx, y - 0.0047, bz), warm if on else ink, weight=0.0002)
        for k in range(3):
            disc("braille", 0.0009, 0.0006, (bx - 0.034 + (k % 2) * 0.003, y, bz + 0.004 - (k // 2) * 0.003), chrome, "-y", 0.0003)
    for i, (sign, back) in enumerate((("◀▶", cold), ("▶◀", cold))):
        bx = cx + (-0.043 if i == 0 else 0.043)
        disc("ring", 0.0235, 0.0024, (bx, y, 1.245), chrome, "-y")
        disc("cap", 0.0195, 0.0045, (bx, y, 1.245), cap, "-y", 0.0012)
        words(sign, 0.013, (bx, y - 0.0047, 1.245), ink)
    amber = plain("alarm yellow", (0.75, 0.42, 0.02), 0.35, coat=0.4)
    disc("alarm ring", 0.0235, 0.0024, (cx - 0.043, y, 1.175), chrome, "-y")
    disc("alarm", 0.019, 0.005, (cx - 0.043, y, 1.175), amber, "-y")
    words("비상", 0.012, (cx - 0.043, y - 0.0052, 1.175), ink)
    # Intercom holes, key switches, plate
    for i in range(7):
        for k in range(7):
            if (i - 3) ** 2 + (k - 3) ** 2 < 11:
                disc("hole", 0.0016, 0.0002, (cx + 0.043 + (i - 3) * 0.0058, y, 1.175 + (k - 3) * 0.0058), dark, "-y", 0.0001)
    box("service door", (x0 + 0.018, y - 0.001, 0.945), (x1 - 0.018, y + 0.001, 1.095), panel_m, 0.001)
    box("service gap", (x0 + 0.0165, y - 0.0002, 0.9435), (x1 - 0.0165, y + 0.001, 1.0965), dark, 0)
    disc("lock", 0.0085, 0.003, (cx, y - 0.001, 1.075), chrome, "-y")
    box("lock slot", (cx - 0.0008, y - 0.0046, 1.0705), (cx + 0.0008, y - 0.003, 1.0795), dark, 0)
    words("정원 8명   600 kg", 0.0135, (cx, y - 0.0002, 1.632), ink)
    words("8 PERSONS", 0.008, (cx, y - 0.0002, 1.6135), ink)

    # ---- side walls: lower sheet, rail, upper sheet, polished band
    def side(x, face, y0, y1):
        a, b = (x - 0.03, x) if face > 0 else (x, x + 0.03)
        seam = 0.5 * (y0 + y1) if y1 - y0 > 1.4 else None
        cuts = [(y0, y1)] if seam is None else [(y0, seam - 0.001), (seam + 0.001, y1)]
        for u0, u1 in cuts:
            box("lower", (a, u0, 0.10), (b, u1, 0.985), wall_s)
            box("upper", (a, u0, 0.988), (b, u1, 1.93), wall_s)
        box("band", (a, y0, 1.933), (b, y1, TOP), band_s)
        box("kick", (x - 0.02 if face > 0 else x + 0.012, y0, 0), (x - 0.012 if face > 0 else x + 0.02, y1, 0.10), dark, 0)
        box("base strip", (min(x, x + face * 0.004), y0, 0.0), (max(x, x + face * 0.004), y1, 0.012), chrome, 0.001)

    def rail(x, face, y0, y1):
        z = 0.90
        r = x + face * 0.055
        tube("rail", [(r, y0, z), (r, y1, z)], 0.0165, trim, False)
        for u in (y0, y1):
            turned("rail end", [(0.00001, 0.008), (0.010, 0.0065), (0.0155, 0.002), (0.0168, 0)], (r, u, z), chrome, "y" if u == y1 else "-y")
        for u in (y0 + 0.12, (y0 + y1) / 2, y1 - 0.12):
            tube("bracket", [(x, u, z - 0.03), (x + face * 0.03, u, z - 0.03), (r, u, z - 0.03), (r, u, z - 0.012)], 0.006, chrome)
            disc("rose", 0.021, 0.005, (x, u, z - 0.03), chrome, "x" if face > 0 else "-x")

    side(L, 1, FRONT, BACK - 0.022)
    rail(L, 1, -0.80, 0.93)
    side(R, -1, -0.02, BACK - 0.0)
    rail(R, -1, 0.12, 0.98)
    # Way in on the right: a frame and a heavy curtain.
    box("door post", (R - 0.045, -0.06, 0), (R + 0.03, -0.02, TOP), trim, 0.003)
    box("header right", (R, FRONT, 2.12), (R + 0.03, -0.06, TOP), band_s)
    tube("curtain rail", [(R - 0.02, FRONT, 2.10), (R - 0.02, -0.06, 2.10)], 0.0105, chrome, False)
    curtain("curtain", (R - 0.022, FRONT + 0.03), (R - 0.022, -0.09), 2.075, 0.03, cloth("curtain cloth", (0.028, 0.030, 0.036)), 9, 0.036, 4)
    for i in range(10):
        ry = FRONT + 0.05 + i * 0.094
        bpy.ops.mesh.primitive_torus_add(major_radius=0.018, minor_radius=0.0018, location=(R - 0.02, ry, 2.093), rotation=(math.pi / 2, 0, 0.2 * math.sin(i * 7)))
        bpy.context.object.data.materials.append(chrome)

    # Notices in a clip frame: small print, a stamp, nothing that names anyone.
    paper = plain("notice paper", (0.74, 0.74, 0.70), 0.7, mottled=0.02)
    yy, zz = 0.56, 1.52
    box("notice frame", (R - 0.006, yy - 0.115, zz - 0.158), (R, yy + 0.115, zz + 0.158), chrome, 0.002)
    box("notice", (R - 0.0066, yy - 0.105, zz - 0.148), (R - 0.0058, yy + 0.105, zz + 0.148), paper, 0)
    words("승강기 이용 안내", 0.021, (R - 0.0068, yy, zz + 0.118), ink, "-x", weight=0.0003)
    red = plain("stamp", (0.55, 0.03, 0.03), 0.6)
    for i, line in enumerate(["문에 기대지 마세요", "뛰거나 구르지 마세요", "정원을 지켜 주세요", "비상시 호출 버튼을 누르세요", "촬영이 끝나면 소품을 제자리에"]):
        words(f"{i + 1}.  {line}", 0.0112, (R - 0.0068, yy + 0.09, zz + 0.072 - i * 0.026), ink, "-x", "LEFT")
    box("notice line", (R - 0.0068, yy - 0.092, zz + 0.094), (R - 0.0066, yy + 0.092, zz + 0.0952), red, 0)
    words("검사필", 0.017, (R - 0.0068, yy - 0.07, zz - 0.108), red, "-x", weight=0.0003)

    # ---- camera wall
    if station:
        # Seen from the front it only mirrors the dark side of the visitor, so it is a paler, duller sheet.
        wall_b = steel("steel front", "y", 0.42, 0.80, wave=0.0005, seed=1.3, aniso=0.5)
    box("front lower", (L, FRONT - 0.03, 0.10), (R, FRONT, 0.60), wall_b)
    for a, b in ((L, -0.60), (0.60, R)):
        box("front cheek", (a, FRONT - 0.03, 0.603), (b, FRONT, 2.12), wall_b)
    box("front top", (L, FRONT - 0.03, 2.123), (R, FRONT, TOP), band_y)
    box("front kick", (L, FRONT - 0.03, 0), (R, FRONT - 0.012, 0.10), dark, 0)
    if station:
        box("front middle", (-0.597, FRONT - 0.03, 0.603), (0.597, FRONT, 2.12), wall_b)
        station({"body": wall_b, "trim": trim, "panel": panel_m, "cap": cap})
    else:
        tower(black, glass, white, wall_b, chrome, rubber, red)

    # ---- floor: dark stone vinyl in big squares, worn where people stand
    m = Mat("floor")
    uv = m.flat("z", 1.7, 0.4, (0.13, 0.4, 0))
    c = m.image("Concrete036", "Color", uv, True)
    grey = m.node("ShaderNodeRGBToBW", {0: c}).outputs[0]
    tile = m.node("ShaderNodeVectorMath", {0: m.where(), 1: (1 / 0.45, 1 / 0.45, 0)}, operation="MULTIPLY").outputs[0]
    pick = m.node("ShaderNodeTexWhiteNoise", {0: m.node("ShaderNodeVectorMath", {0: tile}, operation="FLOOR").outputs[0]}, noise_dimensions="3D").outputs[0]
    v = m.math("MULTIPLY", m.span(grey, 0.05, 0.42, 0.055, 0.17), m.span(pick, 0, 1, 0.86, 1.14))
    worn = m.span(m.node("ShaderNodeVectorMath", {0: m.where(), 1: (0.05, 0.15, 0)}, operation="DISTANCE").outputs["Value"], 0.15, 0.75, 1, 0)
    v = m.math("MULTIPLY", v, m.math("MULTIPLY_ADD", worn, 0.16, 1.0))
    col = m.node("ShaderNodeCombineColor", {0: m.math("MULTIPLY", v, 0.96), 1: v, 2: m.math("MULTIPLY", v, 1.08)}).outputs[0]
    rough = m.math("ADD", m.span(grey, 0.05, 0.4, 0.40, 0.30), m.math("MULTIPLY", m.image("SurfaceImperfections003", "Opacity", m.flat("z", 1.3)), 0.35))
    m.set(Base_Color=col, Roughness=m.math("ADD", rough, m.math("MULTIPLY", worn, 0.08)), Normal=m.bump(grey, 0.0008))
    n = 0.45
    rnd = random.Random(3)
    box("grout", (L - 0.05, FRONT - 0.05, -0.02), (R + 0.05, BACK + 0.05, -0.0015), dark, 0)
    for i in range(-3, 4):
        for k in range(-4, 4):
            lift = rnd.uniform(-0.0003, 0.0003)
            a = (max(L - 0.01, i * n + 0.0012), max(FRONT - 0.02, k * n + 0.0012 + 0.1), -0.01)
            b = (min(R + 0.01, (i + 1) * n - 0.0012), min(BACK - 0.05, (k + 1) * n - 0.0012 + 0.1), lift)
            if b[0] - a[0] > 0.02 and b[1] - a[1] > 0.02:
                box("tile", a, b, m.mat, 0.0012)

    # ---- ceiling: white mineral tiles in a grid, two flat LED panels, a dome camera, a vent
    m = Mat("ceiling")
    pits = m.span(m.noise(m.where(), 190, 2, 0.6), 0.60, 0.70, 0, 1)
    m.set(Base_Color=m.mix(pits, (0.86, 0.865, 0.85), (0.5, 0.5, 0.49)), Roughness=0.9, Normal=m.bump(m.math("SUBTRACT", 1.0, pits), 0.0012))
    grid = plain("grid", (0.78, 0.78, 0.77), 0.4)
    xs = [L, -0.62, -0.02, 0.58, R]
    ysg = [FRONT, -0.62, -0.02, 0.58, BACK]
    for x in xs[1:-1]:
        box("tee", (x - 0.012, FRONT, TOP - 0.004), (x + 0.012, BACK, TOP + 0.02), grid, 0.0008)
    for yg in ysg[1:-1]:
        box("tee", (L, yg - 0.012, TOP - 0.0042), (R, yg + 0.012, TOP + 0.02), grid, 0.0008)
    for a in ((L, FRONT, L + 0.02, BACK), (R - 0.02, FRONT, R, BACK), (L, FRONT, R, FRONT + 0.02), (L, BACK - 0.02, R, BACK)):
        box("edge angle", (a[0], a[1], TOP - 0.003), (a[2], a[3], TOP), grid, 0.0008)
    for i in range(4):
        for k in range(4):
            a, b = (xs[i] + 0.006, ysg[k] + 0.006, TOP + 0.003), (xs[i + 1] - 0.006, ysg[k + 1] - 0.006, TOP + 0.018)
            if (i, k) in ((1, 1), (2, 2)):
                mid_p = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, TOP)
                box("led", a, b, glow("led %d" % i, (0.93, 0.97, 1.0), 10.0, mid_p, (0.3, 0.3, 0), 0.3, 0.02, 0.3), 0)
            else:
                box("ceiling tile", a, b, m.mat, 0.002)
    disc("dome base", 0.05, 0.022, (-0.42, 0.80, TOP - 0.004), white, "-z")
    turned("dome", [(0.034, 0.02), (0.033, 0.034), (0.026, 0.047), (0.014, 0.054), (0.00001, 0.056)], (-0.42, 0.80, TOP - 0.004), glass, "-z")
    for i in range(9):
        box("vent", (0.66, -0.52 + i * 0.045, TOP - 0.007), (0.90, -0.503 + i * 0.045, TOP + 0.003), grid, 0.001)
    return {"camera": dict(at=(0, -0.8, EYE))}


def tower(black, glass, white, wall_b, chrome, rubber, red):
    # Two tall soft lights set into the wall, one each side of the camera tower.
    for s in (-1, 1):
        cxl = s * 0.405
        w = 0.165
        box("light frame", (cxl - w - 0.018, FRONT - 0.03, 0.62), (cxl + w + 0.018, FRONT + 0.010, 2.10), black, 0.003)
        box("light", (cxl - w, FRONT + 0.004, 0.638), (cxl + w, FRONT + 0.013, 2.082), glow("soft light %d" % s, (1.0, 0.955, 0.90), 5.2 if s < 0 else 4.0, (cxl, FRONT, 1.36), (w, 0, 0.74), 0.6, 0.03, 0.28), 0.002)
    # The camera tower: black, with a lens behind glass, a live screen and a shelf.
    box("tower", (-0.205, FRONT - 0.03, 0.62), (0.205, -0.86, 2.10), black, 0.006)
    f = -0.86
    box("tower glass", (-0.195, f - 0.002, 0.95), (0.195, f + 0.004, 2.085), glass, 0.002)
    turned("lens barrel", [(0.030, 0), (0.044, 0), (0.044, 0.050), (0.041, 0.056), (0.036, 0.056), (0.033, 0.044), (0.027, 0.040), (0.027, 0.02)], (0, f + 0.002, EYE), black, "y")
    coat = plain("lens", (0.01, 0.006, 0.03), 0.02, coat=1, mottled=0, spec=1.0)
    turned("lens", [(0.00001, 0.036), (0.012, 0.0345), (0.021, 0.030), (0.028, 0.024)], (0, f + 0.002, EYE), coat, "y")
    turned("lens ring", [(0.0405, 0.0561), (0.0412, 0.0566), (0.0419, 0.0561)], (0, f + 0.002, EYE), white, "y")
    disc("tally", 0.0032, 0.001, (0.075, f + 0.004, EYE + 0.035), glow("tally light", (1, 0.03, 0.02), 9), "y", 0.0004)
    # Screen below the lens: what a guest sees while posing.
    screen(f + 0.0035, 1.05, 1.375, (0.20, 0.22, 0.25))
    words("여기를 보세요", 0.016, (0, f + 0.0042, EYE + 0.083), glow("etched", (0.8, 0.84, 0.9), 0.6, base=0), "y", depth=0)
    # Shelf, card reader, remote on its curly cable
    box("shelf", (-0.205, f, 0.905), (0.205, f + 0.13, 0.925), wall_b, 0.004)
    box("reader", (0.07, f + 0.012, 0.925), (0.155, f + 0.098, 0.968), black, 0.006)
    box("reader light", (0.092, f + 0.0985, 0.945), (0.133, f + 0.099, 0.948), glow("reader led", (0.1, 1, 0.35), 2.5), 0)
    disc("hook", 0.005, 0.03, (-0.17, f + 0.004, 1.02), chrome, "y")
    coil("cable", (-0.17, f + 0.03, 1.0), (-0.118, f + 0.05, 0.70), 0.10, 0.0085, 0.0019, 30, rubber)
    turned("remote", [(0.00001, 0.0), (0.012, 0.002), (0.0155, 0.01), (0.0145, 0.06), (0.0125, 0.088), (0.009, 0.094), (0.00001, 0.095)], (-0.095, f + 0.068, 0.9255), black, "z")
    disc("remote button", 0.0075, 0.005, (-0.095, f + 0.068, 1.0195), red, "z")
