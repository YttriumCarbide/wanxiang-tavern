"""Build seamlessly sculpted PBR animated Overlord GLB & SVG portrait for 穹苍噬渊鲨 (Firmament Sky-Shark).

Design focus:
  - Lean, clean silhouette (~11k-14k tris): trims unseen undersides/excess subdivisions while
    making every anatomical junction seamless:
      * One continuous lofted torso-to-neck-to-snout spline (no hard seam between torso & head;
        Head_Joint carries only the upper snout cap blending smoothly into the collar).
      * Deeply rooted dorsal/pectoral/tail fins embedded smoothly into the body wall.
      * Articulated lower jaw tucked cleanly inside the recessed palate arch.
  - Breach-plunge attacks: breach out of water -> bite at player target -> pitch steeply nose-first
    straight down into the ground at the player target (under target plunge splash) -> vanish cleanly
    -> resurface waist-up at the enemy home card (under home emergence splash).
  - Water-spit attack (Special_Action): rear back in place, charge glowing
    water orb inside the open jaws, then blast a pressurized aqua jet toward the target.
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
    smoothstep,
)

SVG_THEME_SHARK = {
    "bg0": "#1b4b6b",
    "bg1": "#0f2a3e",
    "bg2": "#06121c",
    "aura0": "#8cecff",
    "aura1": "#2985ac",
    "rim": "#eefbff",
    "rim_rgb": (0.88, 1.18, 1.28),
}


def sample_catmull_spec(spec, steps_per_seg=2):
    """Smoothly interpolate control-ring tuples with Catmull-Rom splines."""
    arr = np.asarray(spec, dtype=np.float32)
    n = len(arr)
    if n < 2:
        return arr.tolist()
    out = []
    for i in range(n - 1):
        p0 = arr[max(0, i - 1)]
        p1 = arr[i]
        p2 = arr[i + 1]
        p3 = arr[min(n - 1, i + 2)]
        k_max = steps_per_seg if i < n - 2 else steps_per_seg + 1
        for k in range(k_max):
            u = k / steps_per_seg
            u2 = u * u
            u3 = u2 * u
            row = 0.5 * (
                (2.0 * p1)
                + (-p0 + p2) * u
                + (2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3) * u2
                + (-p0 + 3.0 * p1 - 3.0 * p2 + p3) * u3
            )
            out.append(row.tolist())
    return out


def frame_ring(center, tangent, rx, ry, segs, shape_fn=None):
    """Build a cross-section ring orthogonal to the spine tangent so torso->neck->snout bends seamlessly."""
    c = np.asarray(center, dtype=np.float32)
    t = np.asarray(tangent, dtype=np.float32)
    tn = float(np.linalg.norm(t))
    t = t / tn if tn > 1e-6 else np.array([0.0, 1.0, 0.0], dtype=np.float32)
    right = np.array([1.0, 0.0, 0.0], dtype=np.float32)
    # Up-ventral basis in YZ plane orthogonal to spine tangent:
    # For a shark leaning forward (+Z) and up (+Y), cross(right, tangent) points dorsal-back (-Z, +Y).
    dorsal = np.cross(right, t)
    dn = float(np.linalg.norm(dorsal))
    dorsal = dorsal / dn if dn > 1e-6 else np.array([0.0, 0.0, -1.0], dtype=np.float32)

    ring = []
    for i in range(segs):
        # Negative angle step makes ring CCW around +tangent -> loft_rings faces point OUTWARD
        ang = -(i / segs) * TAU
        ca, sa = math.cos(ang), math.sin(ang)
        # sa > 0 => ventral (belly/front), sa < 0 => dorsal (back/top)
        vx = ca * rx
        vy = -sa * ry  # +dorsal direction
        if shape_fn is not None:
            vx, vy = shape_fn(ca, sa, vx, vy)
        pt = c + right * vx + dorsal * vy
        ring.append(pt.tolist())
    return ring


def add_aerofoil_fin(
    s, joint, mat, root_pts, tip_pts, thickness, color_root, color_tip, span_steps=2
):
    """Lean 8-point hydrofoil fin whose root embeds deeply inside the body for a seamless flare."""
    r_dense = np.asarray(sample_catmull_spec(root_pts, steps_per_seg=span_steps), dtype=np.float32)
    t_dense = np.asarray(sample_catmull_spec(tip_pts, steps_per_seg=span_steps), dtype=np.float32)
    n = len(r_dense)
    # Ordered so (chord x side) opposes span, giving strictly outward normals in loft_rings
    profile = [
        (0.00, 0.00),
        (0.14, -0.72),
        (0.38, -0.96),
        (0.72, -0.56),
        (1.00, 0.00),
        (0.72, 0.56),
        (0.38, 0.96),
        (0.14, 0.72),
    ]
    p_len = len(profile)
    rings = []
    for i in range(n):
        frac = i / max(1, n - 1)
        p0 = r_dense[i]
        p1 = t_dense[i]
        chord = p1 - p0
        span = r_dense[min(n - 1, i + 1)] - r_dense[max(0, i - 1)]
        side = np.cross(chord, span)
        sn = float(np.linalg.norm(side))
        side = side / sn if sn > 1e-5 else np.array([1.0, 0.0, 0.0], dtype=np.float32)
        taper = (1.0 - 0.52 * frac) * (0.42 + 0.58 * math.sin(frac * PI))
        th = max(0.018, thickness * taper)
        rings.append([(p0 + chord * u_c + side * (th * v_t)).tolist() for u_c, v_t in profile])

    def fin_col(idx, _v):
        return lerp_hex(color_root, color_tip, min(1.0, profile[idx % p_len][0] * 0.95))

    s.loft_rings(joint, mat, rings, fin_col, smooth=True, cap_start=True, cap_end=True)


def add_curved_tooth(s, joint, mat, base, tip, radius, curve_in=(0.0, 0.0, -0.04), color="#f7fbff"):
    """Lean 5-sided curved shark fang."""
    b = np.asarray(base, dtype=np.float32)
    t = np.asarray(tip, dtype=np.float32)
    c = np.asarray(curve_in, dtype=np.float32)
    m = b * 0.45 + t * 0.55 + c * 0.65
    s.tube(
        joint,
        mat,
        [b.tolist(), m.tolist(), t.tolist()],
        [radius, radius * 0.48, 0.006],
        color,
        segs=5,
        steps_per_seg=1,
        smooth=True,
    )


def sculpt_water_surface(s, water_j, splash_j, spit_j, mats):
    """Clean, lightweight swirling surface collar, high-impact plunge splash crown, and spit jet VFX."""
    for r, minor, col, mat_key, y, amp, freq in [
        (1.68, 0.072, "#2e90b5", "water", 0.04, 0.18, 7),
        (1.26, 0.085, "#8de6f7", "foam", 0.08, 0.24, 9),
        (0.92, 0.082, "#effdff", "foam", 0.11, 0.20, 8),
    ]:
        s.torus(
            water_j,
            mats[mat_key],
            (0.0, y, 0.0),
            r,
            minor,
            col,
            u_segs=28,
            v_segs=7,
            flute_amp=amp,
            flute_freq=freq,
        )

    for i in range(10):
        ang = (i / 10.0) * TAU
        ca, sa = math.cos(ang), math.sin(ang)
        ta, tb = -sa, ca
        r0 = 0.98 + (i % 3) * 0.14
        h = 0.24 + (i % 2) * 0.12
        s.tube(
            water_j,
            mats["foam"],
            [
                [ca * r0, 0.04, sa * r0],
                [ca * (r0 + 0.18) + ta * 0.10, h, sa * (r0 + 0.18) + tb * 0.10],
                [ca * (r0 + 0.34) + ta * 0.18, h * 0.84, sa * (r0 + 0.34) + tb * 0.18],
            ],
            [0.14, 0.09, 0.02],
            ("#5ecae3", "#f4feff"),
            segs=6,
            steps_per_seg=1,
            smooth=True,
        )

    # Dramatic big breach / plunge / resurface water splash crown
    for r, minor, col, y in [
        (1.92, 0.15, "#59cceb", 0.14),
        (1.32, 0.18, "#eefdff", 0.34),
    ]:
        s.torus(
            splash_j,
            mats["foam"],
            (0.0, y, 0.0),
            r,
            minor,
            col,
            u_segs=26,
            v_segs=7,
            flute_amp=0.26,
            flute_freq=9,
        )
    for i in range(12):
        ang = (i / 12.0) * TAU
        ca, sa = math.cos(ang), math.sin(ang)
        h_peak = 1.15 + (i % 3) * 0.36
        s.tube(
            splash_j,
            mats["foam"],
            [
                [ca * 0.78, 0.06, sa * 0.78],
                [ca * 1.42, h_peak, sa * 1.42],
                [ca * 2.04, h_peak * 0.60, sa * 2.04],
            ],
            [0.19, 0.11, 0.02],
            ("#6ad8f2", "#ffffff"),
            segs=6,
            steps_per_seg=1,
            smooth=True,
        )

    # Pressurized water-spit core & vortex jet
    s.ellipsoid(
        spit_j,
        mats["glow"],
        (0.0, 2.52, 1.54),
        (0.38, 0.32, 0.50),
        "#b6fbff",
        u_segs=14,
        v_segs=10,
    )
    for k in range(3):
        ang0 = k * (TAU / 3.0)
        pts, rads = [], []
        for step in range(7):
            f = step / 6.0
            a = ang0 + f * PI * 2.2
            rr = 0.22 * (1.0 - 0.52 * f) + 0.05
            pts.append(
                [math.cos(a) * rr, 2.52 - 0.34 * f + math.sin(a) * rr * 0.85, 1.54 + f * 3.25]
            )
            rads.append(0.12 * (1.0 - 0.52 * f) + 0.025)
        s.tube(
            spit_j,
            mats["foam"],
            pts,
            rads,
            ("#6be2f7", "#ffffff"),
            segs=6,
            steps_per_seg=1,
            smooth=True,
        )


def sculpt_shark_upper(s, torso_j, head_j, jaw_j, dorsal_j, pec_l_j, pec_r_j, halo_j, mats):
    """Seamless single-spline torso->neck->snout silhouette with clean junctions & lean triangle budget."""
    segs = 22

    # Continuous spine from waterline (y=0.0, z=-0.62) curving smoothly through chest, neck, brow & pointed snout!
    # Every ring is perpendicular to the local spine tangent so torso->neck->head has ZERO step/seam.
    # Columns: (y, z, rx, ry, palate_cut)
    spine_ctrl = [
        (0.00, -0.64, 0.80, 0.74, 0.00),
        (0.56, -0.40, 0.98, 0.90, 0.00),
        (1.18, -0.10, 1.12, 1.00, 0.00),
        (1.82, 0.24, 1.08, 0.94, 0.00),
        (2.38, 0.62, 0.94, 0.78, 0.08),
        (2.74, 1.06, 0.82, 0.64, 0.34),
        (2.96, 1.54, 0.66, 0.46, 0.46),
        (3.08, 1.98, 0.42, 0.28, 0.42),
        (3.12, 2.30, 0.14, 0.09, 0.25),
    ]
    spine_dense = sample_catmull_spec(spine_ctrl, steps_per_seg=2)
    n_sp = len(spine_dense)

    def make_body_rings(rows, idx_offset=0, full_rows=None):
        src = full_rows if full_rows is not None else rows
        rings = []
        for local_i, row in enumerate(rows):
            gi = idx_offset + local_i
            y, z, rx, ry, pcut = row
            p_prev = src[max(0, gi - 1)]
            p_next = src[min(len(src) - 1, gi + 1)]
            tang = (0.0, p_next[0] - p_prev[0], p_next[1] - p_prev[1])

            def shape(ca, sa, vx, vy):
                # Subtle dorsal keel (sa < 0 => vy > 0) & muscular flanks
                keel = 1.0 + 0.09 * (max(0.0, -sa) ** 2.2)
                vy_out = vy * keel
                # Carve smooth recessed palate under snout (sa > 0.15 => ventral/underside)
                if pcut > 0.01 and sa > 0.12:
                    tuck = smoothstep(0.12, 0.55, sa)
                    vy_out = vy_out * (1.0 - pcut * tuck) + ry * 0.14 * pcut * tuck
                return vx, vy_out

            rings.append(frame_ring((0.0, y, z), tang, rx, ry, segs, shape_fn=shape))
        return rings

    def shark_skin_color(idx, _v):
        sa = math.sin(-((idx % segs) / segs) * TAU)
        if sa > 0.32:
            return lerp_hex("#dceff7", "#f6fcff", min(1.0, (sa - 0.32) / 0.65))
        if sa > 0.05:
            return lerp_hex("#6ecbe0", "#dceff7", (sa - 0.05) / 0.27)
        if sa > -0.18:
            return lerp_hex("#23688d", "#6ecbe0", (sa + 0.18) / 0.23)
        return lerp_hex("#103650", "#23688d", min(1.0, (-sa - 0.18) / 0.82))

    # Build the ENTIRE torso + neck + upper head as ONE seamless loft on torso_j!
    # Head_Joint carries the subtle brow/eye/teeth accents & moves subtly inside the seamless silhouette.
    body_rings = make_body_rings(spine_dense)
    s.loft_rings(
        torso_j,
        mats["skin"],
        body_rings,
        shark_skin_color,
        smooth=True,
        cap_start=True,
        cap_end=True,
    )

    # Dorsal marble spine scales integrated smoothly along upper back
    for k in range(4):
        f = k / 3.0
        s.scale_plate(
            torso_j,
            mats["marble"],
            (0.0, 0.72 + f * 1.48, -0.78 + f * 0.66),
            (0.0, 0.45, -0.88),
            (0.0, -0.78, -0.62),
            width=0.36 - f * 0.06,
            length=0.44,
            thickness=0.09,
            color="#e7f3f8",
            tip_color="#ffffff",
        )

    # Sculpted gill slits + layered marble-gold shoulder plates blending into neck/flanks
    for side in (-1.0, 1.0):
        for g in range(5):
            gy = 1.24 + g * 0.18
            gz = 0.02 + g * 0.12
            s.tube(
                torso_j,
                mats["dark"],
                [
                    [side * 0.96, gy - 0.20, gz + 0.24],
                    [side * 1.09, gy, gz + 0.06],
                    [side * 0.97, gy + 0.20, gz - 0.12],
                ],
                [0.020, 0.034, 0.018],
                "#081c2b",
                segs=5,
                steps_per_seg=1,
                smooth=True,
            )
        # Shoulder marble plate flush against muscular shoulder curve
        s.scale_plate(
            torso_j,
            mats["marble"],
            (side * 0.92, 1.88, -0.02),
            (side * 0.88, 0.36, -0.28),
            (side * 0.22, 0.62, -0.74),
            width=0.48,
            length=0.86,
            thickness=0.11,
            color="#e3f0f5",
            tip_color="#ffffff",
        )
        s.tube(
            torso_j,
            mats["gold"],
            [
                [side * 0.76, 1.32, -0.34],
                [side * 1.01, 1.78, -0.06],
                [side * 0.92, 2.26, 0.30],
                [side * 0.70, 2.66, 0.68],
            ],
            [0.040, 0.060, 0.054, 0.030],
            ("#c59238", "#ffec9f"),
            segs=7,
            steps_per_seg=2,
            smooth=True,
        )
        for b in range(4):
            f = b / 3.0
            s.ellipsoid(
                torso_j,
                mats["glow"],
                (side * (0.98 + 0.06 * math.sin(f * PI)), 0.68 + f * 1.12, -0.34 + f * 0.46),
                (0.032, 0.042, 0.078),
                "#8cf5ff",
                u_segs=8,
                v_segs=6,
            )

    # ---- Head Crest, Eyes, Nostrils & Upper Fangs (flush on the seamless snout) ----
    s.scale_plate(
        head_j,
        mats["marble"],
        (0.0, 3.16, 1.24),
        (0.0, 0.94, 0.32),
        (0.0, 0.28, -0.95),
        width=0.52,
        length=1.08,
        thickness=0.09,
        color="#e6f2f6",
        tip_color="#ffffff",
    )
    s.tube(
        head_j,
        mats["gold"],
        [
            [0.0, 2.86, 0.42],
            [0.0, 3.18, 0.98],
            [0.0, 3.26, 1.56],
            [0.0, 3.22, 2.00],
            [0.0, 3.14, 2.28],
        ],
        [0.072, 0.092, 0.078, 0.048, 0.018],
        ("#c8953a", "#fff0a8"),
        segs=7,
        steps_per_seg=2,
        smooth=True,
    )

    for side in (-1.0, 1.0):
        s.ellipsoid(
            head_j,
            mats["dark"],
            (side * 0.66, 2.84, 1.30),
            (0.10, 0.105, 0.16),
            "#081926",
            u_segs=10,
            v_segs=8,
        )
        s.ellipsoid(
            head_j,
            mats["glow"],
            (side * 0.70, 2.84, 1.32),
            (0.078, 0.082, 0.12),
            "#ffe675",
            u_segs=12,
            v_segs=8,
        )
        s.ellipsoid(
            head_j,
            mats["dark"],
            (side * 0.74, 2.84, 1.34),
            (0.040, 0.068, 0.028),
            "#090e14",
            u_segs=8,
            v_segs=6,
        )
        s.tube(
            head_j,
            mats["marble"],
            [
                [side * 0.56, 3.00, 0.94],
                [side * 0.76, 3.00, 1.30],
                [side * 0.64, 2.96, 1.66],
            ],
            [0.054, 0.078, 0.040],
            "#eef7fb",
            segs=7,
            steps_per_seg=2,
            smooth=True,
        )
        s.ellipsoid(
            head_j,
            mats["dark"],
            (side * 0.28, 2.90, 1.92),
            (0.050, 0.028, 0.078),
            "#0b2336",
            u_segs=8,
            v_segs=6,
        )

    # Upper teeth row (11 curved porcelain fangs seated cleanly under the upper jaw arch)
    for k in range(-5, 6):
        frac = k / 5.0
        ang = frac * 1.20
        tx = math.sin(ang) * 0.60
        tz = 1.12 + math.cos(ang) * 0.80
        ty = 2.66 + (1.0 - abs(frac)) * 0.14
        tooth_len = 0.20 + (1.0 - abs(frac)) * 0.11
        add_curved_tooth(
            s,
            head_j,
            mats["teeth"],
            [tx, ty, tz],
            [tx * 0.92, ty - tooth_len, tz + 0.02],
            0.052,
            curve_in=(-tx * 0.06, 0.0, -0.05),
        )

    # Inner gullet tucked neatly behind upper & lower jaws
    s.ellipsoid(
        head_j,
        mats["maw"],
        (0.0, 2.46, 1.02),
        (0.50, 0.34, 0.56),
        "#7d1d34",
        u_segs=14,
        v_segs=10,
    )

    # ---- Seamless Articulated Lower Jaw (pivots inside throat at (0, 2.34, 0.78)) ----
    jaw_ctrl = [
        (2.36, 0.66, 0.72, 0.30),
        (2.26, 1.06, 0.66, 0.25),
        (2.20, 1.50, 0.52, 0.19),
        (2.24, 1.88, 0.30, 0.12),
        (2.28, 2.08, 0.12, 0.07),
    ]
    jaw_dense = sample_catmull_spec(jaw_ctrl, steps_per_seg=2)
    j_segs = 18
    j_rings = []
    for y, z, rx, ry in jaw_dense:
        ring = []
        for i in range(j_segs):
            ang = -(i / j_segs) * TAU
            ca, sa = math.cos(ang), math.sin(ang)
            ring.append([ca * rx, y + sa * ry * (0.62 if sa > 0 else 1.06), z])
        j_rings.append(ring)
    s.loft_rings(
        jaw_j,
        mats["skin"],
        j_rings,
        lambda idx, _v: (
            "#ecf8fc" if math.sin(-((idx % j_segs) / j_segs) * TAU) < 0.12 else "#9c2842"
        ),
        smooth=True,
        cap_start=True,
        cap_end=True,
    )
    s.ellipsoid(
        jaw_j,
        mats["maw"],
        (0.0, 2.32, 1.24),
        (0.30, 0.10, 0.42),
        "#a83750",
        u_segs=10,
        v_segs=8,
    )
    s.tube(
        jaw_j,
        mats["gold"],
        [[0.0, 2.10, 0.86], [0.0, 2.04, 1.40], [0.0, 2.14, 1.92]],
        [0.044, 0.038, 0.020],
        ("#c6943a", "#ffeaa0"),
        segs=6,
        steps_per_seg=1,
        smooth=True,
    )
    for k in range(-4, 5):
        frac = k / 4.0
        ang = frac * 1.14
        tx = math.sin(ang) * 0.52
        tz = 1.06 + math.cos(ang) * 0.74
        ty = 2.32
        tooth_len = 0.18 + (1.0 - abs(frac)) * 0.09
        add_curved_tooth(
            s,
            jaw_j,
            mats["teeth"],
            [tx, ty, tz],
            [tx * 0.90, ty + tooth_len, tz + 0.01],
            0.046,
            curve_in=(-tx * 0.05, 0.0, -0.05),
        )

    # ---- Deep-rooted Swept Dorsal Fin (root buried inside dorsal ridge for zero gap) ----
    add_aerofoil_fin(
        s,
        dorsal_j,
        mats["skin"],
        [[0.0, 1.18, -0.44], [0.0, 1.72, -0.22], [0.0, 2.18, 0.04], [0.0, 2.52, 0.24]],
        [[0.0, 1.88, -1.72], [0.0, 2.72, -1.66], [0.0, 3.40, -1.36], [0.0, 3.86, -0.92]],
        thickness=0.22,
        color_root="#134261",
        color_tip="#95eeff",
        span_steps=2,
    )
    s.tube(
        dorsal_j,
        mats["gold"],
        [[0.0, 2.48, 0.16], [0.0, 3.02, -0.28], [0.0, 3.50, -0.64], [0.0, 3.86, -0.92]],
        [0.072, 0.064, 0.048, 0.018],
        ("#c8953a", "#fff2b3"),
        segs=7,
        steps_per_seg=2,
        smooth=True,
    )

    # ---- Deep-rooted Swept Pectoral Fins (root embedded ~0.25 inside ribcage for seamless flare) ----
    for side, p_joint in ((-1.0, pec_l_j), (1.0, pec_r_j)):
        add_aerofoil_fin(
            s,
            p_joint,
            mats["skin"],
            [[side * 0.68, 0.92, -0.14], [side * 0.78, 1.32, 0.16], [side * 0.74, 1.70, 0.42]],
            [[side * 2.48, 0.60, -0.88], [side * 2.86, 0.96, -0.48], [side * 2.60, 1.36, -0.02]],
            thickness=0.18,
            color_root="#164b6d",
            color_tip="#c5f4ff",
            span_steps=2,
        )
        s.tube(
            p_joint,
            mats["gold"],
            [
                [side * 0.88, 1.66, 0.38],
                [side * 1.56, 1.56, 0.24],
                [side * 2.18, 1.46, 0.10],
                [side * 2.62, 1.36, -0.02],
            ],
            [0.054, 0.048, 0.036, 0.018],
            ("#ca973c", "#ffefa8"),
            segs=7,
            steps_per_seg=2,
            smooth=True,
        )
        s.scale_plate(
            p_joint,
            mats["marble"],
            (side * 1.24, 1.42, 0.12),
            (side * 0.25, 0.92, 0.24),
            (side * 0.90, -0.20, -0.36),
            width=0.38,
            length=0.70,
            thickness=0.09,
            color="#e4f2f7",
            tip_color="#ffffff",
        )

    # ---- Ornate Multi-Ring Floating Firmament Halo (lean segment count, crisp silhouette) ----
    halo_c = (0.0, 2.94, -0.96)
    s.torus(
        halo_j,
        mats["gold"],
        halo_c,
        1.28,
        0.058,
        "#f0c969",
        u_segs=32,
        v_segs=7,
        rot=(PI * 0.5, 0.0, 0.0),
        flute_amp=0.14,
        flute_freq=12,
    )
    s.torus(
        halo_j,
        mats["glow"],
        halo_c,
        0.96,
        0.030,
        "#b6f8ff",
        u_segs=28,
        v_segs=6,
        rot=(PI * 0.5, 0.0, 0.0),
    )
    for k in range(8):
        ang = (k / 8.0) * TAU
        ca, sa = math.cos(ang), math.sin(ang)
        r_out = 1.52 if k % 2 == 0 else 1.40
        s.tube(
            halo_j,
            mats["gold"],
            [
                [halo_c[0] + ca * 1.00, halo_c[1] + sa * 1.00, halo_c[2]],
                [halo_c[0] + ca * r_out, halo_c[1] + sa * r_out, halo_c[2]],
            ],
            [0.048 if k % 2 == 0 else 0.032, 0.012],
            ("#c9983f", "#fff4bd"),
            segs=6,
            steps_per_seg=1,
            smooth=True,
        )


def sculpt_shark_tail(s, tail_base_j, tail_mid_j, tail_fin_j, mats):
    """Seamless articulated tail overlapping into lower torso, lean geometry for airborne breach."""
    segs = 18

    def build_segment(joint, ctrl_spec, cap_end=False):
        dense = sample_catmull_spec(ctrl_spec, steps_per_seg=2)
        rings = []
        for idx, (y, z, rx, ry) in enumerate(dense):
            p_prev = dense[max(0, idx - 1)]
            p_next = dense[min(len(dense) - 1, idx + 1)]
            # Tangent follows ring progression (from torso toward tail tip) for strictly outward normals
            tang = (0.0, p_next[0] - p_prev[0], p_next[1] - p_prev[1])
            rings.append(frame_ring((0.0, y, z), tang, rx, ry, segs))

        def col_fn(idx, _v):
            # With tangent pointing toward tail, dorsal = cross(+X, -Y/-Z) points ventral (+belly),
            # so sa < 0 is white belly and sa > 0 is deep azure back.
            sa = math.sin(-((idx % segs) / segs) * TAU)
            if sa < -0.28:
                return "#ecf8fc"
            if sa < 0.10:
                return lerp_hex("#2a7ca3", "#ecf8fc", (0.10 - sa) / 0.38)
            return "#123c59"

        s.loft_rings(joint, mats["skin"], rings, col_fn, smooth=True, cap_start=True, cap_end=True)

    # Overlap top ring smoothly inside torso waterline (y=0.28, z=-0.50) so torso->tail has no seam
    build_segment(
        tail_base_j,
        [(0.30, -0.50, 0.88, 0.80), (-0.28, -0.78, 0.72, 0.65), (-0.88, -1.14, 0.58, 0.52)],
    )
    for side in (-1.0, 1.0):
        add_aerofoil_fin(
            s,
            tail_base_j,
            mats["skin"],
            [[side * 0.44, -0.54, -0.82], [side * 0.42, -0.20, -0.60]],
            [[side * 1.30, -0.92, -1.28], [side * 1.24, -0.52, -1.04]],
            thickness=0.09,
            color_root="#1d5b7d",
            color_tip="#a6ecfb",
            span_steps=2,
        )

    build_segment(
        tail_mid_j,
        [(-0.74, -1.04, 0.60, 0.54), (-1.34, -1.46, 0.42, 0.38), (-1.94, -1.88, 0.26, 0.24)],
        cap_end=True,
    )
    add_aerofoil_fin(
        s,
        tail_mid_j,
        mats["skin"],
        [[0.0, -0.96, -1.32], [0.0, -1.34, -1.58]],
        [[0.0, -0.72, -1.98], [0.0, -1.12, -2.20]],
        thickness=0.075,
        color_root="#164b6b",
        color_tip="#95ecff",
        span_steps=2,
    )

    add_aerofoil_fin(
        s,
        tail_fin_j,
        mats["skin"],
        [[0.0, -1.78, -1.76], [0.0, -1.98, -1.92], [0.0, -2.14, -2.04]],
        [[0.0, -1.52, -3.38], [0.0, -2.16, -3.66], [0.0, -2.80, -3.28]],
        thickness=0.14,
        color_root="#15496a",
        color_tip="#b4f4ff",
        span_steps=2,
    )
    add_aerofoil_fin(
        s,
        tail_fin_j,
        mats["skin"],
        [[0.0, -1.82, -1.76], [0.0, -2.02, -1.92]],
        [[0.0, -2.98, -1.76], [0.0, -3.22, -2.40]],
        thickness=0.11,
        color_root="#25739b",
        color_tip="#eafaff",
        span_steps=2,
    )
    s.tube(
        tail_fin_j,
        mats["gold"],
        [[0.0, -1.80, -1.84], [0.0, -1.68, -2.64], [0.0, -1.52, -3.38]],
        [0.052, 0.040, 0.016],
        ("#c8953a", "#fff2b3"),
        segs=6,
        steps_per_seg=1,
        smooth=True,
    )


def build_shark_clips():
    """Keyframed clips synchronized with overlord-models.js shark-breach / shark-spit motion:
    - Breach-Plunge:
        0.00..0.14 : dip & aim at home card
        0.14..0.44 : leap out of water toward player target with full tail unfurled, bite at t~0.44
        0.44..0.66 : pitch steeply nose-first STRAIGHT INTO THE GROUND AT PLAYER TARGET while
                     Impact_Splash_FX blooms HUGE AT PLAYER TARGET (covering floor entry!)
        0.67..0.75 : completely submerged/hidden while world position snaps back to enemy home card
        0.76..0.98 : Impact_Splash_FX blooms at enemy home card as shark bursts waist-up back out!
    - Water-Spit (Special_Action):
        rear head back, charge orb in jaw, then blast pressurized stream forward toward target.
    """
    specs = {
        "Idle": (2.4, 24, True),
        "Charge_Up": (1.85, 24, False),
        "Normal_Attack": (2.35, 42, False),
        "Special_Attack": (2.50, 44, False),
        "Special_Action": (2.15, 38, False),
        "Talon_Rend": (2.55, 44, False),
        "Break_Stagger": (1.95, 26, False),
    }

    joints = [
        "Shark_Root",
        "Shark_Body_Pivot",
        "Head_Joint",
        "Jaw_Joint",
        "Dorsal_Fin_Joint",
        "Pectoral_L_Joint",
        "Pectoral_R_Joint",
        "Firmament_Halo",
        "Tail_Base_Joint",
        "Tail_Mid_Joint",
        "Tail_Fin_Joint",
        "Surface_Water_FX",
        "Impact_Splash_FX",
        "Water_Spit_FX",
    ]
    hidden = (0.00001, 0.00001, 0.00001)
    clips = {}

    for clip_name, (dur, frames, _looping) in specs.items():
        times = [dur * i / (frames - 1) for i in range(frames)]
        tracks = {j: {"translation": [], "rotation": [], "scale": []} for j in joints}

        def put(j, dp=(0.0, 0.0, 0.0), dr=(0.0, 0.0, 0.0), sc=(1.0, 1.0, 1.0)):
            tracks[j]["translation"].append(list(dp))
            tracks[j]["rotation"].append(euler_xyz_to_quat(*dr))
            tracks[j]["scale"].append(list(sc))

        for i in range(frames):
            t = i / (frames - 1)
            a = t * TAU

            body_dp = (0.0, 0.0, 0.0)
            body_dr = (0.0, 0.0, 0.0)
            body_sc = (1.0, 1.0, 1.0)
            head_dr = (0.0, 0.0, 0.0)
            jaw_dr = (0.0, 0.0, 0.0)
            dorsal_dr = (0.0, 0.0, 0.0)
            pec_l_dr = (0.0, 0.0, 0.0)
            pec_r_dr = (0.0, 0.0, 0.0)
            halo_dr = (0.0, 0.0, 0.0)
            tail_base_sc = hidden
            tail_base_dr = (0.0, 0.0, 0.0)
            tail_mid_dr = (0.0, 0.0, 0.0)
            tail_fin_dr = (0.0, 0.0, 0.0)
            water_sc = (1.0, 1.0, 1.0)
            water_dr = (0.0, 0.0, 0.0)
            splash_dp = (0.0, 0.0, 0.0)
            splash_sc = hidden
            splash_dr = (0.0, 0.0, 0.0)
            spit_dp = (0.0, 0.0, 0.0)
            spit_sc = hidden
            spit_dr = (0.0, 0.0, 0.0)

            if clip_name == "Idle":
                bob = math.sin(a)
                body_dp = (0.0, 0.10 * bob, 0.05 * math.cos(a))
                body_dr = (0.05 * bob, 0.08 * math.sin(a), 0.04 * math.cos(a))
                jaw_dr = (0.14 + 0.08 * (0.5 + 0.5 * math.sin(a)), 0.0, 0.0)
                pec_l_dr = (0.08 * bob, 0.0, 0.14 * math.sin(a))
                pec_r_dr = (0.08 * bob, 0.0, -0.14 * math.sin(a))
                halo_dr = (0.0, 0.0, a)
                water_sc = (1.0 + 0.06 * bob, 1.0, 1.0 + 0.06 * bob)
                water_dr = (0.0, a * 0.5, 0.0)

            elif clip_name == "Special_Action":
                heavy_spit = True
                wind = bell_window(t, 0.04, 0.36)
                blast = plateau(t, 0.34, 0.40, 0.74, 0.86)
                recoil = pulse_peak(t, 0.38, 0.10)
                body_dp = (0.0, -0.24 * wind + 0.24 * recoil, -0.28 * wind + 0.34 * blast)
                body_dr = (-0.34 * wind + 0.24 * blast, 0.0, 0.06 * math.sin(a * 4.0) * blast)
                jaw_dr = (0.90 * plateau(t, 0.14, 0.28, 0.74, 0.86), 0.0, 0.0)
                pec_l_dr = (-0.22 * wind + 0.30 * blast, 0.0, 0.34 * blast)
                pec_r_dr = (-0.22 * wind + 0.30 * blast, 0.0, -0.34 * blast)
                halo_dr = (0.0, 0.0, a * 2.8)
                water_sc = (1.0 + 0.34 * (wind + blast), 1.0, 1.0 + 0.34 * (wind + blast))
                water_dr = (0.0, a * 2.2, 0.0)
                sp_fire = bell_window(t, 0.34, 0.80) * (1.15 if heavy_spit else 0.90)
                splash_sc = (
                    max(0.00001, sp_fire),
                    max(0.00001, sp_fire * 0.82),
                    max(0.00001, sp_fire),
                )
                splash_dr = (0.0, a * 2.4, 0.0)

                charge_orb = bell_window(t, 0.10, 0.40)
                stream_on = plateau(t, 0.33, 0.39, 0.74, 0.84)
                jet_scale = max(charge_orb * 0.58, stream_on * (1.42 if heavy_spit else 1.18))
                spit_dp = (0.0, -0.26 * stream_on, 1.35 * stream_on)
                spit_sc = (
                    max(0.00001, jet_scale * 0.92),
                    max(0.00001, jet_scale * 0.92),
                    max(0.00001, jet_scale * (2.25 if stream_on > 0.12 else 0.62)),
                )
                spit_dr = (0.0, 0.0, a * 5.2)

            elif clip_name in ("Normal_Attack", "Special_Attack", "Talon_Rend"):
                heavy = clip_name in ("Special_Attack", "Talon_Rend")
                spiral = clip_name == "Talon_Rend"
                bite_heavy = clip_name == "Normal_Attack"

                dip = bell_window(t, 0.0, 0.14)
                leap_arc = bell_window(t, 0.12, 0.52)
                tail_reveal = plateau(t, 0.14, 0.22, 0.52, 0.62)
                resurface = smoothstep(0.77, 0.95, t)
                resurface_pop = bell_window(t, 0.78, 0.99)

                launch_up = bell_window(t, 0.12, 0.34)
                dive_steep = plateau(t, 0.34, 0.47, 0.64, 0.75)
                pitch = (
                    -0.28 * dip
                    - 0.50 * launch_up
                    + (1.50 if heavy else 1.38) * dive_steep
                    - 0.20 * resurface_pop
                )
                roll = (
                    (math.sin(t * PI * 4.0) * 0.82 * leap_arc)
                    if spiral
                    else (0.14 * math.sin(a * 2.0) * leap_arc)
                )

                if t < 0.72:
                    local_y = (
                        -0.46 * dip
                        + (2.25 if heavy else 1.75) * leap_arc
                        - 3.95 * smoothstep(0.43, 0.65, t)
                    )
                else:
                    local_y = -2.85 * (1.0 - resurface) + 0.36 * resurface_pop

                body_dp = (0.0, local_y, 0.20 * leap_arc - 1.55 * dive_steep)
                body_dr = (pitch, 0.0, roll)

                if t < 0.59:
                    vis = 1.0
                elif t < 0.66:
                    vis = 1.0 - smoothstep(0.59, 0.66, t)
                elif t < 0.76:
                    vis = 0.00001
                elif t < 0.82:
                    vis = smoothstep(0.76, 0.82, t)
                else:
                    vis = 1.0
                vis = max(0.00001, min(1.0, vis))
                body_sc = (vis, vis, vis)

                t_sc = max(0.00001, tail_reveal * vis)
                tail_base_sc = (t_sc, t_sc, t_sc)
                thrash = math.sin(t * PI * 8.0) * leap_arc
                tail_base_dr = (0.20 * leap_arc, 0.34 * thrash, 0.0)
                tail_mid_dr = (0.14 * leap_arc, -0.44 * thrash, 0.0)
                tail_fin_dr = (0.08 * leap_arc, 0.56 * thrash, 0.0)

                jaw_open = bell_window(t, 0.16, 0.42) * (0.98 if bite_heavy else 0.82)
                jaw_snap = pulse_peak(t, 0.44, 0.05) * -0.14
                jaw_dr = (max(0.0, jaw_open + jaw_snap), 0.0, 0.0)

                pec_l_dr = (0.24 * launch_up - 0.42 * dive_steep, 0.0, 0.44 * leap_arc)
                pec_r_dr = (0.24 * launch_up - 0.42 * dive_steep, 0.0, -0.44 * leap_arc)
                dorsal_dr = (0.0, 0.0, 0.14 * thrash)
                halo_dr = (0.0, 0.0, a * 2.6)

                # Hide surface water collar while airborne & during target plunge, bloom back at home card
                w_hide = plateau(t, 0.15, 0.23, 0.72, 0.80)
                w_vis = max(0.00001, 1.0 - w_hide)
                water_sc = (w_vis * (1.0 + 0.24 * dip), 1.0, w_vis * (1.0 + 0.24 * dip))
                water_dr = (0.0, a * 1.5, 0.0)

                # Two big dramatic 3D splash crowns locked strictly to clip progress:
                # 1) Big plunge splash AT PLAYER TARGET (0.43..0.66) centered right on our hero card
                # 2) Strictly zero during snap-back (0.67..0.77)
                # 3) Big emergence splash AT ENEMY HOME CARD (0.78..0.97) right on enemy card
                sp_plunge = bell_window(t, 0.43, 0.66) * 1.52
                sp_back = bell_window(t, 0.78, 0.97) * 1.28
                sp = max(sp_plunge, sp_back)
                splash_dp = (0.0, 0.0, 0.28)
                splash_sc = (max(0.00001, sp), max(0.00001, sp * 1.26), max(0.00001, sp))
                splash_dr = (0.0, a * 2.2, 0.0)

            elif clip_name == "Charge_Up":
                charge = plateau(t, 0.12, 0.35, 0.78, 0.96)
                tremble = math.sin(a * 6.0) * 0.05 * charge
                body_dp = (0.0, -0.32 * charge, -0.14 * charge)
                body_dr = (-0.24 * charge, tremble, tremble)
                jaw_dr = (0.72 * charge, 0.0, 0.0)
                pec_l_dr = (0.0, 0.0, 0.35 * charge)
                pec_r_dr = (0.0, 0.0, -0.35 * charge)
                halo_dr = (0.0, 0.0, a * 3.0)
                water_sc = (1.0 + 0.32 * charge, 1.0, 1.0 + 0.32 * charge)
                water_dr = (0.0, a * 2.0, 0.0)

            elif clip_name == "Break_Stagger":
                snap = pulse_peak(t, 0.16, 0.09)
                limp = plateau(t, 0.16, 0.38, 0.78, 0.98)
                body_dp = (0.0, -0.45 * limp, -0.18 * snap)
                body_dr = (0.28 * limp - 0.18 * snap, 0.22 * snap, 0.34 * limp)
                jaw_dr = (0.52 * limp, 0.0, 0.0)
                pec_l_dr = (0.24 * limp, 0.0, -0.32 * limp)
                pec_r_dr = (0.24 * limp, 0.0, 0.32 * limp)
                halo_dr = (0.25 * limp, 0.0, -0.45 * limp)

            put("Shark_Root")
            put("Shark_Body_Pivot", dp=body_dp, dr=body_dr, sc=body_sc)
            put("Head_Joint", dr=head_dr)
            put("Jaw_Joint", dr=jaw_dr)
            put("Dorsal_Fin_Joint", dr=dorsal_dr)
            put("Pectoral_L_Joint", dr=pec_l_dr)
            put("Pectoral_R_Joint", dr=pec_r_dr)
            put("Firmament_Halo", dr=halo_dr)
            put("Tail_Base_Joint", dr=tail_base_dr, sc=tail_base_sc)
            put("Tail_Mid_Joint", dr=tail_mid_dr)
            put("Tail_Fin_Joint", dr=tail_fin_dr)
            put("Surface_Water_FX", dr=water_dr, sc=water_sc)
            put("Impact_Splash_FX", dp=splash_dp, dr=splash_dr, sc=splash_sc)
            put("Water_Spit_FX", dp=spit_dp, dr=spit_dr, sc=spit_sc)

        clips[clip_name] = (times, tracks)
    return clips


def build_firmament_shark_overlord():
    s = RiggedSculptor("firmamentSkyShark", "穹苍噬渊鲨")

    mats = {
        "skin": s.mat(
            "Shark_Azure_Hide",
            metallic=0.14,
            roughness=0.26,
            emissive=[0.022, 0.058, 0.084],
            pbr_kind="sinew",
        ),
        "marble": s.mat(
            "Shark_Marble_Armor",
            metallic=0.06,
            roughness=0.22,
            emissive=[0.030, 0.036, 0.042],
            double_sided=True,
            pbr_kind="lunar_opal",
        ),
        "gold": s.mat(
            "Shark_Gilded_Trim",
            metallic=0.88,
            roughness=0.22,
            emissive=[0.11, 0.082, 0.026],
            pbr_kind="brass_astrolabe",
        ),
        "teeth": s.mat(
            "Shark_Porcelain_Fangs",
            metallic=0.04,
            roughness=0.18,
            emissive=[0.055, 0.068, 0.078],
        ),
        "dark": s.mat("Shark_Gill_Dark", metallic=0.10, roughness=0.58),
        "maw": s.mat(
            "Shark_Inner_Maw",
            metallic=0.05,
            roughness=0.38,
            emissive=[0.16, 0.028, 0.052],
        ),
        "glow": s.mat(
            "Shark_Aether_Glow",
            metallic=0.12,
            roughness=0.10,
            emissive=[1.25, 1.05, 0.55],
        ),
        "water": s.mat(
            "Shark_Water_Ring",
            metallic=0.05,
            roughness=0.16,
            emissive=[0.14, 0.44, 0.56],
            double_sided=True,
            alpha=0.72,
        ),
        "foam": s.mat(
            "Shark_Foam_Crest",
            metallic=0.02,
            roughness=0.30,
            emissive=[0.34, 0.62, 0.72],
            double_sided=True,
            alpha=0.84,
        ),
    }

    hidden = (0.00001, 0.00001, 0.00001)
    effect = {"ignoreBounds": True, "transientEffect": True}

    root_j = s.joint("Shark_Root", None, (0.0, 0.0, 0.0))
    body_j = s.joint("Shark_Body_Pivot", root_j, (0.0, 0.05, 0.0))
    head_j = s.joint("Head_Joint", body_j, (0.0, 2.52, 0.56))
    jaw_j = s.joint("Jaw_Joint", head_j, (0.0, 2.34, 0.78))
    dorsal_j = s.joint("Dorsal_Fin_Joint", body_j, (0.0, 1.95, -0.34))
    pec_l_j = s.joint("Pectoral_L_Joint", body_j, (-0.78, 1.36, 0.16))
    pec_r_j = s.joint("Pectoral_R_Joint", body_j, (0.78, 1.36, 0.16))
    halo_j = s.joint("Firmament_Halo", body_j, (0.0, 2.94, -0.96))

    tail_base_j = s.joint(
        "Tail_Base_Joint",
        body_j,
        (0.0, 0.24, -0.48),
        rest_scale=hidden,
        extras={"ignoreBounds": True},
    )
    tail_mid_j = s.joint(
        "Tail_Mid_Joint",
        tail_base_j,
        (0.0, -0.82, -1.08),
        extras={"ignoreBounds": True},
    )
    tail_fin_j = s.joint(
        "Tail_Fin_Joint",
        tail_mid_j,
        (0.0, -1.84, -1.82),
        extras={"ignoreBounds": True},
    )

    water_j = s.joint("Surface_Water_FX", root_j, (0.0, 0.0, 0.0))
    splash_j = s.joint(
        "Impact_Splash_FX", root_j, (0.0, 0.0, 0.0), rest_scale=hidden, extras=effect
    )
    spit_j = s.joint("Water_Spit_FX", head_j, (0.0, 2.52, 1.54), rest_scale=hidden, extras=effect)

    sculpt_water_surface(s, water_j, splash_j, spit_j, mats)
    sculpt_shark_upper(s, body_j, head_j, jaw_j, dorsal_j, pec_l_j, pec_r_j, halo_j, mats)
    sculpt_shark_tail(s, tail_base_j, tail_mid_j, tail_fin_j, mats)

    clips = build_shark_clips()
    return s.export_glb(
        "firmament-shark.glb",
        "firmament-shark",
        clips,
        source_name="建模工具/build_firmament_shark_overlord.py",
        svg_theme=SVG_THEME_SHARK,
    )


if __name__ == "__main__":
    build_firmament_shark_overlord()
