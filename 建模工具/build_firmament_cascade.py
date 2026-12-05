"""Build the Firmament Cascade (穹苍天瀑) battlefield and destination miniature."""

import argparse
import math
import random

import numpy as np

from build_realms import ASSETS, OUT, Model

ASSET = "firmament-cascade"
TITLE_ZH = "穹苍天瀑"
SOURCE = "建模工具/build_firmament_cascade.py"

MOTIONS = (
    "Motion_Firmament_Halo_C",
    "Motion_Firmament_Halo_L",
    "Motion_Firmament_Halo_R",
    "Motion_Cascade_Spray_L",
    "Motion_Cascade_Spray_R",
)

C_ABYSS_ROCK = "172636"
C_BED_DARK = "143047"
C_BED_STONE = "264c66"
C_WATER_DEEP = "1d4c70"
C_WATER_MID = "28658f"
C_WATER_CLEAR = "3880ad"
C_WATER_SHALLOW = "529ec4"
C_WATER_GLINT = "8fd2eb"

C_FALL_CORE = "4795c4"
C_FALL_MID = "76bfe6"
C_FALL_BRIGHT = "b4e4f8"
C_FALL_WHITE = "e6f8ff"
C_FOAM = "d9f2fc"
C_FOAM_BRIGHT = "f4fcff"

C_CLIFF_DARK = "444b57"
C_CLIFF_MID = "616a78"
C_CLIFF_LIGHT = "838c99"
C_STONE_DARK = "9a9383"
C_STONE = "beb6a4"
C_STONE_LIGHT = "d8d1c1"
C_MARBLE = "ece6d8"
C_MARBLE_BRIGHT = "f6f1e6"

C_BRONZE_DARK = "72572e"
C_BRONZE = "9e793e"
C_GOLD = "cfa54e"
C_GOLD_BRIGHT = "ebd07c"
C_GLOW_GOLD = "ffea9e"
C_GLOW_CYAN = "bdf4ff"

C_OLIVE_DARK = "395940"
C_OLIVE = "517853"
C_OLIVE_LIGHT = "709969"
C_TRUNK = "6b5540"
C_CLOUD = "dcecf5"


def safe_prop_box(model, x, y, z, w, h, d, color, group, glow=False, pivot=None):
    """Strictly protect the central [-6.25, 6.25] x [-5.25, 5.25] battle card area."""
    if x < 6.25 and x + w > -6.25 and z < 5.25 and z + d > -5.25:
        raise ValueError(
            f"Peripheral group {group} intruded into central card zone: {(x, y, z, w, h, d)}"
        )
    model.box(x, y, z, w, h, d, color, group, glow=glow, pivot=pivot)


def write_glb_to_targets(model, filename, metadata, sync_demo=False):
    """Finish GLB bytes and write to source directory (and optionally Demo assets)."""
    original_assets_path = ASSETS / filename
    had_demo_copy = original_assets_path.exists()
    old_demo_bytes = original_assets_path.read_bytes() if had_demo_copy else None

    counts = model.finish(filename, source=SOURCE, metadata=metadata)
    if not sync_demo:
        if had_demo_copy and old_demo_bytes is not None:
            original_assets_path.write_bytes(old_demo_bytes)
        elif original_assets_path.exists():
            original_assets_path.unlink()
        print(f"Exported source-only model: {OUT / filename}")
    return counts


def add_halo_ring(b, cx, cy, cz, radius, thickness, color, group, axis="y", glow=True, pivot=None):
    """Construct a crisp sacred wheel ring (Ezekiel-inspired floating halo)."""
    segs = max(24, int(radius * 26))
    for i in range(segs):
        ang = i * math.tau / segs
        ca, sa = math.cos(ang), math.sin(ang)
        if axis == "y":
            b(
                cx + ca * radius - thickness * 0.5,
                cy - thickness * 0.4,
                cz + sa * radius - thickness * 0.5,
                thickness,
                thickness * 0.8,
                thickness,
                color,
                group,
                glow=glow,
                pivot=pivot,
            )
        elif axis == "z":
            b(
                cx + ca * radius - thickness * 0.5,
                cy + sa * radius - thickness * 0.5,
                cz - thickness * 0.4,
                thickness,
                thickness,
                thickness * 0.8,
                color,
                group,
                glow=glow,
                pivot=pivot,
            )
        else:
            b(
                cx - thickness * 0.4,
                cy + sa * radius - thickness * 0.5,
                cz + ca * radius - thickness * 0.5,
                thickness * 0.8,
                thickness,
                thickness,
                color,
                group,
                glow=glow,
                pivot=pivot,
            )
    for k in range(4):
        ang = k * math.tau / 4
        ca, sa = math.cos(ang), math.sin(ang)
        stud = thickness * 1.45
        if axis == "y":
            b(
                cx + ca * radius - stud * 0.5,
                cy - stud * 0.5,
                cz + sa * radius - stud * 0.5,
                stud,
                stud,
                stud,
                C_GLOW_GOLD,
                group,
                glow=True,
                pivot=pivot,
            )
        elif axis == "z":
            b(
                cx + ca * radius - stud * 0.5,
                cy + sa * radius - stud * 0.5,
                cz - stud * 0.5,
                stud,
                stud,
                stud,
                C_GLOW_GOLD,
                group,
                glow=True,
                pivot=pivot,
            )
        else:
            b(
                cx - stud * 0.5,
                cy + sa * radius - stud * 0.5,
                cz + ca * radius - stud * 0.5,
                stud,
                stud,
                stud,
                C_GLOW_GOLD,
                group,
                glow=True,
                pivot=pivot,
            )


def marble_column(b, x, y, z, width, height, group, broken=False):
    """Fluted sanctuary column in ivory marble and gold collar."""
    b(x - width * 0.68, y, z - width * 0.68, width * 1.36, 0.18, width * 1.36, C_STONE, group)
    b(
        x - width * 0.58,
        y + 0.18,
        z - width * 0.58,
        width * 1.16,
        0.12,
        width * 1.16,
        C_MARBLE,
        group,
    )
    shaft_h = max(0.3, height - (0.30 if broken else 0.58))
    rows = max(3, int(shaft_h / 0.34))
    step_h = shaft_h / rows
    for row in range(rows):
        shade = (C_MARBLE, C_STONE_LIGHT, C_MARBLE_BRIGHT)[row % 3]
        b(
            x - width * 0.48,
            y + 0.30 + row * step_h,
            z - width * 0.48,
            width * 0.96,
            step_h - 0.015,
            width * 0.96,
            shade,
            group,
        )
    if broken:
        b(
            x - width * 0.42,
            y + 0.30 + shaft_h,
            z - width * 0.25,
            width * 0.52,
            0.16,
            width * 0.58,
            C_STONE_LIGHT,
            group,
        )
    else:
        top = y + 0.30 + shaft_h
        b(x - width * 0.56, top, z - width * 0.56, width * 1.12, 0.10, width * 1.12, C_GOLD, group)
        b(
            x - width * 0.68,
            top + 0.10,
            z - width * 0.68,
            width * 1.36,
            0.18,
            width * 1.36,
            C_MARBLE_BRIGHT,
            group,
        )


def sacred_arch(b, cx, y, z, span, height, depth, group, axis="x"):
    """White-stone sanctuary archway with gilded keystone."""
    pier_w = max(0.32, depth * 0.85)
    spring = height * 0.62
    for side in (-1, 1):
        if axis == "x":
            marble_column(b, cx + side * span * 0.5, y, z, pier_w, spring, group)
        else:
            marble_column(b, cx, y, z + side * span * 0.5, pier_w, spring, group)
    steps = 9
    radius = span * 0.5
    arch_h = height - spring
    for i in range(steps):
        ang = i * math.pi / (steps - 1)
        offset = math.cos(ang) * radius
        ay = y + spring + math.sin(ang) * arch_h
        col = C_GOLD if i == steps // 2 else (C_MARBLE_BRIGHT if i % 2 == 0 else C_STONE_LIGHT)
        seg = span * 0.23
        if axis == "x":
            b(cx + offset - seg * 0.5, ay - 0.12, z - depth * 0.5, seg, 0.24, depth, col, group)
        else:
            b(cx - depth * 0.5, ay - 0.12, z + offset - seg * 0.5, depth, 0.24, seg, col, group)


def sacred_brazier(b, x, y, z, scale, group):
    """Ivory pedestal with warm golden flame."""
    s = scale
    b(x - 0.30 * s, y, z - 0.30 * s, 0.60 * s, 0.18 * s, 0.60 * s, C_STONE, group)
    b(x - 0.20 * s, y + 0.18 * s, z - 0.20 * s, 0.40 * s, 0.52 * s, 0.40 * s, C_MARBLE, group)
    b(x - 0.32 * s, y + 0.70 * s, z - 0.32 * s, 0.64 * s, 0.14 * s, 0.64 * s, C_BRONZE, group)
    b(x - 0.24 * s, y + 0.84 * s, z - 0.24 * s, 0.48 * s, 0.10 * s, 0.48 * s, C_GOLD, group)
    b(
        x - 0.14 * s,
        y + 0.94 * s,
        z - 0.14 * s,
        0.28 * s,
        0.30 * s,
        0.28 * s,
        C_GLOW_GOLD,
        group,
        glow=True,
    )


def water_lantern(b, x, y, z, scale, group):
    """Floating alabaster water lantern resting on the enemy lake."""
    s = scale
    b(x - 0.26 * s, y, z - 0.26 * s, 0.52 * s, 0.08 * s, 0.52 * s, C_MARBLE, group)
    b(x - 0.20 * s, y + 0.08 * s, z - 0.20 * s, 0.40 * s, 0.06 * s, 0.40 * s, C_GOLD, group)
    b(
        x - 0.13 * s,
        y + 0.14 * s,
        z - 0.13 * s,
        0.26 * s,
        0.24 * s,
        0.26 * s,
        C_GLOW_GOLD,
        group,
        glow=True,
    )
    b(x - 0.34 * s, y - 0.01, z - 0.34 * s, 0.68 * s, 0.02, 0.68 * s, C_FOAM, group)


def olive_tree(b, x, y, z, scale, group):
    """Biblical olive tree with gnarled trunk and silvery-sage terraced canopy."""
    s = scale
    b(x - 0.18 * s, y, z - 0.18 * s, 0.36 * s, 0.16 * s, 0.36 * s, C_TRUNK, group)
    b(x - 0.12 * s, y + 0.16 * s, z - 0.12 * s, 0.24 * s, 0.72 * s, 0.24 * s, C_TRUNK, group)
    b(x - 0.26 * s, y + 0.68 * s, z - 0.10 * s, 0.52 * s, 0.14 * s, 0.20 * s, C_TRUNK, group)
    canopies = [
        (0.0, 0.88, 0.0, 1.32, 0.34, 1.24, C_OLIVE_DARK),
        (-0.32, 1.06, 0.18, 0.88, 0.30, 0.82, C_OLIVE),
        (0.30, 1.12, -0.16, 0.86, 0.30, 0.84, C_OLIVE),
        (0.02, 1.24, 0.02, 0.96, 0.28, 0.92, C_OLIVE_LIGHT),
        (-0.08, 1.44, -0.04, 0.58, 0.20, 0.54, C_OLIVE_LIGHT),
    ]
    for dx, dy, dz, w, h, d, col in canopies:
        b(
            x + dx * s - w * s * 0.5,
            y + dy * s,
            z + dz * s - d * s * 0.5,
            w * s,
            h * s,
            d * s,
            col,
            group,
        )


def floating_island_body(b, cx, top_y, cz, width, depth, drop_h, group, rng):
    """Sculpt a light ivory & pale-limestone inverted-cone floating pedestal with gilded trim."""
    layers = 8
    step_h = drop_h / layers
    for i in range(layers):
        t = i / (layers - 1)
        shrink = 1.0 - (t**1.22) * 0.86
        lw = width * shrink
        ld = depth * shrink
        lh = step_h + 0.025
        ly = top_y - (i + 1) * step_h
        jx = math.sin(i * 1.7 + cx) * width * 0.018 * t
        jz = math.cos(i * 1.5 + cz) * depth * 0.018 * t
        if i == 0:
            col = C_MARBLE
        elif i < 3:
            col = C_STONE_LIGHT
        elif i < 6:
            col = C_STONE
        else:
            col = C_CLIFF_LIGHT
        b(cx + jx - lw * 0.5, ly, cz + jz - ld * 0.5, lw, lh, ld, col, group)
        if i == 1:
            band_w = lw + 0.06
            band_d = ld + 0.06
            b(
                cx - band_w * 0.5,
                ly + lh * 0.35,
                cz - band_d * 0.5,
                band_w,
                max(0.05, step_h * 0.36),
                band_d,
                C_GOLD,
                group,
            )
    b(
        cx - width * 0.52,
        top_y,
        cz - depth * 0.52,
        width * 1.04,
        0.20,
        depth * 1.04,
        C_MARBLE_BRIGHT,
        group,
    )
    b(
        cx - width * 0.47,
        top_y + 0.20,
        cz - depth * 0.47,
        width * 0.94,
        0.10,
        depth * 0.94,
        C_WATER_SHALLOW,
        group,
    )
    tip_s = max(0.08, min(width, depth) * 0.075)
    tip_y = top_y - drop_h - tip_s * 1.45
    if tip_y > 0.28:
        b(
            cx - tip_s * 0.5,
            tip_y,
            cz - tip_s * 0.5,
            tip_s,
            tip_s * 1.1,
            tip_s,
            C_STONE_LIGHT,
            group,
        )
        glow_s = tip_s * 0.65
        b(
            cx - glow_s * 0.5,
            tip_y - glow_s * 1.15,
            cz - glow_s * 0.5,
            glow_s,
            glow_s,
            glow_s,
            C_GLOW_GOLD,
            group,
            glow=True,
        )


def waterfall_curtain(
    b,
    cx,
    top_y,
    bottom_y,
    cz,
    width,
    thickness,
    group_water,
    group_foam,
    rng,
    direction="south",
    foam_spread=1.0,
):
    """Build a multi-layered suspended waterfall curtain with glowing spray & splash basin."""
    fall_h = top_y - bottom_y
    if fall_h <= 0.1:
        return
    lip_z = cz + (thickness * 0.45 if direction == "south" else 0.0)
    lip_x = cx + (
        thickness * 0.45
        if direction == "east"
        else (-thickness * 0.45 if direction == "west" else 0.0)
    )
    if direction == "south":
        b(
            cx - width * 0.50,
            top_y - 0.16,
            cz - thickness * 0.4,
            width,
            0.22,
            thickness * 1.15,
            C_FALL_BRIGHT,
            group_water,
            glow=True,
        )
        b(
            cx - width * 0.48,
            bottom_y,
            lip_z - thickness * 0.42,
            width * 0.96,
            fall_h,
            thickness * 0.62,
            C_FALL_CORE,
            group_water,
        )
        strips = max(7, int(width * 3.4))
        sw = width / strips
        for i in range(strips):
            sx = cx - width * 0.5 + i * sw
            edge = abs((i + 0.5) / strips - 0.5) * 2.0
            rib_col = (
                C_FALL_WHITE
                if (i % 3 == 0 or edge > 0.78)
                else (C_FALL_BRIGHT if i % 2 == 0 else C_FALL_MID)
            )
            z_off = (0.10 if i % 2 == 0 else 0.22) * thickness + math.sin(i * 1.3) * 0.05
            b(
                sx + 0.02,
                bottom_y + 0.05,
                lip_z + z_off,
                sw * 0.84,
                fall_h - 0.08,
                thickness * 0.34,
                rib_col,
                group_water,
                glow=(rib_col == C_FALL_WHITE),
            )
            for step in range(3):
                fy = bottom_y + (step + 0.25 + (i % 3) * 0.15) * (fall_h / 3.4)
                fh = min(fall_h * 0.26, top_y - fy)
                if fh > 0.15:
                    b(
                        sx + sw * 0.14,
                        fy,
                        lip_z + z_off + thickness * 0.24,
                        sw * 0.54,
                        fh,
                        0.12,
                        C_FOAM_BRIGHT,
                        group_foam,
                        glow=True,
                    )
        puffs = max(9, int(width * 3.2))
        for p in range(puffs):
            u = (p + 0.5) / puffs - 0.5
            px = cx + u * width * 1.16
            pz = lip_z + thickness * 0.35 + math.cos(u * math.pi) * 0.42 * foam_spread
            pw = 0.55 + (1.0 - abs(u) * 1.4) * 0.42
            ph = 0.26 + (1.0 - abs(u) * 1.3) * 0.34 + (p % 2) * 0.12
            pd = 0.56 * foam_spread + (p % 3) * 0.14
            b(
                px - pw * 0.5,
                bottom_y,
                pz - pd * 0.5,
                pw,
                ph,
                pd,
                C_FOAM_BRIGHT if p % 2 == 0 else C_FOAM,
                group_foam,
                glow=(p % 2 == 0),
            )
            b(
                px - pw * 0.62,
                bottom_y + 0.02,
                pz + pd * 0.42,
                pw * 1.24,
                0.05,
                0.24 * foam_spread,
                C_FALL_BRIGHT,
                group_foam,
            )
    else:
        sign = 1 if direction == "east" else -1
        b(
            cx - thickness * 0.4,
            top_y - 0.16,
            cz - width * 0.50,
            thickness * 1.15,
            0.22,
            width,
            C_FALL_BRIGHT,
            group_water,
            glow=True,
        )
        b(
            lip_x - thickness * 0.31,
            bottom_y,
            cz - width * 0.48,
            thickness * 0.62,
            fall_h,
            width * 0.96,
            C_FALL_CORE,
            group_water,
        )
        strips = max(6, int(width * 3.2))
        sw = width / strips
        for i in range(strips):
            sz = cz - width * 0.5 + i * sw
            edge = abs((i + 0.5) / strips - 0.5) * 2.0
            rib_col = (
                C_FALL_WHITE
                if (i % 3 == 0 or edge > 0.78)
                else (C_FALL_BRIGHT if i % 2 == 0 else C_FALL_MID)
            )
            x_off = sign * ((0.14 if i % 2 == 0 else 0.24) * thickness)
            b(
                lip_x + x_off - thickness * 0.18,
                bottom_y + 0.05,
                sz + 0.02,
                thickness * 0.36,
                fall_h - 0.08,
                sw * 0.84,
                rib_col,
                group_water,
                glow=(rib_col == C_FALL_WHITE),
            )
            for step in range(3):
                fy = bottom_y + (step + 0.22 + (i % 3) * 0.16) * (fall_h / 3.4)
                fh = min(fall_h * 0.25, top_y - fy)
                if fh > 0.14:
                    b(
                        lip_x + x_off + sign * thickness * 0.16 - 0.06,
                        fy,
                        sz + sw * 0.14,
                        0.14,
                        fh,
                        sw * 0.56,
                        C_FOAM_BRIGHT,
                        group_foam,
                        glow=True,
                    )
        puffs = max(8, int(width * 3.0))
        for p in range(puffs):
            u = (p + 0.5) / puffs - 0.5
            pz = cz + u * width * 1.14
            px = lip_x + sign * (thickness * 0.38 + math.cos(u * math.pi) * 0.36 * foam_spread)
            pd = 0.52 + (1.0 - abs(u) * 1.3) * 0.38
            ph = 0.24 + (1.0 - abs(u) * 1.2) * 0.32 + (p % 2) * 0.10
            pw = 0.54 * foam_spread + (p % 3) * 0.12
            b(
                px - pw * 0.5,
                bottom_y,
                pz - pd * 0.5,
                pw,
                ph,
                pd,
                C_FOAM_BRIGHT if p % 2 == 0 else C_FOAM,
                group_foam,
                glow=(p % 2 == 0),
            )
            b(
                px + sign * pw * 0.38 - 0.14,
                bottom_y + 0.02,
                pz - pd * 0.60,
                0.26 * foam_spread,
                0.05,
                pd * 1.20,
                C_FALL_BRIGHT,
                group_foam,
            )


def build_battle_floor(model, rng):
    """Build split terrain: Enemy side (Z < 0) sacred lake water; Friendly side (Z > 0) white stone land."""
    model.box(-29.5, -0.82, -21.5, 59.0, 0.44, 41.0, C_ABYSS_ROCK, "00_Firmament_Abyss_Bed")
    model.box(-29.0, -0.38, -21.0, 58.0, 0.30, 21.0, C_BED_DARK, "01_Outer_Lake_Bed")
    model.box(-29.0, -0.08, -21.0, 58.0, 0.10, 21.0, C_WATER_DEEP, "01_Outer_Lake_Water")
    model.box(-29.0, -0.38, 0.0, 58.0, 0.38, 20.0, C_CLIFF_DARK, "01_Outer_Land_Cliff")
    model.box(-29.0, -0.02, 0.0, 58.0, 0.06, 20.0, C_STONE_DARK, "01_Outer_Land_Floor")

    for gx in range(-6, 6):
        for gz in range(-5, 0):
            sx = gx * 1.06 + 0.08
            sz = gz * 1.06 + 0.04
            if (gx + gz) % 2 == 0:
                model.box(
                    sx, -0.14, sz, 0.88, 0.08, 0.88, C_BED_STONE, "02_Submerged_Sanctuary_Tiles"
                )

    z_cursor = -5.44
    row = 0
    while z_cursor < -0.12:
        tile_d = 0.68
        d = min(tile_d - 0.015, -0.12 - z_cursor)
        if d <= 0.05:
            break
        x_cursor = -6.44
        col = 0
        while x_cursor < 6.42:
            tw = 1.08
            w = min(tw - 0.015, 6.44 - x_cursor)
            if w > 0.05:
                cz = z_cursor + d * 0.5
                if cz < -4.45:
                    palette = (C_WATER_SHALLOW, C_FALL_MID, C_WATER_CLEAR, C_WATER_GLINT)
                elif cz > -0.95:
                    palette = (C_WATER_CLEAR, C_WATER_SHALLOW, C_WATER_MID, C_WATER_CLEAR)
                else:
                    palette = (C_WATER_DEEP, C_WATER_MID, C_WATER_CLEAR, C_WATER_MID)
                color = palette[(row * 3 + col * 5) % len(palette)]
                h = 0.085 + (0.012 if (row + col) % 3 == 0 else 0.0)
                model.box(x_cursor, -0.02, z_cursor, w, h, d, color, "02_Enemy_Sacred_Water")
            x_cursor += tw
            col += 1
        z_cursor += tile_d
        row += 1

    for i in range(54):
        wx = rng.uniform(-6.1, 6.0)
        wz = rng.uniform(-5.25, -0.22)
        if min(abs(wx - px) for px in (-3.014, 0.0, 3.014)) < 1.18 and abs(wz + 2.345) < 1.62:
            continue
        is_foam = wz < -4.2 or wz > -0.58 or i % 4 == 0
        model.box(
            wx,
            0.072,
            wz,
            rng.uniform(0.32, 0.92),
            0.018,
            rng.uniform(0.05, 0.12),
            C_FOAM if is_foam else C_WATER_GLINT,
            "03_Enemy_Water_Currents",
            glow=(wz < -4.55 and i % 2 == 0),
        )

    for i in range(16):
        sx = -6.42 + i * 0.805
        model.box(
            sx,
            0.02,
            -0.14,
            0.77,
            0.095,
            0.24,
            C_STONE_LIGHT if i % 2 else C_MARBLE,
            "04_Shoreline_Quay",
        )
        model.box(sx + 0.04, 0.115, 0.04, 0.69, 0.035, 0.18, C_MARBLE_BRIGHT, "04_Shoreline_Quay")
        if i % 2 == 0:
            model.box(sx + 0.12, 0.145, 0.10, 0.52, 0.016, 0.05, C_GOLD, "04_Shoreline_Gold_Trim")
        foam_w = 0.46 + (i % 3) * 0.14
        model.box(
            sx + 0.06,
            0.078,
            -0.26 - (i % 2) * 0.08,
            foam_w,
            0.024,
            0.14,
            C_FOAM,
            "04_Shoreline_Foam",
        )

    for r_ring, col, w_ring, is_glow in [
        (1.18, C_BRONZE, 0.055, False),
        (0.96, C_GOLD, 0.04, False),
        (0.50, C_GLOW_GOLD, 0.032, True),
    ]:
        model.ring(0.0, 0.118, 0.0, r_ring, col, w_ring, "05_Covenant_Seal", glow=is_glow)
    for k in range(8):
        ang = k * math.tau / 8
        model.stroke(
            (math.cos(ang) * 0.22, 0.124, math.sin(ang) * 0.22),
            (math.cos(ang) * 0.90, 0.124, math.sin(ang) * 0.90),
            C_GOLD_BRIGHT if k % 2 == 0 else C_BRONZE,
            0.032,
            "05_Covenant_Seal",
            glow=(k % 2 == 0),
        )

    z_cursor = 0.20
    row = 0
    while z_cursor < 5.42:
        tile_d = 0.75
        d = min(tile_d - 0.028, 5.44 - z_cursor)
        if d <= 0.06:
            break
        stagger = 0.46 if row % 2 else 0.0
        x_cursor = -6.44
        col = 0
        while x_cursor < 6.42:
            tw = (0.94 + stagger) if col == 0 else 1.24
            w = min(tw - 0.028, 6.44 - x_cursor)
            if w > 0.06:
                cx = x_cursor + w * 0.5
                if abs(cx) < 1.32:
                    c = (C_MARBLE_BRIGHT, C_MARBLE, C_STONE_LIGHT)[(row + col) % 3]
                else:
                    c = (C_STONE_LIGHT, C_MARBLE, C_STONE, C_MARBLE_BRIGHT)[(row * 3 + col) % 4]
                h = 0.105 if (row + col) % 5 else 0.112
                model.box(x_cursor, 0.0, z_cursor, w, h, d, c, "06_Friendly_Marble_Land")
            x_cursor += tw
            col += 1
        z_cursor += tile_d
        row += 1

    for sx in (-1.38, 1.38):
        model.box(sx - 0.035, 0.112, 0.35, 0.07, 0.018, 4.95, C_GOLD, "06_Friendly_Gold_Inlay")
    for side in (-1, 1):
        ch_x = side * 5.25
        model.box(
            ch_x - 0.34,
            0.085,
            0.14,
            0.68,
            0.032,
            5.15,
            C_MARBLE_BRIGHT,
            "06_Friendly_Aqueduct_Trim",
        )
        model.box(
            ch_x - 0.20,
            0.095,
            0.10,
            0.40,
            0.026,
            5.22,
            C_WATER_SHALLOW,
            "06_Friendly_Aqueduct_Water",
        )
        model.box(
            ch_x - 0.08, 0.112, 0.16, 0.16, 0.014, 5.08, C_WATER_GLINT, "06_Friendly_Aqueduct_Water"
        )
        for rail_dx in (-0.31, 0.25):
            model.box(
                ch_x + rail_dx, 0.114, 0.18, 0.06, 0.016, 5.06, C_GOLD, "06_Friendly_Gold_Inlay"
            )
        for step_idx, step_z in enumerate((-4.85, -3.55, -2.35, -1.15)):
            lx = side * (5.38 if step_idx % 2 == 0 else 5.56)
            model.box(
                lx - 0.56,
                0.045,
                step_z - 0.36,
                1.12,
                0.055,
                0.72,
                C_MARBLE if step_idx % 2 == 0 else C_STONE_LIGHT,
                "03_Enemy_Flank_Spillways",
            )
            model.box(
                lx - 0.48,
                0.095,
                step_z - 0.26,
                0.96,
                0.022,
                0.52,
                C_FALL_BRIGHT,
                "03_Enemy_Flank_Spillways",
            )
            model.box(
                lx - side * 0.62 - 0.12,
                0.078,
                step_z - 0.32,
                0.24,
                0.026,
                0.64,
                C_FOAM_BRIGHT,
                "03_Enemy_Water_Currents",
                glow=(step_idx % 2 == 0),
            )
    for mx, mz in ((-5.75, 4.72), (5.72, 4.58), (-5.85, 0.85), (5.82, 0.92)):
        model.box(
            mx - 0.28, 0.108, mz - 0.20, 0.56, 0.026, 0.40, C_OLIVE_DARK, "06_Land_Moss_Seams"
        )
        model.box(mx - 0.15, 0.132, mz - 0.12, 0.30, 0.022, 0.24, C_OLIVE, "06_Land_Moss_Seams")

    for z in (-2.345, 2.345):
        is_enemy = z < 0
        base_col = C_STONE_LIGHT if is_enemy else C_STONE_DARK
        top_col = C_MARBLE if is_enemy else C_MARBLE_BRIGHT
        inlay_col = C_GLOW_CYAN if is_enemy else C_GLOW_GOLD
        for x in (-3.014, 0.0, 3.014):
            model.box(
                x - 1.12, 0.10, z - 1.54, 2.24, 0.09, 3.08, base_col, "Six_Grounded_Foundations"
            )
            model.box(
                x - 1.05, 0.19, z - 1.47, 2.10, 0.06, 2.94, top_col, "Six_Grounded_Foundations"
            )
            model.ring(x, 0.256, z, 0.52, C_GOLD, 0.032, "Revealed_Dais_Engraving")
            for sx in (-1, 1):
                for sz in (-1, 1):
                    model.box(
                        x + sx * 0.92 - 0.10,
                        0.254,
                        z + sz * 1.34 - 0.025,
                        0.20,
                        0.032,
                        0.05,
                        inlay_col,
                        "Dais_Corner_Inlay",
                        glow=True,
                    )
            if is_enemy:
                model.box(
                    x - 1.24,
                    -0.18,
                    z - 1.66,
                    2.48,
                    0.28,
                    3.32,
                    C_BED_STONE,
                    "Enemy_Water_Dais_Plinth",
                )
                for side_z in (-1.62, 1.62):
                    model.box(
                        x - 1.28,
                        0.078,
                        z + side_z - 0.08,
                        2.56,
                        0.032,
                        0.16,
                        C_FOAM_BRIGHT if side_z < 0 else C_FOAM,
                        "Enemy_Dais_Water_Foam",
                        glow=(side_z < 0),
                    )
                for side_x in (-1.20, 1.20):
                    model.box(
                        x + side_x - 0.08,
                        0.078,
                        z - 1.54,
                        0.16,
                        0.030,
                        3.08,
                        C_FOAM,
                        "Enemy_Dais_Water_Foam",
                    )

    for side in (-1, 1):
        for idx, z in enumerate(np.arange(0.25, 5.25, 0.72)):
            model.box(
                side * 6.56 - 0.18,
                0.0,
                float(z),
                0.36,
                0.26,
                0.66,
                C_STONE_LIGHT if idx % 2 else C_MARBLE,
                "Friendly_Land_Curb",
            )
            model.box(
                side * 6.56 - 0.14,
                0.26,
                float(z) + 0.04,
                0.28,
                0.07,
                0.58,
                C_MARBLE_BRIGHT,
                "Friendly_Land_Curb",
            )
            if idx % 2 == 0:
                model.box(
                    side * 6.56 - 0.10,
                    0.33,
                    float(z) + 0.20,
                    0.20,
                    0.26,
                    0.20,
                    C_MARBLE,
                    "Friendly_Land_Curb",
                )
                model.box(
                    side * 6.56 - 0.13,
                    0.59,
                    float(z) + 0.17,
                    0.26,
                    0.07,
                    0.26,
                    C_GOLD,
                    "Friendly_Land_Curb",
                )
        model.box(
            side * 6.56 - 0.08, 0.66, 0.35, 0.16, 0.07, 4.85, C_MARBLE_BRIGHT, "Friendly_Land_Curb"
        )
        model.box(side * 6.56 - 0.05, 0.73, 0.40, 0.10, 0.035, 4.75, C_GOLD, "Friendly_Land_Curb")
        for z in (-4.85, -3.55, -2.35, -1.15, -0.45):
            model.box(
                side * 6.62 - 0.24,
                -0.05,
                z - 0.24,
                0.48,
                0.28,
                0.48,
                C_MARBLE,
                "Water_Edge_Markers",
            )
            model.box(
                side * 6.62 - 0.20, 0.23, z - 0.20, 0.40, 0.06, 0.40, C_GOLD, "Water_Edge_Markers"
            )
            model.box(
                side * 6.62 - 0.12,
                0.29,
                z - 0.12,
                0.24,
                0.15,
                0.24,
                C_GLOW_CYAN,
                "Water_Edge_Markers",
                glow=True,
            )

    for idx, x in enumerate(np.arange(-6.2, 5.8, 0.90)):
        if abs(x + 0.45) < 2.25:
            continue
        model.box(
            float(x),
            0.0,
            5.44,
            0.82,
            0.20,
            0.30,
            C_STONE_LIGHT if idx % 2 else C_MARBLE,
            "Friendly_Land_Curb",
        )
        model.box(
            float(x) + 0.04, 0.20, 5.48, 0.74, 0.05, 0.22, C_MARBLE_BRIGHT, "Friendly_Land_Curb"
        )

    for cx_b in (-6.72, 6.72):
        model.box(cx_b - 0.32, 0.0, 5.48, 0.64, 0.30, 0.64, C_STONE, "Board_Corner_Bollards")
        model.box(cx_b - 0.23, 0.30, 5.57, 0.46, 0.42, 0.46, C_MARBLE, "Board_Corner_Bollards")
        model.box(cx_b - 0.26, 0.72, 5.54, 0.52, 0.10, 0.52, C_GOLD, "Board_Corner_Bollards")
        model.box(
            cx_b - 0.12,
            0.82,
            5.68,
            0.24,
            0.18,
            0.24,
            C_GLOW_GOLD,
            "Board_Corner_Bollards",
            glow=True,
        )


def build_north_firmament_cascade(b, rng):
    """Build two-tier northern sky-gate island and battle-camera-visible stepped triple waterfall."""
    floating_island_body(
        b, 0.0, 4.35, -7.85, 11.4, 3.2, 2.15, "North_Floating_Sanctuary_Island", rng
    )
    sacred_arch(b, 0.0, 4.55, -8.35, 3.65, 2.95, 0.64, "North_Firmament_Gate", axis="x")
    sacred_arch(b, -3.65, 4.55, -8.18, 2.25, 2.15, 0.52, "North_Firmament_Gate", axis="x")
    sacred_arch(b, 3.65, 4.55, -8.18, 2.25, 2.15, 0.52, "North_Firmament_Gate", axis="x")
    b(-5.10, 6.72, -8.60, 10.20, 0.26, 0.80, C_MARBLE_BRIGHT, "North_Firmament_Gate")
    b(-2.35, 7.48, -8.70, 4.70, 0.26, 0.86, C_MARBLE_BRIGHT, "North_Firmament_Gate")
    b(-2.00, 7.74, -8.56, 4.00, 0.14, 0.56, C_GOLD, "North_Firmament_Gate")
    b(-0.15, 7.88, -8.44, 0.30, 1.18, 0.22, C_GOLD_BRIGHT, "North_Firmament_Gate")
    b(-0.72, 8.42, -8.44, 1.44, 0.22, 0.22, C_GLOW_GOLD, "North_Firmament_Gate", glow=True)

    b(-5.05, 4.44, -7.60, 10.10, 0.16, 1.38, C_FALL_BRIGHT, "North_Sky_Basin", glow=True)
    for x_pier in (-2.45, 2.45, -5.20, 5.20):
        b(x_pier - 0.32, 4.35, -6.70, 0.64, 0.68, 0.88, C_MARBLE, "North_Sky_Spillways")
        b(x_pier - 0.22, 5.03, -6.54, 0.44, 0.14, 0.58, C_GOLD, "North_Sky_Spillways")

    waterfall_curtain(
        b,
        cx=0.0,
        top_y=4.48,
        bottom_y=1.18,
        cz=-6.75,
        width=4.55,
        thickness=0.72,
        group_water="North_Grand_Waterfall",
        group_foam="North_Waterfall_Foam",
        rng=rng,
        direction="south",
        foam_spread=0.85,
    )
    for side in (-1, 1):
        waterfall_curtain(
            b,
            cx=side * 3.92,
            top_y=4.42,
            bottom_y=1.02,
            cz=-6.68,
            width=2.15,
            thickness=0.62,
            group_water="North_Flank_Waterfalls",
            group_foam="North_Waterfall_Foam",
            rng=rng,
            direction="south",
            foam_spread=0.82,
        )

    b(-6.05, 0.24, -6.96, 12.10, 0.36, 0.86, C_STONE, "North_Lower_Cascade_Terrace")
    b(-5.85, 0.60, -6.92, 11.70, 0.34, 0.82, C_STONE_LIGHT, "North_Lower_Cascade_Terrace")
    b(-2.75, 0.94, -6.88, 5.50, 0.24, 0.80, C_MARBLE_BRIGHT, "North_Lower_Cascade_Terrace")
    b(-2.45, 1.14, -6.78, 4.90, 0.10, 0.68, C_WATER_GLINT, "North_Lower_Cascade_Terrace", glow=True)
    for side in (-1, 1):
        lx = side * 4.15
        b(lx - 1.55, 0.88, -6.86, 3.10, 0.20, 0.78, C_MARBLE, "North_Lower_Cascade_Terrace")
        b(
            lx - 1.32,
            1.04,
            -6.76,
            2.64,
            0.10,
            0.62,
            C_WATER_GLINT,
            "North_Lower_Cascade_Terrace",
            glow=True,
        )
    for x_pier in (-5.72, -2.62, 2.62, 5.72):
        b(
            x_pier - 0.26,
            0.10,
            -6.76,
            0.52,
            1.28,
            0.74,
            C_MARBLE_BRIGHT,
            "North_Lower_Cascade_Terrace",
        )
        b(x_pier - 0.20, 1.38, -6.68, 0.40, 0.10, 0.58, C_GOLD, "North_Lower_Cascade_Terrace")
        b(
            x_pier - 0.12,
            1.48,
            -6.50,
            0.24,
            0.16,
            0.24,
            C_GLOW_GOLD,
            "North_Lower_Cascade_Terrace",
            glow=True,
        )

    waterfall_curtain(
        b,
        cx=0.0,
        top_y=1.20,
        bottom_y=0.02,
        cz=-6.26,
        width=4.52,
        thickness=0.42,
        group_water="North_Lower_Grand_Cascade",
        group_foam="North_Waterfall_Foam",
        rng=rng,
        direction="south",
        foam_spread=0.42,
    )
    for side in (-1, 1):
        waterfall_curtain(
            b,
            cx=side * 4.16,
            top_y=1.08,
            bottom_y=0.02,
            cz=-6.24,
            width=2.32,
            thickness=0.38,
            group_water="North_Lower_Flank_Cascades",
            group_foam="North_Waterfall_Foam",
            rng=rng,
            direction="south",
            foam_spread=0.40,
        )

    halo_pivot = (0.0, 0.92, -5.62)
    add_halo_ring(
        b,
        halo_pivot[0],
        halo_pivot[1],
        halo_pivot[2],
        0.72,
        0.085,
        C_GOLD_BRIGHT,
        "Motion_Firmament_Halo_C",
        axis="z",
        glow=True,
        pivot=halo_pivot,
    )
    add_halo_ring(
        b,
        halo_pivot[0],
        halo_pivot[1],
        halo_pivot[2],
        0.46,
        0.060,
        C_GLOW_GOLD,
        "Motion_Firmament_Halo_C",
        axis="z",
        glow=True,
        pivot=halo_pivot,
    )


def build_west_wing(b, rng):
    """West wing: two-tier suspended waterfall pulled toward the battle edge & marble sanctuary terrace."""
    floating_island_body(b, -10.1, 4.20, -2.95, 4.1, 4.2, 1.95, "West_Suspended_Cliff_Island", rng)
    sacred_arch(b, -10.50, 4.40, -2.95, 2.45, 2.05, 0.54, "West_Sky_Aqueduct", axis="z")
    b(-10.80, 4.35, -4.30, 2.65, 0.24, 2.70, C_WATER_SHALLOW, "West_Sky_Aqueduct")
    b(-8.40, 4.24, -4.30, 0.48, 0.50, 0.48, C_MARBLE_BRIGHT, "West_Sky_Aqueduct")
    b(-8.40, 4.24, -1.62, 0.48, 0.50, 0.48, C_MARBLE_BRIGHT, "West_Sky_Aqueduct")
    b(-8.30, 4.74, -4.20, 0.28, 0.22, 0.28, C_GLOW_GOLD, "West_Sky_Aqueduct", glow=True)
    b(-8.30, 4.74, -1.52, 0.28, 0.22, 0.28, C_GLOW_GOLD, "West_Sky_Aqueduct", glow=True)

    floating_island_body(b, -8.45, 1.92, -2.55, 2.35, 2.95, 1.05, "West_Lower_Catch_Island", rng)
    b(-9.42, 2.10, -3.72, 1.98, 0.14, 2.34, C_WATER_GLINT, "West_Lower_Catch_Pool", glow=True)
    for dz in (-3.82, -1.28):
        b(-7.52, 1.98, dz - 0.20, 0.40, 0.42, 0.40, C_MARBLE_BRIGHT, "West_Lower_Catch_Pool")
        b(-7.44, 2.40, dz - 0.12, 0.24, 0.16, 0.24, C_GLOW_GOLD, "West_Lower_Catch_Pool", glow=True)

    waterfall_curtain(
        b,
        cx=-8.45,
        top_y=4.34,
        bottom_y=2.08,
        cz=-2.85,
        width=2.15,
        thickness=0.58,
        group_water="West_Grand_Suspended_Waterfall",
        group_foam="West_Waterfall_Foam",
        rng=rng,
        direction="east",
        foam_spread=0.85,
    )
    waterfall_curtain(
        b,
        cx=-7.48,
        top_y=2.10,
        bottom_y=0.02,
        cz=-2.55,
        width=2.25,
        thickness=0.42,
        group_water="West_Lower_Suspended_Waterfall",
        group_foam="West_Waterfall_Foam",
        rng=rng,
        direction="east",
        foam_spread=0.45,
    )

    halo_l = (-7.08, 2.10, -2.55)
    add_halo_ring(
        b,
        halo_l[0],
        halo_l[1],
        halo_l[2],
        0.86,
        0.085,
        C_GLOW_GOLD,
        "Motion_Firmament_Halo_L",
        axis="x",
        glow=True,
        pivot=halo_l,
    )

    spray_l = (-7.18, 0.24, -2.55)
    for k in range(8):
        ang = k * math.tau / 8
        b(
            spray_l[0] + math.cos(ang) * 0.42 - 0.14,
            spray_l[1] + (k % 2) * 0.09,
            spray_l[2] + math.sin(ang) * 1.18 - 0.14,
            0.28,
            0.14,
            0.28,
            C_FOAM_BRIGHT if k % 2 == 0 else C_FALL_BRIGHT,
            "Motion_Cascade_Spray_L",
            glow=(k % 2 == 0),
            pivot=spray_l,
        )

    b(-11.8, -0.05, -4.65, 3.6, 0.04, 3.8, C_WATER_DEEP, "West_Floating_Shadow_Pool")
    for rx, rz in ((-7.15, -4.65), (-7.05, -0.95), (-9.25, -5.85)):
        water_lantern(b, rx, 0.05, rz, 0.95, "West_Lake_Lanterns")
    marble_column(b, -7.25, -0.10, -5.10, 0.56, 1.55, "West_Submerged_Ruins", broken=True)
    marble_column(b, -12.6, -0.10, -5.45, 0.62, 1.95, "West_Submerged_Ruins", broken=True)

    for gx in range(5):
        for gz in range(5):
            tx = -12.9 + gx * 1.24
            tz = 0.24 + gz * 1.24
            col = (C_MARBLE, C_STONE_LIGHT, C_MARBLE_BRIGHT, C_STONE)[(gx + gz * 2) % 4]
            b(tx, 0.04, tz, 1.18, 0.16, 1.18, col, "West_Friendly_Terrace")
    b(-13.1, -0.04, -0.08, 6.65, 0.28, 0.34, C_MARBLE, "West_Shore_Wall")
    b(-13.0, 0.24, 0.04, 6.45, 0.06, 0.14, C_GOLD, "West_Shore_Wall")
    for fx in np.arange(-12.6, -6.8, 0.92):
        b(float(fx), 0.06, -0.32, 0.64, 0.03, 0.20, C_FOAM, "West_Shore_Foam")

    b(-9.85, 0.20, 1.85, 2.35, 0.22, 2.10, C_STONE_LIGHT, "West_Covenant_Altar")
    b(-9.55, 0.42, 2.10, 1.75, 0.18, 1.60, C_MARBLE_BRIGHT, "West_Covenant_Altar")
    b(-9.05, 0.60, 2.55, 0.78, 0.66, 0.68, C_MARBLE, "West_Covenant_Altar")
    b(-9.18, 1.26, 2.48, 1.04, 0.12, 0.82, C_GOLD, "West_Covenant_Altar")
    b(-9.06, 1.38, 2.56, 0.40, 0.07, 0.62, C_MARBLE_BRIGHT, "West_Covenant_Altar", glow=True)
    b(-8.62, 1.38, 2.56, 0.40, 0.07, 0.62, C_MARBLE_BRIGHT, "West_Covenant_Altar", glow=True)

    marble_column(b, -11.4, 0.20, 1.25, 0.56, 2.65, "West_Sanctuary_Colonnade")
    marble_column(b, -11.4, 0.20, 3.85, 0.56, 2.55, "West_Sanctuary_Colonnade")
    b(-11.78, 2.84, 0.90, 0.76, 0.26, 3.30, C_MARBLE_BRIGHT, "West_Sanctuary_Colonnade")
    b(-11.68, 3.10, 1.02, 0.56, 0.10, 3.06, C_GOLD, "West_Sanctuary_Colonnade")

    sacred_brazier(b, -7.35, 0.20, 1.05, 0.92, "West_Sanctuary_Braziers")
    sacred_brazier(b, -7.35, 0.20, 4.45, 0.92, "West_Sanctuary_Braziers")

    olive_tree(b, -12.35, 0.20, 5.25, 1.18, "West_Olive_Grove")
    olive_tree(b, -8.55, 0.20, 5.65, 0.95, "West_Olive_Grove")
    olive_tree(b, -12.45, 0.20, 2.55, 0.88, "West_Olive_Grove")


def build_east_wing(b, rng):
    """East wing: dramatic two-tier suspended double-cascade pulled closer & stepped pilgrim terrace."""
    floating_island_body(b, 10.25, 4.45, -3.35, 3.9, 3.8, 1.95, "East_Upper_Floating_Island", rng)
    sacred_arch(b, 10.55, 4.65, -3.35, 2.30, 2.02, 0.52, "East_Upper_Sky_Gate", axis="z")
    b(8.55, 4.55, -4.40, 2.55, 0.22, 2.15, C_FALL_BRIGHT, "East_Upper_Sky_Gate", glow=True)

    floating_island_body(b, 8.45, 1.92, -2.35, 2.35, 2.95, 1.05, "East_Lower_Catch_Island", rng)
    b(7.44, 2.10, -3.52, 1.98, 0.14, 2.34, C_WATER_GLINT, "East_Lower_Catch_Pool", glow=True)
    for dz in (-3.62, -1.08):
        b(7.12, 1.98, dz - 0.20, 0.40, 0.42, 0.40, C_MARBLE_BRIGHT, "East_Lower_Catch_Pool")
        b(7.20, 2.40, dz - 0.12, 0.24, 0.16, 0.24, C_GLOW_GOLD, "East_Lower_Catch_Pool", glow=True)

    waterfall_curtain(
        b,
        cx=8.52,
        top_y=4.58,
        bottom_y=2.08,
        cz=-2.95,
        width=1.85,
        thickness=0.56,
        group_water="East_Tier1_Suspended_Waterfall",
        group_foam="East_Waterfall_Foam",
        rng=rng,
        direction="west",
        foam_spread=0.85,
    )
    waterfall_curtain(
        b,
        cx=7.48,
        top_y=2.10,
        bottom_y=0.02,
        cz=-2.35,
        width=2.18,
        thickness=0.42,
        group_water="East_Tier2_Suspended_Waterfall",
        group_foam="East_Waterfall_Foam",
        rng=rng,
        direction="west",
        foam_spread=0.45,
    )
    waterfall_curtain(
        b,
        cx=10.20,
        top_y=4.50,
        bottom_y=0.02,
        cz=-1.68,
        width=1.30,
        thickness=0.50,
        group_water="East_Direct_Suspended_Waterfall",
        group_foam="East_Waterfall_Foam",
        rng=rng,
        direction="south",
        foam_spread=0.90,
    )

    halo_r = (7.08, 2.10, -2.35)
    add_halo_ring(
        b,
        halo_r[0],
        halo_r[1],
        halo_r[2],
        0.86,
        0.085,
        C_GLOW_GOLD,
        "Motion_Firmament_Halo_R",
        axis="x",
        glow=True,
        pivot=halo_r,
    )

    spray_r = (7.18, 0.24, -2.35)
    for k in range(8):
        ang = k * math.tau / 8
        b(
            spray_r[0] + math.cos(ang) * 0.42 - 0.14,
            spray_r[1] + (k % 2) * 0.09,
            spray_r[2] + math.sin(ang) * 1.15 - 0.14,
            0.28,
            0.14,
            0.28,
            C_FOAM_BRIGHT if k % 2 == 0 else C_FALL_BRIGHT,
            "Motion_Cascade_Spray_R",
            glow=(k % 2 == 0),
            pivot=spray_r,
        )

    for rx, rz in ((7.25, -4.75), (9.85, -0.82), (12.45, -0.92)):
        water_lantern(b, rx, 0.05, rz, 0.95, "East_Lake_Lanterns")
    marble_column(b, 7.35, -0.10, -5.25, 0.56, 1.48, "East_Submerged_Ruins", broken=True)
    b(8.95, -0.05, -4.65, 3.6, 0.04, 3.5, C_WATER_DEEP, "East_Floating_Shadow_Pool")

    for gx in range(5):
        for gz in range(5):
            tx = 6.72 + gx * 1.24
            tz = 0.24 + gz * 1.24
            col = (C_MARBLE_BRIGHT, C_MARBLE, C_STONE_LIGHT, C_STONE)[(gx * 2 + gz) % 4]
            b(tx, 0.04, tz, 1.18, 0.16, 1.18, col, "East_Friendly_Terrace")
    b(6.50, -0.04, -0.08, 6.65, 0.28, 0.34, C_MARBLE, "East_Shore_Wall")
    b(6.60, 0.24, 0.04, 6.45, 0.06, 0.14, C_GOLD, "East_Shore_Wall")
    for fx in np.arange(6.85, 12.6, 0.92):
        b(float(fx), 0.06, -0.32, 0.64, 0.03, 0.20, C_FOAM, "East_Shore_Foam")

    b(9.85, 0.20, 1.15, 2.75, 0.22, 4.10, C_STONE_LIGHT, "East_Sanctuary_Portico")
    b(10.10, 0.42, 1.38, 2.25, 0.16, 3.64, C_MARBLE_BRIGHT, "East_Sanctuary_Portico")
    for pz in (1.72, 3.20, 4.68):
        marble_column(b, 11.45, 0.58, pz, 0.54, 2.45, "East_Sanctuary_Portico")
    b(11.08, 3.02, 1.35, 0.78, 0.24, 3.72, C_MARBLE_BRIGHT, "East_Sanctuary_Portico")
    b(11.16, 3.26, 1.48, 0.62, 0.10, 3.46, C_GOLD, "East_Sanctuary_Portico")

    b(7.85, 0.20, 2.35, 1.65, 0.28, 1.65, C_MARBLE, "East_Sacred_Basin")
    b(8.02, 0.40, 2.52, 1.31, 0.12, 1.31, C_WATER_GLINT, "East_Sacred_Basin", glow=True)
    b(8.56, 0.46, 3.06, 0.24, 0.52, 0.24, C_MARBLE_BRIGHT, "East_Sacred_Basin")
    b(8.58, 0.98, 3.08, 0.20, 0.18, 0.20, C_GLOW_CYAN, "East_Sacred_Basin", glow=True)

    sacred_brazier(b, 7.35, 0.20, 1.05, 0.92, "East_Sanctuary_Braziers")
    sacred_brazier(b, 7.35, 0.20, 4.45, 0.92, "East_Sanctuary_Braziers")

    olive_tree(b, 12.25, 0.20, 5.45, 1.15, "East_Olive_Grove")
    olive_tree(b, 8.75, 0.20, 5.60, 0.92, "East_Olive_Grove")


def build_south_approach_and_outer_expanse(b, rng):
    """Build low foreground approach stairs (Z > 5.45) and vast outer lake / floating crags."""
    for step in range(4):
        z = 5.55 + step * 0.65
        h = max(0.06, 0.14 - step * 0.025)
        b(
            -2.45 - step * 0.18,
            0.0,
            z,
            4.90 + step * 0.36,
            h,
            0.60,
            C_MARBLE_BRIGHT if step % 2 == 0 else C_STONE_LIGHT,
            "South_Ceremonial_Stairs",
        )
    for side in (-1, 1):
        b(side * 2.95 - 0.35, 0.0, 5.75, 0.70, 0.42, 0.70, C_MARBLE, "South_Ceremonial_Stairs")
        b(
            side * 2.95 - 0.16,
            0.42,
            5.94,
            0.32,
            0.18,
            0.32,
            C_GLOW_GOLD,
            "South_Ceremonial_Stairs",
            glow=True,
        )

    for gx in range(-12, 12):
        for gz in range(4, 10):
            px = gx * 1.85
            pz = 0.25 + gz * 1.48
            if abs(px) < 6.5 and pz < 5.75:
                continue
            col = (C_STONE_LIGHT, C_STONE, C_MARBLE, C_STONE_DARK)[(gx * 3 + gz) % 4]
            b(px, 0.0, pz, 1.76, 0.08, 1.40, col, "Outer_Land_Paving")

    for sx in (-10.8, -5.8, 5.8, 10.8):
        b(sx - 1.35, 0.08, 7.65, 2.70, 0.24, 0.46, C_MARBLE, "South_Low_Parapet")
        b(sx - 1.25, 0.32, 7.72, 2.50, 0.06, 0.32, C_GOLD, "South_Low_Parapet")
    for tx, tz in ((-15.2, 3.4), (-16.8, 6.2), (15.4, 3.6), (17.0, 6.4)):
        olive_tree(b, tx, 0.08, tz, 1.15, "Outer_Olive_Trees")

    for cx, cz, top_y, width in (
        (-16.8, -6.2, 5.6, 3.8),
        (-21.5, -2.5, 4.8, 3.4),
        (16.8, -6.4, 5.8, 3.8),
        (21.6, -2.2, 4.9, 3.4),
        (-10.5, -11.8, 6.6, 4.6),
        (10.5, -11.8, 6.6, 4.6),
    ):
        floating_island_body(b, cx, top_y, cz, width, 3.2, 2.2, "Outer_Floating_Crags", rng)
        waterfall_curtain(
            b,
            cx=cx,
            top_y=top_y + 0.05,
            bottom_y=0.02,
            cz=cz + 1.42,
            width=width * 0.56,
            thickness=0.58,
            group_water="Outer_Distant_Waterfalls",
            group_foam="Outer_Distant_Foam",
            rng=rng,
            direction="south",
            foam_spread=1.0,
        )

    for i in range(75):
        wx = rng.uniform(-26.5, 26.5)
        wz = rng.uniform(-17.5, -0.45)
        if abs(wx) < 6.5 and wz > -5.5:
            continue
        b(
            wx,
            0.03,
            wz,
            rng.uniform(0.55, 1.65),
            0.02,
            rng.uniform(0.08, 0.18),
            C_WATER_GLINT if i % 2 == 0 else C_WATER_SHALLOW,
            "Outer_Lake_Glints",
        )

    for side in (-1, 1):
        for k in range(5):
            cx = side * (16.5 + k * 2.4)
            cz = -8.5 + k * 3.8
            b(
                cx - 1.4,
                -0.18 + (k % 2) * 0.25,
                cz - 0.8,
                2.8,
                0.28,
                1.6,
                C_CLOUD,
                "Outer_Firmament_Clouds",
            )


def build_battlefield(sync_demo=False):
    rng = random.Random(777)
    model = Model("Wanxiang_Firmament_Cascade", cards=True)
    build_battle_floor(model, rng)

    def b(x, y, z, w, h, d, color, group, glow=False, pivot=None):
        safe_prop_box(model, x, y, z, w, h, d, color, group, glow, pivot)

    build_north_firmament_cascade(b, rng)
    build_west_wing(b, rng)
    build_east_wing(b, rng)
    build_south_approach_and_outer_expanse(b, rng)

    write_glb_to_targets(
        model,
        f"{ASSET}.glb",
        metadata={
            "biome": ASSET,
            "titleZh": TITLE_ZH,
            "motionNodes": MOTIONS,
            "peripheryLayout": {
                "mode": "authored-large",
                "mirroredRight": False,
                "zones": [
                    "north-firmament-gate-cascade",
                    "west-suspended-waterfall",
                    "west-covenant-altar-terrace",
                    "east-two-tier-suspended-cascade",
                    "east-sanctuary-portico",
                    "south-ceremonial-stairs",
                    "outer-firmament-crags",
                ],
                "bounds": {"x": 29.0, "z": 20.0},
                "uniqueSpan": [24.0, 32.0],
                "boxes": len(model.boxes),
            },
        },
        sync_demo=sync_demo,
    )


def build_preview(sync_demo=False):
    """Build an expressive miniature diorama: southern white land, northern lake, floating sky waterfall."""
    rng = random.Random(7771)
    model = Model("Wanxiang_Firmament_Cascade_Preview")
    b = model.box

    for col in range(-9, 10):
        for row in range(-7, 8):
            dist = math.hypot(col * 0.92, row * 1.05)
            if dist > 8.6:
                continue
            x, z = col * 0.34, row * 0.34
            depth = max(0.32, (1.0 - (dist / 9.2) ** 1.6) * 1.25) + (abs(col + row) % 2) * 0.08
            b(
                x - 0.17,
                -depth,
                z - 0.17,
                0.34,
                depth,
                0.34,
                C_CLIFF_MID if dist > 5.8 else C_CLIFF_LIGHT,
                "Miniature_Plinth",
            )
            if row >= 0:
                color = (C_MARBLE, C_MARBLE_BRIGHT, C_STONE_LIGHT)[(col + row) % 3]
                b(x - 0.165, 0.0, z - 0.165, 0.33, 0.14, 0.33, color, "Preview_Friendly_Land")
            else:
                color = (C_WATER_DEEP, C_WATER_MID, C_WATER_CLEAR, C_WATER_SHALLOW)[
                    (col * 2 + row) % 4
                ]
                b(x - 0.165, 0.0, z - 0.165, 0.33, 0.09, 0.33, color, "Preview_Enemy_Water")

    b(-2.72, 0.08, -0.10, 5.44, 0.10, 0.24, C_MARBLE_BRIGHT, "Preview_Shoreline")
    b(-2.50, 0.18, -0.02, 5.00, 0.03, 0.08, C_GOLD, "Preview_Shoreline")
    for k in range(7):
        b(-2.30 + k * 0.72, 0.09, -0.26, 0.44, 0.03, 0.14, C_FOAM_BRIGHT, "Preview_Shoreline")

    for step in range(3):
        b(
            -0.95,
            0.14,
            1.45 + step * 0.28,
            1.90,
            0.12 - step * 0.03,
            0.26,
            C_MARBLE_BRIGHT,
            "Preview_Land_Stairs",
        )
    sacred_brazier(b, -1.65, 0.14, 0.82, 0.56, "Preview_Sanctuary_Props")
    sacred_brazier(b, 1.65, 0.14, 0.82, 0.56, "Preview_Sanctuary_Props")
    olive_tree(b, -2.10, 0.14, 1.32, 0.65, "Preview_Olive_Trees")
    olive_tree(b, 2.05, 0.14, 1.25, 0.60, "Preview_Olive_Trees")

    floating_island_body(b, 0.0, 1.98, -1.42, 3.55, 1.48, 0.80, "Preview_Floating_Island", rng)
    sacred_arch(b, 0.0, 2.16, -1.62, 1.72, 1.06, 0.34, "Preview_Firmament_Gate", axis="x")
    b(-1.26, 3.22, -1.79, 2.52, 0.13, 0.38, C_MARBLE_BRIGHT, "Preview_Firmament_Gate")
    b(-1.10, 3.35, -1.72, 2.20, 0.06, 0.24, C_GOLD, "Preview_Firmament_Gate")
    b(-0.07, 3.41, -1.65, 0.14, 0.42, 0.10, C_GOLD_BRIGHT, "Preview_Firmament_Gate")
    b(-0.28, 3.60, -1.65, 0.56, 0.10, 0.10, C_GLOW_GOLD, "Preview_Firmament_Gate", glow=True)

    waterfall_curtain(
        b,
        cx=0.0,
        top_y=2.08,
        bottom_y=0.09,
        cz=-0.84,
        width=1.62,
        thickness=0.36,
        group_water="Preview_Suspended_Waterfall",
        group_foam="Preview_Waterfall_Foam",
        rng=rng,
        direction="south",
        foam_spread=0.78,
    )

    floating_island_body(
        b, 1.88, 1.44, -1.04, 1.28, 1.04, 0.54, "Preview_Side_Floating_Island", rng
    )
    waterfall_curtain(
        b,
        cx=1.32,
        top_y=1.50,
        bottom_y=0.09,
        cz=-0.92,
        width=0.66,
        thickness=0.26,
        group_water="Preview_Suspended_Waterfall",
        group_foam="Preview_Waterfall_Foam",
        rng=rng,
        direction="west",
        foam_spread=0.55,
    )

    add_halo_ring(
        b, 0.0, 1.22, -0.60, 0.62, 0.060, C_GLOW_GOLD, "Preview_Firmament_Halo", axis="z", glow=True
    )

    write_glb_to_targets(
        model,
        f"preview-{ASSET}.glb",
        metadata={"biome": ASSET, "titleZh": TITLE_ZH, "suspendedWaterfall": True},
        sync_demo=sync_demo,
    )


def main():
    parser = argparse.ArgumentParser(
        description="Build Firmament Cascade voxel battlefield & miniature."
    )
    parser.add_argument(
        "--sync-demo",
        action="store_true",
        help="Also copy generated GLBs into 万象酒馆-Demo/assets/.",
    )
    args = parser.parse_args()
    build_battlefield(sync_demo=args.sync_demo)
    build_preview(sync_demo=args.sync_demo)


if __name__ == "__main__":
    main()
