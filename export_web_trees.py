import bpy
import bmesh
import math
import os
import random
from mathutils import Vector

bpy.ops.wm.read_factory_settings(use_empty=True)

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
OUT_DIR = os.path.join(BASE_DIR, "models")
os.makedirs(OUT_DIR, exist_ok=True)
OUT_GLB = os.path.join(OUT_DIR, "muskoka_trees.glb")

# Simple clean PBR materials for GLTF export
def make_simple_mat(name, color, roughness=0.85):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    return mat

mat_pine_bark = make_simple_mat("PineBark", (0.14, 0.10, 0.07), 0.92)
pine_foliage_mats = [
    make_simple_mat("PineNeedles0", (0.055, 0.155, 0.042), 0.72),
    make_simple_mat("PineNeedles1", (0.075, 0.185, 0.050), 0.72),
    make_simple_mat("PineNeedles2", (0.045, 0.130, 0.038), 0.74),
    make_simple_mat("PineNeedles3", (0.068, 0.165, 0.060), 0.72),
]
maple_foliage_mats = [
    make_simple_mat("MapleLeaves0", (0.095, 0.220, 0.045), 0.70),
    make_simple_mat("MapleLeaves1", (0.135, 0.265, 0.055), 0.70),
    make_simple_mat("MapleLeaves2", (0.240, 0.230, 0.052), 0.70),  # late-summer gold-green
]


mat_maple_bark = make_simple_mat("MapleBark", (0.15, 0.13, 0.11), 0.92)


def add_tapered_tube(bm, points, radii, rings=6, cap_end=True):
    uv_layer = bm.loops.layers.uv.verify()
    rings_verts = []
    cum_v = [0.0]
    for i in range(1, len(points)):
        cum_v.append(cum_v[-1] + (points[i] - points[i - 1]).length * 0.45)

    for i, (pt, rad) in enumerate(zip(points, radii)):
        if i == 0:
            tangent = (points[1] - points[0]).normalized()
        elif i == len(points) - 1:
            tangent = (points[-1] - points[-2]).normalized()
        else:
            tangent = (points[i + 1] - points[i - 1]).normalized()
        if tangent.length < 1e-6:
            tangent = Vector((0, 0, 1))
        ref = Vector((1, 0, 0)) if abs(tangent.z) > 0.92 else Vector((0, 0, 1))
        side = tangent.cross(ref).normalized()
        up = side.cross(tangent).normalized()
        ring = []
        for j in range(rings):
            ang = 2.0 * math.pi * j / rings
            r = rad * (1.14 if (i == 0 and j % 2 == 0 and rad > 0.2) else 1.0)
            ring.append(bm.verts.new(pt + (side * math.cos(ang) + up * math.sin(ang)) * r))
        rings_verts.append(ring)
    for i in range(len(rings_verts) - 1):
        r0, r1 = rings_verts[i], rings_verts[i + 1]
        v0, v1 = cum_v[i], cum_v[i + 1]
        for j in range(rings):
            jn = (j + 1) % rings
            u0, u1 = j / rings, (j + 1) / rings
            f = bm.faces.new((r0[j], r0[jn], r1[jn], r1[j]))
            for loop, uv in zip(f.loops, [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]):
                loop[uv_layer].uv = uv
    if cap_end and len(rings_verts[-1]) >= 3:
        bm.faces.new(rings_verts[-1])


def add_3d_needle_tuft(bm, origin, dir_v, scale=1.0, rng=None, uv_layer=None):
    """Add 3 small, crossed UV-mapped 3D pine-needle sprig quads anchored along the twig."""
    fwd = dir_v.normalized()
    ref = Vector((1, 0, 0)) if abs(fwd.z) > 0.9 else Vector((0, 0, 1))
    side = fwd.cross(ref).normalized()
    up = side.cross(fwd).normalized()

    sz = rng.uniform(0.58, 0.78) * scale
    for k in range(3):
        ang = (math.pi * k / 3.0) + rng.uniform(-0.18, 0.18)
        s_dir = side * math.cos(ang) + up * math.sin(ang)
        u_dir = up * math.cos(ang) - side * math.sin(ang)
        base = origin - fwd * (0.06 * scale)
        v0 = bm.verts.new(base - s_dir * (sz * 0.45))
        v1 = bm.verts.new(base + s_dir * (sz * 0.45))
        v2 = bm.verts.new(base + fwd * (sz * 0.95) + s_dir * (sz * 0.45) + u_dir * (sz * 0.08))
        v3 = bm.verts.new(base + fwd * (sz * 0.95) - s_dir * (sz * 0.45) + u_dir * (sz * 0.08))
        f = bm.faces.new((v0, v1, v2, v3))
        if uv_layer is not None:
            for loop, uv in zip(f.loops, [(0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0)]):
                loop[uv_layer].uv = uv


def add_root_flare(wood_bm, base_pt, n_roots, rng, radius_scale=1.0):
    """Add organic radiating surface roots that anchor the trunk into sloped ground."""
    base_az = rng.uniform(0, 2 * math.pi)
    for r_i in range(n_roots):
        ang = base_az + (2 * math.pi * r_i / n_roots) + rng.uniform(-0.28, 0.28)
        r_dir = Vector((math.cos(ang), math.sin(ang), 0.0))
        r_len = rng.uniform(0.75, 1.15) * radius_scale
        pts = [
            base_pt + Vector((0, 0, 0.36 * radius_scale)) + r_dir * (0.12 * radius_scale),
            base_pt + Vector((0, 0, 0.10 * radius_scale)) + r_dir * (r_len * 0.48),
            base_pt + Vector((0, 0, -0.02)) + r_dir * (r_len * 0.82),
            base_pt + Vector((0, 0, -0.18)) + r_dir * r_len,
        ]
        add_tapered_tube(wood_bm, pts, [0.14 * radius_scale, 0.095 * radius_scale, 0.055 * radius_scale, 0.022], rings=5, cap_end=True)


def build_web_pine(name, seed, height, foliage_mat):
    rng = random.Random(seed)
    wood_bm = bmesh.new()
    foliage_bm = bmesh.new()
    uv_layer = foliage_bm.loops.layers.uv.verify()

    # Trunk with buried root-flare collar + slight S-curve
    t_pts, t_rads = [
        Vector((math.sin(seed) * 0.14, math.cos(seed) * 0.12, -0.22)),
        Vector((math.sin(seed) * 0.14, math.cos(seed) * 0.12, 0.02)),
        Vector((math.sin(seed) * 0.14, math.cos(seed) * 0.12, 0.42)),
    ], [0.54, 0.44, 0.30]
    lean_x, lean_y = rng.uniform(-0.25, 0.28), rng.uniform(-0.22, 0.22)
    for i in range(1, 10):
        t = i / 9.0
        t_pts.append(Vector((
            math.sin(t * 2.4 + seed) * 0.14 + lean_x * (t ** 1.4),
            math.cos(t * 2.0 + seed) * 0.12 + lean_y * (t ** 1.4),
            t * height,
        )))
        t_rads.append(max(0.03, 0.26 * ((1.0 - t * 0.88) ** 0.85)))
    add_tapered_tube(wood_bm, t_pts, t_rads, rings=9, cap_end=True)
    add_root_flare(wood_bm, Vector((math.sin(seed) * 0.14, math.cos(seed) * 0.12, 0.0)), 5, rng, radius_scale=1.05)

    def trunk_at(t):
        idx = min(len(t_pts) - 2, max(0, int(t * (len(t_pts) - 1))))
        frac = t * (len(t_pts) - 1) - idx
        return t_pts[idx].lerp(t_pts[idx + 1], frac)

    # Dead lower stubs
    for st in [0.18, 0.27]:
        p0 = trunk_at(st)
        ang = rng.uniform(0, 2 * math.pi)
        ds = Vector((math.cos(ang), math.sin(ang), -0.1)).normalized()
        add_tapered_tube(wood_bm, [p0, p0 + ds * 0.55], [0.04, 0.015], rings=4)

    # 9 tiered horizontal-to-upturned boughs
    whorl_ts = [0.39, 0.46, 0.54, 0.62, 0.70, 0.77, 0.84, 0.90, 0.96]
    for w_i, wt in enumerate(whorl_ts):
        origin = trunk_at(wt)
        n_b = 4 if wt < 0.85 else 3
        base_az = rng.uniform(0, 2 * math.pi)
        u = (wt - 0.36) / 0.64
        profile = (1.0 - u * 0.74) * (0.75 + 0.45 * math.sin(min(1.0, u * 2.2) * math.pi * 0.5))

        for b in range(n_b):
            az = base_az + (2 * math.pi * b / n_b) + rng.uniform(-0.35, 0.35)
            b_len = (0.9 + 2.5 * profile) * rng.uniform(0.8, 1.2)
            b_rad0 = 0.075 * (1.0 - wt * 0.58)
            dx, dy = math.cos(az), math.sin(az)
            b_pts, b_rads = [], []
            for s in range(5):
                st = s / 4.0
                bz = origin.z + (-0.22 * math.sin(st * math.pi) + 0.24 * (st ** 2.0)) * (b_len * 0.28)
                b_pts.append(Vector((origin.x + dx * st * b_len, origin.y + dy * st * b_len, bz)))
                b_rads.append(max(0.012, b_rad0 * (1.0 - st * 0.82)))
            add_tapered_tube(wood_bm, b_pts, b_rads, rings=5, cap_end=True)

            # Lateral twigs + 3D needle tufts
            for s in range(2, 5):
                p_b = b_pts[s]
                tan = (b_pts[s] - b_pts[s - 1]).normalized()
                side_t = tan.cross(Vector((0, 0, 1))).normalized()
                add_3d_needle_tuft(foliage_bm, p_b, tan + Vector((0, 0, 0.2)), scale=0.95, rng=rng, uv_layer=uv_layer)
                for sign in (-1, 1):
                    tw_dir = (tan * 0.62 + side_t * sign * 0.74 + Vector((0, 0, 0.18))).normalized()
                    tw_end = p_b + tw_dir * (b_len * rng.uniform(0.24, 0.36))
                    add_tapered_tube(wood_bm, [p_b, tw_end], [b_rads[s] * 0.65, 0.014], rings=4)
                    add_3d_needle_tuft(foliage_bm, p_b.lerp(tw_end, 0.55), tw_dir, scale=0.9, rng=rng, uv_layer=uv_layer)
                    add_3d_needle_tuft(foliage_bm, tw_end, tw_dir + Vector((0, 0, 0.15)), scale=1.0, rng=rng, uv_layer=uv_layer)

            tip_dir = (b_pts[-1] - b_pts[-2]).normalized()
            add_3d_needle_tuft(foliage_bm, b_pts[-1], tip_dir + Vector((0, 0, 0.22)), scale=1.1, rng=rng, uv_layer=uv_layer)

    # Top leader
    for k in range(5):
        ang = 2 * math.pi * k / 5.0
        add_3d_needle_tuft(foliage_bm, t_pts[-1] - Vector((0, 0, 0.2)), Vector((math.cos(ang) * 0.5, math.sin(ang) * 0.5, 0.8)), scale=0.95, rng=rng, uv_layer=uv_layer)

    # Note: Blender Z-up exports cleanly as Y-up in GLB!
    w_mesh = bpy.data.meshes.new(f"{name}_Wood")
    wood_bm.to_mesh(w_mesh)
    wood_bm.free()
    w_obj = bpy.data.objects.new(f"{name}_Wood", w_mesh)
    w_obj.data.materials.append(mat_pine_bark)
    bpy.context.collection.objects.link(w_obj)

    f_mesh = bpy.data.meshes.new(f"{name}_Foliage")
    foliage_bm.to_mesh(f_mesh)
    foliage_bm.free()
    f_obj = bpy.data.objects.new(f"{name}_Foliage", f_mesh)
    f_obj.data.materials.append(foliage_mat)
    bpy.context.collection.objects.link(f_obj)


def add_3d_maple_cluster(bm, origin, dir_v, scale=1.0, rng=None, uv_layer=None):
    """Add 6 small, gently bent UV-mapped 3D leaf-sprig quads anchored directly on the twig."""
    fwd0 = dir_v.normalized()
    for _ in range(6):
        t = rng.uniform(0.05, 0.95)
        pos = origin + fwd0 * (t * 0.42 * scale) + Vector((rng.uniform(-0.10, 0.10), rng.uniform(-0.10, 0.10), rng.uniform(-0.08, 0.10))) * scale
        yaw = rng.uniform(0, 2 * math.pi)
        pitch = rng.uniform(-0.55, 0.65)
        sz = rng.uniform(0.62, 0.88) * scale
        fwd = Vector((math.cos(yaw) * math.cos(pitch), math.sin(yaw) * math.cos(pitch), math.sin(pitch))).normalized()
        side = fwd.cross(Vector((0, 0, 1)))
        if side.length < 1e-4:
            side = Vector((1, 0, 0))
        side.normalize()
        up = side.cross(fwd).normalized()

        # Slightly cupped/bent quad so it catches light in 3D from every angle
        v0 = bm.verts.new(pos - side * (sz * 0.5) - fwd * (sz * 0.25))
        v1 = bm.verts.new(pos + side * (sz * 0.5) - fwd * (sz * 0.25))
        v2 = bm.verts.new(pos + side * (sz * 0.5) + fwd * (sz * 0.75) + up * (sz * 0.12))
        v3 = bm.verts.new(pos - side * (sz * 0.5) + fwd * (sz * 0.75) + up * (sz * 0.12))
        f = bm.faces.new((v0, v1, v2, v3))
        if uv_layer is not None:
            uvs = [(0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0)]
            for loop, uv in zip(f.loops, uvs):
                loop[uv_layer].uv = uv


def build_web_maple(name, seed, height, foliage_mat):
    rng = random.Random(seed)
    wood_bm = bmesh.new()
    foliage_bm = bmesh.new()
    uv_layer = foliage_bm.loops.layers.uv.verify()

    fork_z = height * 0.34
    t_pts = [
        Vector((0, 0, -0.22)),
        Vector((0, 0, 0.02)),
        Vector((0, 0, 0.45)),
        Vector((0, 0, fork_z * 0.55)),
        Vector((rng.uniform(-0.1, 0.1), rng.uniform(-0.1, 0.1), fork_z)),
    ]
    add_tapered_tube(wood_bm, t_pts, [0.52, 0.42, 0.28, 0.21, 0.17], rings=9, cap_end=True)
    add_root_flare(wood_bm, Vector((0, 0, 0)), 5, rng, radius_scale=1.0)

    base_az = rng.uniform(0, 2 * math.pi)
    for l_i in range(5):
        az = base_az + (2 * math.pi * l_i / 5.0) + rng.uniform(-0.3, 0.3)
        elev = rng.uniform(0.52, 1.02) if l_i < 4 else rng.uniform(1.02, 1.24)
        l_len = height * rng.uniform(0.50, 0.64)
        d0 = Vector((math.cos(az) * math.cos(elev), math.sin(az) * math.cos(elev), math.sin(elev))).normalized()

        l_pts = [t_pts[-1]]
        l_rads = [0.13]
        for s in range(1, 4):
            curve = d0 + Vector((rng.uniform(-0.15, 0.15), rng.uniform(-0.15, 0.15), 0.08))
            l_pts.append(l_pts[-1] + curve.normalized() * (l_len / 3.0))
            l_rads.append(max(0.02, 0.13 * (1.0 - s * 0.26)))
        add_tapered_tube(wood_bm, l_pts, l_rads, rings=5, cap_end=True)

        for s in range(1, 4):
            pb = l_pts[s]
            tan = (l_pts[s] - l_pts[s - 1]).normalized()
            side_t = tan.cross(Vector((0, 0, 1)))
            if side_t.length < 1e-4:
                side_t = Vector((1, 0, 0))
            side_t.normalize()
            for sign in (-1, 1):
                sub_dir = (tan * 0.55 + side_t * sign * 0.68 + Vector((0, 0, 0.22))).normalized()
                sub_len = l_len * rng.uniform(0.28, 0.42)
                sub_mid = pb + sub_dir * (sub_len * 0.5)
                sub_end = pb + sub_dir * sub_len
                add_tapered_tube(wood_bm, [pb, sub_mid, sub_end], [l_rads[s] * 0.6, l_rads[s] * 0.35, 0.012], rings=4)
                # Tertiary twigs + attached leaf sprigs
                for t_sign in (-1, 1):
                    tw_dir = (sub_dir * 0.6 + side_t * t_sign * 0.65 + Vector((0, 0, 0.25))).normalized()
                    tw_end = sub_mid + tw_dir * (sub_len * 0.52)
                    add_tapered_tube(wood_bm, [sub_mid, tw_end], [0.018, 0.008], rings=4)
                    add_3d_maple_cluster(foliage_bm, sub_mid, tw_dir, scale=1.05, rng=rng, uv_layer=uv_layer)
                add_3d_maple_cluster(foliage_bm, sub_mid, sub_dir, scale=1.1, rng=rng, uv_layer=uv_layer)
                add_3d_maple_cluster(foliage_bm, sub_end - sub_dir * 0.2, sub_dir, scale=1.15, rng=rng, uv_layer=uv_layer)
            if s == 3:
                add_3d_maple_cluster(foliage_bm, pb - tan * 0.2, tan, scale=1.2, rng=rng, uv_layer=uv_layer)

    w_mesh = bpy.data.meshes.new(f"{name}_Wood")
    wood_bm.to_mesh(w_mesh)
    wood_bm.free()
    w_obj = bpy.data.objects.new(f"{name}_Wood", w_mesh)
    w_obj.data.materials.append(mat_maple_bark)
    bpy.context.collection.objects.link(w_obj)

    f_mesh = bpy.data.meshes.new(f"{name}_Foliage")
    foliage_bm.to_mesh(f_mesh)
    foliage_bm.free()
    f_obj = bpy.data.objects.new(f"{name}_Foliage", f_mesh)
    f_obj.data.materials.append(foliage_mat)
    bpy.context.collection.objects.link(f_obj)


build_web_pine("Pine0", 101, 10.6, pine_foliage_mats[0])
build_web_pine("Pine1", 202, 11.4, pine_foliage_mats[1])
build_web_pine("Pine2", 303, 12.1, pine_foliage_mats[2])
build_web_pine("Pine3", 707, 9.5, pine_foliage_mats[3])
build_web_maple("Maple0", 404, 8.0, maple_foliage_mats[0])
build_web_maple("Maple1", 505, 8.8, maple_foliage_mats[1])
build_web_maple("Maple2", 606, 7.1, maple_foliage_mats[2])

bpy.ops.export_scene.gltf(filepath=OUT_GLB, export_format="GLB", use_selection=False, export_yup=True)
print("EXPORTED:", OUT_GLB, os.path.getsize(OUT_GLB))
