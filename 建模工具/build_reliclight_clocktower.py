"""Build the Reliclight Clocktower and Radiant Sanctum battlefields and miniatures."""

import math
from dataclasses import dataclass

import numpy as np

from build_realms import Model

C_VOID = "222630"
C_SLATE_DARK = "363d49"
C_SLATE = "495260"
C_SLATE_LIGHT = "5c6675"

C_STONE_DARK = "7c776b"
C_STONE = "9c9584"
C_STONE_LIGHT = "bab29e"
C_PLASTER = "cfc7b3"

C_BRONZE_DARK = "6e5538"
C_BRONZE = "8f6e46"
C_BRONZE_LIGHT = "b58f58"
C_GOLD = "d6af5c"
C_GOLD_BRIGHT = "f0cc75"

C_VERDIGRIS_DARK = "486b64"
C_VERDIGRIS = "5d857b"

C_MOSS_DARK = "4d6844"
C_MOSS = "668555"
C_MOSS_LIGHT = "809c66"

C_GLOW_GOLD = "ffe28a"
C_GLOW_WARM = "fff0b8"

TOWER_STONE = {
    C_VOID: "131d23",
    C_SLATE_DARK: "28363e",
    C_SLATE: "38474c",
    C_SLATE_LIGHT: "4b5860",
    C_STONE_DARK: "524d40",
    C_STONE: "69604e",
    C_STONE_LIGHT: "777263",
    C_PLASTER: "8d8270",
    C_BRONZE_DARK: "4f3828",
    C_BRONZE: "755033",
    C_BRONZE_LIGHT: "9a6d3e",
    C_GOLD: "b58a48",
    C_VERDIGRIS_DARK: "2d4c4a",
    C_VERDIGRIS: "40675d",
    C_MOSS_DARK: "35483d",
    C_MOSS: "46543c",
    C_MOSS_LIGHT: "5f6544",
}

RADIANT_STONE = {
    C_VOID: "5b4c37",
    C_SLATE_DARK: "8d7c63",
    C_SLATE: "b3a389",
    C_SLATE_LIGHT: "d2c6b0",
    C_STONE_DARK: "c9bda6",
    C_STONE: "e2dac7",
    C_STONE_LIGHT: "efe9da",
    C_PLASTER: "f8f4e8",
    C_BRONZE_DARK: "967336",
    C_BRONZE: "bf943e",
    C_BRONZE_LIGHT: "ddb354",
    C_GOLD: "f2cb68",
    C_GOLD_BRIGHT: "ffe38a",
    C_VERDIGRIS_DARK: "c79e47",
    C_VERDIGRIS: "e3be62",
    C_MOSS_DARK: "d4b26a",
    C_MOSS: "eee5cf",
    C_MOSS_LIGHT: "fff5cf",
    C_GLOW_GOLD: "ffeb9c",
    C_GLOW_WARM: "fff7d6",
}


@dataclass(frozen=True)
class TowerTheme:
    asset: str
    model_name: str
    preview_name: str
    title_zh: str
    palette: dict
    preview_palette: dict
    bedrock: str
    outer_floor: str
    center_aisle: tuple
    enemy_tiles: tuple
    ally_tiles: tuple
    floor_seam_a: str
    floor_seam_b: str
    enemy_base: str
    enemy_top: str
    ally_base: str
    ally_top: str
    outer_slabs: tuple
    south_slabs: tuple
    wing_outer: tuple
    wing_inner: tuple
    wing_seam: str
    channel_a: str
    channel_b: str
    bell_paving: tuple
    radiant_ornaments: bool
    animated_wings: bool
    motion_nodes: tuple


RELIC_THEME = TowerTheme(
    asset="reliclight-clocktower",
    model_name="Wanxiang_Reliclight_Clocktower",
    preview_name="Wanxiang_Reliclight_Clocktower_Preview",
    title_zh="遗光时计塔",
    palette=TOWER_STONE,
    preview_palette={},
    bedrock="182228",
    outer_floor="28363e",
    center_aisle=("57635e", "5e6963", "626b64"),
    enemy_tiles=("4a575d", "505c60", "48565b", "536066"),
    ally_tiles=("596159", "60655a", "535e57", "5d645a"),
    floor_seam_a="3e4a3b",
    floor_seam_b="4b5943",
    enemy_base="26333a",
    enemy_top="3b484e",
    ally_base="4b4439",
    ally_top="6f6551",
    outer_slabs=("303e46", "37464d", "2b3b43", "405052"),
    south_slabs=("4b534b", "555b4e"),
    wing_outer=("38474b", "435056", "475353"),
    wing_inner=("4a595a", "505d59", "56615a"),
    wing_seam="3d4a43",
    channel_a="39453f",
    channel_b="5c513a",
    bell_paving=("3e4642", "49504a", "535449"),
    radiant_ornaments=False,
    animated_wings=False,
    motion_nodes=(
        "Motion_Clocktower_Gear_A",
        "Motion_Clocktower_Gear_B",
        "Motion_Clocktower_Pendulum",
        "Motion_Belfry_Astrolabe",
        "Motion_Belfry_Weight_L",
        "Motion_Belfry_Weight_R",
        "Motion_Dial_Minute_Hand",
        "Motion_Dial_Hour_Hand",
    ),
)

RADIANT_THEME = TowerTheme(
    asset="clocktower-radiant",
    model_name="Wanxiang_Clocktower_Radiant",
    preview_name="Wanxiang_Clocktower_Radiant_Preview",
    title_zh="遗光时计塔·圣辉钟庭",
    palette=RADIANT_STONE,
    preview_palette=RADIANT_STONE,
    bedrock="786852",
    outer_floor="a89b84",
    center_aisle=("ebe3d0", "f2ebd9", "e5dcc7"),
    enemy_tiles=("cfc7b6", "d8d0bf", "c8c0ae", "dfd8c8"),
    ally_tiles=("ddd3be", "e6ddc8", "d5cbb5", "ece3cf"),
    floor_seam_a="cca54f",
    floor_seam_b="f3d27a",
    enemy_base="735d3b",
    enemy_top="a69170",
    ally_base="846b42",
    ally_top="b8a27c",
    outer_slabs=("b9ae99", "c4b9a4", "b0a48f", "cec3ae"),
    south_slabs=("dfd5bf", "eae1cd"),
    wing_outer=("beb39f", "cabfa9", "c2b6a0"),
    wing_inner=("dcd3bf", "e5dcc8", "d6ccb6"),
    wing_seam="d4b15d",
    channel_a="a98b55",
    channel_b="e0bc66",
    bell_paving=("d8ceb8", "e6decb", "f0e8d5"),
    radiant_ornaments=True,
    animated_wings=True,
    motion_nodes=(
        "Motion_Clocktower_Gear_A",
        "Motion_Clocktower_Gear_B",
        "Motion_Clocktower_Pendulum",
        "Motion_Clocktower_Bench_Gear",
        "Motion_Clocktower_Bench_Gear_B",
        "Motion_Clocktower_West_Halo",
        "Motion_Belfry_Astrolabe",
        "Motion_Belfry_Great_Bell",
        "Motion_Belfry_Carillon_Halo",
        "Motion_Carillon_Pipe_0",
        "Motion_Carillon_Pipe_1",
        "Motion_Carillon_Pipe_2",
        "Motion_Carillon_Pipe_3",
        "Motion_Carillon_Pipe_4",
        "Motion_Carillon_Pipe_5",
        "Motion_Belfry_Weight_L",
        "Motion_Belfry_Weight_R",
        "Motion_Dial_Minute_Hand",
        "Motion_Dial_Hour_Hand",
    ),
)

SOURCE = "建模工具/build_reliclight_clocktower.py"


def safe_prop_box(model, x, y, z, w, h, d, color, group, glow=False, pivot=None):
    """Strictly protect the central [-6.25, 6.25] x [-5.25, 5.25] battle card area."""
    if x < 6.25 and x + w > -6.25 and z < 5.25 and z + d > -5.25:
        raise ValueError(
            f"Peripheral group {group} intruded into central card zone: {(x, y, z, w, h, d)}"
        )
    model.box(x, y, z, w, h, d, color, group, glow=glow, pivot=pivot)


def build_clean_gear(
    b,
    cx,
    cy,
    cz,
    radius,
    thickness,
    teeth,
    axis,
    rim_col,
    spoke_col,
    tooth_col,
    group,
    pivot=None,
    glow_hub=True,
    missing_tooth_idx=None,
):
    """Smooth, high-craft voxel gear: dense continuous ring + clean spokes + crisp teeth."""
    ring_segs = max(28, teeth * 3)
    rim_w = max(0.16, radius * 0.17)
    for i in range(ring_segs):
        ang = i * math.tau / ring_segs
        ca, sa = math.cos(ang), math.sin(ang)
        if axis == "z":
            b(
                cx + ca * radius - rim_w * 0.5,
                cy + sa * radius - rim_w * 0.5,
                cz - thickness * 0.5,
                rim_w,
                rim_w,
                thickness,
                rim_col,
                group,
                pivot=pivot,
            )
        elif axis == "x":
            b(
                cx - thickness * 0.5,
                cy + sa * radius - rim_w * 0.5,
                cz + ca * radius - rim_w * 0.5,
                thickness,
                rim_w,
                rim_w,
                rim_col,
                group,
                pivot=pivot,
            )
        else:
            b(
                cx + ca * radius - rim_w * 0.5,
                cy - thickness * 0.5,
                cz + sa * radius - rim_w * 0.5,
                rim_w,
                thickness,
                rim_w,
                rim_col,
                group,
                pivot=pivot,
            )

    tooth_w = max(0.15, radius * 0.18)
    for t in range(teeth):
        if missing_tooth_idx is not None and t in missing_tooth_idx:
            continue
        ang = t * math.tau / teeth
        ca, sa = math.cos(ang), math.sin(ang)
        rt = radius + rim_w * 0.72
        if axis == "z":
            b(
                cx + ca * rt - tooth_w * 0.5,
                cy + sa * rt - tooth_w * 0.5,
                cz - thickness * 0.44,
                tooth_w,
                tooth_w,
                thickness * 0.88,
                tooth_col,
                group,
                pivot=pivot,
            )
        elif axis == "x":
            b(
                cx - thickness * 0.44,
                cy + sa * rt - tooth_w * 0.5,
                cz + ca * rt - tooth_w * 0.5,
                thickness * 0.88,
                tooth_w,
                tooth_w,
                tooth_col,
                group,
                pivot=pivot,
            )
        else:
            b(
                cx + ca * rt - tooth_w * 0.5,
                cy - thickness * 0.44,
                cz + sa * rt - tooth_w * 0.5,
                tooth_w,
                thickness * 0.88,
                tooth_w,
                tooth_col,
                group,
                pivot=pivot,
            )

    spoke_count = 6
    sw = max(0.12, rim_w * 0.72)
    for s in range(spoke_count):
        ang = s * math.tau / spoke_count
        ca, sa = math.cos(ang), math.sin(ang)
        for step in range(1, 6):
            rr = radius * (step / 5.5)
            if axis == "z":
                b(
                    cx + ca * rr - sw * 0.5,
                    cy + sa * rr - sw * 0.5,
                    cz - thickness * 0.34,
                    sw,
                    sw,
                    thickness * 0.68,
                    spoke_col,
                    group,
                    pivot=pivot,
                )
            elif axis == "x":
                b(
                    cx - thickness * 0.34,
                    cy + sa * rr - sw * 0.5,
                    cz + ca * rr - sw * 0.5,
                    thickness * 0.68,
                    sw,
                    sw,
                    spoke_col,
                    group,
                    pivot=pivot,
                )
            else:
                b(
                    cx + ca * rr - sw * 0.5,
                    cy - thickness * 0.34,
                    cz + sa * rr - sw * 0.5,
                    sw,
                    thickness * 0.68,
                    sw,
                    spoke_col,
                    group,
                    pivot=pivot,
                )

    hub = max(0.32, radius * 0.30)
    b(
        cx - hub * 0.5,
        cy - hub * 0.5,
        cz - hub * 0.5,
        hub,
        hub,
        hub,
        C_BRONZE_DARK,
        group,
        pivot=pivot,
    )
    if glow_hub:
        core = hub * 0.56
        b(
            cx - core * 0.5,
            cy - core * 0.5,
            cz - core * 0.5,
            core,
            core,
            core,
            C_GLOW_GOLD,
            group,
            glow=True,
            pivot=pivot,
        )


def add_accent_cluster(b, x, y, z, theme, scale=1.0, group="Ruins_Moss"):
    """Place moss tufts on the ruined tower or gilded marble censers on the radiant tower."""
    if theme.radiant_ornaments:
        w = 0.34 * scale
        b(x - w * 0.5, y, z - w * 0.5, w, 0.10 * scale, w, C_GOLD, group)
        b(
            x - w * 0.38,
            y + 0.10 * scale,
            z - w * 0.38,
            w * 0.76,
            0.14 * scale,
            w * 0.76,
            C_PLASTER,
            group,
        )
        b(
            x - w * 0.22,
            y + 0.24 * scale,
            z - w * 0.22,
            w * 0.44,
            0.14 * scale,
            w * 0.44,
            C_GLOW_WARM,
            group,
            glow=True,
        )
        return
    w = 0.36 * scale
    b(x - w * 0.5, y, z - w * 0.5, w, 0.11 * scale, w, C_MOSS_DARK, group)
    b(x - w * 0.32, y + 0.08 * scale, z - w * 0.25, w * 0.62, 0.10 * scale, w * 0.58, C_MOSS, group)
    b(
        x + w * 0.08,
        y + 0.12 * scale,
        z - w * 0.10,
        w * 0.34,
        0.08 * scale,
        w * 0.34,
        C_MOSS_LIGHT,
        group,
    )


def build_battle_floor(model, theme):
    """Match the original card anchors with a continuous floor and six recessed stone seats."""

    def col_map(color):
        return theme.palette.get(color, color)

    model.box(-30.0, -0.58, -22.0, 60.0, 0.54, 42.0, theme.bedrock, "00_Clocktower_Bedrock")
    model.box(-29.2, -0.04, -21.2, 58.4, 0.04, 40.4, theme.outer_floor, "01_Outer_Tower_Floor")

    z_cursor = -5.44
    row = 0
    while z_cursor < 5.42:
        tile_d = 0.72
        d = min(tile_d - 0.03, 5.44 - z_cursor)
        if d <= 0.08:
            break
        stagger = 0.48 if row % 2 else 0.0
        x_cursor = -6.44
        col = 0
        while x_cursor < 6.42:
            tw = (0.96 + stagger) if col == 0 else 1.24
            w = min(tw - 0.03, 6.44 - x_cursor)
            if w > 0.08:
                cx = x_cursor + w * 0.5
                cz = z_cursor + d * 0.5
                if abs(cx) < 1.38:
                    c = theme.center_aisle[(row + col) % len(theme.center_aisle)]
                elif cz < 0:
                    c = theme.enemy_tiles[(row * 3 + col) % len(theme.enemy_tiles)]
                else:
                    c = theme.ally_tiles[(row * 3 + col) % len(theme.ally_tiles)]
                h = 0.10 if (row + col) % 7 else 0.104
                model.box(x_cursor, 0.0, z_cursor, w, h, d, c, "02_Central_Tower_Flagstones")
            x_cursor += tw
            col += 1
        z_cursor += tile_d
        row += 1

    seam_spots = [(-5.8, -4.8), (5.7, -4.6), (-5.6, 4.7), (5.8, 4.5), (-4.9, 0.1), (4.9, -0.2)]
    seam_group = "05_Floor_Gold_Inlays" if theme.radiant_ornaments else "05_Floor_Moss_Seams"
    for mx, mz in seam_spots:
        model.box(mx - 0.24, 0.102, mz - 0.18, 0.48, 0.022, 0.36, theme.floor_seam_a, seam_group)
        model.box(
            mx - 0.12,
            0.122,
            mz - 0.10,
            0.28,
            0.018,
            0.22,
            theme.floor_seam_b,
            seam_group,
            glow=theme.radiant_ornaments,
        )

    dial_r = 1.26
    for r_ring, col, w_ring, is_glow in [
        (dial_r, col_map(C_BRONZE_DARK), 0.06, False),
        (dial_r * 0.86, col_map(C_GOLD), 0.04, theme.radiant_ornaments),
        (dial_r * 0.46, col_map(C_VERDIGRIS), 0.035, False),
    ]:
        model.ring(0.0, 0.108, 0.0, r_ring, col, w_ring, "06_Central_Clock_Dial", glow=is_glow)

    for k in range(12):
        ang = k * math.tau / 12
        major = k % 3 == 0
        model.stroke(
            (math.cos(ang) * (dial_r * 0.64), 0.12, math.sin(ang) * (dial_r * 0.64)),
            (math.cos(ang) * (dial_r * 0.84), 0.12, math.sin(ang) * (dial_r * 0.84)),
            col_map(C_GLOW_GOLD if major else C_GOLD),
            0.042 if major else 0.024,
            "06_Central_Clock_Ticks",
            glow=major,
        )
    dial_pivot = (0.0, 0.128, 0.0)
    model.box(
        -0.036,
        0.118,
        -dial_r * 0.72,
        0.072,
        0.038,
        dial_r * 0.78,
        col_map(C_GLOW_WARM),
        "Motion_Dial_Minute_Hand",
        glow=True,
        pivot=dial_pivot,
    )
    model.box(
        -0.028,
        0.132,
        -0.028,
        dial_r * 0.50,
        0.036,
        0.056,
        col_map(C_GOLD_BRIGHT),
        "Motion_Dial_Hour_Hand",
        glow=True,
        pivot=dial_pivot,
    )
    model.box(
        -0.09,
        0.116,
        -0.09,
        0.18,
        0.068,
        0.18,
        col_map(C_GLOW_GOLD),
        "06_Central_Clock_Dial",
        glow=True,
    )
    model.box(-0.14, 0.112, -0.14, 0.28, 0.034, 0.28, col_map(C_SLATE_DARK), "06_Dial_Hub")
    model.box(
        -0.07, 0.146, -0.07, 0.14, 0.022, 0.14, col_map(C_GLOW_GOLD), "06_Dial_Hub", glow=True
    )

    for z in (-2.345, 2.345):
        base_col = theme.enemy_base if z < 0 else theme.ally_base
        top_col = theme.enemy_top if z < 0 else theme.ally_top
        inlay_col = col_map(C_GLOW_GOLD if z < 0 else C_GOLD_BRIGHT)
        for x in (-3.014, 0.0, 3.014):
            model.box(
                x - 1.12, 0.10, z - 1.54, 2.24, 0.09, 3.08, base_col, "Six_Grounded_Foundations"
            )
            model.box(
                x - 1.05, 0.19, z - 1.47, 2.10, 0.06, 2.94, top_col, "Six_Grounded_Foundations"
            )
            model.ring(x, 0.256, z, 0.52, col_map(C_BRONZE_LIGHT), 0.032, "Revealed_Dais_Engraving")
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

    for side in (-1, 1):
        for idx, z in enumerate(np.arange(-5.4, 5.2, 0.72)):
            model.box(
                side * 6.58 - 0.16,
                0.0,
                float(z),
                0.32,
                0.20,
                0.66,
                col_map(C_STONE_DARK if idx % 2 else C_STONE),
                "Board_Border_Curb",
            )
            model.box(
                side * 6.58 - 0.13,
                0.20,
                float(z) + 0.04,
                0.26,
                0.05,
                0.58,
                col_map(C_STONE_LIGHT if idx % 2 else C_PLASTER),
                "Board_Border_Curb",
            )
        for idx, x in enumerate(np.arange(-6.2, 5.8, 0.90)):
            if abs(x + 0.45) < 2.2:
                continue
            for ez in (-5.62, 5.42):
                model.box(
                    float(x),
                    0.0,
                    ez,
                    0.82,
                    0.18,
                    0.28,
                    col_map(C_STONE_DARK if idx % 2 else C_STONE),
                    "Board_Border_Curb",
                )
                model.box(
                    float(x) + 0.04,
                    0.18,
                    ez + 0.03,
                    0.74,
                    0.045,
                    0.22,
                    col_map(C_SLATE_LIGHT),
                    "Board_Border_Curb",
                )

    for gx in range(-18, 18):
        for gz in range(-13, 12):
            ox = gx * 1.62
            oz = gz * 1.62
            if ox < 6.45 and ox + 1.56 > -6.45 and oz < 5.45 and oz + 1.56 > -5.45:
                continue
            if abs(ox) < 3.6 and oz >= 5.45:
                col = theme.south_slabs[(gx + gz) % len(theme.south_slabs)]
            else:
                col = theme.outer_slabs[(gx * 3 + gz * 5) % len(theme.outer_slabs)]
            model.box(ox, -0.02, oz, 1.54, 0.055, 1.54, col, "01_Outer_Court_Slabs")

    for cx_b in (-6.75, 6.75):
        for cz_b in (-5.75, 5.75):
            model.box(
                cx_b - 0.30,
                0.0,
                cz_b - 0.30,
                0.60,
                0.32,
                0.60,
                col_map(C_SLATE_DARK),
                "Board_Corner_Bollards",
            )
            model.box(
                cx_b - 0.22,
                0.32,
                cz_b - 0.22,
                0.44,
                0.44,
                0.44,
                col_map(C_STONE_LIGHT),
                "Board_Corner_Bollards",
            )
            model.box(
                cx_b - 0.25,
                0.76,
                cz_b - 0.25,
                0.50,
                0.10,
                0.50,
                col_map(C_VERDIGRIS),
                "Board_Corner_Bollards",
            )
            model.box(
                cx_b - 0.11,
                0.86,
                cz_b - 0.11,
                0.22,
                0.14,
                0.22,
                col_map(C_GLOW_GOLD),
                "Board_Corner_Bollards",
                glow=True,
            )


def stone_pier(b, x, y, z, width, height, group):
    b(x - width * 0.62, y, z - width * 0.62, width * 1.24, 0.18, width * 1.24, C_VOID, group)
    for row in range(5):
        course = (height - 0.37) / 5
        offset = 0.04 * width if row % 2 else 0
        b(
            x - width / 2 + offset,
            y + 0.18 + row * course,
            z - width / 2,
            width - offset,
            course - 0.015,
            width,
            (C_STONE, C_STONE_LIGHT, C_PLASTER)[row % 3],
            group,
        )
    b(
        x - width * 0.58,
        y + height - 0.19,
        z - width * 0.58,
        width * 1.16,
        0.19,
        width * 1.16,
        C_VERDIGRIS_DARK,
        group,
    )


def stepped_arch(b, cx, y, z, span, height, depth, group):
    """Dress a square opening with stepped limestone voussoirs and a bronze keystone."""
    for side in (-1, 1):
        stone_pier(b, cx + side * span * 0.5, y, z, depth, height * 0.65, group)
        for step in range(4):
            u = step / 4
            x = cx + side * span * (0.5 - u * 0.44)
            b(
                x - span * 0.12,
                y + height * (0.64 + 0.075 * step),
                z - depth * 0.55,
                span * 0.24,
                height * 0.10,
                depth * 1.10,
                C_PLASTER,
                group,
            )
    b(
        cx - span * 0.16,
        y + height * 0.91,
        z - depth * 0.59,
        span * 0.32,
        height * 0.13,
        depth * 1.18,
        C_VERDIGRIS,
        group,
    )


def lantern(b, x, y, z, size, group):
    b(x - size * 0.5, y, z - size * 0.5, size, size * 0.22, size, C_SLATE_DARK, group)
    b(
        x - size * 0.33,
        y + size * 0.22,
        z - size * 0.33,
        size * 0.66,
        size * 0.52,
        size * 0.66,
        C_GLOW_GOLD,
        group,
        glow=True,
    )
    b(
        x - size * 0.5,
        y + size * 0.74,
        z - size * 0.5,
        size,
        size * 0.21,
        size,
        C_BRONZE_DARK,
        group,
    )


def staircase(b, x, y, z, width, tread, rise, count, group):
    """Ascend away from the +Z camera with exposed bronze stair nosings."""
    for step in range(count):
        h = rise * (step + 1)
        sz = z - step * tread
        b(x - width / 2, y, sz, width, h, tread, C_STONE_DARK, group)
        b(x - width / 2, y + h - 0.04, sz + 0.02, width, 0.06, tread - 0.04, C_STONE_LIGHT, group)
        b(
            x - width / 2 + 0.08,
            y + h + 0.02,
            sz + tread - 0.10,
            width - 0.16,
            0.025,
            0.06,
            C_BRONZE_LIGHT,
            group,
        )


def gear(b, x, y, z, radius, axis, group, moving=False):
    build_clean_gear(
        b,
        x,
        y,
        z,
        radius,
        radius * 0.26,
        16 if radius > 0.72 else 12,
        axis,
        C_BRONZE_LIGHT,
        C_VERDIGRIS_DARK,
        C_GOLD,
        group,
        pivot=(x, y, z) if moving else None,
    )


def pendulum(b, x, top, z, length, group, moving=False):
    pivot = (x, top, z) if moving else None
    b(x - 0.065, top - length, z - 0.07, 0.13, length, 0.14, C_GOLD, group, pivot=pivot)
    build_clean_gear(
        b,
        x,
        top - length,
        z,
        length * 0.23,
        0.19,
        10,
        "z",
        C_GOLD,
        C_BRONZE_DARK,
        C_BRONZE_LIGHT,
        group,
        pivot=pivot,
    )


def suspended_bell(b, x, y, z, scale, roof, group, chain, moving=False):
    """Build the hollow rim and a chain that visibly meets the beam above it."""
    pivot = (x, roof, z) if moving else None
    chain_group = group if moving else chain
    courses = (
        (0.86, 0.00, 0.19, C_GOLD),
        (0.73, 0.19, 0.22, C_BRONZE_LIGHT),
        (0.64, 0.41, 0.36, C_VERDIGRIS),
        (0.56, 0.77, 0.30, C_VERDIGRIS_DARK),
        (0.43, 1.07, 0.24, C_BRONZE_LIGHT),
        (0.28, 1.31, 0.15, C_GOLD),
    )
    for radius, offset, h, color in courses:
        size = 0.325 * scale
        for index in range(20):
            angle = index * math.tau / 20
            dx, dz = math.cos(angle) * radius * scale, math.sin(angle) * radius * scale
            b(
                x + dx - size / 2,
                y + offset * scale,
                z + dz - size / 2,
                size,
                h * scale,
                size,
                color,
                group,
                pivot=pivot,
            )
    b(
        x - scale * 0.12,
        y - scale * 0.28,
        z - scale * 0.12,
        scale * 0.24,
        scale * 0.55,
        scale * 0.24,
        C_BRONZE_DARK,
        group,
        pivot=pivot,
    )
    for side in (-1, 1):
        cx = x + side * scale * 0.19
        for row in range(4):
            start = y + scale * 1.42
            size = (roof - start) / 4
            link = scale * (0.13 if row % 2 else 0.22)
            b(
                cx - link / 2,
                start + row * size,
                z - link / 2,
                link,
                size,
                link,
                C_BRONZE,
                chain_group,
                pivot=pivot,
            )


def build_carillon_halo(b, cx, cy, cz, radius, group):
    """Floating golden resonance ring hovering over the carillon chimes."""
    pivot = (cx, cy, cz)
    segments = 24
    for index in range(segments):
        angle = index * math.tau / segments
        px = cx + math.cos(angle) * radius
        pz = cz + math.sin(angle) * radius
        b(
            px - 0.08,
            cy - 0.05,
            pz - 0.08,
            0.16,
            0.10,
            0.16,
            C_GOLD_BRIGHT if index % 3 else C_GLOW_GOLD,
            group,
            glow=(index % 3 == 0),
            pivot=pivot,
        )
    for k in range(4):
        angle = k * math.tau / 4
        px = cx + math.cos(angle) * (radius + 0.18)
        pz = cz + math.sin(angle) * (radius + 0.18)
        b(
            px - 0.09,
            cy - 0.09,
            pz - 0.09,
            0.18,
            0.18,
            0.18,
            C_GLOW_WARM,
            group,
            glow=True,
            pivot=pivot,
        )
    b(cx - 0.14, cy - 0.14, cz - 0.14, 0.28, 0.28, 0.28, C_GOLD, group, pivot=pivot)
    b(
        cx - 0.09,
        cy - 0.24,
        cz - 0.09,
        0.18,
        0.48,
        0.18,
        C_GLOW_GOLD,
        group,
        glow=True,
        pivot=pivot,
    )


def bell_trestle(b, x, y, z, scale, group, bell, chain, moving_bell=False):
    span, height = 2.76 * scale, 2.67 * scale
    for side in (-1, 1):
        stone_pier(b, x + side * span / 2, y, z, scale * 0.38, height, group)
    roof = y + height
    b(
        x - span * 0.62,
        roof,
        z - scale * 0.34,
        span * 1.24,
        scale * 0.20,
        scale * 0.68,
        C_SLATE_DARK,
        group,
    )
    b(
        x - span * 0.54,
        roof + scale * 0.20,
        z - scale * 0.31,
        span * 1.08,
        scale * 0.16,
        scale * 0.60,
        C_VERDIGRIS_DARK,
        group,
    )
    suspended_bell(b, x, y + scale * 0.69, z, scale, roof, bell, chain, moving=moving_bell)


def build_camera_edges(b):
    """Keep both ends of the board dressed inside the narrow camera's horizontal span."""
    group = "North_Clock_Gate"
    b(-6.25, 0.01, -6.25, 12.5, 0.17, 0.94, C_SLATE, group)
    b(-6.25, 0.18, -5.53, 12.5, 0.08, 0.22, C_STONE_LIGHT, group)
    b(-1.36, 0.19, -5.99, 2.72, 0.85, 0.56, C_SLATE_DARK, group)
    for x in (-3.8, -1.65, 1.65, 3.8):
        stone_pier(b, x, 0.18, -5.9, 0.76, 0.83, group)
        lantern(b, x, 1.01, -5.82, 0.29, group)
    gear(b, 0, 0.86, -5.48, 0.5, "z", "Motion_Belfry_Astrolabe", moving=True)
    for x in (-3.75, 3.75):
        staircase(b, x, 0.02, 6.42, 2.22, 0.34, 0.09, 4, "South_Approach_Stairs")
        lantern(b, x, 0.31, 5.54, 0.24, "South_Approach_Lights")
    for side in (-1, 1):
        for z in (-4.22, -1.70, 0.82, 3.34):
            x = side * 6.45
            b(x - 0.16, 0.24, z, 0.32, 0.025, 1.55, C_BRONZE_DARK, "Inner_Brass_Rails")
            b(x - 0.035, 0.265, z + 0.15, 0.07, 0.02, 1.20, C_GOLD, "Inner_Brass_Rails")


def wing_paving(b, side, group, theme):
    """Join the wings to the board with continuous masonry and bronze service channels."""
    x = -13.25 if side < 0 else 6.82
    b(x, 0.02, -5.35, 6.43, 0.22, 10.85, C_SLATE_DARK, group)
    for row in range(15):
        z = -5.30 + row * 0.71
        slabs = (0.43, 1.12, 0.96, 1.31, 1.06, 1.40)
        if row % 2:
            slabs = tuple(reversed(slabs))
        px = x + 0.07
        for col, width in enumerate(slabs):
            outer = col in (0, len(slabs) - 1)
            palette = theme.wing_outer if outer else theme.wing_inner
            shade = palette[(row * 2 + col + row // 3) % len(palette)]
            b(px, 0.24, z, width - 0.025, 0.09, 0.685, shade, group)
            if (row * 5 + col * 7) % 13 == 0:
                b(px + 0.06, 0.331, z + 0.04, width * 0.59, 0.006, 0.05, theme.wing_seam, group)
            px += width

    conduit = "Wing_Floor_Conduits"
    inner = side * 6.99
    b(inner - 0.08, 0.332, -5.29, 0.16, 0.018, 10.58, C_BRONZE_DARK, conduit)
    b(inner - 0.026, 0.35, -5.27, 0.052, 0.012, 10.54, C_BRONZE_LIGHT, conduit)
    for z in (-3.45, 1.83, 4.54):
        start = inner - 2.30 if side < 0 else inner
        b(start, 0.332, z - 0.075, 2.30, 0.018, 0.15, C_BRONZE_DARK, conduit)
        b(start, 0.35, z - 0.022, 2.30, 0.012, 0.044, C_BRONZE_LIGHT, conduit)
        b(inner - 0.13, 0.36, z - 0.13, 0.26, 0.025, 0.26, C_VERDIGRIS, conduit)
    for z in (-4.7, -2.4, -0.10, 2.2, 4.50):
        cx = side * 6.66
        b(cx - 0.16, 0.09, z, 0.32, 0.14, 1.54, C_SLATE_DARK, conduit)
        b(cx - 0.055, 0.23, z + 0.10, 0.11, 0.027, 1.34, C_BRONZE_LIGHT, conduit)
        b(cx - 0.075, 0.26, z + 0.64, 0.15, 0.034, 0.26, C_GLOW_GOLD, conduit, glow=True)


def build_west_gallery(b, theme):
    wing_paving(b, -1, "West_Gallery_Paving", theme)
    group = "West_Pendulum_Gallery"
    stepped_arch(b, -10.4, 0.33, -4.18, 2.75, 2.16, 0.72, "West_Winding_Arch")
    b(-12.14, 0.33, -3.7, 2.15, 0.35, 1.05, C_STONE_LIGHT, "West_Winding_Arch")
    for x, z in ((-12.15, -3.35), (-7.68, -4.11)):
        lantern(b, x, 0.34, z, 0.42, "West_Winding_Arch")

    # Three interlocking horizontal gears (axis="y") above the recessed escapement channel.
    for x in (-11.32, -7.53):
        stone_pier(b, x, 0.33, -1.98, 0.73, 2.85, group)
        b(x - 0.19, 2.83, -1.99, 0.38, 0.30, 1.30, C_VERDIGRIS_DARK, group)
    b(-11.72, 3.18, -2.35, 4.59, 0.27, 0.50, C_SLATE_DARK, group)
    b(-11.62, 3.45, -2.41, 4.39, 0.15, 0.62, C_PLASTER, group)
    for ax, az in ((-7.95, -0.35), (-9.60, -1.15), (-10.85, 0.15)):
        b(ax - 0.16, 0.42, az - 0.16, 0.32, 0.62, 0.32, C_BRONZE_DARK, group)
        b(ax - 0.22, 0.42, az - 0.22, 0.44, 0.12, 0.44, C_SLATE_DARK, group)
    gear(b, -9.60, 1.05, -1.15, 0.66, "y", "Motion_Clocktower_Pendulum", moving=True)
    gear(b, -7.95, 1.05, -0.35, 0.88, "y", "Motion_Clocktower_Gear_A", moving=True)
    gear(b, -10.85, 1.05, 0.15, 0.84, "y", "Motion_Clocktower_Gear_B", moving=True)
    if theme.animated_wings:
        build_carillon_halo(b, -9.50, 2.65, -0.45, 0.72, "Motion_Clocktower_West_Halo")

    bed = "West_Escapement_Channel"
    b(-10.98, 0.33, -1.15, 3.94, 0.09, 2.95, C_VOID, bed)
    for x in (-11.06, -7.16):
        b(x, 0.42, -1.15, 0.20, 0.13, 2.95, C_STONE_LIGHT, bed)
    for z in (-1.15, 1.60):
        b(-10.86, 0.42, z, 3.70, 0.13, 0.20, C_STONE_LIGHT, bed)
    for i in range(11):
        shade = theme.channel_a if i % 3 else theme.channel_b
        b(-10.82 + i * 0.33, 0.425, -0.91, 0.16, 0.07, 2.43, shade, bed)
    b(-10.89, 0.504, 0.21, 3.62, 0.07, 0.17, C_VERDIGRIS_DARK, bed)
    for index in range(8):
        x = -10.78 + index * 0.44
        b(x, 0.43, 0.86, 0.22, 0.11, 0.46, C_BRONZE, bed)
        b(x + 0.05, 0.54, 1.06, 0.12, 0.04, 0.22, C_GOLD, bed)

    staircase(b, -11.57, 0.33, 4.60, 2.29, 0.38, 0.11, 6, "West_Workshop_Stairs")
    b(-12.72, 0.33, 1.44, 2.29, 0.66, 1.25, C_STONE_LIGHT, "West_Workshop_Stairs")
    station = "West_Clockmaker_Bench"
    b(-9.76, 0.33, 2.31, 2.67, 0.21, 2.54, C_SLATE_DARK, station)
    for x in (-9.51, -7.58):
        b(x, 0.54, 2.78, 0.23, 0.50, 0.24, C_STONE_DARK, station)
        b(x, 0.54, 3.99, 0.23, 0.50, 0.24, C_STONE_DARK, station)
    b(-9.61, 1.04, 2.65, 2.40, 0.14, 1.76, C_BRONZE_DARK, station)
    b(-9.54, 1.18, 2.72, 2.26, 0.07, 1.62, C_STONE_LIGHT, station)
    bench_gear_group = "Motion_Clocktower_Bench_Gear" if theme.animated_wings else station
    gear(b, -8.98, 1.30, 3.36, 0.48, "y", bench_gear_group, moving=theme.animated_wings)
    if theme.animated_wings:
        gear(b, -7.96, 1.30, 3.80, 0.38, "y", "Motion_Clocktower_Bench_Gear_B", moving=True)
    b(-8.08, 1.25, 2.82, 0.50, 0.17, 0.56, C_SLATE_DARK, station)
    for index in range(2):
        b(-8.03, 1.42, 2.88 + index * 0.24, 0.40, 0.08, 0.14, C_VERDIGRIS, station)
    lantern(b, -7.39, 0.54, 4.62, 0.40, station)
    add_accent_cluster(b, -11.96, 0.34, 5.03, theme, 1.04, "West_Moss")
    add_accent_cluster(b, -7.41, 0.34, -3.17, theme, 0.85, "West_Moss")


def build_east_belfry(b, theme):
    wing_paving(b, 1, "East_Gallery_Paving", theme)
    stepped_arch(b, 10.72, 0.33, -4.73, 2.73, 2.10, 0.63, "East_Upper_Arcade")
    for z in (-4.55, -2.36, -0.17, 2.05, 4.25):
        stone_pier(b, 12.64, 0.33, z, 0.57, 1.03, "East_Balcony_Piers")
    b(12.49, 0.65, -4.57, 0.29, 0.30, 9.2, C_STONE_DARK, "East_Balcony_Rail")
    b(12.42, 0.95, -4.57, 0.43, 0.14, 9.2, C_VERDIGRIS_DARK, "East_Balcony_Rail")

    group = "East_Bell_Trestle"
    for x in (7.59, 11.12):
        stone_pier(b, x, 0.33, -1.94, 0.72, 3.16, group)
        b(x - 0.18, 3.30, -1.94, 0.36, 0.29, 1.50, C_VERDIGRIS_DARK, group)
    b(7.14, 3.49, -2.30, 4.43, 0.30, 0.56, C_SLATE_DARK, group)
    b(7.24, 3.79, -2.34, 4.23, 0.16, 0.64, C_PLASTER, group)
    b(9.11, 3.49, -2.07, 0.48, 0.24, 1.65, C_BRONZE_DARK, group)
    b(7.45, 0.33, -1.66, 3.80, 0.15, 2.55, C_SLATE_DARK, "East_Bell_Paving")
    for row in range(5):
        z = -1.51 + 0.45 * row
        for col in range(7):
            x = 7.60 + 0.50 * col
            shade = theme.bell_paving[(row // 2 + col) % len(theme.bell_paving)]
            b(x, 0.48, z, 0.478, 0.07, 0.425, shade, "East_Bell_Paving")
    for x in (7.65, 10.98):
        b(x, 0.55, -1.45, 0.041, 0.022, 2.10, C_BRONZE_LIGHT, "East_Bell_Paving")
    bell_group = "Motion_Belfry_Great_Bell" if theme.animated_wings else "East_Great_Bell"
    suspended_bell(
        b,
        9.35,
        1.05,
        -0.59,
        1.34,
        3.52,
        bell_group,
        "East_Hanging_Chains",
        moving=theme.animated_wings,
    )

    chimes = "East_Carillon_Pipes"
    b(7.03, 0.33, 1.66, 3.70, 0.22, 2.82, C_SLATE_DARK, chimes)
    b(7.13, 0.55, 1.76, 3.5, 0.10, 2.62, C_STONE_LIGHT, chimes)
    for index, height in enumerate((1.28, 1.78, 2.08, 1.60, 1.18, 0.91)):
        x = 7.43 + index * 0.53
        z = 1.97 + abs(index - 2) * 0.36
        pipe_group = f"Motion_Carillon_Pipe_{index}" if theme.animated_wings else chimes
        pipe_pivot = (x, 0.65, z) if theme.animated_wings else None
        b(
            x - 0.20,
            0.65,
            z - 0.20,
            0.40,
            height,
            0.40,
            C_VERDIGRIS if index % 2 else C_BRONZE,
            pipe_group,
            pivot=pipe_pivot,
        )
        b(
            x - 0.26,
            0.65 + height,
            z - 0.26,
            0.52,
            0.13,
            0.52,
            C_GOLD,
            pipe_group,
            pivot=pipe_pivot,
        )
        b(
            x - 0.14,
            0.78 + height,
            z - 0.14,
            0.28,
            0.027,
            0.28,
            C_GLOW_GOLD if theme.animated_wings else C_VOID,
            pipe_group,
            glow=theme.animated_wings,
            pivot=pipe_pivot,
        )
        if theme.animated_wings:
            b(
                x - 0.23,
                0.65 + height * 0.52,
                z - 0.23,
                0.46,
                0.08,
                0.46,
                C_GLOW_WARM,
                pipe_group,
                glow=True,
                pivot=pipe_pivot,
            )
        b(x - 0.052, 0.72, z + 0.25, 0.104, 0.083, 3.97 - z, C_BRONZE_DARK, chimes)
    b(7.15, 0.72, 3.97, 3.39, 0.18, 0.31, C_VERDIGRIS_DARK, chimes)
    if theme.animated_wings:
        build_carillon_halo(b, 8.76, 3.16, 2.52, 0.86, "Motion_Belfry_Carillon_Halo")

    for x, z, name in (
        (11.29, 2.31, "Motion_Belfry_Weight_L"),
        (11.77, 3.95, "Motion_Belfry_Weight_R"),
    ):
        pivot = (x, 2.56, z)
        stone_pier(b, x + 0.47, 0.33, z - 0.38, 0.43, 2.24, "East_Weight_Hoists")
        b(x - 0.14, 2.55, z - 0.56, 0.92, 0.17, 0.67, C_BRONZE_DARK, "East_Weight_Hoists")
        b(x - 0.07, 1.37, z - 0.07, 0.14, 1.20, 0.14, C_BRONZE_DARK, name, pivot=pivot)
        b(x - 0.36, 0.85, z - 0.36, 0.72, 0.60, 0.72, C_SLATE, name, pivot=pivot)
        b(x - 0.40, 1.00, z - 0.40, 0.80, 0.17, 0.80, C_GOLD, name, pivot=pivot)
    for x, z in ((7.48, -3.79), (7.13, 4.91), (10.52, 4.77), (11.67, -3.85)):
        lantern(b, x, 0.33, z, 0.38, "East_Signal_Lanterns")
        add_accent_cluster(b, x + 0.36, 0.33, z + 0.30, theme, 0.76, "East_Moss")


def build_outer_walkways(b, theme):
    """The wide camera sees architecture continue beyond each featured wing."""
    for side, center in ((-1, 0.5), (1, -0.8)):
        for row in range(7):
            x = side * (12.1 + row * 1.87)
            for col in range(11):
                z = center - 8.0 + col * 1.51
                color = (C_SLATE, C_SLATE_LIGHT, C_STONE_DARK)[(row * 2 + col) % 3]
                b(x - 0.91, 0.035, z, 1.81, 0.075, 1.45, color, "Outer_Stone_Galleries")
        for index in range(5):
            x = side * (14.2 + index * 2.46)
            z = -4.65 + index * 0.34 if side < 0 else 3.63 - index * 0.42
            height = (2.7, 2.14, 2.52, 1.42, 2.0)[index]
            stepped_arch(b, x, 0.14, z, 1.98, height, 0.58, "Outer_Clerestory")
            add_accent_cluster(b, x, 0.12, z + 0.52, theme, 1.07, "Outer_Gallery_Moss")
    for x, span in ((-5.0, 2.8), (-1.8, 2.4), (1.25, 2.35), (4.65, 2.85)):
        stepped_arch(b, x, 0.16, -7.05, span, 2.76, 0.45, "North_Clerestory")
    for x in (-10.0, -6.5, 6.5, 10.0):
        stone_pier(b, x, 0.09, 6.75, 0.64, 0.62, "South_Parapet")
        b(x - 1.25, 0.12, 6.5, 2.5, 0.18, 0.45, C_STONE_DARK, "South_Parapet")


def build_battlefield(theme):
    model = Model(theme.model_name, cards=True)
    build_battle_floor(model, theme)

    def b(x, y, z, w, h, d, color, group, glow=False, pivot=None):
        safe_prop_box(model, x, y, z, w, h, d, theme.palette.get(color, color), group, glow, pivot)

    build_camera_edges(b)
    build_west_gallery(b, theme)
    build_east_belfry(b, theme)
    build_outer_walkways(b, theme)
    model.finish(
        f"{theme.asset}.glb",
        source=SOURCE,
        metadata={
            "biome": theme.asset,
            "titleZh": theme.title_zh,
            "motionNodes": theme.motion_nodes,
            "peripheryLayout": {
                "mode": "authored-large",
                "mirroredRight": False,
                "zones": [
                    "north-clock-gate",
                    "west-pendulum-gallery",
                    "west-clockmaker-bench",
                    "east-bell-trestle",
                    "east-carillon",
                    "south-approach",
                    "outer-clerestory",
                ],
                "bounds": {"x": 29.2, "z": 20.0},
                "uniqueSpan": [24.0, 32.0],
                "boxes": len(model.boxes),
            },
        },
    )


def build_preview(theme):
    model = Model(theme.preview_name)

    def b(x, y, z, w, h, d, color, group="Architecture", glow=False, pivot=None):
        model.box(x, y, z, w, h, d, theme.preview_palette.get(color, color), group, glow, pivot)

    for col in range(-9, 10):
        for row in range(-6, 8):
            if (abs(col) >= 8 and abs(row) >= 5) or abs(col) + abs(row) > 13:
                continue
            x, z = col * 0.36, row * 0.36
            depth = 0.46 + (abs(col + 2 * row) % 3) * 0.1
            b(x - 0.18, -depth, z - 0.18, 0.36, depth, 0.36, C_SLATE_DARK, "Miniature_Plinth")
            color = (C_STONE, C_STONE_LIGHT, C_PLASTER)[(col + row // 2) % 3]
            if abs(col) > 4:
                color = (C_SLATE, C_SLATE_LIGHT, C_STONE_DARK)[(col + row) % 3]
            b(x - 0.17, 0.0, z - 0.17, 0.34, 0.10, 0.34, color, "Miniature_Paving")
    staircase(b, 0, 0.10, 2.02, 2.65, 0.37, 0.09, 4, "Preview_Approach")
    b(-1.29, 0.10, 0.57, 2.58, 0.36, 1.32, C_STONE_LIGHT, "Preview_Approach")
    for x in (-1.17, 1.17):
        b(x - 0.035, 0.49, 0.68, 0.07, 0.031, 1.0, C_GOLD, "Preview_Brass_Inlay")
    stepped_arch(b, -1.49, 0.11, -0.98, 1.99, 2.54, 0.43, "Preview_Pendulum_Gallery")
    b(-2.77, 2.71, -1.29, 2.49, 0.18, 0.66, C_SLATE_DARK, "Preview_Gallery_Roof")
    for tier in range(4):
        b(
            -2.64 + tier * 0.29,
            2.89 + tier * 0.11,
            -1.23 + tier * 0.035,
            2.23 - tier * 0.52,
            0.11,
            0.54 - tier * 0.07,
            C_VERDIGRIS_DARK if tier % 2 else C_SLATE,
            "Preview_Gallery_Roof",
        )
    pendulum_name = "Motion_Clocktower_Pendulum" if theme.animated_wings else "Preview_Pendulum"
    gear_name = "Motion_Clocktower_Gear_A" if theme.animated_wings else "Preview_Escapement"
    bell_name = "Motion_Belfry_Great_Bell" if theme.animated_wings else "Preview_Suspended_Bell"
    gear(b, -1.30, 0.55, -0.45, 0.44, "y", pendulum_name, moving=theme.animated_wings)
    gear(b, -2.18, 0.55, 0.18, 0.58, "y", gear_name, moving=theme.animated_wings)
    bell_trestle(
        b,
        1.20,
        0.20,
        -0.24,
        1.05,
        "Preview_Bell_Trestle",
        bell_name,
        "Preview_Hanging_Chain",
        moving_bell=theme.animated_wings,
    )
    stepped_arch(b, 1.67, 0.1, -1.68, 1.92, 1.21, 0.36, "Preview_Clerestory")
    for index, h in enumerate((0.67, 0.96, 0.79, 1.17)):
        x, z = 2.7 + 0.15 * (index % 2), 0.61 + index * 0.30
        b(x - 0.10, 0.10, z, 0.20, h, 0.20, C_VERDIGRIS, "Preview_Carillon")
        b(x - 0.13, 0.10 + h, z - 0.03, 0.26, 0.08, 0.26, C_GOLD, "Preview_Carillon")
    if theme.animated_wings:
        build_carillon_halo(b, 2.76, 1.62, 1.08, 0.44, "Motion_Belfry_Carillon_Halo")
    for x, z in ((-2.55, 1.04), (-1.55, 2.05), (1.57, 2.05), (2.9, -0.84)):
        lantern(b, x, 0.11, z, 0.27, "Preview_Lanterns")
        add_accent_cluster(b, x - 0.27, 0.11, z + 0.21, theme, 0.62, "Preview_Moss")
    preview_motions = (
        (
            "Motion_Clocktower_Pendulum",
            "Motion_Clocktower_Gear_A",
            "Motion_Belfry_Great_Bell",
            "Motion_Belfry_Carillon_Halo",
        )
        if theme.animated_wings
        else ()
    )
    model.finish(
        f"preview-{theme.asset}.glb",
        source=SOURCE,
        metadata={
            "biome": theme.asset,
            "suspendedGreatBell": True,
            **({"motionNodes": preview_motions} if preview_motions else {}),
        },
    )


def build_all():
    for theme in (RELIC_THEME, RADIANT_THEME):
        build_battlefield(theme)
        build_preview(theme)


if __name__ == "__main__":
    build_all()
