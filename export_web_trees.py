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
mat_pine_needle = make_simple_mat("PineNeedles", (0.06, 0.16, 0.045), 0.72)
mat_maple_bark = make_simple_mat("MapleBark", (0.15, 0.13, 0.11), 0.92)
mat_maple_leaf = make_simple_mat("MapleLeaves", (0.12, 0.25, 0.05), 0.70)


def add_tapered_tube(bm, points, radii, rings=6, cap_end=True):
    rings_verts = []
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
        for j in range(rings):
            jn = (j + 1) % rings
            bm.faces.new((r0[j], r0[jn], r1[jn], r1[j]))
    if cap_end and len(rings_verts[-1]) >= 3:
        bm.faces.new(rings_verts[-1])


def add_3d_needle_tuft(bm, origin, dir_v, scale=1.0, rng=None):
    """Add a compact 3D radiating pine-needle tuft (18 slender 3D needle blades = 18 tris)."""
    fwd = dir_v.normalized()
    ref = Vector((1, 0, 0)) if abs(fwd.z) > 0.9 else Vector((0, 0, 1))
    side = fwd.cross(ref).normalized()
    up = side.cross(fwd).normalized()

    # 3 rings of radiating needle blades (forward/outward)
    for k in range(16):
        ang = (2.0 * math.pi * k / 16.0) + rng.uniform(-0.18, 0.18)
        cone = rng.uniform(0.32, 0.95)
        n_len = rng.uniform(0.36, 0.58) * scale
        n_w = 0.032 * scale

        radial = side * math.cos(ang) + up * math.sin(ang)
        ndir = (fwd * math.cos(cone) + radial * math.sin(cone)).normalized()
        nside = ndir.cross(radial)
        if nside.length < 1e-4:
            nside = side
        nside.normalize()

        base = origin + fwd * (rng.uniform(0.0, 0.18) * scale)
        v0 = bm.verts.new(base - nside * n_w)
        v1 = bm.verts.new(base + nside * n_w)
        v2 = bm.verts.new(base + ndir * n_len + Vector((0, 0, 0.04 * scale)))
        bm.faces.new((v0, v1, v2))


def build_web_pine(name, seed, height):
    rng = random.Random(seed)
    wood_bm = bmesh.new()
    foliage_bm = bmesh.new()

    # Trunk with slight S-curve
    t_pts, t_rads = [], []
    lean_x, lean_y = rng.uniform(-0.25, 0.28), rng.uniform(-0.22, 0.22)
    for i in range(10):
        t = i / 9.0
        t_pts.append(Vector((
            math.sin(t * 2.4 + seed) * 0.14 + lean_x * (t ** 1.4),
            math.cos(t * 2.0 + seed) * 0.12 + lean_y * (t ** 1.4),
            t * height,
        )))
        t_rads.append(max(0.03, (0.34 if t == 0 else 0.26 * ((1.0 - t * 0.88) ** 0.85))))
    add_tapered_tube(wood_bm, t_pts, t_rads, rings=7, cap_end=True)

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
                add_3d_needle_tuft(foliage_bm, p_b, tan + Vector((0, 0, 0.2)), scale=0.95, rng=rng)
                for sign in (-1, 1):
                    tw_dir = (tan * 0.62 + side_t * sign * 0.74 + Vector((0, 0, 0.18))).normalized()
                    tw_end = p_b + tw_dir * (b_len * rng.uniform(0.24, 0.36))
                    add_3d_needle_tuft(foliage_bm, p_b.lerp(tw_end, 0.55), tw_dir, scale=0.9, rng=rng)
                    add_3d_needle_tuft(foliage_bm, tw_end, tw_dir + Vector((0, 0, 0.15)), scale=1.0, rng=rng)

            tip_dir = (b_pts[-1] - b_pts[-2]).normalized()
            add_3d_needle_tuft(foliage_bm, b_pts[-1], tip_dir + Vector((0, 0, 0.22)), scale=1.1, rng=rng)

    # Top leader
    for k in range(5):
        ang = 2 * math.pi * k / 5.0
        add_3d_needle_tuft(foliage_bm, t_pts[-1] - Vector((0, 0, 0.2)), Vector((math.cos(ang) * 0.5, math.sin(ang) * 0.5, 0.8)), scale=0.95, rng=rng)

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
    f_obj.data.materials.append(mat_pine_needle)
    bpy.context.collection.objects.link(f_obj)


def add_3d_maple_cluster(bm, origin, dir_v, scale=1.0, rng=None):
    """Add a 3D cluster of 14 angled diamond/lobed maple leaf blades."""
    for _ in range(14):
        pos = origin + Vector((rng.uniform(-0.55, 0.55), rng.uniform(-0.55, 0.55), rng.uniform(-0.35, 0.45))) * scale
        yaw = rng.uniform(0, 2 * math.pi)
        pitch = rng.uniform(-0.55, 0.75)
        sz = rng.uniform(0.24, 0.38) * scale
        fwd = Vector((math.cos(yaw) * math.cos(pitch), math.sin(yaw) * math.cos(pitch), math.sin(pitch))).normalized()
        side = fwd.cross(Vector((0, 0, 1)))
        if side.length < 1e-4:
            side = Vector((1, 0, 0))
        side.normalize()
        v0 = bm.verts.new(pos)
        v1 = bm.verts.new(pos + fwd * (sz * 0.5) - side * (sz * 0.5))
        v2 = bm.verts.new(pos + fwd * sz)
        v3 = bm.verts.new(pos + fwd * (sz * 0.5) + side * (sz * 0.5))
        bm.faces.new((v0, v1, v2, v3))


def build_web_maple(name, seed, height):
    rng = random.Random(seed)
    wood_bm = bmesh.new()
    foliage_bm = bmesh.new()

    fork_z = height * 0.34
    t_pts = [Vector((0, 0, 0)), Vector((0, 0, fork_z * 0.5)), Vector((rng.uniform(-0.1, 0.1), rng.uniform(-0.1, 0.1), fork_z))]
    add_tapered_tube(wood_bm, t_pts, [0.30, 0.22, 0.17], rings=7, cap_end=True)

    base_az = rng.uniform(0, 2 * math.pi)
    for l_i in range(5):
        az = base_az + (2 * math.pi * l_i / 5.0) + rng.uniform(-0.3, 0.3)
        elev = rng.uniform(0.55, 1.05) if l_i < 4 else rng.uniform(1.05, 1.25)
        l_len = height * rng.uniform(0.50, 0.66)
        d0 = Vector((math.cos(az) * math.cos(elev), math.sin(az) * math.cos(elev), math.sin(elev))).normalized()

        l_pts = [t_pts[-1]]
        l_rads = [0.13]
        for s in range(1, 4):
            curve = d0 + Vector((rng.uniform(-0.15, 0.15), rng.uniform(-0.15, 0.15), 0.1))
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
                sub_dir = (tan * 0.55 + side_t * sign * 0.68 + Vector((0, 0, 0.25))).normalized()
                sub_end = pb + sub_dir * (l_len * rng.uniform(0.28, 0.42))
                add_tapered_tube(wood_bm, [pb, sub_end], [l_rads[s] * 0.6, 0.014], rings=4)
                add_3d_maple_cluster(foliage_bm, pb.lerp(sub_end, 0.55), sub_dir, scale=1.05, rng=rng)
                add_3d_maple_cluster(foliage_bm, sub_end, sub_dir, scale=1.15, rng=rng)
            if s == 3:
                add_3d_maple_cluster(foliage_bm, pb, tan, scale=1.2, rng=rng)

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
    f_obj.data.materials.append(mat_maple_leaf)
    bpy.context.collection.objects.link(f_obj)


build_web_pine("Pine0", 101, 10.6)
build_web_pine("Pine1", 202, 11.4)
build_web_maple("Maple0", 404, 8.0)
build_web_maple("Maple1", 505, 8.6)

bpy.ops.export_scene.gltf(filepath=OUT_GLB, export_format="GLB", use_selection=False, export_yup=True)
print("EXPORTED:", OUT_GLB, os.path.getsize(OUT_GLB))
