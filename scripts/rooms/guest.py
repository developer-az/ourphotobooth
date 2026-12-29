"""A made-up visitor (Microsoft Rocketbox avatar, MIT licence), for shadow, reflection and mock-ups."""
import os

import bpy
from mathutils import Matrix, Quaternion

from kit import EYE, Mat, plain

PEOPLE = os.environ.get("ROOM_PEOPLE", "")


def load(which, eye=EYE, at=(0, 0.02), pose=None):
    before = set(bpy.data.objects)
    bpy.ops.wm.fbx_import(filepath=f"{PEOPLE}/Female_Adult_{which}.fbx")
    new = [o for o in bpy.data.objects if o not in before]
    rig = next(o for o in new if o.type == "ARMATURE")
    skins = [o for o in new if o.type == "MESH"]
    if pose:
        pose(rig)
    bpy.context.view_layer.update()

    def bounds():
        dg = bpy.context.evaluated_depsgraph_get()
        pts = []
        for o in skins:
            e = o.evaluated_get(dg)
            pts += [e.matrix_world @ v.co for v in e.to_mesh().vertices]
        return pts

    pts = bounds()
    low, top = min(p.z for p in pts), max(p.z for p in pts)
    tops = [p for p in pts if p.z > top - 0.13 * (top - low)]
    cx = sum(p.x for p in tops) / len(tops)
    cy = sum(p.y for p in tops) / len(tops)
    # Eyes sit at about 93.5 percent of a person's height.
    s = eye / (0.935 * (top - low))
    root = [o for o in new if o.parent is None]
    m = Matrix.Translation((at[0], at[1], 0)) @ Matrix.Scale(s, 4) @ Matrix.Translation((-cx, -cy, -low))
    for o in root:
        o.matrix_world = m @ o.matrix_world
    bpy.context.view_layer.update()
    return rig, skins


def stand_in(pose=None):
    """Unseen by the camera, but the walls see it: a soft shadow and a dim reflection of nobody in particular."""
    _, skins = load("01", pose=pose)
    looks = {"head": plain("guest skin", (0.10, 0.075, 0.06), 0.6), "body": plain("guest cloth", (0.045, 0.045, 0.05), 0.85), "opacity": plain("guest hair", (0.02, 0.017, 0.015), 0.6)}
    for o in skins:
        o.visible_camera = False
        # Mirrored in the monitor it would stand beside the real visitor.
        o.visible_glossy = pose is None
        for i, slot in enumerate(o.material_slots):
            key = next((k for k in looks if k in slot.material.name.lower()), "body")
            slot.material = looks[key]


def dressed(which, turn=0.0):
    rig, skins = load(which, pose=lambda r: relax(r, turn))
    tag = f"f0{which}"
    for o in skins:
        for slot in o.material_slots:
            key = next((k for k in ("head", "opacity", "body") if k in slot.material.name.lower()), "body")
            m = Mat(f"{tag} {key}")
            tex = m.node("ShaderNodeTexImage", image=bpy.data.images.load(f"{PEOPLE}/{tag}_{key}_color.png"))
            m.set(Base_Color=tex.outputs[0], Roughness=0.5 if key == "head" else 0.8, Specular_IOR_Level=0.35)
            if key == "head":
                m.set(Subsurface_Weight=0.12, Subsurface_Scale=0.006, Subsurface_Radius=(1, 0.35, 0.2))
            if key == "opacity":
                m.set(Alpha=m.span(tex.outputs[1], 0.15, 0.5, 0, 1))
            slot.material = m.mat


def alone(which, turn=0.0):
    """Only the visitor, as an ordinary webcam in an ordinary room would show them. For mock-ups."""
    from kit import lamp
    dressed(which, turn)
    world = bpy.context.scene.world.node_tree.nodes["Background"]
    world.inputs[0].default_value, world.inputs[1].default_value = (0.86, 0.95, 1, 1), 0.42
    lamp("window", (-1.1, -1.3, 2.0), (0, 0, EYE), (1.4, 1.4), 26, (1, 0.98, 0.95))
    lamp("screen", (0, -0.85, 1.35), (0, 0, EYE), (0.35, 0.25), 1.6, (0.9, 0.95, 1))
    bpy.context.scene.render.film_transparent = True


def at_ease(rig):
    relax(rig, 0.0, 1.15)


def relax(rig, turn, drop=0.52):
    for b in rig.pose.bones:
        n = b.name.replace(" ", "").lower()
        # World axes: tip the head and lower the arms a little.
        spin = None
        if n.endswith("head"):
            spin = Quaternion((0, 0, 1), turn) @ Quaternion((0, 1, 0), 0.07)
        elif n.endswith("lupperarm"):
            spin = Quaternion((0, 1, 0), drop)
        elif n.endswith("rupperarm"):
            spin = Quaternion((0, 1, 0), -drop)
        if spin:
            rest = (rig.matrix_world @ b.matrix).to_quaternion()
            b.rotation_mode = "QUATERNION"
            b.rotation_quaternion = b.rotation_quaternion @ (rest.inverted() @ spin @ rest)
