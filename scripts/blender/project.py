from pathlib import Path

import bpy
import numpy as np
from mathutils import Matrix


def save_project(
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
):
    # Bake the sampled skin as relative shape keys. Rigid parts stay individually editable.
    count = len(info["frames"])
    sc.frame_start = 1
    sc.frame_end = count
    sc.frame_set(1)
    sc.render.filepath = f"//{model}-frames/"
    position(0)
    if model == "M970":
        sc.timeline_markers.new("Overhand", frame=1)
        sc.timeline_markers.new("Neutral", frame=97)
        sc.timeline_markers.new("Grip detail", frame=141)
        for idx, o in enumerate(objects):
            if info["frames"][0]["mats"][idx] == info["frames"][96]["mats"][idx]:
                continue
            o.active_material = o.active_material.copy()
            p = o.active_material.node_tree.nodes["Principled BSDF"]
            for frame in [1, 96, 97, 192]:
                color = info["frames"][frame - 1]["mats"][idx]
                template = materials[color].node_tree.nodes["Principled BSDF"]
                for k in ["Base Color", "Emission Color", "Emission Strength"]:
                    p.inputs[k].default_value = template.inputs[k].default_value
                    p.inputs[k].keyframe_insert("default_value", frame=frame)
    body.shape_key_add(name="Basis", from_mix=False)
    for i in range(count):
        f = i + 1
        if i:
            key = body.shape_key_add(name="Pose %03d" % f, from_mix=False)
            key.data.foreach_set("co", read("body-" + str(i), 3).ravel())
            for j, w in [(-1, 0), (0, 1), (1, 0)]:
                key.value = w
                key.keyframe_insert("value", frame=f + j)
        lens_position(i)
        m = info["frames"][i]
        for o, mat in zip(objects, m["world"]):
            if o == body:
                continue
            o.matrix_world = basis @ Matrix(np.array(mat).reshape((4, 4)).T)
        for o in objects + [cam, bg]:
            if o == body:
                continue
            for name in ["location", "rotation_euler", "scale"]:
                o.keyframe_insert(name, frame=f)
        cam.data.keyframe_insert("lens", frame=f)
        cam.data.dof.keyframe_insert("focus_distance", frame=f)
        cam.data.dof.keyframe_insert("aperture_fstop", frame=f)
    sc.frame_set(2)
    sc.frame_set(1)
    for area in bpy.context.screen.areas:
        if area.type == "VIEW_3D":
            area.spaces.active.region_3d.view_perspective = "CAMERA"
            area.spaces.active.overlay.show_overlays = False
    bpy.ops.file.pack_all()
    bpy.ops.wm.save_as_mainfile(
        filepath=str((Path("roster") / model / (model + ".blend")).resolve()),
        compress=True,
    )
