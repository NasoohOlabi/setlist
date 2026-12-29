import json
import math
import os
import sys
import time
from math import cos, pi, sin
from pathlib import Path

import bpy
import numpy as np
from mathutils import Matrix, Vector

root = Path(__file__).resolve().parents[2]
model = sys.argv[1]
out = Path("roster") / model
start = time.time()
info = json.loads((out / "all.json").read_text())
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.render.engine = "CYCLES"
sc.render.resolution_percentage = 100
sc.render.image_settings.file_format = "PNG"
sc.render.image_settings.color_mode = "RGB"
sc.render.image_settings.compression = 15
sc.render.fps = 24
sc.cycles.use_denoising = True
sc.cycles.max_bounces = 4
sc.cycles.diffuse_bounces = 2
sc.cycles.glossy_bounces = 3
sc.cycles.sample_clamp_indirect = 3
sc.cycles.use_adaptive_sampling = False
sc.render.use_persistent_data = True
sc.view_settings.view_transform = "AgX"
sc.view_settings.look = "AgX - Medium High Contrast"
sc.view_settings.exposure = -0.52
a = bpy.context.preferences.addons["cycles"].preferences
for device in ["OPTIX", "CUDA", "NONE"]:
    try:
        a.compute_device_type = device
        a.refresh_devices()
        print([(d.type, d.name) for d in a.devices], flush=True)
        for dev in a.devices:
            dev.use = dev.type == device
        if any(dev.use for dev in a.devices):
            sc.cycles.device = "GPU"
            if device == "OPTIX":
                sc.cycles.denoiser = "OPENIMAGEDENOISE"
                sc.cycles.denoising_use_gpu = True
            break
    except Exception as e:
        print(e)
print("backend", device, flush=True)


def color(h):
    rgb = np.array([int(h[k : k + 2], 16) / 255 for k in [0, 2, 4]])
    return tuple(
        np.where(rgb < 0.04045, rgb / 12.92, ((rgb + 0.055) / 1.055) ** 2.4)
    ) + (1.0,)


def new(name, c="ffffff", rough=0.48, metal=0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    p = m.node_tree.nodes.get("Principled BSDF")
    p.inputs["Base Color"].default_value = color(c)
    p.inputs["Roughness"].default_value = rough
    p.inputs["Metallic"].default_value = metal
    return m, p, m.node_tree.nodes, m.node_tree.links.new


def bump(m, freq, amount, strength=0.25, uv=True):
    n = m.node_tree.nodes
    link = m.node_tree.links.new
    coord = n.new("ShaderNodeTexCoord")
    noise = n.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = freq
    noise.inputs["Detail"].default_value = 2.2
    link(coord.outputs["UV" if uv else "Object"], noise.inputs["Vector"])
    bn = n.new("ShaderNodeBump")
    bn.inputs["Strength"].default_value = strength
    bn.inputs["Distance"].default_value = amount
    link(noise.outputs["Fac"], bn.inputs["Height"])
    link(bn.outputs["Normal"], n["Principled BSDF"].inputs["Normal"])


def image(n, name):
    i = n.new("ShaderNodeTexImage")
    file = (
        Path(__file__).with_name("textures") / name if isinstance(name, str) else name
    )
    i.image = bpy.data.images.load(str(file.resolve()), check_existing=True)
    return i


def tint(n, link, p, src, shade):
    x = n.new("ShaderNodeMixRGB")
    x.blend_type = "MULTIPLY"
    x.inputs[0].default_value = 1
    link(src, x.inputs[1])
    x.inputs[2].default_value = (*shade, 1)
    link(x.outputs[0], p.inputs["Base Color"])


def garment(id):
    m, p, n, link = new(
        ["", "Performance knit", "Twill", "Trainers", "Hair", "Brows", "Skin"][id]
    )
    if id in (1, 2):
        tex = n.new("ShaderNodeAttribute")
        tex.attribute_name = "paint"
        tint(
            n,
            link,
            p,
            tex.outputs["Color"],
            (0.46, 0.61, 0.72) if id == 1 else (0.38, 0.43, 0.53),
        )
        p.inputs["Sheen Weight"].default_value = 0.083
        p.inputs["Roughness"].default_value = 0.78
        ao = image(n, "male_casualsuit06_ao.png")
        orig = p.inputs["Base Color"].links[0].from_socket
        fabric = n.new("ShaderNodeMixRGB")
        fabric.blend_type = "MULTIPLY"
        fabric.inputs[0].default_value = 0.78
        link(orig, fabric.inputs[1])
        link(ao.outputs[0], fabric.inputs[2])
        link(fabric.outputs[0], p.inputs["Base Color"])
        bump(m, 704, 0.00074, 0.45)
    elif id == 3:
        tex = image(n, "shoes05_diffuse.png")
        tint(n, link, p, tex.outputs[0], (0.76, 0.78, 0.85))
    elif id == 4:
        tex = image(n, "short01_diffuse.png")
        tint(n, link, p, tex.outputs[0], (0.165, 0.102, 0.069))
        p.inputs["Roughness"].default_value = 0.54
        # The underlying cap is opaque, with the ends of the locks cut out by their texture.
        link(tex.outputs["Alpha"], p.inputs["Alpha"])
        bump(m, 482, 0.00094, 0.44)
    elif id == 5:
        p.inputs["Base Color"].default_value = color("291910")
    else:
        tex = image(n, "young_lightskinned_male_diffuse2.png")
        mix = n.new("ShaderNodeMixRGB")
        mix.blend_type = "MULTIPLY"
        mix.inputs[0].default_value = 1
        tex2 = n.new("ShaderNodeAttribute")
        tex2.attribute_name = "paint"
        link(tex.outputs[0], mix.inputs[1])
        link(tex2.outputs["Color"], mix.inputs[2])
        link(mix.outputs[0], p.inputs["Base Color"])
        p.inputs["Roughness"].default_value = 0.5
        p.inputs["Subsurface Weight"].default_value = 0.085
        p.inputs["Subsurface Scale"].default_value = 0.002
        p.inputs["Specular IOR Level"].default_value = 0.29
        bump(m, 1860, 0.0004, 0.17)
    return m


materials = {}


def metal(item):
    c = item["color"]
    if c in materials:
        return materials[c]
    m, p, n, link = new(c, c, item["rough"], item["metal"])
    if c in ["67252d", "591e26"]:
        p.inputs["Roughness"].default_value = 0.48
        p.inputs["Coat Weight"].default_value = 0.11
        bump(m, 565, 0.00064, 0.25, False)
    if c == "969da4":
        p.inputs["Roughness"].default_value = 0.275
        p.inputs["Metallic"].default_value = 0.69
        p.inputs["Coat Weight"].default_value = 0.083
    if c == "dfebf5":
        p.inputs["Roughness"].default_value = 0.16
        p.inputs["Metallic"].default_value = 0.91
    if c == "ffb400":
        p.inputs["Base Color"].default_value = color("ffaa06")
        p.inputs["Emission Color"].default_value = color("ff7600")
        p.inputs["Emission Strength"].default_value = 0.22
        bump(m, 600, 0.00046, 0.3, False)
    if c in ["b9ac9c", "43554a", "100e0c"]:
        p.inputs["Coat Weight"].default_value = 0.48
        p.inputs["Roughness"].default_value = 0.28
    materials[c] = m
    return m


def obj(name, data):
    o = bpy.data.objects.new(name, data)
    sc.collection.objects.link(o)
    return o


basis = Matrix.Rotation(pi / 2, 4, "X")


def V(p):
    return Vector((p[0], -p[2], p[1]))


objects = []


def read(filename, w, kind=np.float32):
    return np.fromfile(out / filename, kind).reshape((-1, w))


for item in info["desc"]:
    i = str(item["id"])
    pos = read(i + ".v", 3)
    idx = (
        read(i + ".i", 3, np.uint32)
        if item["index"]
        else np.arange(len(pos)).reshape((-1, 3))
    )
    geo = bpy.data.meshes.new("Mesh " + i)
    geo.from_pydata(pos.tolist(), [], idx.tolist())
    geo.update()
    geo.polygons.foreach_set("use_smooth", np.ones(len(idx), np.bool_))
    o = obj("Athlete" if item["body"] else model + " " + i, geo)
    objects.append(o)
    if item["body"]:
        body = o
        f = read("finish", 2)
        rgb = read("rgb", 3)
        uv = read("uv", 2, np.uint16).astype(np.float32) / 65535
        uv_layer = geo.uv_layers.new()
        uv_layer.data.foreach_set("uv", uv[idx.ravel()].ravel())
        x, y, z = pos.T
        mark = x - 0.082 - (y - 0.958) * 0.34
        rgb[
            (f[:, 0] == 1)
            & (z > 0.065)
            & (abs(y - 0.958) < 0.009)
            & (abs(mark) < 0.023)
            & (((mark + 0.023) % 0.016) < 0.011)
        ] = [0.7, 0.79, 0.84]
        skin = f[:, 0] == 6

        # Sculpted beard and swept temples. All masks follow the original skin UVs.
        def ramp(a, b, t):
            w = np.clip((t - a) / (b - a), 0, 1)
            return w * w * (3 - 2 * w)

        u = abs(x)
        jaw = (
            ramp(0.015, 0.038, z)
            * (1 - ramp(0.069, 0.079, u))
            * ramp(1.141, 1.165, y)
            * (1 - ramp(1.197, 1.231, y - 10 * u * u))
        )
        lip = (
            (1 - ramp(0.023, 0.034, u))
            * (1 - ramp(0.004, 0.009, abs(y - 1.235 + 7 * u * u)))
            * ramp(0.102, 0.12, z)
        )
        connector = (
            ramp(0.015, 0.023, u)
            * (1 - ramp(0.025, 0.034, u))
            * ramp(0.108, 0.118, z)
            * (1 - ramp(1.225, 1.233, y))
        )
        jaw = np.maximum(np.maximum(jaw, lip), connector)
        rgb[skin] = [0.78, 0.57, 0.45]
        rgb[skin] *= 1 - jaw[skin, None] * np.array([0.83, 0.863, 0.887])
        rgba = np.column_stack([rgb, np.ones(len(pos), np.float32)])
        paint = geo.color_attributes.new(
            name="paint", type="FLOAT_COLOR", domain="POINT"
        )
        paint.data.foreach_set("color", rgba.ravel())
        for j in range(1, 7):
            geo.materials.append(garment(j))
        geo.polygons.foreach_set(
            "material_index", (f[idx[:, 0], 0] - 1).astype(np.int32)
        )
    else:
        geo.materials.append(metal(item))
        geo.normals_split_custom_set_from_vertices(read(i + ".n", 3).tolist())
print("geometry", len(objects), time.time() - start, flush=True)


def aim(o, target):
    o.rotation_euler = (V(target) - o.location).to_track_quat("-Z", "Y").to_euler()


sc.world = bpy.data.worlds.new("After hours")
sc.world.use_nodes = True
sky = sc.world.node_tree.nodes.get("Background")
sky.inputs["Color"].default_value = (0.092, 0.131, 0.185, 1)
sky.inputs["Strength"].default_value = 0.31


def panel(name, location, target, width, height, rgb, watts):
    lamp = bpy.data.lights.new(name, "AREA")
    lamp.energy = watts
    lamp.color = rgb
    lamp.shape = "RECTANGLE"
    lamp.size = width
    lamp.size_y = height
    o = obj(name, lamp)
    o.location = V(location)
    aim(o, target)
    return o


panel("Window", (-1.9, 2.54, 0.87), (0, 1.04, 0), 1.12, 1.95, (1, 0.84, 0.69), 161)
panel("Cold rim", (-1.43, 2.18, -1.7), (0, 1, 0.08), 0.53, 2.05, (0.26, 0.59, 1), 167)
panel("Amber practical", (1.2, 1.7, -1.5), (0, 1, 0), 0.24, 2.3, (1, 0.46, 0.21), 58)
panel("Softbox", (1.72, 1.94, 1.62), (0, 1, 0.25), 1.13, 1.57, (0.72, 0.84, 1), 29)
panel("Vault strip", (0, 3, -0.05), (0, 0, 0), 2.65, 0.27, (0.67, 0.8, 1), 38)
panel("Eye glint", (0.22, 1.93, 2.26), (0, 1, 0.05), 0.44, 0.14, (1, 0.87, 0.7), 18)
bpy.ops.mesh.primitive_plane_add(size=18, location=(0, 0, -0.003))
floor = bpy.context.object
floor.visible_camera = model != "M970"
m, p, n, link = new("Rubber tile", "22282f", 0.57)
bump(m, 203, 0.001, 0.27, False)
if model != "M970":
    # Feather the contact plane into the defocused rubber gym floor.
    coord = n.new("ShaderNodeTexCoord")
    distance = n.new("ShaderNodeVectorMath")
    distance.operation = "LENGTH"
    link(coord.outputs["Object"], distance.inputs[0])
    fade = n.new("ShaderNodeMapRange")
    fade.inputs[1].default_value = 0.85
    fade.inputs[2].default_value = 2.1
    fade.inputs[3].default_value = 0.79
    fade.inputs[4].default_value = 0
    link(distance.outputs[1], fade.inputs[0])
    link(fade.outputs[0], p.inputs["Alpha"])
    p.inputs["Base Color"].default_value = color("191e24")
    p.inputs["Roughness"].default_value = 0.89
    p.inputs["Specular IOR Level"].default_value = 0.13
floor.data.materials.append(m)
cam = obj("Lens", bpy.data.cameras.new("Studio prime"))
cam.data.sensor_width = 36
cam.data.clip_start = 0.025
cam.data.dof.use_dof = True
cam.data.dof.aperture_blades = 8
sc.camera = cam
# The defocused gym is beyond the 3D subject. Its own illumination is kept out of the key light.
bpy.ops.mesh.primitive_plane_add(size=2)
bg = bpy.context.object
bg.name = "Gym at blue hour"
bg.visible_shadow = False
bg.visible_diffuse = False
bg.visible_glossy = False
m, p, n, link = new("Gym backdrop")
em = n.new("ShaderNodeEmission")
em.inputs[1].default_value = 1.18
link(image(n, root / "assets/press-gym.png").outputs[0], em.inputs[0])
link(em.outputs[0], n["Material Output"].inputs["Surface"])
bg.data.materials.append(m)


def position(i):
    frame = info["frames"][i]
    for o, mat, c in zip(objects, frame["world"], frame["mats"]):
        o.matrix_world = basis @ Matrix(np.array(mat).reshape((4, 4)).T)
        if o != body and o.active_material != materials[c]:
            o.active_material = materials[c]
    body.data.vertices.foreach_set("co", read("body-" + str(i), 3).ravel())
    body.data.update()
    lens_position(i)


def lens_position(i):
    frame = info["frames"][i]
    if model == "M970":
        t = (i % 96) / 96
        p = frame["p"]
        if i < 96:
            # Push in to the first horizontal press, keeping the chest and stack together.
            angle = 0.143 - 0.161 * t
            target = (-0.08, 1.005 + 0.047 * t, 0.134)
            height = 1.16 + 0.11 * t
            dist = 3.35 - 0.26 * t
            lens = 54
            focus = (0, 1.085, 0.10 + 0.12 * p)
            fstop = 6.8
        else:
            angle = 1.14 - 0.46 * t
            target = (0.055, 1.049, 0.198 + 0.065 * p)
            height = 1.18 + 0.205 * t
            dist = 2.84 + 0.18 * t
            lens = 60
            focus = (0.15, 1.05, 0.14 + 0.21 * p)
            fstop = 5.7
        if i >= 140:
            angle = -0.116 - 0.16 * (t - 0.46)
            target = (-0.02, 0.872, 0.267 + 0.245 * p)
            height = 1.415 + 0.084 * t
            dist = 1.86 + 0.25 * (t - 0.46)
            lens = 61
            focus = (-0.085, 0.875, 0.204 + 0.289 * p)
            fstop = 7.6
        cam.location = V(
            (target[0] + sin(angle) * dist, height, target[2] + cos(angle) * dist)
        )
        aim(cam, target)
        cam.data.lens = lens
        cam.data.dof.focus_distance = (cam.location - V(focus)).length
        cam.data.dof.aperture_fstop = fstop
    else:
        angle = frame["angle"]
        eye = V(frame["eye"])
        forward = V(frame["forward"])
        dist = max(1, -eye.dot(forward))
        cam.location = eye
        cam.rotation_euler = forward.to_track_quat("-Z", "Y").to_euler()
        lens = 36 * 9 / 16 / (2 * math.tan(math.radians(frame["fov"] / 2)))
        cam.data.lens = lens
        cam.data.dof.focus_distance = dist
        cam.data.dof.aperture_fstop = 8
    mat = cam.rotation_euler.to_matrix()
    bg.rotation_euler = cam.rotation_euler
    depth = dist + 3.45
    height = depth * 36 / lens * 9 / 16 * 0.565
    bg.scale = (height * 2.4, height, 1)
    bg.location = cam.location + mat @ Vector(
        (height * max(-0.68, min(0.68, 0.28 - 0.4 * angle)), 0.046 * height, -depth)
    )
    bpy.context.view_layer.update()


def shoot(i, folder="tests"):
    t = time.time()
    position(i)
    path = out / folder / f"{i:03}.png"
    path.parent.mkdir(exist_ok=True)
    sc.render.filepath = str(path.resolve())
    bpy.ops.render.render(write_still=True)
    print(
        "FRAME", i, round(time.time() - t, 2), round(time.time() - start, 2), flush=True
    )


draft = "draft" in sys.argv
sc.cycles.samples = (
    int(os.getenv("PROOF", 6))
    if draft
    else int(os.getenv("SAMPLES", 18 if model == "M970" else 12))
)
sc.render.resolution_x = (
    int(os.getenv("DRAFT_SIZE", 640))
    if draft
    else int(os.getenv("WIDTH", 1280 if model == "M970" else 960))
)
sc.render.resolution_y = sc.render.resolution_x * 9 // 16
if "save" in sys.argv:
    from project import save_project

    save_project(
        sc,
        model,
        info,
        objects,
        body,
        basis,
        materials,
        cam,
        bg,
        position,
        lens_position,
        read,
    )
elif draft:
    for i in (
        [0, len(info["frames"]) // 2 - 1] if model != "M970" else [0, 41, 97, 135, 166]
    ):
        shoot(i, "draft")
else:
    for i in range(len(info["frames"])):
        if "resume" not in sys.argv or not (out / "frames" / f"{i:03}.png").is_file():
            shoot(i, "frames")
