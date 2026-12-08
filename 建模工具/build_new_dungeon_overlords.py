"""Create three articulated Overlord models and their turntable previews in Blender."""

import json
import math
import os
import shutil
from pathlib import Path

import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "万象酒馆-Demo/assets"
PORTRAITS = ASSETS / "portraits"
SOURCE = ROOT / "万象异境-体素模型/霸主非体素模型"
PREVIEWS = ROOT / "万象酒馆-Demo/.runtime/new-dungeon-overlord-previews"

MODELS = [
    {
        "id": "graveCorruptedKeeper",
        "slug": "grave-corrupted-keeper",
        "title": "腐化守墓人",
        "palette": {
            "cloth": "#292433",
            "robe": "#43334d",
            "metal": "#76647c",
            "bone": "#c3b7c7",
            "glow": "#b28bd3",
            "skin": "#77647a",
        },
    },
    {
        "id": "shedPrismaticCube",
        "slug": "shed-prismatic-cube",
        "title": "龙蜕·棱方圣骸",
        "palette": {
            "ivory": "#eadfca",
            "red": "#ad3d38",
            "gold": "#d4ac63",
            "dark": "#512f37",
            "glow": "#ffcc77",
            "secondary": "#9a3943",
        },
    },
    {
        "id": "huskProfessor",
        "slug": "husk-professor",
        "title": "首席研究员·龙蜕",
        "palette": {
            "coat": "#ddd0bb",
            "scale": "#8e5146",
            "dark": "#4c3736",
            "bone": "#c4a980",
            "glow": "#dc8a58",
            "skin": "#a56e5c",
        },
    },
]

CLIPS = (
    "Idle",
    "Charge_Up",
    "Normal_Attack",
    "Special_Attack",
    "Special_Action",
    "Talon_Rend",
    "Break_Stagger",
)
FRAME_RANGE = (1, 49)
FRAME_SAMPLES = (1, 13, 25, 37, 49)


def hex_color(value):
    value = value.lstrip("#")
    return tuple(int(value[index : index + 2], 16) / 255 for index in (0, 2, 4))


def make_material(name, color, metallic=0.0, roughness=0.6, emission=0.0):
    material = bpy.data.materials.new(name)
    material.diffuse_color = (*hex_color(color), 1)
    material.use_nodes = True
    shader = material.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = (*hex_color(color), 1)
    shader.inputs["Metallic"].default_value = metallic
    shader.inputs["Roughness"].default_value = roughness
    if emission:
        shader.inputs["Emission Color"].default_value = (*hex_color(color), 1)
        shader.inputs["Emission Strength"].default_value = emission
    return material


def active_armature(name, is_cube=False):
    bpy.ops.object.armature_add(enter_editmode=True, location=(0, 0, 0))
    armature = bpy.context.object
    armature.name = name
    armature.data.name = f"{name}_Rig"
    edit = armature.data.edit_bones
    edit.remove(edit[0])

    def bone(bone_name, head, tail, parent=None):
        item = edit.new(bone_name)
        item.head = head
        item.tail = tail
        if parent:
            item.parent = edit[parent]
        return item

    bone("Root", (0, 0, 0), (0, 0, 1.0))
    if is_cube:
        bone("Rotor", (0, 0, 2.1), (0, 0, 3.1), "Root")
    else:
        bone("Torso", (0, 0, 1.2), (0, 0, 2.9), "Root")
        bone("Head", (0.05, 0, 2.9), (0.2, 0, 4.0), "Torso")
        bone("Arm_L", (0, 0.52, 2.72), (0.35, 0.74, 1.85), "Torso")
        bone("Arm_R", (0, -0.52, 2.72), (0.35, -0.74, 1.85), "Torso")
        bone("Tail", (-0.3, 0, 1.7), (-1.5, 0, 1.25), "Torso")
    bpy.ops.object.mode_set(mode="OBJECT")
    armature.show_in_front = True
    armature.data.display_type = "OCTAHEDRAL"
    armature["nonVoxel"] = True
    armature["overlord"] = True
    armature["displayPlinth"] = False
    armature["source"] = "建模工具/build_new_dungeon_overlords.py"
    return armature


def parent_to_bone(obj, armature, bone_name):
    world = obj.matrix_world.copy()
    obj.parent = armature
    obj.parent_type = "BONE"
    obj.parent_bone = bone_name
    bone_matrix = armature.matrix_world @ armature.data.bones[bone_name].matrix_local
    obj.matrix_parent_inverse = bone_matrix.inverted()
    obj.matrix_world = world


def add_part(
    armature,
    material,
    name,
    location,
    scale,
    kind="sphere",
    bone="Torso",
    rotation=(0, 0, 0),
    bevel=True,
):
    if kind == "cube":
        bpy.ops.mesh.primitive_cube_add(size=1, location=location, rotation=rotation)
        obj = bpy.context.object
        obj.dimensions = scale
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
        if bevel:
            modifier = obj.modifiers.new("Rounded_Sculpted_Edges", "BEVEL")
            modifier.width = min(scale) * 0.12
            modifier.segments = 3
            modifier.profile = 0.5
            normal = obj.modifiers.new("Weighted_Surface_Normals", "WEIGHTED_NORMAL")
            normal.keep_sharp = True
    elif kind == "ico":
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=1, location=location)
        obj = bpy.context.object
        obj.scale = scale
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    elif kind == "torus":
        bpy.ops.mesh.primitive_torus_add(
            major_segments=48,
            minor_segments=12,
            major_radius=scale[0],
            minor_radius=scale[1],
            location=location,
            rotation=rotation,
        )
        obj = bpy.context.object
    elif kind == "cylinder":
        bpy.ops.mesh.primitive_cylinder_add(
            vertices=24,
            radius=scale[0],
            depth=scale[2],
            location=location,
            rotation=rotation,
        )
        obj = bpy.context.object
        obj.scale.y = scale[1] / max(scale[0], 1e-4)
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
        bevel_mod = obj.modifiers.new("Cut_Edge_Bevel", "BEVEL")
        bevel_mod.width = min(scale) * 0.12
        bevel_mod.segments = 2
    else:
        bpy.ops.mesh.primitive_uv_sphere_add(
            segments=24,
            ring_count=16,
            radius=1,
            location=location,
        )
        obj = bpy.context.object
        obj.scale = scale
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.name = name
    obj.data.name = name + "_Mesh"
    obj.data.materials.append(material)
    for polygon in obj.data.polygons:
        polygon.use_smooth = kind in ("sphere", "torus")
    parent_to_bone(obj, armature, bone)
    return obj


def build_keeper(config, armature, materials):
    p = config["palette"]
    add_part(
        armature, materials["cloth"], "Robe_Core", (-0.12, 0, 1.32), (0.86, 0.72, 1.52), "sphere"
    )
    for index in range(5):
        z = 0.42 + index * 0.29
        radius = 0.76 - index * 0.095
        add_part(
            armature,
            materials["robe"] if index % 2 == 0 else materials["cloth"],
            f"Layered_Robe_Hem_{index}",
            (-0.18, 0, z),
            (radius, radius * 0.86, 0.26),
            "cube",
        )
    add_part(
        armature,
        materials["metal"],
        "Shoulder_Corruption",
        (-0.03, 0, 2.52),
        (0.78, 1.18, 0.48),
        "ico",
    )
    add_part(armature, materials["skin"], "Keeper_Neck", (0.05, 0, 2.78), (0.24, 0.28, 0.38))
    add_part(
        armature,
        materials["bone"],
        "Keeper_Skull",
        (0.12, 0, 3.25),
        (0.48, 0.44, 0.56),
        "ico",
        "Head",
    )
    add_part(
        armature,
        materials["cloth"],
        "Burial_Hood",
        (-0.16, 0, 3.5),
        (0.58, 0.57, 0.24),
        "cube",
        "Head",
    )
    for side in (-1, 1):
        add_part(
            armature,
            materials["glow"],
            f"Keeper_Eye_{side}",
            (0.48, side * 0.16, 3.32),
            (0.07, 0.09, 0.08),
            "ico",
            "Head",
        )
        add_part(
            armature,
            materials["bone"],
            f"Robe_Clavicle_{side}",
            (0.0, side * 0.56, 2.55),
            (0.55, 0.42, 0.4),
            "ico",
        )
        add_part(
            armature,
            materials["robe"],
            f"Robe_Sleeve_{side}",
            (0.18, side * 0.69, 2.02),
            (0.34, 0.35, 0.78),
            "sphere",
            f"Arm_{'L' if side > 0 else 'R'}",
        )
        add_part(
            armature,
            materials["skin"],
            f"Keeper_Hand_{side}",
            (0.32, side * 0.72, 1.47),
            (0.18, 0.19, 0.24),
            "ico",
            f"Arm_{'L' if side > 0 else 'R'}",
        )
    add_part(
        armature,
        materials["metal"],
        "Burial_Shovel_Handle",
        (0.46, -0.88, 1.43),
        (0.11, 0.11, 2.5),
        "cylinder",
        "Arm_R",
        rotation=(0, 0.08, -0.12),
    )
    add_part(
        armature,
        materials["bone"],
        "Burial_Shovel_Blade",
        (0.59, -0.91, 0.28),
        (0.34, 0.16, 0.46),
        "cube",
        "Arm_R",
    )
    add_part(armature, materials["metal"], "Keeper_Badge", (0.46, 0, 2.4), (0.12, 0.2, 0.19), "ico")
    add_part(
        armature,
        materials["glow"],
        "Keeper_Chain_Seal",
        (-0.24, 0, 2.12),
        (0.64, 0.04),
        "torus",
        rotation=(math.pi / 2, 0, 0),
    )
    for strand in range(3):
        side = strand - 1
        add_part(
            armature,
            materials["bone"],
            f"Spirit_Orbit_{strand}",
            (-0.06 + side * 0.12, side * 0.87, 2.1 + strand * 0.36),
            (0.19, 0.18, 0.27),
            "ico",
            "Root",
        )
        add_part(
            armature,
            materials["glow"],
            f"Spirit_Eye_{strand}",
            (0.13 + side * 0.12, side * 0.96, 2.18 + strand * 0.36),
            (0.055, 0.06, 0.06),
            "ico",
            "Root",
        )
    for index in range(7):
        angle = math.tau * index / 7
        add_part(
            armature,
            materials["metal"] if index % 2 else materials["glow"],
            f"Grave_Seal_Shard_{index}",
            (-0.15, math.sin(angle) * 1.12, 2.35 + math.cos(angle) * 0.76),
            (0.12, 0.13, 0.22),
            "ico",
            "Root",
        )


def build_cube(config, armature, materials):
    for index, (material_name, location, scale) in enumerate(
        [
            ("red", (0, 0, 2.55), (2.25, 2.25, 2.25)),
            ("ivory", (1.19, 0, 2.56), (0.18, 1.98, 1.98)),
            ("ivory", (-1.19, 0, 2.56), (0.18, 1.98, 1.98)),
            ("gold", (0, 1.19, 2.56), (1.98, 0.18, 1.98)),
            ("secondary", (0, -1.19, 2.56), (1.98, 0.18, 1.98)),
            ("gold", (0, 0, 3.74), (1.98, 1.98, 0.18)),
            ("secondary", (0, 0, 1.37), (1.98, 1.98, 0.18)),
        ]
    ):
        bone = "Rotor" if index else "Root"
        add_part(
            armature,
            materials[material_name],
            f"Prismatic_Cube_Facet_{index}",
            location,
            scale,
            "cube",
            bone,
        )
    for side in (-1, 1):
        for face in range(4):
            angle = face * math.pi / 2
            add_part(
                armature,
                materials["gold"] if (face + side) % 2 else materials["ivory"],
                f"Facet_Inlay_{side}_{face}",
                (side * 1.205, math.sin(angle) * 0.46, 2.56 + math.cos(angle) * 0.46),
                (0.04, 0.08, 0.55),
                "cube",
                "Rotor",
                rotation=(angle, 0, 0),
            )
    for index in range(3):
        radius = 1.58 + index * 0.28
        add_part(
            armature,
            materials["gold"] if index % 2 == 0 else materials["ivory"],
            f"Floating_Orbit_Ring_{index}",
            (0, 0, 2.55),
            (radius, 0.045),
            "torus",
            "Root",
            rotation=(
                math.radians(28 + index * 46),
                math.radians(index * 38),
                math.radians(index * 24),
            ),
        )
    add_part(
        armature,
        materials["glow"],
        "Dragonhusk_Core",
        (1.22, 0, 2.55),
        (0.35, 0.35, 0.35),
        "ico",
        "Rotor",
    )
    for index in range(12):
        angle = math.tau * index / 12
        add_part(
            armature,
            materials["red"] if index % 2 else materials["gold"],
            f"Orbiting_Facet_{index}",
            (math.cos(angle) * 2.0, math.sin(angle) * 2.0, 2.55 + math.sin(angle * 2) * 0.24),
            (0.18, 0.16, 0.28),
            "ico",
            "Root",
        )


def build_professor(config, armature, materials):
    add_part(
        armature, materials["dark"], "Digitigrade_Hips", (-0.06, 0, 1.2), (0.58, 0.66, 0.56), "ico"
    )
    for side in (-1, 1):
        add_part(
            armature,
            materials["dark"],
            f"Thigh_{side}",
            (-0.02, side * 0.34, 0.78),
            (0.34, 0.34, 0.74),
            "sphere",
            "Root",
        )
        add_part(
            armature,
            materials["scale"],
            f"Shin_{side}",
            (0.25, side * 0.34, 0.36),
            (0.23, 0.25, 0.56),
            "ico",
            "Root",
        )
        add_part(
            armature,
            materials["dark"],
            f"Clawed_Foot_{side}",
            (0.47, side * 0.35, 0.13),
            (0.48, 0.28, 0.18),
            "cube",
            "Root",
        )
        add_part(
            armature,
            materials["coat"],
            f"Coat_Tail_Flap_{side}",
            (-0.36, side * 0.4, 1.12),
            (0.48, 0.13, 1.1),
            "cube",
            "Torso",
            rotation=(0, side * 0.1, side * 0.13),
        )
    add_part(
        armature, materials["scale"], "Scaled_Torso", (0.02, 0, 1.83), (0.56, 0.55, 0.94), "ico"
    )
    add_part(
        armature,
        materials["coat"],
        "Tattered_Labcoat_Back",
        (-0.28, 0, 1.76),
        (0.18, 0.83, 1.28),
        "cube",
    )
    add_part(
        armature,
        materials["coat"],
        "Researcher_Coat_Front",
        (0.4, 0, 1.74),
        (0.16, 0.68, 1.1),
        "cube",
    )
    add_part(
        armature,
        materials["bone"],
        "Researcher_Collar",
        (0.25, 0, 2.43),
        (0.24, 0.83, 0.18),
        "cube",
    )
    add_part(armature, materials["skin"], "Neck", (0.23, 0, 2.48), (0.22, 0.25, 0.34), "sphere")
    add_part(
        armature,
        materials["scale"],
        "Professor_Head",
        (0.36, 0, 2.92),
        (0.4, 0.42, 0.48),
        "ico",
        "Head",
    )
    add_part(
        armature,
        materials["scale"],
        "Long_Apron_Snout",
        (0.73, 0, 2.76),
        (0.43, 0.28, 0.22),
        "ico",
        "Head",
    )
    add_part(armature, materials["dark"], "Jaw", (0.62, 0, 2.62), (0.3, 0.24, 0.13), "cube", "Head")
    for side in (-1, 1):
        add_part(
            armature,
            materials["glow"],
            f"Professor_Eye_{side}",
            (0.63, side * 0.22, 3.02),
            (0.075, 0.07, 0.07),
            "ico",
            "Head",
        )
        add_part(
            armature,
            materials["bone"],
            f"Short_Horn_{side}",
            (0.17, side * 0.3, 3.26),
            (0.14, 0.15, 0.34),
            "cylinder",
            "Head",
            rotation=(0, -0.28, side * 0.18),
        )
        add_part(
            armature,
            materials["scale"],
            f"Shoulder_Plate_{side}",
            (0.04, side * 0.62, 2.24),
            (0.42, 0.36, 0.36),
            "ico",
        )
        add_part(
            armature,
            materials["scale"],
            f"Scaled_Arm_{side}",
            (0.28, side * 0.69, 1.83),
            (0.27, 0.3, 0.67),
            "sphere",
            f"Arm_{'L' if side > 0 else 'R'}",
        )
        add_part(
            armature,
            materials["dark"],
            f"Claw_Palm_{side}",
            (0.54, side * 0.72, 1.31),
            (0.25, 0.25, 0.23),
            "ico",
            f"Arm_{'L' if side > 0 else 'R'}",
        )
        for claw in range(3):
            add_part(
                armature,
                materials["bone"],
                f"Talons_{side}_{claw}",
                (0.73, side * (0.58 + claw * 0.13), 1.13),
                (0.11, 0.1, 0.31),
                "ico",
                f"Arm_{'L' if side > 0 else 'R'}",
            )
    for index in range(12):
        z = 2.42 - index * 0.105
        add_part(
            armature,
            materials["scale"],
            f"Dorsal_Spine_{index}",
            (-0.2 - index * 0.04, 0, z),
            (0.16, 0.18, 0.24),
            "ico",
        )
    for index in range(10):
        t = index / 9
        x = -0.36 - t * 1.65
        z = 1.47 - t * 0.52 + math.sin(t * math.pi) * 0.25
        y = math.sin(t * math.pi * 1.4) * 0.18
        size = 0.28 * (1 - t * 0.58)
        add_part(
            armature,
            materials["scale"],
            f"Professor_Tail_{index}",
            (x, y, z),
            (0.38 - t * 0.17, size, size),
            "ico",
            "Tail",
        )
    add_part(
        armature,
        materials["bone"],
        "Research_Stylus",
        (0.82, -0.95, 1.42),
        (0.08, 0.09, 1.2),
        "cylinder",
        "Arm_R",
        rotation=(0, 0.1, -0.16),
    )
    add_part(
        armature, materials["dark"], "Burnt_Ledger", (0.68, 0.82, 2.0), (0.12, 0.5, 0.72), "cube"
    )
    add_part(
        armature, materials["bone"], "Ledger_Latch", (0.77, 0.87, 2.0), (0.08, 0.12, 0.19), "cube"
    )
    for side in (-1, 1):
        add_part(
            armature,
            materials["glow"],
            f"Dragonhusk_Graft_{side}",
            (0.52, side * 0.4, 1.95),
            (0.1, 0.12, 0.48),
            "ico",
        )


def build_animations(armature, is_cube=False):
    armature.animation_data_create()
    armature.animation_data.action = None
    if armature.animation_data.nla_tracks:
        armature.animation_data.nla_tracks.clear()
    bone_names = [bone.name for bone in armature.data.bones]
    for clip in CLIPS:
        action = bpy.data.actions.new(name=clip)
        armature.animation_data.action = action
        pose_bones = armature.pose.bones
        for pose_bone in pose_bones:
            pose_bone.rotation_mode = "XYZ"
        action_specs = {
            "Idle": {25: {"Root": {"location": (0, 0, 0.045)}}},
            "Charge_Up": {
                13: {"Root": {"location": (0, 0, -0.1)}},
                25: {"Root": {"location": (0, 0, 0.18), "rotation_euler": (0.08, -0.12, 0)}},
                37: {"Root": {"location": (0, 0, 0.09)}},
            },
            "Normal_Attack": {
                13: {
                    "Arm_R": {"rotation_euler": (0.12, 0.0, -0.42)},
                    "Rotor": {"rotation_euler": (0.18, 0.16, 0.12)},
                },
                25: {
                    "Arm_R": {"rotation_euler": (-0.08, 0.0, 0.58)},
                    "Torso": {"rotation_euler": (0.0, 0.12, 0.0)},
                    "Rotor": {"rotation_euler": (-0.14, -0.12, 0.08)},
                },
                37: {"Arm_R": {"rotation_euler": (0, 0, 0.14)}},
            },
            "Special_Attack": {
                13: {
                    "Arm_L": {"rotation_euler": (0.2, 0.0, 0.42)},
                    "Arm_R": {"rotation_euler": (0.2, 0.0, -0.42)},
                },
                25: {
                    "Root": {"location": (0, 0, 0.16)},
                    "Torso": {"rotation_euler": (-0.14, 0.0, 0.0)},
                    "Rotor": {"rotation_euler": (0.34, 0.22, 0.3)},
                },
                37: {"Root": {"location": (0, 0, -0.06)}},
            },
            "Special_Action": {
                13: {
                    "Root": {"location": (0, 0, 0.18)},
                    "Head": {"rotation_euler": (0.08, 0.0, 0.0)},
                },
                25: {
                    "Root": {"location": (0, 0, 0.32)},
                    "Torso": {"rotation_euler": (0.0, -0.16, 0.0)},
                    "Rotor": {"rotation_euler": (0.38, 0.28, 0.42)},
                },
                37: {"Root": {"location": (0, 0, 0.12)}},
            },
            "Talon_Rend": {
                13: {
                    "Root": {"location": (0, 0, -0.14)},
                    "Arm_R": {"rotation_euler": (0.22, 0.0, -0.52)},
                },
                25: {
                    "Root": {"location": (0.24, 0, 0.22)},
                    "Torso": {"rotation_euler": (-0.2, 0.08, 0)},
                    "Arm_R": {"rotation_euler": (-0.18, 0.0, 0.74)},
                    "Tail": {"rotation_euler": (0.0, -0.24, 0.1)},
                    "Rotor": {"rotation_euler": (0.62, 0.36, 0.52)},
                },
                37: {
                    "Root": {"location": (-0.08, 0, 0.08)},
                    "Tail": {"rotation_euler": (0.0, 0.1, -0.08)},
                },
            },
            "Break_Stagger": {
                13: {
                    "Root": {"location": (-0.13, 0, -0.08)},
                    "Torso": {"rotation_euler": (-0.18, 0.14, -0.12)},
                },
                25: {
                    "Root": {"location": (0.06, 0, -0.14)},
                    "Torso": {"rotation_euler": (0.12, -0.16, 0.1)},
                    "Rotor": {"rotation_euler": (0.14, -0.1, 0.12)},
                },
                37: {"Root": {"location": (0, 0, 0.04)}, "Torso": {"rotation_euler": (0.04, 0, 0)}},
            },
        }
        for frame in FRAME_SAMPLES:
            for bone_name in bone_names:
                pose_bone = pose_bones[bone_name]
                pose_bone.rotation_euler = (0, 0, 0)
                pose_bone.location = (0, 0, 0)
                spec = action_specs.get(clip, {}).get(frame, {}).get(bone_name, {})
                for channel, value in spec.items():
                    setattr(pose_bone, channel, value)
                pose_bone.keyframe_insert(data_path="rotation_euler", frame=frame, group=bone_name)
                if bone_name == "Root":
                    pose_bone.keyframe_insert(data_path="location", frame=frame, group=bone_name)
        for curve in action.fcurves:
            for point in curve.keyframe_points:
                point.interpolation = "LINEAR"
        armature.animation_data.action = None
        track = armature.animation_data.nla_tracks.new()
        track.name = clip
        strip = track.strips.new(clip, FRAME_RANGE[0], action)
        strip.action_frame_start = FRAME_RANGE[0]
        strip.action_frame_end = FRAME_RANGE[1]
        track.mute = False
    armature.animation_data.action = None


def point_camera(camera, target):
    camera.rotation_euler = (Vector(target) - camera.location).to_track_quat("-Z", "Y").to_euler()


def render_setup():
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 24
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "JPEG"
    scene.render.image_settings.quality = 75
    scene.view_settings.view_transform = "AgX"
    scene.world.use_nodes = True
    scene.world.node_tree.nodes["Background"].inputs["Color"].default_value = (
        0.025,
        0.02,
        0.035,
        1,
    )
    scene.world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.36
    scene.render.film_transparent = False

    bpy.ops.object.camera_add(location=(8.5, -11, 7.5))
    camera = bpy.context.object
    camera.name = "Preview_Camera"
    camera.data.type = "ORTHO"
    camera.data.ortho_scale = 7.1
    point_camera(camera, (0, 0, 2.1))
    scene.camera = camera
    for name, location, color, energy, size in [
        ("Warm_Key", (5, -6, 9), (1.0, 0.78, 0.56), 1200, 6),
        ("Cool_Fill", (1, 6, 5), (0.42, 0.58, 1.0), 950, 5),
        ("Rim_Light", (-5, 0, 6), (0.8, 0.42, 0.82), 1400, 4),
    ]:
        bpy.ops.object.light_add(type="AREA", location=location)
        light = bpy.context.object
        light.name = name
        light.data.name = name
        light.data.energy = energy
        light.data.color = color
        light.data.shape = "DISK"
        light.data.size = size
        point_camera(light, (0, 0, 2))
    return camera


def render_portrait(camera, armature, config):
    scene = bpy.context.scene
    scene.render.resolution_x = 512
    scene.render.resolution_y = 768
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.film_transparent = True
    camera.data.type = "ORTHO"
    camera.data.ortho_scale = 5.7 if config["id"] != "shedPrismaticCube" else 6.4
    camera.location = (8.5, -11, 7.0)
    point_camera(camera, (0, 0, 2.15))
    scene.render.filepath = str(PORTRAITS / f"{config['slug']}.png")
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.image_settings.compression = 9
    bpy.ops.render.render(write_still=True)
    svg = (
        '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="900" '
        'viewBox="0 0 600 900" data-art-style="sculpted-overlord-v1">'
        f'<image href="./{config["slug"]}.png" width="600" height="900" preserveAspectRatio="xMidYMid meet"/>'
        "</svg>\n"
    )
    (PORTRAITS / f"{config['slug']}.svg").write_text(svg, encoding="utf-8")


def render_contact_sheet(camera, armature, config):
    scene = bpy.context.scene
    scene.render.image_settings.file_format = "JPEG"
    scene.render.image_settings.quality = 75
    scene.render.resolution_x = 384
    scene.render.resolution_y = 384
    camera.data.type = "ORTHO"
    camera.data.ortho_scale = 7.1 if config["id"] != "shedPrismaticCube" else 8.1
    clips = {track.name: track for track in armature.animation_data.nla_tracks}
    for track in clips.values():
        track.mute = True

    # Preview order is front, side, 3/4, then the keyed climax of Talon_Rend.
    views = [
        ((9.0, -12.0, 6.4), 1, "front"),
        ((10.0, 0.0, 5.4), 1, "side"),
        ((8.5, -11.0, 7.5), 1, "three-quarter"),
        ((8.5, -11.0, 7.5), 25, "attack"),
    ]
    files = []
    for index, (position, frame, label) in enumerate(views):
        for track in clips.values():
            track.mute = True
        if label == "attack":
            clips["Talon_Rend"].mute = False
            scene.frame_set(frame)
        else:
            scene.frame_set(FRAME_RANGE[0])
        camera.location = position
        point_camera(camera, (0, 0, 2.1))
        scene.render.filepath = str(PREVIEWS / f"{config['slug']}-{label}.jpg")
        bpy.ops.render.render(write_still=True)
        files.append(scene.render.filepath)

    images = [bpy.data.images.load(filename, check_existing=False) for filename in files]
    sheet = bpy.data.images.new(
        f"{config['slug']}_Contact_Sheet", width=768, height=768, alpha=False
    )
    pixels = [0.025, 0.02, 0.035, 1.0] * (768 * 768)
    for panel, image in enumerate(images):
        values = list(image.pixels[:])
        x_offset = (panel % 2) * 384
        y_offset = (1 - panel // 2) * 384
        for y in range(384):
            src_start = y * 384 * 4
            dst_start = ((y_offset + y) * 768 + x_offset) * 4
            pixels[dst_start : dst_start + 384 * 4] = values[src_start : src_start + 384 * 4]
    sheet.pixels.foreach_set(pixels)
    sheet.file_format = "JPEG"
    sheet.filepath_raw = str(PREVIEWS / f"{config['slug']}-2x2.jpg")
    scene.render.image_settings.file_format = "JPEG"
    scene.render.image_settings.quality = 75
    sheet.save()
    output = Path(sheet.filepath_raw)
    if output.stat().st_size > 250 * 1024:
        sheet.scale(640, 640)
        sheet.filepath_raw = str(PREVIEWS / f"{config['slug']}-2x2.jpg")
        sheet.save()
    for image in images:
        bpy.data.images.remove(image)
    for filename in files:
        Path(filename).unlink(missing_ok=True)
    bpy.data.images.remove(sheet)
    if output.stat().st_size > 250 * 1024:
        raise RuntimeError(f"{output.name} exceeds the 250 KB preview limit")


def export_model(armature, config):
    armature.animation_data.action = None
    for track in armature.animation_data.nla_tracks:
        track.mute = False
    armature["enemyId"] = config["id"]
    armature["tier"] = "overlord"
    metadata = bpy.data.objects.new("00_Overlord_Metadata", None)
    bpy.context.scene.collection.objects.link(metadata)
    metadata.empty_display_type = "PLAIN_AXES"
    metadata.empty_display_size = 0.01
    metadata.hide_render = True
    metadata["nonVoxel"] = True
    metadata["modelType"] = "Articulated procedural creature"
    SOURCE.mkdir(parents=True, exist_ok=True)
    ASSETS.mkdir(parents=True, exist_ok=True)
    source_glb = SOURCE / f"{config['slug']}.glb"
    bpy.ops.export_scene.gltf(
        filepath=str(source_glb),
        export_format="GLB",
        use_selection=False,
        export_extras=True,
        export_animations=True,
        export_nla_strips=True,
        export_animation_mode="NLA_TRACKS",
        export_lights=False,
        export_cameras=False,
        export_apply=True,
        export_image_format="AUTO",
    )
    shutil.copy2(source_glb, ASSETS / source_glb.name)
    bpy.context.scene.render.filepath = "//"
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(SOURCE / f"{config['slug']}.blend"))


def build_one(config):
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    for datablocks in (
        bpy.data.meshes,
        bpy.data.curves,
        bpy.data.materials,
        bpy.data.armatures,
        bpy.data.cameras,
        bpy.data.lights,
        bpy.data.actions,
    ):
        for data in list(datablocks):
            if data.users == 0:
                datablocks.remove(data)
    materials = {
        key: make_material(
            f"{config['slug']}_{key}",
            color,
            metallic=0.58 if key in ("gold", "metal", "ivory") else 0.14,
            roughness=0.36 if key in ("gold", "glow") else 0.62,
            emission=0.72 if key == "glow" else 0.0,
        )
        for key, color in config["palette"].items()
    }
    is_cube = config["id"] == "shedPrismaticCube"
    armature = active_armature(config["id"], is_cube=is_cube)
    if config["id"] == "graveCorruptedKeeper":
        build_keeper(config, armature, materials)
    elif is_cube:
        build_cube(config, armature, materials)
    else:
        build_professor(config, armature, materials)
    build_animations(armature, is_cube=is_cube)
    camera = render_setup()
    render_portrait(camera, armature, config)
    render_contact_sheet(camera, armature, config)
    export_model(armature, config)
    print(f"Built {config['title']} → {config['slug']}.glb")


def main():
    PREVIEWS.mkdir(parents=True, exist_ok=True)
    PORTRAITS.mkdir(parents=True, exist_ok=True)
    for config in MODELS:
        build_one(config)
    (SOURCE / "新副本霸主模型清单.json").write_text(
        json.dumps(
            {
                "source": "建模工具/build_new_dungeon_overlords.py",
                "models": [model["slug"] for model in MODELS],
                "animations": list(CLIPS),
                "previewDir": "万象酒馆-Demo/.runtime/new-dungeon-overlord-previews",
            },
            ensure_ascii=False,
            indent=2,
        )
        + "\n",
        encoding="utf-8",
    )


if __name__ == "__main__":
    main()
