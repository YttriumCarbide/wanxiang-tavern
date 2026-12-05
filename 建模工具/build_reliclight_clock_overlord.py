"""Build the colossal sculpted PBR animated Overlord GLB & SVG portrait for 遗光时钟 (Reliclight Great Bell).

Frameless roof-suspended design:
  - Zero ground gantry pillars or frame arches.
  - Massive ivory-gilded-obsidian Great Bell suspended midair from a high unseen cathedral vault.
  - Heavy forged multi-strand chains & bronze drive rod rise straight past the top edge of the camera viewport
    (tagged ignoreBounds=True so portrait framing and runtime card-scale focus 100% on the colossal bell body).
"""

import math
import numpy as np

from overlord_rig_core import (
    PI,
    TAU,
    RiggedSculptor,
    bell_window,
    euler_xyz_to_quat,
    lerp_hex,
    plateau,
    pulse_peak,
    rot_matrix_xyz,
    smoothstep,
)

SVG_THEME_CLOCK = {
    "bg0": "#3b2f1d",
    "bg1": "#1a1a26",
    "bg2": "#0a0b12",
    "aura0": "#f5d47a",
    "aura1": "#a97d32",
    "rim": "#ffe596",
    "rim_rgb": (1.22, 1.04, 0.65),
}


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
    verts = (corners @ rmat.T) + np.array([cx, cy, cz], dtype=np.float32)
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


def add_torus(
    s,
    joint,
    mat,
    center,
    major_r,
    minor_r,
    color,
    major_segs=36,
    minor_segs=10,
    rot=(0.0, 0.0, 0.0),
    smooth=True,
):
    cx, cy, cz = center
    rmat = rot_matrix_xyz(*rot)
    verts, uvs = [], []
    for i in range(major_segs):
        u = (i / major_segs) * TAU
        cu, su = math.cos(u), math.sin(u)
        for j in range(minor_segs):
            v = (j / minor_segs) * TAU
            cv, sv = math.cos(v), math.sin(v)
            r = major_r + minor_r * cv
            local = np.array([r * cu, minor_r * sv, r * su], dtype=np.float32)
            w = rmat @ local + np.array([cx, cy, cz], dtype=np.float32)
            verts.append(w.tolist())
            uvs.append([i / major_segs * 4.0, j / minor_segs])
    tris = []
    for i in range(major_segs):
        inext = (i + 1) % major_segs
        for j in range(minor_segs):
            jnext = (j + 1) % minor_segs
            a = i * minor_segs + j
            b = inext * minor_segs + j
            c = inext * minor_segs + jnext
            d = i * minor_segs + jnext
            tris.append([a, b, c])
            tris.append([a, c, d])
    s.bucket(joint, mat).append(verts, tris, color, uvs=uvs, smooth=smooth)


def add_lathe_bell(s, joint, mats, profile_yr, color_fn, segs=48):
    """Loft the outward ceramic shell, inward lining, and the exposed gold lip."""

    def ring_at(y, radius, direction):
        ring = []
        for i in range(segs):
            ang = direction * (i / segs) * TAU
            flute = 1.0 + 0.020 * math.cos(ang * 12.0)
            ring.append([math.cos(ang) * radius * flute, y, math.sin(ang) * radius * flute])
        return ring

    outer = [ring_at(y, radius, 1) for y, radius in reversed(profile_yr)]
    inner = [ring_at(y + 0.045, radius * 0.84, -1) for y, radius in reversed(profile_yr[1:])]
    s.loft_rings(joint, mats["ivory"], outer, color_fn, cap_start=False, cap_end=True)
    s.loft_rings(joint, mats["obsidian"], inner, "#27232f", cap_start=False, cap_end=True)
    mouth_y, mouth_radius = profile_yr[-1]
    lip = [ring_at(mouth_y + 0.045, mouth_radius * 0.84, 1), outer[0]]
    s.loft_rings(joint, mats["gold"], lip, "#edbe73", cap_start=False, cap_end=False)


def add_gear_ring(
    s, joint, mat, center, radius, minor_r, teeth, color, rot=(0.0, 0.0, 0.0), tooth_len=0.24
):
    add_torus(s, joint, mat, center, radius, minor_r, color, major_segs=40, minor_segs=8, rot=rot)
    rmat = rot_matrix_xyz(*rot)
    c = np.array(center, dtype=np.float32)
    for k in range(teeth):
        ang = (k / teeth) * TAU
        local_pos = np.array(
            [
                math.cos(ang) * (radius + tooth_len * 0.5),
                0.0,
                math.sin(ang) * (radius + tooth_len * 0.5),
            ],
            dtype=np.float32,
        )
        wpos = rmat @ local_pos + c
        add_box(
            s,
            joint,
            mat,
            wpos.tolist(),
            (tooth_len, minor_r * 1.45, minor_r * 1.65),
            color,
            rot=(rot[0], rot[1] - ang, rot[2]),
            smooth=False,
        )


def add_chain_strand(
    s, joint, mat_link, mat_pin, x0, z0, x1, z1, y0, y1, link_pitch=0.42, radius=0.17
):
    """Sculpt an authentic alternating 90-degree heavy forged iron/bronze chain strand."""
    span = y1 - y0
    count = max(2, int(round(span / link_pitch)))
    for idx in range(count):
        u = (idx + 0.5) / count
        lx = x0 + (x1 - x0) * u
        lz = z0 + (z1 - z0) * u
        ly = y0 + span * u
        rot_y = 0.0 if idx % 2 == 0 else PI * 0.5
        add_torus(
            s,
            joint,
            mat_link if idx % 3 else mat_pin,
            (lx, ly, lz),
            radius,
            radius * 0.36,
            "#252936" if idx % 3 else "#c99e4c",
            major_segs=14,
            minor_segs=6,
            rot=(PI * 0.5, rot_y, 0.0),
        )


def sculpt_roof_tether(s, tether_j, mats):
    """Soaring heavy ceiling chains & bronze drive column extending from the bell shackle (y=5.65)
    only slightly beyond the scene crop so the chain implies an unseen ceiling without towering above the bell.
    """
    s.tube(
        tether_j,
        mats["bronze"],
        [[0.0, 5.62, 0.0], [0.0, 11.20, 0.0], [0.0, 17.60, 0.0]],
        [0.20, 0.18, 0.18],
        ("#8f6f43", "#6d5332"),
        segs=12,
        steps_per_seg=2,
    )

    anchors = [
        (-0.56, 0.34, -0.82, 0.48),
        (0.56, 0.34, 0.82, 0.48),
        (-0.56, -0.34, -0.82, -0.48),
        (0.56, -0.34, 0.82, -0.48),
    ]
    for x0, z0, x1, z1 in anchors:
        add_chain_strand(
            s,
            tether_j,
            mats["obsidian"],
            mats["gold"],
            x0,
            z0,
            x1,
            z1,
            5.74,
            6.92,
            link_pitch=0.46,
            radius=0.20,
        )

    for cy_collar, rad_c in [
        (6.85, 0.72),
        (8.65, 0.80),
        (10.65, 0.86),
        (12.85, 0.92),
        (15.20, 0.96),
    ]:
        add_torus(
            s,
            tether_j,
            mats["gold"],
            (0.0, cy_collar, 0.0),
            rad_c,
            0.095,
            "#ddb460",
            major_segs=28,
            minor_segs=8,
        )
        add_box(
            s,
            tether_j,
            mats["obsidian"],
            (0.0, cy_collar, 0.0),
            (rad_c * 1.95, 0.18, 0.24),
            "#222632",
        )


def sculpt_colossal_bell(s, bell_j, clapper_j, hour_j, minute_j, ring_out_j, ring_in_j, mats):
    """Sculpt the colossal frameless Reliclight Great Bell."""
    add_box(s, bell_j, mats["obsidian"], (0.0, 5.42, 0.0), (1.36, 0.44, 0.92), "#232734")
    add_box(s, bell_j, mats["gold"], (0.0, 5.66, 0.0), (1.52, 0.14, 1.04), "#e5bd6a")
    add_torus(
        s,
        bell_j,
        mats["gold"],
        (0.0, 5.76, 0.0),
        0.42,
        0.11,
        "#f2d282",
        major_segs=24,
        minor_segs=8,
        rot=(PI * 0.5, 0.0, 0.0),
    )
    s.ellipsoid(bell_j, mats["glow"], (0.0, 5.42, 0.48), (0.20, 0.20, 0.10), "#fff1bf", 14, 10)
    for sx in (-0.54, 0.54):
        for sz in (-0.32, 0.32):
            add_torus(
                s,
                bell_j,
                mats["obsidian"],
                (sx, 5.76, sz),
                0.19,
                0.068,
                "#262a37",
                major_segs=14,
                minor_segs=6,
                rot=(PI * 0.5, 0.35 * sx, 0.0),
            )

    s.tube(
        bell_j,
        mats["bronze"],
        [[0.0, 5.32, 0.0], [0.0, 4.52, 0.0]],
        [0.32, 0.46],
        "#8a6b41",
        segs=14,
        steps_per_seg=2,
    )
    for k in range(6):
        ang = k * TAU / 6
        s.tube(
            bell_j,
            mats["gold"],
            [
                [math.cos(ang) * 0.28, 5.24, math.sin(ang) * 0.28],
                [math.cos(ang) * 0.88, 4.92, math.sin(ang) * 0.88],
                [math.cos(ang) * 0.76, 4.46, math.sin(ang) * 0.76],
            ],
            [0.11, 0.145, 0.125],
            "#e6be6c",
            segs=10,
            steps_per_seg=2,
        )

    bell_profile = [
        (4.58, 0.56),
        (4.46, 1.04),
        (4.16, 1.28),
        (3.62, 1.40),
        (3.02, 1.52),
        (2.42, 1.68),
        (1.88, 1.92),
        (1.48, 2.10),
        (1.32, 2.14),
        (1.20, 1.98),
    ]

    def bell_color(_idx, v):
        y = float(v[1])
        if y < 1.49:
            return "#ecc37a"
        t = max(0.0, min(1.0, (y - 1.49) / 2.7))
        return lerp_hex("#eadbd6", "#fff4e8", t)

    add_lathe_bell(s, bell_j, mats, bell_profile, bell_color)

    for by, brad, bthick, mkey, col in [
        (4.36, 1.14, 0.105, "gold", "#efc57e"),
        (3.74, 1.39, 0.081, "obsidian", "#302a35"),
        (2.30, 1.74, 0.090, "gold", "#deb070"),
        (1.42, 2.12, 0.135, "gold", "#ffe0a2"),
    ]:
        add_torus(
            s, bell_j, mats[mkey], (0.0, by, 0.0), brad, bthick, col, major_segs=44, minor_segs=10
        )

    for k in range(12):
        ang = k * TAU / 12 + PI / 12
        rx = math.cos(ang) * 2.00
        rz = math.sin(ang) * 2.00
        add_box(
            s,
            bell_j,
            mats["glow"],
            (rx, 1.66, rz),
            (0.08, 0.22, 0.14),
            "#ffe79e",
            rot=(0.0, -ang, 0.22),
        )

    for k in range(8):
        ang = k * TAU / 8 + PI / 8
        pts = [
            [math.cos(ang) * 1.08, 4.38, math.sin(ang) * 1.08],
            [math.cos(ang) * 1.44, 3.32, math.sin(ang) * 1.44],
            [math.cos(ang) * 1.76, 2.26, math.sin(ang) * 1.76],
            [math.cos(ang) * 2.10, 1.44, math.sin(ang) * 2.10],
        ]
        s.tube(
            bell_j,
            mats["obsidian"],
            pts,
            [0.058, 0.070, 0.081, 0.093],
            "#302a35",
            segs=8,
            steps_per_seg=2,
        )

    dial_y, dial_z = 3.02, 1.56
    add_torus(
        s,
        bell_j,
        mats["gold"],
        (0.0, dial_y, dial_z),
        1.14,
        0.115,
        "#f2d17d",
        major_segs=40,
        minor_segs=10,
        rot=(PI * 0.5, 0.0, 0.0),
    )
    add_torus(
        s,
        bell_j,
        mats["obsidian"],
        (0.0, dial_y, dial_z - 0.02),
        1.01,
        0.075,
        "#1d202b",
        major_segs=36,
        minor_segs=8,
        rot=(PI * 0.5, 0.0, 0.0),
    )
    s.ellipsoid(
        bell_j,
        mats["obsidian"],
        (0.0, dial_y, dial_z - 0.05),
        (1.04, 1.04, 0.10),
        "#191c27",
        30,
        10,
    )
    s.ellipsoid(
        bell_j,
        mats["glow"],
        (0.0, dial_y, dial_z + 0.03),
        (0.30, 0.30, 0.09),
        "#fff3c4",
        18,
        10,
    )
    for k in range(12):
        ang = k * TAU / 12
        major = k % 3 == 0
        rx = math.cos(ang) * 0.85
        ry = dial_y + math.sin(ang) * 0.85
        add_box(
            s,
            bell_j,
            mats["glow"] if major else mats["gold"],
            (rx, ry, dial_z + 0.06),
            (0.20 if major else 0.13, 0.08 if major else 0.055, 0.07),
            "#fff2c2" if major else "#e6be6c",
            rot=(0.0, 0.0, ang),
        )

    add_box(
        s, hour_j, mats["gold"], (0.0, dial_y + 0.30, dial_z + 0.11), (0.12, 0.68, 0.055), "#f5d98c"
    )
    s.ellipsoid(
        hour_j,
        mats["glow"],
        (0.0, dial_y + 0.54, dial_z + 0.12),
        (0.13, 0.13, 0.06),
        "#ffe498",
        12,
        8,
    )
    add_box(
        s,
        minute_j,
        mats["glow"],
        (0.0, dial_y + 0.43, dial_z + 0.16),
        (0.08, 0.96, 0.05),
        "#fff2c2",
    )
    add_box(
        s,
        minute_j,
        mats["gold"],
        (0.0, dial_y - 0.15, dial_z + 0.16),
        (0.095, 0.28, 0.05),
        "#cfa452",
    )
    s.ellipsoid(
        minute_j, mats["gold"], (0.0, dial_y, dial_z + 0.18), (0.15, 0.15, 0.10), "#e6be6c", 14, 10
    )

    s.tube(
        clapper_j,
        mats["bronze"],
        [[0.0, 4.15, 0.0], [0.0, 1.22, 0.0]],
        [0.16, 0.21],
        "#8c6d42",
        segs=12,
        steps_per_seg=2,
    )
    s.ellipsoid(clapper_j, mats["gold"], (0.0, 1.08, 0.0), (0.58, 0.58, 0.58), "#e8c170", 24, 14)
    add_torus(s, clapper_j, mats["obsidian"], (0.0, 1.08, 0.0), 0.60, 0.095, "#232632", 26, 8)
    add_torus(
        s,
        clapper_j,
        mats["glow"],
        (0.0, 1.08, 0.0),
        0.53,
        0.075,
        "#ffe59a",
        26,
        8,
        rot=(PI * 0.5, 0.0, 0.0),
    )
    s.tube(
        clapper_j,
        mats["gold"],
        [[0.0, 0.66, 0.0], [0.0, 0.24, 0.0]],
        [0.28, 0.035],
        ("#e6be6c", "#fff0be"),
        segs=10,
        steps_per_seg=2,
    )

    add_gear_ring(
        s,
        ring_out_j,
        mats["gold"],
        (0.0, 2.92, 0.0),
        2.54,
        0.10,
        18,
        "#efbf74",
        # Tilt the rings toward the arena so the bell remains the main silhouette.
        rot=(1.02, 0.0, -0.14),
        tooth_len=0.26,
    )
    add_gear_ring(
        s,
        ring_in_j,
        mats["gold"],
        (0.0, 2.92, 0.0),
        2.22,
        0.050,
        14,
        "#c99558",
        rot=(0.72, 0.0, 0.16),
        tooth_len=0.13,
    )


def add_resonance_arcs(s, joint, mat, radius, width, arc_spans, horizontal, color):
    """Broken tapered ribbons read as pressure in motion, even at the wide battle angle."""
    x, y, z = s.joints[joint]["pivot"]
    vertices, triangles, colors = [], [], []
    for start, sweep in arc_spans:
        first = len(vertices)
        segments = max(5, math.ceil(sweep * 13))
        for k in range(segments + 1):
            fraction = k / segments
            angle = start + sweep * fraction
            flare = math.sin(fraction * PI) ** 0.75
            for offset in (-1, 1):
                r = radius + offset * width * max(0.025, flare) * 0.5
                u, v = math.cos(angle) * r, math.sin(angle) * r
                vertices.append([x + u, y, z + v] if horizontal else [x + u, y + v, z])
                colors.append(lerp_hex("#8d4d2b", color, flare))
            if k:
                a = first + (k - 1) * 2
                triangles.extend(([a, a + 1, a + 3], [a, a + 3, a + 2]))
    s.bucket(joint, mat).append(vertices, triangles, lambda i, _v: colors[i], smooth=False)


def sculpt_resonance_fx(s, wave_fx, dial_fx, toll_fx, mats):
    face_arcs = ((0.16, 0.70), (1.13, 0.86), (2.24, 0.77), (3.32, 0.61), (4.24, 0.94), (5.50, 0.54))
    wake_arcs = ((0.06, 0.43), (0.72, 0.64), (1.65, 0.80), (2.67, 0.45), (3.55, 0.36))
    add_resonance_arcs(s, wave_fx, mats["fx_haze"], 2.20, 0.23, wake_arcs, False, "#c1773f")
    add_resonance_arcs(s, wave_fx, mats["fx_edge"], 2.20, 0.048, wake_arcs, False, "#df9c58")
    add_resonance_arcs(s, wave_fx, mats["fx_edge"], 1.60, 0.032, face_arcs[1:5], False, "#b87545")
    add_resonance_arcs(s, dial_fx, mats["fx_edge"], 2.38, 0.040, face_arcs, False, "#d79e60")
    add_resonance_arcs(s, dial_fx, mats["fx_haze"], 1.88, 0.12, face_arcs, False, "#ab633e")
    add_resonance_arcs(s, toll_fx, mats["fx_haze"], 2.72, 0.28, face_arcs, True, "#bc7848")
    add_resonance_arcs(s, toll_fx, mats["fx_edge"], 2.72, 0.047, face_arcs, True, "#e1a665")
    add_resonance_arcs(s, toll_fx, mats["fx_edge"], 2.13, 0.040, wake_arcs, True, "#ce8752")


def afterring(t, strike, cycles, amplitude):
    """Keep the collision phase sharp and let each rebound decay into rest."""
    progress = max(0.0, (t - strike) / (1.0 - strike))
    return amplitude * (1.0 - progress) ** 2.8 * math.sin(TAU * cycles * progress)


def resonance_scale(t, strike, end, radius):
    if t <= strike or t >= end:
        return 0.00001
    age = (t - strike) / (end - strike)
    # Open outward; collapse only the final fragments instead of retracting the wave.
    return radius * (0.35 + 0.65 * smoothstep(0.0, 0.75, age)) * (1.0 - smoothstep(0.85, 1.0, age))


def build_clock_clips():
    """Animate the suspended assembly, separate from the floor and face waveforms."""
    clip_specs = [
        ("Idle", 4.6, 48),
        ("Charge_Up", 2.0, 34),
        ("Normal_Attack", 2.1, 28),
        ("Special_Attack", 2.8, 34),
        ("Special_Action", 2.5, 30),
        ("Talon_Rend", 3.05, 45),
        ("Break_Stagger", 1.8, 32),
    ]
    clips = {}

    for clip_name, duration, frames in clip_specs:
        times = np.linspace(0.0, duration, frames, dtype=np.float32).tolist()
        tracks = {}

        def put(jname, dp=None, dr=None, sc=None):
            entry = tracks.setdefault(jname, {})
            if dp is not None:
                entry.setdefault("translation", []).append(
                    [float(dp[0]), float(dp[1]), float(dp[2])]
                )
            if dr is not None:
                entry.setdefault("rotation", []).append(euler_xyz_to_quat(dr[0], dr[1], dr[2]))
            if sc is not None:
                entry.setdefault("scale", []).append([float(sc[0]), float(sc[1]), float(sc[2])])

        for fi in range(frames):
            t = fi / max(1, frames - 1)
            a = t * TAU

            vault_dp = (0.0, 0.0, 0.0)
            vault_dr = (0.0, 0.0, 0.0)
            bell_dp = (0.0, 0.0, 0.0)
            bell_dr = (
                0.035 * math.sin(a - 0.25),
                0.0,
                0.045 * math.cos(a - 0.25) - 0.045 * math.cos(-0.25),
            )
            clapper_dr = (
                0.12 * math.sin(a - 0.70),
                0.0,
                0.16 * math.cos(a - 0.70) - 0.16 * math.cos(-0.70),
            )
            hour_rz = -0.11 * math.sin(a)
            min_rz = -a
            ring_out_dr = (0.0, a, 0.04 * math.sin(a))
            ring_in_dr = (0.0, -a, -0.05 * math.sin(a))
            wave_sc = 0.00001
            wave_dz = 0.0
            dial_sc = 0.00001
            dial_rz = 0.0
            toll_sc = 0.00001

            if clip_name == "Idle":
                vault_dr = (0.007 * math.sin(a), 0.0, 0.012 * math.sin(a))
                bell_dr = (0.020 * math.sin(a - 0.16), 0.0, 0.034 * math.sin(a))
                clapper_dr = (0.054 * math.sin(a - 0.68), 0.0, -0.081 * math.sin(a - 0.62))
            elif clip_name == "Normal_Attack":
                wind = plateau(t, 0.05, 0.25, 0.34, 0.46)
                slam = pulse_peak(t, 0.46, 0.10)
                recoil = afterring(t, 0.46, 2.15, 0.24)
                vault_dr = (-0.031 * wind + 0.039 * slam, 0.0, 0.032 * wind - 0.038 * slam)
                bell_dr = (
                    -0.15 * wind + 0.32 * slam - 0.24 * recoil,
                    -0.07 * slam,
                    0.31 * wind - 0.42 * slam + recoil,
                )
                clapper_dr = (0.27 * wind - 0.77 * slam + 0.95 * recoil, 0.0, 0.44 * slam)
                min_rz = -a * 2.0
                wave_sc = resonance_scale(t, 0.46, 0.72, 0.94)
                wave_dz = smoothstep(0.46, 0.73, t) * 1.16

            elif clip_name == "Special_Attack":
                wind = plateau(t, 0.08, 0.26, 0.32, 0.44)
                toll = pulse_peak(t, 0.43, 0.076)
                after = afterring(t, 0.43, 2.75, 0.17)
                bell_dr = (-0.23 * wind + 0.37 * toll - after, 0.0, 0.20 * after)
                clapper_dr = (0.53 * wind - 0.96 * toll + 1.62 * after, 0.0, 0.0)
                min_rz = -a * 2.0
                ring_out_dr = (0.0, a * 2.0, 0.13 * wind)
                ring_in_dr = (0.0, -a * 2.0, -0.13 * wind)
                wave_sc = resonance_scale(t, 0.43, 0.79, 1.42)
                wave_dz = smoothstep(0.43, 0.82, t) * 1.55
                toll_sc = resonance_scale(t, 0.48, 0.86, 1.36)
                dial_sc = max(0.00001, 0.70 * bell_window(t, 0.17, 0.77))
                dial_rz = -a

            elif clip_name == "Talon_Rend":
                wind1 = plateau(t, 0.07, 0.30, 0.40, 0.51)
                toll1 = pulse_peak(t, 0.53, 0.078)
                wind2 = bell_window(t, 0.59, 0.70)
                toll2 = pulse_peak(t, 0.74, 0.052) * 0.38
                vibe = afterring(t, 0.53, 3.6, 0.24)
                vault_dp = (0.0, 0.26 * (wind1 + wind2), 0.0)
                vault_dr = (-0.18 * wind1 + 0.22 * toll1 - 0.20 * wind2 + 0.26 * toll2, 0.0, 0.0)
                bell_dr = (
                    -0.42 * wind1 + 0.48 * toll1 - 0.46 * wind2 + 0.56 * toll2,
                    0.0,
                    0.26 * vibe,
                )
                clapper_dr = (
                    0.56 * wind1 - 0.88 * toll1 + 0.64 * wind2 - 0.98 * toll2,
                    0.0,
                    0.7 * vibe,
                )
                min_rz = -a * 4.0
                hour_rz = -a * 1.0
                ring_out_dr = (0.0, a * 2.5, 0.18 * (toll1 + toll2))
                ring_in_dr = (0.0, -a * 3.5, -0.18 * (toll1 + toll2))
                wave_sc = resonance_scale(t, 0.53, 0.92, 1.78)
                wave_dz = smoothstep(0.53, 0.92, t) * 2.1
                toll_sc = resonance_scale(t, 0.57, 0.98, 1.73)
                dial_sc = max(0.00001, bell_window(t, 0.18, 0.90) * 1.15)
                dial_rz = -a * 2.0

            elif clip_name == "Special_Action":
                hold = plateau(t, 0.12, 0.32, 0.68, 0.91)
                settle = smoothstep(0.16, 0.43, t) * 0.76 + smoothstep(0.49, 0.58, t) * 0.24
                release = pulse_peak(t, 0.58, 0.064)
                vault_dp = (0.0, 0.20 * hold, 0.0)
                bell_dr = (-0.11 * hold + 0.09 * release, 0.06 * hold, 0.0)
                clapper_dr = (-0.29 * release, 0.0, 0.08 * hold)
                min_rz = TAU * settle
                hour_rz = -TAU * settle
                ring_out_dr = (0.12 * hold, -TAU * settle, 0.0)
                ring_in_dr = (-0.12 * hold, TAU * settle, 0.0)
                dial_sc = max(0.00001, hold * 1.28)
                dial_rz = TAU * settle
                wave_sc = resonance_scale(t, 0.58, 0.78, 0.52)
                wave_dz = smoothstep(0.58, 0.78, t) * 0.50

            elif clip_name == "Charge_Up":
                charge = plateau(t, 0.10, 0.32, 0.78, 0.98)
                vibe = math.sin(t * TAU * 7.0) * charge
                vault_dp = (0.0, 0.22 * charge, 0.0)
                vault_dr = (-0.06 * charge, 0.0, 0.009 * vibe)
                bell_dr = (-0.36 * charge, 0.0, 0.025 * vibe)
                clapper_dr = (0.60 * charge + 0.08 * vibe, 0.0, 0.06 * vibe)
                min_rz = -a * 3.0
                hour_rz = -a * 1.0
                ring_out_dr = (0.0, a * 3.0, 0.0)
                ring_in_dr = (0.0, -a * 4.0, 0.0)
                dial_sc = max(0.00001, charge * 0.96)
                dial_rz = -a * 2.0

            elif clip_name == "Break_Stagger":
                snap = pulse_peak(t, 0.15, 0.092)
                limp = plateau(t, 0.15, 0.37, 0.78, 0.98)
                shudder = afterring(t, 0.15, 4.1, 0.29)
                vault_dp = (0.0, -0.34 * limp, 0.0)
                vault_dr = (-0.08 * snap + 0.04 * limp, 0.0, 0.10 * snap - 0.07 * limp)
                bell_dr = (
                    -0.22 * snap + 0.12 * limp,
                    0.12 * limp,
                    0.32 * snap - 0.23 * limp + 0.48 * shudder,
                )
                clapper_dr = (0.35 * snap, 0.0, -0.51 * snap + shudder)
                min_rz = 0.25 * shudder
                hour_rz = -0.15 * shudder
                ring_out_dr = (0.28 * limp, 0.15 * shudder, -0.22 * limp)
                ring_in_dr = (-0.28 * limp, -0.15 * shudder, 0.22 * limp)

            put("Bell_Frame_Root", dp=(0.0, 0.0, 0.0), dr=(0.0, 0.0, 0.0))
            put("Ceiling_Vault_Pivot", dp=vault_dp, dr=vault_dr)
            put("Bell_Body_Pivot", dp=bell_dp, dr=bell_dr)
            put("Clapper_Pivot", dr=clapper_dr)
            put("Clock_Hand_Hour", dr=(0.0, 0.0, hour_rz))
            put("Clock_Hand_Minute", dr=(0.0, 0.0, min_rz))
            put("Orbital_Ring_Outer", dr=ring_out_dr)
            put("Orbital_Ring_Inner", dr=ring_in_dr)
            put(
                "Chime_Wave_FX",
                dp=(0.0, 0.0, wave_dz),
                dr=(0.0, 0.0, a),
                sc=(wave_sc, wave_sc, wave_sc),
            )
            put("Time_Dial_FX", dr=(0.0, 0.0, dial_rz), sc=(dial_sc, dial_sc, dial_sc))
            put("Ground_Toll_FX", dr=(0.0, a * 0.8, 0.0), sc=(toll_sc, toll_sc, toll_sc))

        clips[clip_name] = (times, tracks)
    return clips


def build_reliclight_clock_overlord():
    s = RiggedSculptor("reliclightClock", "遗光时钟")

    mats = {
        "ivory": s.mat(
            "Relic_Ivory_Ceramic",
            metallic=0.04,
            roughness=0.44,
            emissive=[0.072, 0.050, 0.036],
        ),
        "obsidian": s.mat(
            "Relic_Obsidian_Frame", metallic=0.33, roughness=0.45, pbr_kind="filigree_iron"
        ),
        "gold": s.mat(
            "Relic_Gilded_Astrolabe",
            metallic=0.34,
            roughness=0.37,
            emissive=[0.065, 0.033, 0.011],
        ),
        "bronze": s.mat(
            "Relic_Clock_Bronze", metallic=0.42, roughness=0.48, pbr_kind="bronze_trim"
        ),
        "glow": s.mat(
            "Relic_Solar_Core",
            metallic=0.12,
            roughness=0.10,
            emissive=[1.25, 0.96, 0.44],
        ),
        "fx_edge": s.mat(
            "Relic_Resonance_Filament",
            roughness=0.68,
            emissive=[0.49, 0.22, 0.075],
            double_sided=True,
            alpha=0.66,
        ),
        "fx_haze": s.mat(
            "Relic_Resonance_Haze",
            roughness=0.79,
            emissive=[0.24, 0.105, 0.034],
            double_sided=True,
            alpha=0.23,
        ),
    }

    frame_j = s.joint("Bell_Frame_Root", None, (0.0, 0.0, 0.0))
    vault_j = s.joint("Ceiling_Vault_Pivot", frame_j, (0.0, 12.80, 0.0))
    tether_j = s.joint(
        "Ceiling_Tether_Upper", vault_j, (0.0, 5.70, 0.0), extras={"ignoreBounds": True}
    )
    bell_j = s.joint("Bell_Body_Pivot", vault_j, (0.0, 5.56, 0.0))
    clapper_j = s.joint("Clapper_Pivot", bell_j, (0.0, 4.15, 0.0))
    hour_j = s.joint("Clock_Hand_Hour", bell_j, (0.0, 3.02, 1.62))
    minute_j = s.joint("Clock_Hand_Minute", bell_j, (0.0, 3.02, 1.66))
    ring_out_j = s.joint("Orbital_Ring_Outer", bell_j, (0.0, 2.92, 0.0))
    ring_in_j = s.joint("Orbital_Ring_Inner", bell_j, (0.0, 2.92, 0.0))

    hidden = (0.00001, 0.00001, 0.00001)
    effect = {"ignoreBounds": True, "transientEffect": True}
    wave_fx = s.joint("Chime_Wave_FX", bell_j, (0.0, 2.40, 1.95), rest_scale=hidden, extras=effect)
    dial_fx = s.joint("Time_Dial_FX", bell_j, (0.0, 3.20, 1.68), rest_scale=hidden, extras=effect)
    toll_fx = s.joint("Ground_Toll_FX", frame_j, (0.0, 0.07, 0.0), rest_scale=hidden, extras=effect)

    sculpt_roof_tether(s, tether_j, mats)
    sculpt_colossal_bell(s, bell_j, clapper_j, hour_j, minute_j, ring_out_j, ring_in_j, mats)
    sculpt_resonance_fx(s, wave_fx, dial_fx, toll_fx, mats)

    clips = build_clock_clips()
    return s.export_glb(
        "reliclight-clock.glb",
        "reliclight-clock",
        clips,
        source_name="建模工具/build_reliclight_clock_overlord.py",
        svg_theme=SVG_THEME_CLOCK,
    )


if __name__ == "__main__":
    build_reliclight_clock_overlord()
