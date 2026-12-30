"""blender -b --factory-startup --disable-autoexec -P render.py -- ROOM VIEW WIDTH SAMPLES OUT [guest] [meter] [depth] [with01]

VIEW is `sphere` (360 degrees from the visitor's eyes), `booth` (the booth
camera's own picture without the visitor), `person` (a made-up visitor alone), or `look:YAW:PITCH:FOV:X:Y:Z` to inspect.
`station:SHAPE PASS` is the shooting view, see station.py; `remote PASS` is what the
visitor holds, and `cloth` the entrance curtain, both with a see-through surround.
`meter` shows lamps at full strength, for light.py. `depth` writes distance instead of light. Writes OUT.exr in linear light; develop.py turns that into a picture.
"""
import importlib
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.dont_write_bytecode = True
import bpy
import kit

room, view, width, samples, out, *rest = sys.argv[sys.argv.index("--") + 1:]
width, samples = int(width), int(samples)
scene = kit.fresh()
kit.METER = "meter" in rest
if view == "person":
    # ROOM is then the avatar's number.
    import guest
    guest.alone(room, float(rest[0]) if rest else 0.0)
    info = {"camera": {}}
elif view.startswith("station:") or view in ("remote", "cloth"):
    import station
    kit.LEVEL = station.PASSES[rest[0]]
    shape = view.split(":")[-1] if ":" in view else "desktop"
    made = {}
    def fit(skin):
        made.update(station.fit(shape, skin, rest[0] == "press"), skin=skin)
    info = importlib.import_module(room).build(fit)
    if view != "station:" + shape:
        room_parts = list(bpy.data.objects)
        for o in room_parts:
            o.visible_camera = False
        scene.render.film_transparent = True
        if view == "remote":
            station.remote(made["skin"], rest[0] == "press")
        else:
            station.cloth()
    elif rest[0] == "dim":
        station.doorway()
elif (view == "sphere" and not kit.METER) or (view == "booth" and room == "elevator"):
    import station
    kit.LEVEL = station.PASSES["room"]
    info = importlib.import_module(room).build(station.parked)
else:
    info = importlib.import_module(room).build()
if "guest" in rest:
    guest = importlib.import_module("guest")
    guest.stand_in(guest.at_ease if view.startswith("station:") else None)

who = next((x[4:] for x in rest if x.startswith("with")), None)
if who:
    # The true answer to compare a mock-up with: the visitor rendered inside the room.
    importlib.import_module("guest").dressed(who, 0.25 if who == "01" else 0.0)

if view.startswith("station:"):
    cam, height = station.eye(made, width)
    if rest[0] == "room":
        station.measure(cam, made, width, height, out + ".json")
elif view == "remote":
    cam, height = station.remote_camera(), round(width * 1.3)
elif view == "cloth":
    cam, height = station.cloth_camera(), width * 2
elif view == "sphere":
    cam, height = kit.sphere_camera(), width // 2
elif view in ("booth", "person"):
    cam, height = kit.booth_camera(**info["camera"]), round(width / 1.6)
    if room == "elevator":
        # Clear the pod in primary rays only; the doors still see the station.
        cam.data.clip_start = 0.2
else:
    _, yaw, pitch, fov, *at = view.split(":")
    cam = kit.booth_camera(tuple(map(float, at)) if at else (0, 0, kit.EYE), float(yaw), float(pitch), float(fov))
    cam.data.dof.use_dof = False
    height = round(width / 1.4)
scene.camera = cam

prefs = bpy.context.preferences.addons["cycles"].preferences
prefs.compute_device_type = "METAL"
prefs.get_devices()
for d in prefs.devices:
    d.use = d.type == "METAL"
scene.render.engine = "CYCLES"
c = scene.cycles
c.device = "GPU"
c.samples = samples
c.use_adaptive_sampling = True
c.adaptive_threshold = 0.012
c.use_denoising = True
c.denoiser = "OPENIMAGEDENOISE"
c.denoising_input_passes = "RGB_ALBEDO_NORMAL"
c.denoising_prefilter = "ACCURATE"
c.max_bounces = 14
c.glossy_bounces = 10
c.diffuse_bounces = 6
c.sample_clamp_indirect = 12
c.caustics_reflective = True
c.blur_glossy = 0.3
c.filter_width = 1.4
r = scene.render
r.resolution_x, r.resolution_y, r.resolution_percentage = width, height, 100
r.use_persistent_data = False
if "depth" in rest:
    # Every surface shines with its own distance from the camera, in metres.
    m = kit.Mat("distance")
    out_node = next(n for n in m.t.nodes if n.type == "OUTPUT_MATERIAL")
    e = m.node("ShaderNodeEmission", {"Strength": m.node("ShaderNodeCameraData").outputs["View Z Depth"]})
    m.t.links.new(e.outputs[0], out_node.inputs[0])
    scene.view_layers[0].material_override = m.mat
    c.use_denoising = False
    if cam.data.type != "PANO":
        cam.data.dof.use_dof = False
os.makedirs(os.path.dirname(out) or ".", exist_ok=True)
s = r.image_settings
if hasattr(s, "media_type"):
    s.media_type = "MULTI_LAYER_IMAGE"
s.file_format = "OPEN_EXR_MULTILAYER"
s.color_depth = "16"
s.exr_codec = "ZIP"
r.filepath = out + ".exr"
bpy.ops.render.render(write_still=True)
print("DONE", out)
