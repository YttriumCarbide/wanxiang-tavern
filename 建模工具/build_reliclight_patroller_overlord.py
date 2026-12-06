"""Build the gold-and-ivory Reliclight Patroller Overlord rig and sculpted SVG portrait."""

import math

import numpy as np

from overlord_rig_core import (
    PI,
    TAU,
    RiggedSculptor,
    catmull_rom_samples,
    euler_xyz_to_quat,
    plateau,
    pulse_peak,
    rot_matrix_xyz,
)

# Reliclight gold-and-white palette (matching Reliclight Great Bell & Reliclight constructs)
PORCELAIN = "#fff8ee"
IVORY = "#f3ebdc"
CREAM = "#dfd2bc"
GOLD_BRIGHT = "#f5d378"
GOLD = "#e5b85c"
GILT = "#b9863c"
OBSIDIAN = "#252632"
GLOW_WARM = "#ffe9a6"
GLOW_HOT = "#fffcf0"
OPTIC_CYAN = "#9ef5ff"
OPTIC_GOLD = "#ffd875"

# Tall Guardian bell-pagoda proportions: body height doubled (~5.2 units tall) as central focal mass
TURRET_PIVOT = (0.0, 4.18, 0.06)
OPTIC_PIVOT = (0.0, 4.86, 0.86)
MUZZLE_PIVOT = (0.0, 4.86, 1.12)
HIDDEN = (0.00001, 0.00001, 0.00001)
UP = np.array((0.0, 1.0, 0.0), dtype=np.float32)
CHASSIS_PIVOT = (0.0, 1.65, 0.0)

LEG_SPECS = (
    # Front-left claw reaches forward while the other five brace the chassis.
    {"yaw": -38.0, "raised": True, "reach": 1.02, "arch": 1.04},
    # Planted front-right stalker leg
    {"yaw": 39.0, "raised": False, "reach": 1.02, "arch": 1.05},
    # Planted mid-left leg
    {"yaw": -96.0, "raised": False, "reach": 1.06, "arch": 0.96},
    # Planted mid-right leg
    {"yaw": 98.0, "raised": False, "reach": 1.06, "arch": 0.96},
    # Rear-left stabilizer leg
    {"yaw": -145.0, "raised": False, "reach": 0.98, "arch": 0.88},
    # Rear-right stabilizer leg
    {"yaw": 145.0, "raised": False, "reach": 0.98, "arch": 0.88},
)

PORTRAIT_THEME = {
    "bg0": "#463722",
    "bg1": "#1e1b26",
    "bg2": "#0b0b12",
    "aura0": "#f7d983",
    "aura1": "#b38338",
    "rim": "#ffe79d",
    "rim_rgb": (1.24, 1.08, 0.72),
}


def unit_vec(vec):
    arr = np.asarray(vec, dtype=np.float32)
    norm = float(np.linalg.norm(arr))
    if norm < 1e-7:
        return np.array((0.0, 1.0, 0.0), dtype=np.float32)
    return arr / norm


def add_box(s, joint, mat, center, size, color, rot=(0.0, 0.0, 0.0), smooth=False):
    cx, cy, cz = center
    hx, hy, hz = size[0] * 0.5, size[1] * 0.5, size[2] * 0.5
    rmat = rot_matrix_xyz(*rot)
    corners = np.array(
        [
            [-hx, -hy, -hz],
            [hx, -hy, -hz],
            [hx, hy, -hz],
            [-hx, hy, -hz],
            [-hx, -hy, hz],
            [hx, -hy, hz],
            [hx, hy, hz],
            [-hx, hy, hz],
        ],
        dtype=np.float32,
    )
    verts = (corners @ rmat.T) + np.array((cx, cy, cz), dtype=np.float32)
    tris = [
        [0, 2, 1],
        [0, 3, 2],
        [4, 5, 6],
        [4, 6, 7],
        [0, 1, 5],
        [0, 5, 4],
        [2, 3, 7],
        [2, 7, 6],
        [1, 2, 6],
        [1, 6, 5],
        [0, 4, 7],
        [0, 7, 3],
    ]
    s.bucket(joint, mat).append(verts, tris, color, smooth=smooth)


def loft_scalloped_bell(
    s,
    joint,
    mat,
    profile,
    colors,
    *,
    z_offset=0.0,
    segs=60,
    arch_depth=0.0,
    arch_y_min=0.72,
    arch_y_max=1.95,
    flute_amp=0.0,
    flute_freq=6,
    cap_start=True,
    cap_end=True,
    smooth=True,
):
    """Loft a tall bell-shaped hull with 6 leg-bay cutouts along the lower skirt rim."""
    rings = []
    leg_angles = [math.radians(spec["yaw"]) for spec in LEG_SPECS]
    for y, rx, rz in profile:
        ring = []
        arch_weight = max(0.0, min(1.0, (arch_y_max - y) / max(0.08, arch_y_max - arch_y_min)))
        for idx in range(segs):
            ang = -TAU * idx / segs
            cutout = 0.0
            if arch_depth > 0.0 and arch_weight > 0.0:
                for leg_ang in leg_angles:
                    delta = math.atan2(math.sin(ang - leg_ang), math.cos(ang - leg_ang))
                    cutout = max(cutout, math.exp(-((delta / 0.26) ** 2)))
            rad_mod = 1.0 + flute_amp * math.cos(flute_freq * ang) - 0.075 * cutout * arch_weight
            y_lift = arch_depth * cutout * arch_weight
            ring.append(
                (
                    math.sin(ang) * rx * rad_mod,
                    y + y_lift,
                    z_offset + math.cos(ang) * rz * rad_mod,
                )
            )
        rings.append(ring)

    def color_fn(v_idx, _pt):
        ring_idx = min(v_idx // segs, len(colors) - 1)
        return colors[ring_idx]

    s.loft_rings(joint, mat, rings, color_fn, smooth=smooth, cap_start=cap_start, cap_end=cap_end)


def add_hull_medallion(s, joint, mats, center, normal, radius):
    """Sculpt a Reliclight concentric gold-and-glowing-eye spiral rondel on the tall bell hull."""
    n = unit_vec(normal)
    up_tangent = unit_vec(UP - n * float(np.dot(UP, n)))
    side = unit_vec(np.cross(up_tangent, n))
    c = np.asarray(center, dtype=np.float32)

    def ring_pts(offset_n, r_u, r_s, count=24):
        out = []
        for idx in range(count):
            a = -TAU * idx / count
            pt = c + n * offset_n + side * (math.cos(a) * r_s) + up_tangent * (math.sin(a) * r_u)
            out.append(pt.tolist())
        return out

    bezel_rings = [
        ring_pts(-0.02, radius * 1.16, radius * 1.02),
        ring_pts(0.05, radius * 1.06, radius * 0.94),
        ring_pts(0.075, radius * 0.82, radius * 0.72),
        ring_pts(0.032, radius * 0.68, radius * 0.60),
    ]
    s.loft_rings(
        joint,
        mats["gold"],
        bezel_rings,
        lambda idx, _v: [GILT, GOLD_BRIGHT, GOLD, GILT][min(idx // 24, 3)],
        cap_start=False,
        cap_end=False,
    )
    glow_rings = [
        ring_pts(0.034, radius * 0.68, radius * 0.60),
        ring_pts(0.060, radius * 0.48, radius * 0.42),
        ring_pts(0.078, radius * 0.22, radius * 0.20),
    ]
    s.loft_rings(
        joint,
        mats["glow"],
        glow_rings,
        lambda idx, _v: [GOLD_BRIGHT, GLOW_WARM, GLOW_HOT][min(idx // 24, 2)],
        cap_start=False,
        cap_end=True,
    )

    for sign in (-1.0, 1.0):
        scroll = [
            c + n * 0.048 + side * (sign * radius * 0.84) + up_tangent * (radius * 0.16),
            c + n * 0.056 + side * (sign * radius * 1.22) + up_tangent * (radius * 0.68),
            c + n * 0.038 + side * (sign * radius * 1.05) + up_tangent * (radius * 1.38),
        ]
        s.tube(
            joint,
            mats["gold"],
            scroll,
            [0.058, 0.048, 0.028],
            (GOLD_BRIGHT, GILT),
            segs=8,
            steps_per_seg=3,
        )


def build_chassis(s, joint, mats):
    """Sculpt a tall, imposing double-height Guardian bell-pagoda hull in Reliclight gold & white."""
    # 1. Recessed obsidian mechanical inner core & glowing underside reactor
    loft_scalloped_bell(
        s,
        joint,
        mats["obsidian"],
        [
            (0.54, 0.74, 0.74),
            (0.68, 1.32, 1.28),
            (1.12, 1.58, 1.52),
            (2.15, 1.36, 1.32),
            (3.35, 1.04, 1.02),
            (4.18, 0.80, 0.78),
        ],
        [OBSIDIAN] * 6,
        segs=44,
    )
    s.ellipsoid(
        joint,
        mats["glow"],
        (0.0, 0.58, 0.0),
        (0.54, 0.14, 0.54),
        GLOW_WARM,
        u_segs=20,
        v_segs=10,
    )
    s.torus(
        joint,
        mats["gold"],
        (0.0, 0.64, 0.0),
        0.68,
        0.068,
        GOLD,
        u_segs=28,
        v_segs=8,
        rot=(PI * 0.5, 0.0, 0.0),
    )

    # 2. Tier 1: Tall flared lower porcelain bell-skirt (y = 0.78 .. 2.46) with 6 arched leg bays
    loft_scalloped_bell(
        s,
        joint,
        mats["porcelain"],
        [
            (0.78, 1.88, 1.82),
            (0.92, 1.98, 1.92),
            (1.32, 1.92, 1.86),
            (1.78, 1.76, 1.70),
            (2.18, 1.56, 1.51),
            (2.46, 1.40, 1.36),
        ],
        [GOLD_BRIGHT, GOLD, PORCELAIN, IVORY, PORCELAIN, CREAM],
        segs=66,
        arch_depth=0.44,
        arch_y_min=0.78,
        arch_y_max=1.96,
        flute_amp=0.018,
        flute_freq=12,
        cap_start=False,
        cap_end=True,
    )

    # Heavy gilded lower skirt lip tracing the 6 tall leg arches
    lip_pts = []
    leg_angles = [math.radians(spec["yaw"]) for spec in LEG_SPECS]
    for idx in range(73):
        ang = TAU * idx / 72
        cutout = max(
            math.exp(-((math.atan2(math.sin(ang - la), math.cos(ang - la)) / 0.26) ** 2))
            for la in leg_angles
        )
        rad = 1.95 * (1.0 + 0.018 * math.cos(12 * ang) - 0.072 * cutout)
        lip_pts.append([math.sin(ang) * rad, 0.86 + 0.42 * cutout, math.cos(ang) * rad * 0.97])
    s.tube(
        joint,
        mats["gold"],
        lip_pts,
        0.072,
        GOLD_BRIGHT,
        segs=10,
        steps_per_seg=1,
        cap_ends=False,
    )

    # 3. Tier 2: Luminous waist seam + tall tapered central vessel body (y = 2.38 .. 3.64)
    s.torus(
        joint,
        mats["glow"],
        (0.0, 2.40, 0.02),
        1.44,
        0.052,
        GLOW_WARM,
        u_segs=44,
        v_segs=8,
        rot=(PI * 0.5, 0.0, 0.0),
    )
    s.torus(
        joint,
        mats["gold"],
        (0.0, 2.48, 0.02),
        1.49,
        0.068,
        GOLD_BRIGHT,
        u_segs=44,
        v_segs=8,
        rot=(PI * 0.5, 0.0, 0.0),
    )
    loft_scalloped_bell(
        s,
        joint,
        mats["porcelain"],
        [
            (2.42, 1.46, 1.42),
            (2.68, 1.52, 1.47),
            (3.02, 1.40, 1.36),
            (3.36, 1.24, 1.20),
            (3.64, 1.08, 1.05),
        ],
        [GILT, PORCELAIN, IVORY, PORCELAIN, GOLD],
        z_offset=0.02,
        segs=56,
        flute_amp=0.018,
        flute_freq=12,
        cap_start=False,
        cap_end=True,
    )
    s.torus(
        joint,
        mats["gold"],
        (0.0, 3.06, 0.02),
        1.41,
        0.052,
        GOLD,
        u_segs=42,
        v_segs=8,
        rot=(PI * 0.5, 0.0, 0.0),
    )

    # 4. Tier 3: Stepped upper shoulder & ornate beaded Reliclight neck collar (y = 3.58 .. 4.20)
    s.torus(
        joint,
        mats["glow"],
        (0.0, 3.60, 0.04),
        1.10,
        0.042,
        GLOW_WARM,
        u_segs=38,
        v_segs=8,
        rot=(PI * 0.5, 0.0, 0.0),
    )
    loft_scalloped_bell(
        s,
        joint,
        mats["porcelain"],
        [
            (3.58, 1.12, 1.08),
            (3.76, 1.16, 1.12),
            (3.98, 1.00, 0.97),
            (4.18, 0.90, 0.88),
        ],
        [GOLD_BRIGHT, PORCELAIN, IVORY, GILT],
        z_offset=0.04,
        segs=48,
        flute_amp=0.015,
        flute_freq=12,
        cap_start=False,
        cap_end=True,
    )
    s.torus(
        joint,
        mats["obsidian"],
        (0.0, 4.14, 0.05),
        0.92,
        0.090,
        OBSIDIAN,
        u_segs=40,
        v_segs=10,
        rot=(PI * 0.5, 0.0, 0.0),
    )
    s.torus(
        joint,
        mats["gold"],
        (0.0, 4.04, 0.05),
        0.98,
        0.055,
        GOLD_BRIGHT,
        u_segs=40,
        v_segs=8,
        rot=(PI * 0.5, 0.0, 0.0),
    )
    for k in range(16):
        ang = TAU * k / 16
        bx = math.sin(ang) * 0.97
        bz = 0.05 + math.cos(ang) * 0.97
        s.ellipsoid(
            joint,
            mats["glow" if k % 2 == 0 else "gold"],
            (bx, 4.15, bz),
            (0.050, 0.046, 0.050),
            GLOW_HOT if k % 2 == 0 else GOLD_BRIGHT,
            u_segs=10,
            v_segs=6,
        )

    # 5. Six grand Reliclight medallions on lower skirt + tall gilded ribs spanning the torso
    panel_yaws = (0.0, 62.0, -62.0, 122.0, -122.0, 180.0)
    for yaw_deg in panel_yaws:
        rad = math.radians(yaw_deg)
        nx, nz = math.sin(rad), math.cos(rad)
        add_hull_medallion(
            s,
            joint,
            mats,
            (nx * 1.76, 1.56, nz * 1.70),
            (nx, 0.28, nz),
            0.38 if abs(yaw_deg) < 70 else 0.33,
        )
        # Tall gilded filigree spine rising across the middle and upper bell tiers
        rib_pts = [
            [nx * 1.50, 2.50, 0.02 + nz * 1.45],
            [nx * 1.43, 3.04, 0.02 + nz * 1.39],
            [nx * 1.20, 3.58, 0.03 + nz * 1.16],
            [nx * 0.98, 4.02, 0.04 + nz * 0.95],
        ]
        s.tube(
            joint,
            mats["gold"],
            rib_pts,
            [0.072, 0.064, 0.056, 0.044],
            (GOLD_BRIGHT, GILT),
            segs=8,
            steps_per_seg=3,
        )
        s.tube(
            joint,
            mats["glow"],
            [
                [nx * 1.45, 2.58, 0.02 + nz * 1.40],
                [nx * 1.37, 3.08, 0.02 + nz * 1.33],
                [nx * 1.15, 3.54, 0.03 + nz * 1.12],
            ],
            [0.028, 0.026, 0.022],
            GLOW_WARM,
            segs=6,
            steps_per_seg=2,
        )


def build_turret(s, joint, iris, muzzle, mats):
    """Sculpt the tall Jomon/Guardian-proportioned crown turret, side lugs, visor, and laser eye."""
    s.torus(
        joint,
        mats["gold"],
        (0.0, 4.26, 0.06),
        0.92,
        0.068,
        GOLD_BRIGHT,
        u_segs=40,
        v_segs=8,
        rot=(PI * 0.5, 0.0, 0.0),
    )

    # Tall vessel head with waisted middle and flared crown rim (y = 4.22 .. 5.72)
    loft_scalloped_bell(
        s,
        joint,
        mats["porcelain"],
        [
            (4.22, 0.88, 0.86),
            (4.48, 0.98, 0.94),
            (4.86, 0.94, 0.91),
            (5.22, 0.86, 0.84),
            (5.52, 0.96, 0.90),
            (5.66, 0.86, 0.80),
            (5.74, 0.54, 0.50),
        ],
        [GILT, IVORY, PORCELAIN, IVORY, GOLD_BRIGHT, PORCELAIN, CREAM],
        z_offset=0.06,
        segs=48,
        flute_amp=0.022,
        flute_freq=8,
    )
    s.torus(
        joint,
        mats["gold"],
        (0.0, 5.54, 0.06),
        0.94,
        0.056,
        GOLD_BRIGHT,
        u_segs=36,
        v_segs=8,
        rot=(PI * 0.5, 0.0, 0.0),
    )
    s.torus(
        joint,
        mats["obsidian"],
        (0.0, 5.70, 0.06),
        0.58,
        0.046,
        OBSIDIAN,
        u_segs=28,
        v_segs=8,
        rot=(PI * 0.5, 0.0, 0.0),
    )
    s.ellipsoid(
        joint,
        mats["glow"],
        (0.0, 5.75, 0.06),
        (0.32, 0.07, 0.32),
        GLOW_WARM,
        u_segs=18,
        v_segs=8,
    )

    # Tall flared side-crown lugs / ancient ear handles on left & right of turret crown
    for sign in (-1.0, 1.0):
        ear_spine = [
            [sign * 0.78, 5.02, 0.05],
            [sign * 1.10, 5.32, 0.03],
            [sign * 1.26, 5.74, 0.02],
            [sign * 1.10, 5.98, 0.02],
        ]
        s.tube(
            joint,
            mats["porcelain"],
            ear_spine,
            [0.22, 0.20, 0.25, 0.17],
            (IVORY, PORCELAIN),
            segs=14,
            steps_per_seg=3,
            rx_scale=0.68,
            rz_scale=1.18,
        )
        s.torus(
            joint,
            mats["gold"],
            (sign * 1.18, 5.86, 0.02),
            0.20,
            0.055,
            GOLD_BRIGHT,
            u_segs=18,
            v_segs=8,
            rot=(0.15, 0.0, -sign * 0.52),
        )
        s.ellipsoid(
            joint,
            mats["glow"],
            (sign * 1.19, 5.86, 0.11),
            (0.078, 0.078, 0.048),
            GLOW_HOT,
            u_segs=12,
            v_segs=8,
        )
        cheek_scroll = [
            [sign * 0.90, 4.64, 0.34],
            [sign * 0.98, 4.86, -0.14],
            [sign * 0.70, 5.12, -0.70],
        ]
        s.tube(
            joint,
            mats["gold"],
            cheek_scroll,
            [0.062, 0.054, 0.040],
            (GOLD_BRIGHT, GILT),
            segs=8,
            steps_per_seg=3,
        )

    # Prominent Guardian armored brow visor & chin guard framing the central optic cannon
    brow_arch = [
        [-0.68, 4.80, 0.70],
        [-0.44, 5.18, 0.90],
        [0.0, 5.32, 1.02],
        [0.44, 5.18, 0.90],
        [0.68, 4.80, 0.70],
    ]
    s.tube(
        joint,
        mats["porcelain"],
        brow_arch,
        [0.12, 0.15, 0.17, 0.15, 0.12],
        (IVORY, PORCELAIN),
        segs=12,
        steps_per_seg=3,
    )
    s.tube(
        joint,
        mats["gold"],
        [
            [-0.60, 4.82, 0.76],
            [-0.36, 5.14, 0.96],
            [0.0, 5.25, 1.08],
            [0.36, 5.14, 0.96],
            [0.60, 4.82, 0.76],
        ],
        [0.052, 0.060, 0.068, 0.060, 0.052],
        GOLD_BRIGHT,
        segs=10,
        steps_per_seg=3,
    )
    chin_guard = [
        [-0.56, 4.66, 0.72],
        [-0.30, 4.50, 0.92],
        [0.0, 4.46, 1.00],
        [0.30, 4.50, 0.92],
        [0.56, 4.66, 0.72],
    ]
    s.tube(
        joint,
        mats["gold"],
        chin_guard,
        [0.055, 0.072, 0.080, 0.072, 0.055],
        (GILT, GOLD_BRIGHT),
        segs=10,
        steps_per_seg=3,
    )

    # Recessed obsidian optic barrel & ornate astrolabe sight rings
    s.tube(
        joint,
        mats["obsidian"],
        [(0.0, 4.86, 0.54), OPTIC_PIVOT, (0.0, 4.86, 1.02)],
        [0.36, 0.38, 0.34],
        OBSIDIAN,
        segs=24,
        steps_per_seg=1,
    )
    s.torus(
        joint,
        mats["gold"],
        (0.0, 4.86, 1.01),
        0.33,
        0.058,
        GOLD_BRIGHT,
        u_segs=32,
        v_segs=10,
        rot=(PI * 0.5, 0.0, 0.0),
    )
    s.torus(
        joint,
        mats["glow"],
        (0.0, 4.86, 1.04),
        0.25,
        0.026,
        OPTIC_CYAN,
        u_segs=28,
        v_segs=8,
        rot=(PI * 0.5, 0.0, 0.0),
    )
    for k in range(4):
        ang = k * PI * 0.5 + PI * 0.25
        add_box(
            s,
            joint,
            mats["gold"],
            (math.cos(ang) * 0.35, 4.86 + math.sin(ang) * 0.35, 1.04),
            (0.065, 0.14, 0.075),
            GOLD_BRIGHT,
            rot=(0.0, 0.0, ang + PI * 0.5),
        )

    # Glowing single optic eye core
    s.ellipsoid(
        iris,
        mats["optic_outer"],
        (0.0, 4.86, 0.99),
        (0.24, 0.24, 0.08),
        OPTIC_GOLD,
        u_segs=22,
        v_segs=12,
    )
    s.torus(
        iris,
        mats["optic_cyan"],
        (0.0, 4.86, 1.05),
        0.145,
        0.024,
        OPTIC_CYAN,
        u_segs=24,
        v_segs=8,
        rot=(PI * 0.5, 0.0, 0.0),
    )
    s.ellipsoid(
        iris,
        mats["optic_core"],
        (0.0, 4.86, 1.07),
        (0.10, 0.10, 0.05),
        GLOW_HOT,
        u_segs=16,
        v_segs=10,
    )

    # High-impact 3D Muzzle Focus Rings + Blazing Spear Flare (on Laser_Beam_FX)
    s.torus(
        muzzle,
        mats["optic_cyan"],
        (0.0, 4.86, 1.24),
        0.56,
        0.038,
        OPTIC_CYAN,
        u_segs=36,
        v_segs=8,
        rot=(PI * 0.5, 0.0, 0.0),
    )
    s.torus(
        muzzle,
        mats["optic_core"],
        (0.0, 4.86, 1.18),
        0.35,
        0.044,
        GLOW_HOT,
        u_segs=30,
        v_segs=8,
        rot=(PI * 0.5, 0.0, 0.0),
    )
    for rot_z in (0.0, PI * 0.5, PI * 0.25, -PI * 0.25):
        spike_len = 1.24 if abs(rot_z) < 0.1 or abs(rot_z - PI * 0.5) < 0.1 else 0.76
        add_box(
            s,
            muzzle,
            mats["optic_core"],
            (0.0, 4.86, 1.20),
            (spike_len, 0.048, 0.048),
            GLOW_HOT,
            rot=(0.0, 0.0, rot_z),
        )
    s.tube(
        muzzle,
        mats["optic_core"],
        [MUZZLE_PIVOT, (0.0, 4.86, 1.58), (0.0, 4.86, 2.62)],
        [0.19, 0.30, 0.020],
        (GLOW_HOT, OPTIC_CYAN),
        segs=14,
        steps_per_seg=2,
    )


def leg_splines(spec):
    """Keep the hip sockets tucked under the skirt and carry the arches out to wide-set claws."""
    yaw = math.radians(spec["yaw"])
    outward = np.array((math.sin(yaw), 0.0, math.cos(yaw)), dtype=np.float32)
    side = np.cross(UP, outward)
    reach = spec["reach"]
    arch = spec["arch"]

    if spec["raised"]:
        rise = [
            outward * 1.48 + UP * 1.26,
            outward * (2.08 * reach) + UP * (2.30 * arch),
            outward * (2.68 * reach) + UP * (3.40 * arch),
            outward * (3.22 * reach) + UP * (3.88 * arch),
        ]
        drop = [
            rise[-1],
            outward * (3.74 * reach) + UP * (3.83 * arch),
            outward * (4.18 * reach) + UP * (2.82 * arch),
            outward * (4.47 * reach) + UP * 1.12,
        ]
        claw_dir = unit_vec(outward * 0.52 - UP * 0.85)
    else:
        rise = [
            outward * 1.48 + UP * 1.24,
            outward * (1.98 * reach) + UP * (2.15 * arch),
            outward * (2.58 * reach) + UP * (3.15 * arch),
            outward * (3.15 * reach) + UP * (3.65 * arch),
        ]
        drop = [
            rise[-1],
            outward * (3.69 * reach) + UP * (3.44 * arch),
            outward * (4.13 * reach) + UP * (2.45 * arch),
            outward * (4.43 * reach) + UP * (1.28 * arch),
            outward * (4.58 * reach) + UP * 0.28,
        ]
        claw_dir = outward

    return outward, side, rise, drop, claw_dir


def add_vertebra_segments(s, joint, mats, control_pts, seg_count, r_start, r_end):
    """Build articulated Guardian leg segments: dark core conduit + stacked white-and-gold cups."""
    dense = catmull_rom_samples(control_pts, steps_per_seg=12)
    seg_lens = np.linalg.norm(np.diff(dense, axis=0), axis=1)
    arc = np.concatenate(([0.0], np.cumsum(seg_lens)))
    arc /= max(1e-6, float(arc[-1]))

    def sample_pos(u):
        u_clamped = max(0.0, min(1.0, float(u)))
        return np.array(
            [np.interp(u_clamped, arc, dense[:, k]) for k in range(3)], dtype=np.float32
        )

    s.tube(
        joint,
        mats["obsidian"],
        dense[::2],
        [r_start * 0.56, r_end * 0.58],
        OBSIDIAN,
        segs=10,
        steps_per_seg=1,
    )

    for idx in range(seg_count):
        u0 = (idx + 0.08) / seg_count
        u1 = (idx + 0.92) / seg_count
        frac = idx / max(1, seg_count - 1)
        rad = r_start + (r_end - r_start) * frac

        cuff_pts = [
            sample_pos(u0),
            sample_pos(u0 + (u1 - u0) * 0.24),
            sample_pos(u0 + (u1 - u0) * 0.78),
            sample_pos(u1),
        ]
        s.tube(
            joint,
            mats["porcelain"],
            cuff_pts,
            [rad * 0.70, rad * 0.94, rad * 1.04, rad * 0.84],
            (CREAM, PORCELAIN),
            segs=8,
            steps_per_seg=1,
            smooth=False,
        )
        gold_pts = [
            sample_pos(u0 + (u1 - u0) * 0.72),
            sample_pos(u0 + (u1 - u0) * 0.93),
        ]
        s.tube(
            joint,
            mats["gold"],
            gold_pts,
            [rad * 1.07, rad * 0.92],
            (GOLD_BRIGHT, GILT),
            segs=8,
            steps_per_seg=1,
            smooth=False,
        )
        if idx % 2 == 1 and idx < seg_count - 1:
            seam_p = sample_pos(min(0.99, u1 + 0.035 / seg_count))
            seam_p2 = sample_pos(min(1.0, u1 + 0.075 / seg_count))
            s.tube(
                joint,
                mats["glow"],
                [seam_p, seam_p2],
                [rad * 0.62, rad * 0.62],
                GLOW_WARM,
                segs=8,
                steps_per_seg=1,
            )


def build_leg(s, chassis, index, spec, mats):
    """Assemble hip housing, upper arch, knee joint, lower arch, and 3-talon claw foot."""
    outward, side, rise, drop, claw_dir = leg_splines(spec)
    hip = s.joint(f"Leg_{index}_Hip", chassis, rise[0])
    knee = s.joint(f"Leg_{index}_Knee", hip, drop[0])
    foot = s.joint(f"Leg_{index}_Foot", knee, drop[-1])

    s.ellipsoid(
        hip,
        mats["obsidian"],
        rise[0] - outward * 0.12,
        (0.40, 0.36, 0.40),
        OBSIDIAN,
        u_segs=14,
        v_segs=10,
    )
    s.ellipsoid(
        hip,
        mats["gold"],
        rise[0] + outward * 0.06,
        (0.36, 0.32, 0.36),
        GOLD,
        u_segs=14,
        v_segs=10,
    )

    caliber = 1.04 if index < 2 else 0.94
    add_vertebra_segments(s, hip, mats, rise, 8, 0.30 * caliber, 0.24 * caliber)

    s.ellipsoid(
        knee,
        mats["gold"],
        drop[0],
        (0.26 * caliber, 0.24 * caliber, 0.26 * caliber),
        GOLD_BRIGHT,
        u_segs=14,
        v_segs=10,
    )
    add_vertebra_segments(s, knee, mats, drop, 10, 0.24 * caliber, 0.175 * caliber)

    ankle = drop[-1]
    if spec["raised"]:
        axis = claw_dir
        ortho_a = unit_vec(np.cross(axis, UP))
        ortho_b = unit_vec(np.cross(ortho_a, axis))
        s.tube(
            foot,
            mats["porcelain"],
            [ankle - axis * 0.10, ankle + axis * 0.22],
            [0.20, 0.30],
            (IVORY, PORCELAIN),
            segs=10,
            steps_per_seg=1,
            smooth=False,
        )
        s.tube(
            foot,
            mats["gold"],
            [ankle + axis * 0.18, ankle + axis * 0.28],
            [0.31, 0.26],
            GOLD_BRIGHT,
            segs=10,
            steps_per_seg=1,
            smooth=False,
        )
        s.ellipsoid(
            foot,
            mats["glow"],
            ankle + axis * 0.24,
            (0.10, 0.10, 0.10),
            GLOW_WARM,
            u_segs=10,
            v_segs=8,
        )
        for k in range(3):
            ang = TAU * k / 3 + 0.35
            radial = ortho_a * math.cos(ang) + ortho_b * math.sin(ang)
            root = ankle + axis * 0.22 + radial * 0.20
            mid = ankle + axis * 0.48 + radial * 0.34
            tip = ankle + axis * 0.74 + radial * 0.18
            s.blade_prism(
                foot,
                mats["gold"],
                [root, mid, tip],
                [0.14, 0.12, 0.028],
                [0.085, 0.068, 0.022],
                GOLD_BRIGHT,
                OBSIDIAN,
            )
    else:
        s.tube(
            foot,
            mats["porcelain"],
            [ankle + UP * 0.14, ankle - UP * 0.08, ankle - UP * 0.18],
            [0.19, 0.31, 0.34],
            (IVORY, PORCELAIN),
            segs=10,
            steps_per_seg=1,
            smooth=False,
        )
        s.tube(
            foot,
            mats["gold"],
            [ankle - UP * 0.14, ankle - UP * 0.22],
            [0.35, 0.32],
            GOLD_BRIGHT,
            segs=10,
            steps_per_seg=1,
            smooth=False,
        )
        claw_angles = (-0.58, 0.58, PI)
        for c_idx, c_ang in enumerate(claw_angles):
            ca, sa = math.cos(c_ang), math.sin(c_ang)
            dir_xz = unit_vec(outward * ca + side * sa)
            reach_len = 0.56 if c_idx < 2 else 0.42
            root = ankle + dir_xz * 0.22 - UP * 0.14
            mid = ankle + dir_xz * (reach_len * 0.68) - UP * 0.17
            tip = np.array(
                (
                    ankle[0] + dir_xz[0] * reach_len,
                    0.015,
                    ankle[2] + dir_xz[2] * reach_len,
                ),
                dtype=np.float32,
            )
            s.blade_prism(
                foot,
                mats["gold"],
                [root, mid, tip],
                [0.15, 0.13, 0.034],
                [0.095, 0.075, 0.024],
                GOLD_BRIGHT,
                GILT,
            )

    return hip, knee, foot


def leg_quat(tangent, tilt, yaw=0.0):
    """Pitch around the leg's own lateral axis, then steer the hip around chassis up."""
    sin_tilt, cos_tilt = math.sin(tilt / 2), math.cos(tilt / 2)
    sin_yaw, cos_yaw = math.sin(yaw / 2), math.cos(yaw / 2)
    x, _, z = tangent * sin_tilt
    return [
        float(cos_yaw * x + sin_yaw * z),
        sin_yaw * cos_tilt,
        float(cos_yaw * z - sin_yaw * x),
        cos_yaw * cos_tilt,
    ]


def leg_pose(geometry, chassis_up, body_y, ankle_height, flex, yaw, curl):
    outward, tangent, rise, drop, _ = geometry
    thigh, shin = rise[-1] - rise[0], drop[-1] - drop[0]
    shin_radial, shin_y = float(shin @ outward), float(shin[1])
    sin_flex, cos_flex = math.sin(flex), math.cos(flex)
    radial = float(thigh @ outward) + shin_radial * cos_flex - shin_y * sin_flex
    vertical = float(thigh[1]) + shin_radial * sin_flex + shin_y * cos_flex

    hip_height = CHASSIS_PIVOT[1] + body_y + float(chassis_up @ (rise[0] - CHASSIS_PIVOT))
    steered = rot_matrix_xyz(0.0, yaw, 0.0) @ outward
    along, up = float(chassis_up @ steered), float(chassis_up[1])
    # Solve the hip pitch from the desired ankle height under the tilted chassis.
    a = radial * along + vertical * up
    b = radial * up - vertical * along
    height = (ankle_height - hip_height) / math.hypot(a, b)
    tilt = math.atan2(a, b) - math.asin(max(-1.0, min(1.0, height)))
    return (
        leg_quat(tangent, tilt, yaw),
        leg_quat(tangent, -flex),
        leg_quat(tangent, flex - tilt + curl),
    )


def build_clips(chassis, turret, iris, muzzle, legs):
    specs = {
        "Idle": (2.80, 30),
        "Charge_Up": (1.90, 30),
        "Normal_Attack": (1.95, 34),
        "Talon_Rend": (2.10, 36),
        "Patroller_Stampede": (3.20, 64),
        "Special_Attack": (3.40, 48),
        "Special_Action": (3.60, 50),
        "Break_Stagger": (1.95, 30),
    }
    clips = {}
    leg_geometry = [leg_splines(spec) for spec in LEG_SPECS]
    for clip, (seconds, frames) in specs.items():
        translations = {chassis: []}
        rotations = {name: [] for name in (chassis, turret, *(j for leg in legs for j in leg))}
        scales = {iris: [], muzzle: []}

        for frame in range(frames):
            t = frame / (frames - 1)
            phase = TAU * t
            body_y, body_z, pitch, yaw_body, roll = 0.0, 0.0, 0.0, 0.0, 0.0
            turret_yaw = 0.0
            eye_scale = 1.0
            flare_scale = HIDDEN
            crouch = 0.0
            prepare, strike, sweep = 0.0, 0.0, 0.0
            stampede_run, stampede_rear, stampede_land, stomp_hit = 0.0, 0.0, 0.0, 0.0

            if clip == "Idle":
                body_y = 0.048 * math.sin(phase)
                roll = 0.022 * math.sin(phase)
                turret_yaw = 0.24 * math.sin(phase) + 0.07 * math.sin(phase * 3.0)
                eye_scale = 1.0 + 0.10 * math.sin(phase * 2.0)
            elif clip in ("Charge_Up", "Special_Attack", "Special_Action"):
                charge = plateau(t, 0.05, 0.26, 0.48, 0.68)
                crouch = 0.20 * charge
                body_y = -0.24 * charge
                pitch = 0.08 * charge
                eye_scale = 1.0 + 0.55 * charge
                if clip == "Charge_Up":
                    turret_yaw = 0.14 * math.sin(phase * 2.0) * charge
                    ring_pulse = max(HIDDEN[0], 0.55 * charge)
                    flare_scale = (ring_pulse, ring_pulse, max(HIDDEN[0], 0.22 * charge))
                else:
                    discharge = plateau(t, 0.50, 0.55, 0.82, 0.94)
                    kick = pulse_peak(t, 0.55, 0.085)
                    body_z = -0.34 * kick
                    pitch -= 0.15 * kick
                    eye_scale += 0.28 * discharge
                    if clip == "Special_Action":
                        turret_yaw = (t - 0.56) * 4.6 * discharge
                    w_flare = max(HIDDEN[0], 0.78 * discharge + 1.45 * kick)
                    z_flare = max(HIDDEN[0], 1.35 * discharge + 0.55 * kick)
                    flare_scale = (w_flare, w_flare, z_flare)
            elif clip == "Patroller_Stampede":
                stampede_rear = plateau(t, 0.01, 0.08, 0.11, 0.16)
                stampede_run = plateau(t, 0.13, 0.19, 0.58, 0.63) + plateau(
                    t, 0.65, 0.70, 0.85, 0.90
                )
                stampede_land = pulse_peak(t, 0.90, 0.055)
                stomp_hit = pulse_peak(t, 0.38, 0.055)
                stride_phase = phase * 6.5
                body_y = (
                    0.22 * stampede_rear
                    - 0.34 * stampede_run
                    + 0.12 * abs(math.sin(stride_phase)) * stampede_run
                    - 0.22 * stomp_hit
                    - 0.34 * stampede_land
                )
                body_z = -0.24 * stampede_rear + 0.18 * stampede_run
                pitch = (
                    -0.16 * stampede_rear
                    + 0.16 * stampede_run
                    + 0.07 * stomp_hit
                    + 0.12 * stampede_land
                )
                yaw_body = 0.08 * math.sin(stride_phase) * stampede_run
                roll = 0.055 * math.cos(stride_phase) * stampede_run
                turret_yaw = -yaw_body * 0.8
                eye_scale = 1.0 + 0.34 * (stampede_rear + stampede_run)
            elif clip in ("Normal_Attack", "Talon_Rend"):
                prepare = plateau(t, 0.04, 0.28, 0.35, 0.48)
                strike = pulse_peak(t, 0.48, 0.15)
                sweep = plateau(t, 0.34, 0.46, 0.68, 0.86) if clip == "Talon_Rend" else 0.0
                body_y = 0.16 * prepare - 0.20 * strike
                body_z = -0.18 * prepare + 0.28 * strike
                pitch = -0.12 * prepare + 0.22 * strike
                yaw_body = 0.18 * math.sin(phase) * sweep
                turret_yaw = -yaw_body * 0.7
            elif clip == "Break_Stagger":
                crouch = plateau(t, 0.10, 0.34, 0.76, 0.98)
                body_y = -0.56 * crouch
                pitch = 0.26 * crouch
                roll = -0.15 * crouch
                turret_yaw = -0.38 * crouch
                eye_scale = max(0.32, 1.0 - 0.62 * crouch)

            translations[chassis].append((0.0, body_y, body_z))
            rotations[chassis].append(euler_xyz_to_quat(pitch, yaw_body, roll))
            rotations[turret].append(euler_xyz_to_quat(-pitch * 0.45, turret_yaw, 0.0))
            scales[iris].append((eye_scale, eye_scale, eye_scale))
            scales[muzzle].append(flare_scale)

            chassis_up = rot_matrix_xyz(-pitch, -yaw_body, -roll)[:, 1]
            for index, (joints, geometry) in enumerate(zip(legs, leg_geometry)):
                outward, _, _, drop, _ = geometry
                rest_height = float(drop[-1][1])
                support_height = 0.78 if LEG_SPECS[index]["raised"] else 0.28
                raised_height = rest_height - support_height
                side_sign = -1.0 if index % 2 == 0 else 1.0
                ankle_height = rest_height - raised_height * min(1.0, crouch * 5.0)
                flex = 0.52 * crouch
                yaw_sweep, curl = 0.0, 0.0

                if clip == "Patroller_Stampede":
                    # Alternating hexapod tripod gallop: reach forward (+Z) during swing,
                    # drive backward (-Z) during ground stance, with low predatory chassis crouch.
                    gait_phase = phase * 6.5 + (0.0 if index in (0, 3, 4) else PI)
                    lift_wave = max(0.0, math.sin(gait_phase))
                    swing = (lift_wave**0.85) * stampede_run * (1.0 - 0.7 * stomp_hit)
                    stride = -math.cos(gait_phase) * stampede_run
                    plant = max(stampede_run, stampede_land)
                    ankle_height -= raised_height * plant
                    if index < 2:
                        # Front pair reaches forward high, claws down and pulls ground backward.
                        ankle_height += 1.08 * swing + 0.96 * stampede_rear
                        flex = (
                            0.18 * stampede_run
                            + 0.34 * swing
                            - 0.26 * stride
                            + 0.28 * stampede_rear
                            + 0.24 * stampede_land
                            + 0.16 * stomp_hit
                        )
                        yaw_sweep = side_sign * (0.28 * stride - 0.08 * stampede_run)
                        curl = 0.32 * swing - 0.14 * max(0.0, -stride)
                    elif index < 4:
                        # Middle legs row hard front-to-back like spider/Guardian running legs.
                        ankle_height += 0.92 * swing
                        flex = (
                            0.24 * stampede_run
                            + 0.32 * swing
                            + 0.26 * stampede_land
                            + 0.18 * stomp_hit
                        )
                        yaw_sweep = side_sign * 0.44 * stride
                        curl = 0.24 * swing
                    else:
                        # Rear pair pushes off backward during stance and tucks forward during swing.
                        ankle_height += 0.86 * swing
                        flex = (
                            0.16 * stampede_run
                            + 0.30 * swing
                            + 0.28 * stride
                            + 0.22 * stampede_land
                            + 0.15 * stomp_hit
                        )
                        yaw_sweep = side_sign * (0.34 * stride + 0.08 * stampede_run)
                        curl = 0.22 * swing + 0.12 * max(0.0, -stride)
                elif index < 2:
                    ankle_height += 0.94 * prepare * (1.0 - strike) - raised_height * strike
                    ankle_height += 0.34 * sweep
                    flex += 0.30 * prepare - 0.18 * strike
                    yaw_sweep = side_sign * 0.39 * sweep
                    curl = 0.19 * prepare

                pose = leg_pose(geometry, chassis_up, body_y, ankle_height, flex, yaw_sweep, curl)
                for joint, rotation in zip(joints, pose):
                    rotations[joint].append(rotation)

        tracks = {}
        for key, channels in (
            ("translation", translations),
            ("rotation", rotations),
            ("scale", scales),
        ):
            for jname, values in channels.items():
                tracks.setdefault(jname, {})[key] = values
        times = np.linspace(0.0, seconds, frames).tolist()
        clips[clip] = (times, tracks)
    return clips


def main():
    s = RiggedSculptor("reliclightPatroller", "遗光巡逻者")
    mats = {
        "porcelain": s.mat(
            "Reliclight_Porcelain",
            metallic=0.08,
            roughness=0.26,
            emissive=[0.045, 0.040, 0.030],
            pbr_kind="lunar_opal",
        ),
        "gold": s.mat(
            "Reliclight_Gilt_Filigree",
            metallic=0.82,
            roughness=0.22,
            emissive=[0.085, 0.062, 0.020],
            pbr_kind="brass_astrolabe",
        ),
        "obsidian": s.mat(
            "Reliclight_Obsidian_Core",
            metallic=0.46,
            roughness=0.40,
            pbr_kind="filigree_iron",
        ),
        "glow": s.mat(
            "Reliclight_Solar_Vein",
            metallic=0.06,
            roughness=0.14,
            emissive=[1.28, 0.94, 0.36],
        ),
        "optic_outer": s.mat(
            "Optic_Target_Ring",
            metallic=0.10,
            roughness=0.14,
            emissive=[1.45, 0.92, 0.28],
        ),
        "optic_cyan": s.mat(
            "Optic_Focus_Lens",
            metallic=0.05,
            roughness=0.10,
            emissive=[0.75, 1.65, 1.95],
        ),
        "optic_core": s.mat(
            "Optic_Laser_Core",
            metallic=0.04,
            roughness=0.08,
            emissive=[2.15, 1.95, 1.35],
        ),
    }

    chassis = s.joint("Armored_Chassis", pivot=CHASSIS_PIVOT)
    turret = s.joint("Gimbal_Turret", chassis, TURRET_PIVOT)
    iris = s.joint("Eye_Core_Joint", turret, OPTIC_PIVOT)
    muzzle_anchor = s.joint("Laser_Beam_FX", turret, MUZZLE_PIVOT)
    muzzle_flare = s.joint(
        "Muzzle_Flare_Rig",
        muzzle_anchor,
        MUZZLE_PIVOT,
        rest_scale=HIDDEN,
        extras={"ignoreBounds": True, "transientEffect": True},
    )

    build_chassis(s, chassis, mats)
    build_turret(s, turret, iris, muzzle_flare, mats)
    legs = [build_leg(s, chassis, idx, spec, mats) for idx, spec in enumerate(LEG_SPECS)]

    s.export_glb(
        "reliclight-patroller.glb",
        "reliclight-patroller",
        build_clips(chassis, turret, iris, muzzle_flare, legs),
        source_name="建模工具/build_reliclight_patroller_overlord.py",
        svg_theme=PORTRAIT_THEME,
    )


if __name__ == "__main__":
    main()
