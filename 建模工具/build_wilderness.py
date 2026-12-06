"""Build the Wilderness (晴风旷野) 3D voxel battlefield and floating miniature diorama preview."""

import math
import random

import numpy as np

from build_realms import Model

PALETTE = {
    "bedrock": ["383126", "43392c", "4d4131"],
    "turf": ["5f7d42", "6b8a49", "779651", "85a15a", "92ab63"],
    "meadow": ["536e3a", "658446", "74944f", "88a45e"],
    "road": ["9e855e", "ad9269", "bc9f74", "c7ab80", "8c7451"],
    "rut": ["786245", "856d4d"],
    "stone": ["777469", "8c887a", "a29c8b", "b7b09d", "c8c0ac"],
    "relic_ivory": ["dcd5c3", "ebe4d3", "f5eedc"],
    "relic_gold": ["cfa658", "e5be6c", "f6d98a"],
    "wood": ["523e29", "664d33", "7a5d3e", "8e6e4b"],
    "bark": ["4c3926", "5e462f", "6e5338"],
    "leaf": ["3b5c34", "4a6e3d", "5c8248", "6f9552", "85a75f"],
    "flower_white": ["f4efdd", "fff9e8"],
    "flower_gold": ["f3cd67", "ffdf86"],
    "flower_blue": ["88b7d9", "a8d1ee"],
    "banner": ["b84b44", "d56758", "e8c16f"],
    "stream": ["45858c", "579aa1", "6db0b5", "9cd1cf"],
}


def safe_prop_box(model, x, y, z, w, h, d, color, group, glow=False, pivot=None):
    """Place peripheral props while keeping the central [-6.25, 6.25] x [-5.25, 5.25] arena clear."""
    if x < 6.25 and x + w > -6.25 and z < 5.25 and z + d > -5.25:
        raise ValueError(
            f"Peripheral group {group} intruded into central card zone: {(x, y, z, w, h, d)}"
        )
    model.box(x, y, z, w, h, d, color, group, glow=glow, pivot=pivot)


def in_card_footprint(x, z, pad_x=1.22, pad_z=1.64):
    return (
        min(abs(x - cx) for cx in (-3.014, 0.0, 3.014)) < pad_x
        and min(abs(z - cz) for cz in (-2.345, 2.345)) < pad_z
    )


def road_center(z):
    return 1.35 * math.sin(z * 0.36) + 0.35 * math.cos(z * 0.19)


def build_central_board(model, rng):
    # Deep bedrock slab and wide outer sun-warmed meadow ground
    model.box(-24.0, -0.56, -18.0, 48.0, 0.52, 36.0, "383126", "00_Deep_Earth_Bedrock")
    model.box(-23.6, -0.04, -17.6, 47.2, 0.04, 35.2, "688547", "01_Outer_Meadow_Floor")

    # Central tiled turf mosaic across [-6.45, 6.45] x [-5.45, 5.45]
    # North side (enemy): sun-baked windward grass & weathered ancient paving
    # South side (friendly): lush wildflower meadow with wagon trail
    tile = 0.64
    for row, z_start in enumerate(np.arange(-5.44, 5.40, tile)):
        zz = float(z_start)
        d = min(tile - 0.025, 5.44 - zz)
        if d <= 0.08:
            continue
        for col, x_start in enumerate(np.arange(-6.44, 6.40, tile)):
            xx = float(x_start)
            w = min(tile - 0.025, 6.44 - xx)
            if w <= 0.08:
                continue
            cx = xx + w * 0.5
            cz = zz + d * 0.5
            dist_road = abs(cx - road_center(cz))
            if dist_road < 1.05:
                # Dirt carriage road with subtle dual wagon ruts
                is_rut = 0.36 < dist_road < 0.64
                color = rng.choice(PALETTE["rut"] if is_rut else PALETTE["road"])
                h = 0.092 if is_rut else 0.102
                group = "02_Winding_Dirt_Road_Floor"
            elif dist_road < 1.48 and (row + col) % 2 == 0:
                color = rng.choice(["8e7d5b", "7d8c52", "9f8b63"])
                h = 0.099
                group = "03_Road_Verge_Floor"
            else:
                palette = PALETTE["turf"] if cz >= 0 else PALETTE["meadow"]
                color = palette[(row * 5 + col * 3 + rng.randint(0, 1)) % len(palette)]
                h = 0.100 + ((row + col) % 3) * 0.004
                group = "01_Grassy_Turf_Floor"
            model.box(xx, 0.0, zz, w, h, d, color, group)

            # Scattered pebbles, clover tufts, and tiny meadow blossoms outside card footprints
            if not in_card_footprint(cx, cz) and math.hypot(cx, cz) > 1.15:
                roll = rng.random()
                if dist_road < 1.15 and roll < 0.22:
                    model.box(
                        cx - 0.08,
                        0.103,
                        cz - 0.07,
                        rng.uniform(0.10, 0.22),
                        0.018,
                        rng.uniform(0.09, 0.18),
                        rng.choice(PALETTE["stone"]),
                        "04_Road_Pebbles_Floor",
                    )
                elif dist_road >= 1.25 and roll < 0.32:
                    model.box(
                        cx - 0.12,
                        0.105,
                        cz - 0.10,
                        0.16,
                        0.028,
                        0.16,
                        rng.choice(PALETTE["turf"]),
                        "05_Meadow_Tufts_Floor",
                    )
                    if roll < 0.14:
                        flower_pal = rng.choice(
                            [
                                PALETTE["flower_white"],
                                PALETTE["flower_gold"],
                                PALETTE["flower_blue"],
                            ]
                        )
                        model.box(
                            cx - 0.04,
                            0.132,
                            cz - 0.04,
                            0.085,
                            0.025,
                            0.085,
                            rng.choice(flower_pal),
                            "05_Meadow_Blossoms_Floor",
                        )

    # Central sunken Sun-Compass Relic Medallion at (0, 0) echoing Hil / Reliclight motifs
    for r_ring, col, width in [
        (0.92, "8f8a7c", 0.055),
        (0.68, "dcd5c3", 0.045),
        (0.42, "cfa658", 0.036),
    ]:
        model.ring(0.0, 0.108, 0.0, r_ring, col, width, "06_Sun_Compass_Medallion")
    for k in range(8):
        ang = k * math.tau / 8
        inner = 0.24
        outer = 0.86 if k % 2 == 0 else 0.62
        model.stroke(
            (math.cos(ang) * inner, 0.122, math.sin(ang) * inner),
            (math.cos(ang) * outer, 0.122, math.sin(ang) * outer),
            "e5be6c" if k % 2 == 0 else "c8c0ac",
            0.036,
            "06_Sun_Compass_Rays",
            glow=(k % 2 == 0),
        )
    model.box(-0.14, 0.112, -0.14, 0.28, 0.032, 0.28, "ebe4d3", "06_Sun_Compass_Core")
    model.box(-0.07, 0.144, -0.07, 0.14, 0.022, 0.14, "f6d98a", "06_Sun_Compass_Core", glow=True)

    # Six grounded card foundations with weathered star-stone plinths & golden corner inlays
    for z in (-2.345, 2.345):
        base_col = "5c574b" if z < 0 else "695b46"
        top_col = "8b8677" if z < 0 else "a3977f"
        inlay_col = "e5be6c" if z < 0 else "f4e4b2"
        for x in (-3.014, 0.0, 3.014):
            model.box(
                x - 1.12, 0.10, z - 1.54, 2.24, 0.09, 3.08, base_col, "Six_Grounded_Foundations"
            )
            model.box(
                x - 1.04, 0.19, z - 1.46, 2.08, 0.06, 2.92, top_col, "Six_Grounded_Foundations"
            )
            model.ring(x, 0.255, z, 0.54, "dcd5c3", 0.034, "Revealed_Dais_Engraving")
            for k in range(4):
                ang = k * math.tau / 4 + math.pi / 4
                model.stroke(
                    (x + math.cos(ang) * 0.22, 0.256, z + math.sin(ang) * 0.22),
                    (x + math.cos(ang) * 0.52, 0.256, z + math.sin(ang) * 0.52),
                    "cfa658",
                    0.028,
                    "Revealed_Dais_Engraving",
                )
            for sx in (-1, 1):
                for sz in (-1, 1):
                    model.box(
                        x + sx * 0.92 - 0.11,
                        0.252,
                        z + sz * 1.34 - 0.025,
                        0.22,
                        0.032,
                        0.05,
                        inlay_col,
                        "Dais_Corner_Inlay",
                        glow=(z < 0),
                    )

    # Low stone boundary markers & wild grass verge flanking the 12.9 x 10.9 combat zone
    for side in (-1, 1):
        for z in np.arange(-5.3, 5.3, 0.72):
            zz = float(z)
            model.box(
                side * 6.58 - 0.13,
                0.0,
                zz,
                0.26,
                0.15 + (int(abs(zz) * 2) % 2) * 0.05,
                0.56,
                rng.choice(["7a776a", "8f8a7b", "6b7e48"]),
                "Board_Border_Curb",
            )


def build_voxel_oak(model, rng, cx, cz, height, canopy_r, group, b):
    """Build a multi-layered voxel oak with flared roots, textured trunk, and organic canopy."""
    # Flared roots
    for dx, dz in ((-0.42, 0), (0.42, 0), (0, -0.42), (0, 0.42)):
        b(cx + dx - 0.16, 0.0, cz + dz - 0.16, 0.32, 0.28, 0.32, rng.choice(PALETTE["bark"]), group)
    # Tapered trunk with slight lean
    steps = max(6, int(height / 0.32))
    for i in range(steps):
        t = i / max(1, steps - 1)
        w = 0.56 - t * 0.18
        lean_x = math.sin(t * 1.5) * 0.14
        b(
            cx - w / 2 + lean_x,
            0.12 + i * (height / steps),
            cz - w / 2,
            w,
            height / steps + 0.05,
            w,
            PALETTE["bark"][i % len(PALETTE["bark"])],
            group,
        )
    # Layered billowing crown clusters
    crown_y = height + 0.1
    clusters = [
        (0.0, 0.35, 0.0, canopy_r * 1.05, canopy_r * 0.68),
        (-canopy_r * 0.55, 0.05, -canopy_r * 0.32, canopy_r * 0.72, canopy_r * 0.52),
        (canopy_r * 0.58, 0.10, -canopy_r * 0.25, canopy_r * 0.74, canopy_r * 0.54),
        (-canopy_r * 0.38, 0.02, canopy_r * 0.52, canopy_r * 0.68, canopy_r * 0.50),
        (canopy_r * 0.44, 0.14, canopy_r * 0.46, canopy_r * 0.70, canopy_r * 0.48),
        (0.0, 0.78, 0.0, canopy_r * 0.62, canopy_r * 0.42),
    ]
    for ox, oy, oz, rad, h_rad in clusters:
        for layer in range(3):
            lt = layer / 2.0
            span = rad * (1.0 - abs(lt - 0.4) * 0.45)
            ly = crown_y + oy + (layer - 1) * (h_rad * 0.52)
            col = PALETTE["leaf"][min(len(PALETTE["leaf"]) - 1, layer + rng.randint(0, 2))]
            b(
                cx + ox - span / 2,
                ly,
                cz + oz - span / 2,
                span,
                h_rad * 0.62,
                span,
                col,
                group,
            )


def build_reliclight_ruin(model, rng, cx, cz, b):
    """North horizon sun-archway and fallen Reliclight obelisks (ivory, obsidian, gold)."""
    # Stepped ancient plinth along north horizon (z in [-9.6, -6.9])
    b(cx - 4.8, 0.0, cz - 1.35, 9.6, 0.34, 2.7, "6e6b61", "North_Relic_Plinth")
    b(cx - 4.3, 0.34, cz - 1.1, 8.6, 0.22, 2.2, "8a8577", "North_Relic_Plinth")

    # Twin weathered Reliclight star-pillars framing the north road
    for side in (-1, 1):
        px = cx + side * 2.55
        b(px - 0.58, 0.56, cz - 0.58, 1.16, 0.34, 1.16, "a49d8c", "Landmark_Wilderness_Crossroads")
        pillar_h = 3.2 if side < 0 else 2.45
        tiers = int(pillar_h / 0.32)
        for t in range(tiers):
            w = 0.74 if t % 3 else 0.82
            col = "dcd5c3" if t % 2 == 0 else "b7b09d"
            b(
                px - w / 2,
                0.90 + t * 0.32,
                cz - w / 2,
                w,
                0.30,
                w,
                col,
                "Landmark_Wilderness_Crossroads",
            )
            # Embedded golden star-line strip on front face
            if 1 <= t <= tiers - 2:
                b(
                    px - 0.08,
                    0.94 + t * 0.32,
                    cz + w / 2 - 0.02,
                    0.16,
                    0.22,
                    0.06,
                    "e5be6c",
                    "Relic_Star_Inlay",
                    glow=True,
                )
        b(
            px - 0.52,
            0.90 + tiers * 0.32,
            cz - 0.52,
            1.04,
            0.24,
            1.04,
            "ebe4d3",
            "Landmark_Wilderness_Crossroads",
        )

    # Broken lintel spanning from the left pillar partway across the arch
    for i in range(9):
        lx = cx - 2.95 + i * 0.52
        ly = 4.18 + (0.14 if 2 <= i <= 5 else 0.0)
        b(
            lx,
            ly,
            cz - 0.46,
            0.48,
            0.38,
            0.92,
            "dcd5c3" if i % 2 == 0 else "c8c0ac",
            "Landmark_Wilderness_Crossroads",
        )
    # Floating golden star-keystone fragment caught in mild resonance
    b(cx - 0.22, 4.35, cz - 0.22, 0.44, 0.44, 0.44, "f6d98a", "Relic_Keystone", glow=True)

    # Fallen broken pillar segments & half-buried relic plates on the north ridge
    for fx, fz, fw, fh, fd in [
        (cx + 3.9, cz + 0.55, 1.35, 0.58, 0.66),
        (cx + 5.1, cz - 0.45, 0.88, 0.46, 0.72),
        (cx - 4.4, cz + 0.4, 1.05, 0.52, 0.64),
    ]:
        b(fx, 0.02, fz, fw, fh, fd, rng.choice(PALETTE["stone"]), "North_Fallen_Columns")
        b(fx + 0.14, fh + 0.02, fz + 0.14, fw * 0.6, 0.10, fd * 0.6, "688547", "North_Moss_Cap")


def build_west_knoll_and_windmill_vane(model, rng, b):
    """West sunlit knoll with terraced grass hill, ancient oak, stone cairn, and wind vane."""
    # Stepped meadow knoll
    b(-14.8, 0.0, -7.8, 7.2, 0.42, 14.8, "5f7d42", "West_Meadow_Knoll")
    b(-14.2, 0.42, -6.2, 5.8, 0.46, 11.4, "6d8b4a", "West_Meadow_Knoll")
    b(-13.4, 0.88, -4.4, 4.4, 0.44, 7.6, "7a9952", "West_Meadow_Knoll")

    # Iconic gnarled oak tree on the knoll + flanking young oaks
    build_voxel_oak(model, rng, -10.8, -1.2, 3.2, 2.35, "West_Knoll_Oak", b)
    build_voxel_oak(model, rng, -11.6, 5.8, 2.5, 1.75, "West_Knoll_Oak", b)
    build_voxel_oak(model, rng, -9.8, -6.8, 2.4, 1.68, "West_Knoll_Oak", b)

    # Low dry-stone shepherd wall along x = -7.35
    for idx, wz in enumerate(np.arange(-5.4, 5.6, 0.78)):
        zz = float(wz)
        if -0.9 < zz < 0.9:
            continue
        wh = 0.44 + (idx % 3) * 0.12
        b(-7.42, 0.0, zz, 0.42, wh, 0.72, rng.choice(PALETTE["stone"]), "West_Shepherd_Wall")
        if idx % 2 == 0:
            b(-7.38, wh, zz + 0.12, 0.34, 0.12, 0.42, "769650", "West_Shepherd_Wall")

    # Wooden traveler's weathervane / wind-mill marker on the west knoll
    vx, vz = -8.65, -2.65
    b(vx - 0.34, 0.42, vz - 0.34, 0.68, 0.56, 0.68, "8c887a", "West_Weathervane_Base")
    b(vx - 0.11, 0.98, vz - 0.11, 0.22, 2.25, 0.22, "664d33", "West_Weathervane_Post")
    vane_pivot = (vx, 3.25, vz)
    b(
        vx - 0.10,
        3.15,
        vz - 0.10,
        0.20,
        0.22,
        0.20,
        "cfa658",
        "Motion_Wilderness_Weathervane",
        pivot=vane_pivot,
    )
    b(
        vx - 0.85,
        3.22,
        vz - 0.05,
        1.70,
        0.09,
        0.10,
        "e5be6c",
        "Motion_Wilderness_Weathervane",
        pivot=vane_pivot,
    )
    b(
        vx - 0.92,
        3.16,
        vz - 0.06,
        0.34,
        0.22,
        0.12,
        "b84b44",
        "Motion_Wilderness_Weathervane",
        pivot=vane_pivot,
    )
    b(
        vx + 0.64,
        3.19,
        vz - 0.09,
        0.26,
        0.16,
        0.18,
        "f6d98a",
        "Motion_Wilderness_Weathervane",
        glow=True,
        pivot=vane_pivot,
    )

    # Roadside stone boulders & wildflower patches on the west side
    for bx, bz, bw, bh, bd in [
        (-8.1, 2.8, 0.95, 0.62, 0.84),
        (-8.6, 3.4, 0.64, 0.44, 0.58),
        (-7.9, -4.8, 0.88, 0.54, 0.76),
    ]:
        b(bx, 0.0, bz, bw, bh, bd, rng.choice(PALETTE["stone"]), "West_Knoll_Boulders")


def build_east_grove_brook_and_camp(model, rng, b):
    """East sunlit grove with clear brook, timber footbridge, milestone, campfire, and fluttering banner."""
    # Clear wilderness brook curving along x in [8.2, 10.4]
    for z in np.arange(-10.5, 10.5, 0.55):
        zz = float(z)
        stream_x = 9.15 + math.sin(zz * 0.28) * 0.72
        b(stream_x - 0.85, -0.02, zz, 1.70, 0.07, 0.56, rng.choice(PALETTE["stream"]), "East_Brook")
        if rng.random() < 0.45:
            b(
                stream_x - 0.45 + rng.uniform(0, 0.7),
                0.055,
                zz + 0.12,
                0.32,
                0.016,
                0.08,
                "cbe9e6",
                "East_Brook_Ripples",
            )
        # Riverbank stones
        for bank_side in (-1, 1):
            bx = stream_x + bank_side * 0.96
            if bx < 6.45:
                continue
            b(
                bx,
                0.0,
                zz,
                0.34,
                0.18 + rng.uniform(0, 0.14),
                0.48,
                rng.choice(PALETTE["stone"]),
                "East_Brook_Banks",
            )

    # Arched timber footbridge crossing the brook around z = 1.6
    for i in range(9):
        px = 7.85 + i * 0.34
        arch_y = 0.24 + math.sin((i / 8.0) * math.pi) * 0.28
        b(
            px,
            arch_y,
            0.85,
            0.30,
            0.12,
            1.75,
            PALETTE["wood"][i % len(PALETTE["wood"])],
            "East_Footbridge",
        )
    for post_x in (8.0, 9.25, 10.5):
        for post_z in (0.88, 2.48):
            b(post_x, 0.15, post_z, 0.14, 0.95, 0.14, "523e29", "East_Footbridge_Rail")
    for post_z in (0.90, 2.50):
        b(8.0, 0.95, post_z, 2.64, 0.10, 0.10, "7a5d3e", "East_Footbridge_Rail")

    # Starbell crossroads signpost, carved milestone, and traveler's banner at (7.45, 4.1)
    sx, sz = 7.82, 4.25
    b(sx - 0.22, 0.0, sz - 0.22, 0.44, 0.24, 0.44, "8c887a", "Roadside_Signpost_Milepost")
    b(sx - 0.09, 0.24, sz - 0.09, 0.18, 2.38, 0.18, "664d33", "Roadside_Signpost_Milepost")
    b(sx - 0.06, 1.92, sz - 0.14, 1.38, 0.24, 0.28, "8e6e4b", "Roadside_Signpost_Milepost")
    b(sx - 1.05, 1.56, sz - 0.14, 1.18, 0.22, 0.26, "7a5d3e", "Roadside_Signpost_Milepost")
    # Engraved stone milestone beside signpost
    mx, mz = 8.45, 5.15
    b(mx - 0.36, 0.0, mz - 0.28, 0.72, 1.24, 0.56, "a29c8b", "Roadside_Signpost_Milepost")
    b(mx - 0.28, 1.24, mz - 0.22, 0.56, 0.22, 0.44, "c8c0ac", "Roadside_Signpost_Milepost")
    b(mx - 0.08, 0.56, mz + 0.26, 0.16, 0.48, 0.05, "e5be6c", "Milepost_Crest", glow=True)

    # Animated Starbell traveler's pennant banner (Motion_Wilderness_Banner)
    bx, bz = 7.45, -3.95
    b(bx - 0.16, 0.0, bz - 0.16, 0.32, 0.28, 0.32, "8c887a", "Banner_Base")
    b(bx - 0.08, 0.28, bz - 0.08, 0.16, 2.72, 0.16, "664d33", "Banner_Pole")
    b(bx - 0.12, 2.94, bz - 0.12, 0.24, 0.22, 0.24, "e5be6c", "Banner_Finial", glow=True)
    banner_pivot = (bx + 0.08, 2.55, bz)
    for seg in range(5):
        b(
            bx + 0.08 + seg * 0.24,
            2.18 - seg * 0.03,
            bz - 0.04,
            0.25,
            0.66 - seg * 0.07,
            0.08,
            PALETTE["banner"][seg % 2],
            "Motion_Wilderness_Banner",
            pivot=banner_pivot,
        )
    b(
        bx + 0.26,
        2.36,
        bz - 0.05,
        0.26,
        0.26,
        0.10,
        "f6d98a",
        "Motion_Wilderness_Banner",
        glow=True,
        pivot=banner_pivot,
    )

    # Warm wayside camp: stone ring campfire, supply crate, and wooden bench
    fx, fz = 7.95, -1.65
    for k in range(8):
        a = k * math.tau / 8
        b(
            fx + math.cos(a) * 0.42 - 0.11,
            0.0,
            fz + math.sin(a) * 0.42 - 0.11,
            0.22,
            0.18,
            0.22,
            rng.choice(PALETTE["stone"]),
            "Wayside_Campfire_Ring",
        )
    b(fx - 0.24, 0.04, fz - 0.08, 0.48, 0.11, 0.16, "523e29", "Wayside_Campfire_Logs")
    b(fx - 0.08, 0.04, fz - 0.24, 0.16, 0.11, 0.48, "664d33", "Wayside_Campfire_Logs")
    for idx, (fw, fh, col) in enumerate(
        [(0.34, 0.24, "f07a32"), (0.24, 0.24, "ffbd59"), (0.14, 0.20, "fff0b3")]
    ):
        b(
            fx - fw / 2,
            0.14 + idx * 0.16,
            fz - fw / 2,
            fw,
            fh,
            fw,
            col,
            "Wayside_Campfire_Flame",
            glow=True,
        )
    # Wooden travel crate & overturned wheel beside camp
    b(7.35, 0.0, -0.45, 0.62, 0.56, 0.62, "7a5d3e", "Wayside_Supply_Crates")
    b(7.41, 0.56, -0.39, 0.50, 0.10, 0.50, "8e6e4b", "Wayside_Supply_Crates")
    b(8.02, 0.0, -0.35, 0.42, 0.40, 0.42, "664d33", "Wayside_Supply_Crates")

    # East sunlit grove trees beyond the brook
    build_voxel_oak(model, rng, 12.2, -4.6, 3.1, 2.25, "East_Grove_Trees", b)
    build_voxel_oak(model, rng, 12.8, 2.2, 2.9, 2.10, "East_Grove_Trees", b)
    build_voxel_oak(model, rng, 11.4, 7.0, 2.5, 1.85, "East_Grove_Trees", b)


def build_south_foreground_and_meadow_details(model, rng, b):
    """South road continuation, low wooden fence, boulders, and blooming wildflower drifts."""
    # Continuation of dirt wagon road north and south outside the combat zone
    for sign in (-1, 1):
        for step in range(14):
            zz = sign * (5.75 + step * 0.68)
            cx = road_center(zz)
            if abs(zz) > 15.2:
                break
            b(
                cx - 1.15,
                0.0,
                zz - 0.32,
                2.30,
                0.08,
                0.64,
                rng.choice(PALETTE["road"]),
                "Outer_Winding_Road",
            )
            # Stone mile markers flanking road
            if step % 3 == 1:
                for side in (-1, 1):
                    b(
                        cx + side * 1.48,
                        0.0,
                        zz,
                        0.28,
                        0.22,
                        0.28,
                        rng.choice(PALETTE["stone"]),
                        "Outer_Road_Curb",
                    )

    # Low sunlit pasture fence along south foreground (z = 6.95, leaving road clear)
    for fx in list(np.arange(-6.2, -1.9, 1.25)) + list(np.arange(2.2, 6.4, 1.25)):
        xx = float(fx)
        b(xx, 0.0, 6.88, 0.16, 0.82, 0.16, "664d33", "South_Pasture_Fence")
        b(xx, 0.54, 6.91, 1.22, 0.10, 0.09, "7a5d3e", "South_Pasture_Fence")
        b(xx, 0.28, 6.91, 1.22, 0.09, 0.09, "664d33", "South_Pasture_Fence")

    # Distant rolling grass hills & boulder outcrops
    for hx, hz, hw, hh, hd in [
        (-15.5, -12.5, 9.2, 1.55, 6.2),
        (13.2, -12.0, 8.8, 1.45, 5.8),
        (-13.8, 10.6, 8.4, 1.15, 5.2),
        (11.6, 10.2, 7.6, 1.05, 5.0),
    ]:
        b(hx, 0.0, hz, hw, hh, hd, "536e3a", "Horizon_Hills")
        b(hx + 0.8, hh, hz + 0.7, hw - 1.6, hh * 0.55, hd - 1.4, "688547", "Horizon_Hills")

    # Rich outer wildflower clumps, tall meadow grass tufts, and mossy rocks
    for _ in range(360):
        x = rng.uniform(-16.5, 16.5)
        z = rng.uniform(-12.5, 11.5)
        if abs(x) < 6.75 and abs(z) < 5.75:
            continue
        if abs(x - road_center(z)) < 1.45:
            continue
        roll = rng.random()
        if roll < 0.22:
            # Meadow boulder
            rw = rng.uniform(0.32, 0.82)
            rh = rng.uniform(0.18, 0.48)
            rd = rng.uniform(0.28, 0.74)
            b(x, 0.0, z, rw, rh, rd, rng.choice(PALETTE["stone"]), "Outer_Meadow_Rocks")
        elif roll < 0.58:
            # Wildflower cluster (stem + blossom cap)
            fh = rng.uniform(0.18, 0.34)
            b(x, 0.0, z, 0.10, fh, 0.10, rng.choice(PALETTE["turf"]), "Outer_Wildflowers")
            flower_pal = rng.choice(
                [PALETTE["flower_white"], PALETTE["flower_gold"], PALETTE["flower_blue"]]
            )
            b(
                x - 0.05,
                fh,
                z - 0.05,
                0.20,
                0.08,
                0.20,
                rng.choice(flower_pal),
                "Outer_Wildflowers",
            )
        else:
            # Layered grass tuft
            b(
                x,
                0.0,
                z,
                rng.uniform(0.18, 0.42),
                rng.uniform(0.14, 0.32),
                rng.uniform(0.18, 0.42),
                rng.choice(PALETTE["meadow"]),
                "Outer_Grass_Tufts",
            )


def build_preview(rng):
    """Build a floating voxel island diorama matching build_destination_previews.py standards."""
    preview = Model("Wanxiang_Wilderness_Preview")

    # Floating tapered island bedrock & lush multi-tone meadow top (same silhouette footprint as other previews)
    for ix in range(-10, 11):
        for iz in range(-8, 9):
            if abs(ix) + abs(iz) > 15 or (abs(ix) > 8 and abs(iz) > 5):
                continue
            x, z = ix * 0.4, iz * 0.4
            dist = math.hypot(ix * 0.85, iz)
            depth = max(0.35, 1.05 - dist * 0.065) + rng.choice([0.0, 0.14, 0.24])
            preview.box(
                x, -depth, z, 0.39, depth, 0.39, rng.choice(PALETTE["bedrock"]), "Floating_Bedrock"
            )
            top_col = rng.choice(PALETTE["turf"])
            preview.box(x, 0.0, z, 0.39, 0.16, 0.39, top_col, "Terrain")
            if rng.random() < 0.22:
                preview.box(
                    x + 0.09,
                    0.16,
                    z + 0.09,
                    0.14,
                    0.05,
                    0.14,
                    rng.choice(PALETTE["meadow"]),
                    "Surface_Grass_Tufts",
                )

    # Winding dirt road curving across the miniature meadow
    for row in range(15):
        z = -2.65 + row * 0.38
        cx = 0.65 * math.sin(z * 0.65)
        for col in range(-2, 3):
            preview.box(
                cx + col * 0.26 - 0.13,
                0.155,
                z,
                0.25,
                0.055,
                0.35,
                rng.choice(PALETTE["road"]),
                "Preview_Winding_Road",
            )

    # Raised mini Reliclight sun-archway on the back ridge
    for sx in (-1.05, 1.05):
        preview.box(sx - 0.32, 0.16, -2.02, 0.64, 0.20, 0.64, "8c887a", "Preview_Relic_Plinth")
        for tier in range(8):
            preview.box(
                sx - 0.22,
                0.36 + tier * 0.22,
                -1.92,
                0.44,
                0.205,
                0.44,
                "dcd5c3" if tier % 2 == 0 else "b7b09d",
                "Preview_Relic_Pillars",
            )
        preview.box(
            sx - 0.06, 0.56, -1.48, 0.12, 1.38, 0.045, "e5be6c", "Preview_Relic_Runes", True
        )
        preview.box(sx - 0.30, 2.12, -2.00, 0.60, 0.16, 0.60, "ebe4d3", "Preview_Relic_Capitals")
    for i in range(9):
        ax = (i - 4) * 0.25
        ay = 2.28 + (4 - abs(i - 4)) * 0.11
        preview.box(
            ax - 0.14,
            ay,
            -1.96,
            0.28,
            0.30,
            0.52,
            "dcd5c3" if i % 2 == 0 else "c8c0ac",
            "Preview_Relic_Arch",
        )
    preview.box(-0.11, 2.74, -1.99, 0.22, 0.26, 0.10, "f6d98a", "Preview_Arch_Keystone", True)

    # Central miniature sun-compass seal on the road crossroads
    preview.ring(0.05, 0.22, 0.35, 0.56, "e5be6c", 0.036, "Preview_Sun_Seal", True)

    # Layered miniature oak trees on left knoll and right grove
    for tx, tz, size in [(-2.65, -0.75, 1.05), (2.75, -1.15, 0.92), (-2.35, 1.65, 0.72)]:
        for i in range(9):
            preview.box(
                tx - 0.12 + math.sin(i * 0.7) * 0.03,
                0.15 + i * 0.18,
                tz - 0.12,
                0.24,
                0.20,
                0.24,
                PALETTE["bark"][i % len(PALETTE["bark"])],
                "Preview_Tree_Trunks",
            )
        for _ in range(72):
            a, b_val, c = rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-1, 1)
            if a * a + b_val * b_val + c * c > 1:
                continue
            preview.box(
                tx + a * size,
                2.05 + b_val * size * 0.65,
                tz + c * size,
                0.34,
                0.30,
                0.34,
                rng.choice(PALETTE["leaf"]),
                "Preview_Tree_Canopy",
            )

    # Clear miniature brook on the right flank with timber footbridge
    for row in range(13):
        bz = -2.35 + row * 0.38
        bx = 1.65 + math.sin(bz * 0.55) * 0.28
        preview.box(
            bx, 0.145, bz, 0.78, 0.055, 0.38, rng.choice(PALETTE["stream"]), "Preview_Brook"
        )
    for plank in range(6):
        preview.box(
            1.38 + plank * 0.22, 0.26, 1.12, 0.19, 0.08, 0.82, "8e6e4b", "Preview_Footbridge"
        )

    # Animated miniature weathervane on the west knoll & Starbell banner by the crossroads
    vx, vz = -1.68, -0.35
    preview.box(vx - 0.16, 0.16, vz - 0.16, 0.32, 0.24, 0.32, "8c887a", "Preview_Weathervane_Base")
    preview.box(vx - 0.06, 0.40, vz - 0.06, 0.12, 1.32, 0.12, "664d33", "Preview_Weathervane_Post")
    vane_pivot = (vx, 1.72, vz)
    preview.box(
        vx - 0.42,
        1.69,
        vz - 0.04,
        0.84,
        0.07,
        0.08,
        "e5be6c",
        "Motion_Wilderness_Weathervane",
        True,
        pivot=vane_pivot,
    )
    preview.box(
        vx + 0.32,
        1.65,
        vz - 0.07,
        0.18,
        0.15,
        0.14,
        "f6d98a",
        "Motion_Wilderness_Weathervane",
        True,
        pivot=vane_pivot,
    )
    preview.box(
        vx - 0.50,
        1.62,
        vz - 0.03,
        0.22,
        0.22,
        0.06,
        "d05c4a",
        "Motion_Wilderness_Weathervane",
        pivot=vane_pivot,
    )

    bx, bz = 1.08, -1.35
    preview.box(bx - 0.10, 0.16, bz - 0.10, 0.20, 0.16, 0.20, "8c887a", "Preview_Banner_Base")
    preview.box(bx - 0.05, 0.32, bz - 0.05, 0.10, 1.36, 0.10, "664d33", "Preview_Banner_Pole")
    preview.box(
        bx - 0.08, 1.66, bz - 0.08, 0.16, 0.14, 0.16, "e5be6c", "Preview_Banner_Finial", True
    )
    banner_pivot = (bx + 0.05, 1.48, bz)
    for seg in range(4):
        preview.box(
            bx + 0.05 + seg * 0.16,
            1.24 - seg * 0.02,
            bz - 0.03,
            0.17,
            0.40 - seg * 0.04,
            0.06,
            PALETTE["banner"][seg % 2],
            "Motion_Wilderness_Banner",
            pivot=banner_pivot,
        )
    preview.box(
        bx + 0.16,
        1.34,
        bz - 0.04,
        0.16,
        0.16,
        0.08,
        "f6d98a",
        "Motion_Wilderness_Banner",
        True,
        pivot=banner_pivot,
    )

    # Crossroads signpost & warm flickering wayside campfire (animated Flame node)
    preview.box(1.32, 0.16, -0.45, 0.12, 1.15, 0.12, "664d33", "Preview_Signpost")
    preview.box(1.30, 0.96, -0.49, 0.68, 0.14, 0.18, "8e6e4b", "Preview_Signpost")
    for k in range(6):
        a = k * math.tau / 6
        preview.box(
            2.45 + math.cos(a) * 0.24 - 0.07,
            0.16,
            0.25 + math.sin(a) * 0.24 - 0.07,
            0.14,
            0.12,
            0.14,
            "8c887a",
            "Preview_Campfire_Stones",
        )
    for i, color in enumerate(("f07a32", "ffc66a", "ffe4a0", "fff5c8")):
        w = 0.34 - i * 0.065
        preview.box(
            2.45 - w / 2,
            0.24 + i * 0.13,
            0.25 - w / 2,
            w,
            0.16,
            w,
            color,
            "Flame",
            True,
        )

    # Wildflower clusters & mossy rocks dotting the island
    for _ in range(95):
        fx = rng.uniform(-3.4, 3.4)
        fz = rng.uniform(-2.6, 2.6)
        if abs(fx) + abs(fz) > 5.0 or abs(fx - 0.65 * math.sin(fz * 0.65)) < 0.72:
            continue
        if fx > 1.25 and fx < 2.65:
            continue
        flower_pal = rng.choice(
            [PALETTE["flower_white"], PALETTE["flower_gold"], PALETTE["flower_blue"]]
        )
        preview.box(fx, 0.16, fz, 0.07, 0.12, 0.07, "5c8248", "Preview_Wildflowers")
        preview.box(
            fx - 0.04,
            0.27,
            fz - 0.04,
            0.15,
            0.06,
            0.15,
            rng.choice(flower_pal),
            "Preview_Wildflowers",
        )

    preview.finish("preview-wilderness.glb", source="建模工具/build_wilderness.py")
    return preview


def main():
    rng = random.Random(20261205)
    model = Model("Wanxiang_Wilderness", cards=True)
    build_central_board(model, rng)
    b = lambda x, y, z, w, h, d, c, g, glow=False, pivot=None: safe_prop_box(
        model, x, y, z, w, h, d, c, g, glow, pivot
    )
    build_reliclight_ruin(model, rng, 0.0, -8.35, b)
    build_west_knoll_and_windmill_vane(model, rng, b)
    build_east_grove_brook_and_camp(model, rng, b)
    build_south_foreground_and_meadow_details(model, rng, b)
    model.finish(
        "wilderness.glb",
        source="建模工具/build_wilderness.py",
        metadata={
            "biome": "wilderness",
            "titleZh": "晴风旷野",
            "motionNodes": ["Motion_Wilderness_Banner", "Motion_Wilderness_Weathervane"],
            "peripheryLayout": {
                "mode": "authored-large",
                "mirroredRight": False,
                "zones": [
                    "west-knoll-oak",
                    "east-grove-trees",
                    "north-horizon-ridge",
                    "south-trail-boulders",
                    "roadside-signpost-milepost",
                ],
                "bounds": {"x": 23.6, "z": 17.6},
                "boxes": len(model.boxes),
            },
        },
    )
    build_preview(rng)


if __name__ == "__main__":
    main()
