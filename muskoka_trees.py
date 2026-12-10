import bpy
import bmesh
import math
import random
from mathutils import Vector


def _add_tapered_tube(bm, points, radii, rings=8, cap_end=True):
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
            r = rad
            if i == 0 and rad > 0.20:
                r *= 1.0 + 0.14 * math.sin(ang * 5.0)
            offset = (side * math.cos(ang) + up * math.sin(ang)) * r
            ring.append(bm.verts.new(pt + offset))
        rings_verts.append(ring)

    for i in range(len(rings_verts) - 1):
        r0, r1 = rings_verts[i], rings_verts[i + 1]
        for j in range(rings):
            jn = (j + 1) % rings
            bm.faces.new((r0[j], r0[jn], r1[jn], r1[j]))
    if cap_end and len(rings_verts[-1]) >= 3:
        bm.faces.new(rings_verts[-1])


def _make_pine_bark_mat():
    mat = bpy.data.materials.new("RealWhitePineBark")
    mat.use_nodes = True
    nt = mat.node_tree
    nodes, links = nt.nodes, nt.links
    nodes.clear()
    out = nodes.new("ShaderNodeOutputMaterial")
    bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = 0.90

    tc = nodes.new("ShaderNodeTexCoord")
    mp = nodes.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (2.8, 2.8, 0.55)
    vor = nodes.new("ShaderNodeTexVoronoi")
    vor.feature = "DISTANCE_TO_EDGE"
    vor.inputs["Scale"].default_value = 6.5
    nf = nodes.new("ShaderNodeTexNoise")
    nf.inputs["Scale"].default_value = 26.0
    nf.inputs["Detail"].default_value = 6.0

    mix_h = nodes.new("ShaderNodeMix")
    mix_h.data_type = "FLOAT"
    mix_h.inputs["Factor"].default_value = 0.35
    links.new(vor.outputs["Distance"], mix_h.inputs["A"])
    links.new(nf.outputs["Fac"], mix_h.inputs["B"])

    ramp = nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.12
    ramp.color_ramp.elements[0].color = (0.028, 0.020, 0.016, 1.0)
    e1 = ramp.color_ramp.elements.new(0.48)
    e1.color = (0.095, 0.068, 0.050, 1.0)
    ramp.color_ramp.elements[2].position = 0.85
    ramp.color_ramp.elements[2].color = (0.175, 0.138, 0.110, 1.0)

    bump = nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.75
    bump.inputs["Distance"].default_value = 0.05

    links.new(tc.outputs["Object"], mp.inputs["Vector"])
    links.new(mp.outputs["Vector"], vor.inputs["Vector"])
    links.new(mp.outputs["Vector"], nf.inputs["Vector"])
    links.new(mix_h.outputs["Result"], ramp.inputs["Fac"])
    links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
    links.new(mix_h.outputs["Result"], bump.inputs["Height"])
    links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def _make_pine_needle_mat():
    mat = bpy.data.materials.new("RealWhitePineNeedles")
    mat.use_nodes = True
    nt = mat.node_tree
    nodes, links = nt.nodes, nt.links
    nodes.clear()
    out = nodes.new("ShaderNodeOutputMaterial")
    bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = 0.42
    if "Subsurface Weight" in bsdf.inputs:
        bsdf.inputs["Subsurface Weight"].default_value = 0.35
        bsdf.inputs["Subsurface Scale"].default_value = 0.05

    tc = nodes.new("ShaderNodeTexCoord")
    oi = nodes.new("ShaderNodeObjectInfo")
    noise = nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 1.6
    mix_r = nodes.new("ShaderNodeMix")
    mix_r.data_type = "FLOAT"
    mix_r.inputs["Factor"].default_value = 0.5
    links.new(noise.outputs["Fac"], mix_r.inputs["A"])
    links.new(oi.outputs["Random"], mix_r.inputs["B"])

    ramp = nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.20
    ramp.color_ramp.elements[0].color = (0.022, 0.068, 0.020, 1.0)
    e1 = ramp.color_ramp.elements.new(0.55)
    e1.color = (0.050, 0.135, 0.035, 1.0)
    ramp.color_ramp.elements[2].position = 0.88
    ramp.color_ramp.elements[2].color = (0.105, 0.200, 0.048, 1.0)

    links.new(tc.outputs["Object"], noise.inputs["Vector"])
    links.new(mix_r.outputs["Result"], ramp.inputs["Fac"])
    links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
    links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def _make_maple_bark_mat():
    mat = bpy.data.materials.new("RealSugarMapleBark")
    mat.use_nodes = True
    nt = mat.node_tree
    nodes, links = nt.nodes, nt.links
    nodes.clear()
    out = nodes.new("ShaderNodeOutputMaterial")
    bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = 0.92

    tc = nodes.new("ShaderNodeTexCoord")
    mp = nodes.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (3.0, 3.0, 0.8)
    noise = nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 10.0
    noise.inputs["Detail"].default_value = 8.0

    ramp = nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.25
    ramp.color_ramp.elements[0].color = (0.055, 0.048, 0.042, 1.0)
    ramp.color_ramp.elements[1].position = 0.78
    ramp.color_ramp.elements[1].color = (0.18, 0.16, 0.14, 1.0)

    bump = nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.55
    bump.inputs["Distance"].default_value = 0.04

    links.new(tc.outputs["Object"], mp.inputs["Vector"])
    links.new(mp.outputs["Vector"], noise.inputs["Vector"])
    links.new(noise.outputs["Fac"], ramp.inputs["Fac"])
    links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
    links.new(noise.outputs["Fac"], bump.inputs["Height"])
    links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def _make_maple_leaf_mat():
    mat = bpy.data.materials.new("RealSugarMapleLeaves")
    mat.use_nodes = True
    nt = mat.node_tree
    nodes, links = nt.nodes, nt.links
    nodes.clear()
    out = nodes.new("ShaderNodeOutputMaterial")
    bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = 0.45
    if "Subsurface Weight" in bsdf.inputs:
        bsdf.inputs["Subsurface Weight"].default_value = 0.42
        bsdf.inputs["Subsurface Scale"].default_value = 0.06

    tc = nodes.new("ShaderNodeTexCoord")
    oi = nodes.new("ShaderNodeObjectInfo")
    noise = nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 0.9
    mix_r = nodes.new("ShaderNodeMix")
    mix_r.data_type = "FLOAT"
    mix_r.inputs["Factor"].default_value = 0.55
    links.new(noise.outputs["Fac"], mix_r.inputs["A"])
    links.new(oi.outputs["Random"], mix_r.inputs["B"])

    ramp = nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.18
    ramp.color_ramp.elements[0].color = (0.045, 0.125, 0.025, 1.0)  # deep shaded maple green
    e1 = ramp.color_ramp.elements.new(0.58)
    e1.color = (0.115, 0.245, 0.045, 1.0)  # sunlit summer maple green
    ramp.color_ramp.elements[2].position = 0.92
    ramp.color_ramp.elements[2].color = (0.28, 0.29, 0.055, 1.0)  # subtle late-summer gold-green tips

    links.new(tc.outputs["Object"], noise.inputs["Vector"])
    links.new(mix_r.outputs["Result"], ramp.inputs["Fac"])
    links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
    links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def _create_pine_spray_proto(name, seed, mat_needles, mat_bark, needle_count=280, spray_len=0.72):
    rng = random.Random(seed)
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()

    twig_pts = [Vector((0, 0, 0)), Vector((0, spray_len * 0.45, 0.02)), Vector((0, spray_len * 0.85, 0.04))]
    _add_tapered_tube(bm, twig_pts, [0.010, 0.006, 0.003], rings=4, cap_end=True)
    for f in bm.faces:
        f.material_index = 1

    for _ in range(needle_count):
        t = rng.uniform(0.08, 1.0)
        origin = Vector((rng.uniform(-0.02, 0.02), t * spray_len * 0.86, 0.04 * (t ** 1.3)))
        roll = rng.uniform(0, 2.0 * math.pi)
        cone = rng.uniform(0.28, 1.12) * (1.0 - 0.25 * t)
        n_len = rng.uniform(0.18, 0.30) * (1.0 - 0.20 * t)
        n_w = 0.0085

        dir_v = Vector((
            math.sin(cone) * math.cos(roll),
            math.cos(cone),
            math.sin(cone) * math.sin(roll) + 0.16,
        )).normalized()
        side_v = dir_v.cross(Vector((0, 0, 1)))
        if side_v.length < 1e-4:
            side_v = Vector((1, 0, 0))
        side_v.normalize()
        up_v = side_v.cross(dir_v).normalized()

        p0 = origin - side_v * n_w
        p1 = origin + side_v * n_w
        mid = origin + dir_v * (n_len * 0.55) + up_v * (n_len * 0.04)
        p2 = mid + side_v * (n_w * 0.6)
        p3 = mid - side_v * (n_w * 0.6)
        tip = origin + dir_v * n_len - Vector((0, 0, n_len * 0.07))

        v0, v1, v2, v3, v4 = bm.verts.new(p0), bm.verts.new(p1), bm.verts.new(p2), bm.verts.new(p3), bm.verts.new(tip)
        f1 = bm.faces.new((v0, v1, v2, v3))
        f2 = bm.faces.new((v3, v2, v4))
        f1.material_index = 0
        f2.material_index = 0

    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(mat_needles)
    mesh.materials.append(mat_bark)
    return mesh


def _create_maple_spray_proto(name, seed, mat_leaves, mat_bark, leaf_count=54, spray_len=0.85):
    rng = random.Random(seed)
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()

    twig_pts = [Vector((0, 0, 0)), Vector((0, spray_len * 0.5, 0.03)), Vector((0, spray_len * 0.9, 0.05))]
    _add_tapered_tube(bm, twig_pts, [0.012, 0.007, 0.003], rings=4, cap_end=True)
    for f in bm.faces:
        f.material_index = 1

    # Broad 5-lobed sugar maple leaf blades fanning along twig
    for _ in range(leaf_count):
        t = rng.uniform(0.12, 1.0)
        origin = Vector((rng.uniform(-0.08, 0.08), t * spray_len * 0.92, rng.uniform(-0.05, 0.09)))
        yaw = rng.uniform(-1.9, 1.9)
        pitch = rng.uniform(-0.45, 0.65)
        roll = rng.uniform(-0.6, 0.6)
        sz = rng.uniform(0.13, 0.22)

        fwd = Vector((math.sin(yaw) * math.cos(pitch), math.cos(yaw) * math.cos(pitch), math.sin(pitch))).normalized()
        side = fwd.cross(Vector((0, 0, 1)))
        if side.length < 1e-4:
            side = Vector((1, 0, 0))
        side.normalize()
        up = side.cross(fwd).normalized()
        # Apply roll
        side_r = side * math.cos(roll) + up * math.sin(roll)
        up_r = up * math.cos(roll) - side * math.sin(roll)

        # Stylized 5-point maple leaf silhouette (base, left lobe, center tip, right lobe, slight fold)
        b_v = bm.verts.new(origin)
        ll = bm.verts.new(origin + fwd * (sz * 0.45) - side_r * (sz * 0.52) + up_r * (sz * 0.06))
        lt = bm.verts.new(origin + fwd * (sz * 0.85) - side_r * (sz * 0.30) + up_r * (sz * 0.03))
        ct = bm.verts.new(origin + fwd * sz - up_r * (sz * 0.04))
        rt = bm.verts.new(origin + fwd * (sz * 0.85) + side_r * (sz * 0.30) + up_r * (sz * 0.03))
        rl = bm.verts.new(origin + fwd * (sz * 0.45) + side_r * (sz * 0.52) + up_r * (sz * 0.06))

        for tri in [(b_v, ll, lt), (b_v, lt, ct), (b_v, ct, rt), (b_v, rt, rl)]:
            f = bm.faces.new(tri)
            f.material_index = 0

    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(mat_leaves)
    mesh.materials.append(mat_bark)
    return mesh


def _build_pine_variant(col, seed, height, spray_protos, mat_bark):
    rng = random.Random(seed)
    wood_bm = bmesh.new()
    sprays = []

    trunk_pts, trunk_rads = [], []
    n_trunk = 16
    lean_x, lean_y = rng.uniform(-0.32, 0.35), rng.uniform(-0.28, 0.28)
    for i in range(n_trunk):
        t = i / (n_trunk - 1)
        wx = math.sin(t * 2.5 + seed) * 0.18 + lean_x * (t ** 1.4)
        wy = math.cos(t * 2.0 + seed) * 0.14 + lean_y * (t ** 1.4)
        trunk_pts.append(Vector((wx, wy, t * height)))
        rad = (0.30 * (1.0 - t * 3.0) + 0.24 * (t * 3.0)) if t < 0.08 else 0.24 * ((1.0 - t * 0.90) ** 0.88)
        trunk_rads.append(max(0.025, rad))
    _add_tapered_tube(wood_bm, trunk_pts, trunk_rads, rings=10, cap_end=True)

    def trunk_at(t):
        idx = min(len(trunk_pts) - 2, max(0, int(t * (len(trunk_pts) - 1))))
        frac = t * (len(trunk_pts) - 1) - idx
        return trunk_pts[idx].lerp(trunk_pts[idx + 1], frac)

    # Root buttresses
    for r_i in range(4):
        rang = (2 * math.pi * r_i / 4.0) + rng.uniform(-0.3, 0.3)
        rd = Vector((math.cos(rang), math.sin(rang), 0.0))
        _add_tapered_tube(wood_bm, [trunk_pts[0] + Vector((0, 0, 0.4)) + rd * 0.12, trunk_pts[0] + Vector((0, 0, -0.05)) + rd * 0.78], [0.12, 0.03], rings=6)

    # Dead lower stubs
    for st in [0.18, 0.26, 0.33]:
        p0 = trunk_at(st)
        ang = rng.uniform(0, 2 * math.pi)
        ds = Vector((math.cos(ang), math.sin(ang), rng.uniform(-0.2, 0.05))).normalized()
        _add_tapered_tube(wood_bm, [p0, p0 + ds * 0.55], [0.035, 0.012], rings=5)

    whorl_ts = [0.38, 0.44, 0.51, 0.57, 0.63, 0.69, 0.75, 0.81, 0.86, 0.91, 0.96]
    for w_idx, wt in enumerate(whorl_ts):
        origin = trunk_at(wt)
        n_b = 4 if wt < 0.85 else 3
        base_az = rng.uniform(0, 2 * math.pi)
        u = (wt - 0.36) / 0.64
        crown_profile = (1.0 - u * 0.76) * (0.75 + 0.45 * math.sin(min(1.0, u * 2.2) * math.pi * 0.5))

        for b in range(n_b):
            az = base_az + (2 * math.pi * b / n_b) + rng.uniform(-0.35, 0.35)
            b_len = (0.85 + 2.55 * crown_profile) * rng.uniform(0.78, 1.22)
            b_rad0 = 0.072 * (1.0 - wt * 0.60)
            b_pts, b_rads = [], []
            dx, dy = math.cos(az), math.sin(az)
            n_seg = 6
            for s in range(n_seg):
                st = s / (n_seg - 1)
                bz = origin.z + (-0.25 * math.sin(st * math.pi) + 0.24 * (st ** 2.1) + 0.12 * st * (wt - 0.45)) * (b_len * 0.28)
                bx = origin.x + dx * (st * b_len) + math.sin(st * 4.0 + b) * 0.10
                by = origin.y + dy * (st * b_len) + math.cos(st * 3.5 + w_idx) * 0.10
                b_pts.append(Vector((bx, by, bz)))
                b_rads.append(max(0.01, b_rad0 * (1.0 - st * 0.85)))
            _add_tapered_tube(wood_bm, b_pts, b_rads, rings=6, cap_end=True)

            for s in range(2, n_seg):
                st = s / (n_seg - 1)
                p_b = b_pts[s]
                tan = (b_pts[s] - b_pts[s - 1]).normalized()
                side_t = tan.cross(Vector((0, 0, 1))).normalized()
                if s >= 3:
                    d_m = (tan + Vector((rng.uniform(-0.3, 0.3), rng.uniform(-0.3, 0.3), rng.uniform(0.05, 0.3)))).normalized()
                    sprays.append((p_b, d_m.to_track_quat("Y", "Z").to_euler(), rng.uniform(0.75, 1.15), rng.randrange(len(spray_protos))))
                for side_sign in (-1, 1):
                    if rng.random() < 0.15 and s < n_seg - 1:
                        continue
                    tw_dir = (tan * 0.62 + side_t * side_sign * 0.74 + Vector((0, 0, rng.uniform(0.04, 0.28)))).normalized()
                    tw_end = p_b + tw_dir * (b_len * rng.uniform(0.24, 0.38) * (1.12 - 0.35 * st))
                    _add_tapered_tube(wood_bm, [p_b, tw_end], [b_rads[s] * 0.6, 0.008], rings=4)
                    for sp_t in (0.45, 0.90):
                        sp_dir = (tw_dir + Vector((rng.uniform(-0.3, 0.3), rng.uniform(-0.3, 0.3), rng.uniform(-0.05, 0.35)))).normalized()
                        sprays.append((p_b.lerp(tw_end, sp_t), sp_dir.to_track_quat("Y", "Z").to_euler(), rng.uniform(0.75, 1.15), rng.randrange(len(spray_protos))))

            tip_dir = (b_pts[-1] - b_pts[-2]).normalized()
            for _ in range(3):
                dk = (tip_dir + Vector((rng.uniform(-0.38, 0.38), rng.uniform(-0.38, 0.38), rng.uniform(0.0, 0.38)))).normalized()
                sprays.append((b_pts[-1], dk.to_track_quat("Y", "Z").to_euler(), rng.uniform(0.85, 1.22), rng.randrange(len(spray_protos))))

    for k in range(8):
        ang = 2 * math.pi * k / 8.0
        dt = Vector((math.cos(ang) * 0.5, math.sin(ang) * 0.5, rng.uniform(0.45, 0.92))).normalized()
        sprays.append((trunk_pts[-1] - Vector((0, 0, rng.uniform(0, 0.35))), dt.to_track_quat("Y", "Z").to_euler(), rng.uniform(0.72, 1.05), rng.randrange(len(spray_protos))))

    w_mesh = bpy.data.meshes.new(f"{col.name}_Wood")
    wood_bm.to_mesh(w_mesh)
    wood_bm.free()
    for p in w_mesh.polygons:
        p.use_smooth = True
    w_obj = bpy.data.objects.new(f"{col.name}_Wood", w_mesh)
    w_obj.data.materials.append(mat_bark)
    col.objects.link(w_obj)

    for idx, (pos, rot, sc, pi) in enumerate(sprays):
        so = bpy.data.objects.new(f"{col.name}_S{idx}", spray_protos[pi])
        so.location = pos
        so.rotation_euler = rot
        so.scale = (sc, sc, sc)
        col.objects.link(so)


def _build_maple_variant(col, seed, height, spray_protos, mat_bark):
    rng = random.Random(seed)
    wood_bm = bmesh.new()
    sprays = []

    # Main trunk up to fork (~34% height)
    fork_z = height * 0.34
    t_pts = [
        Vector((0, 0, 0)),
        Vector((rng.uniform(-0.08, 0.08), rng.uniform(-0.08, 0.08), fork_z * 0.5)),
        Vector((rng.uniform(-0.12, 0.12), rng.uniform(-0.12, 0.12), fork_z)),
    ]
    _add_tapered_tube(wood_bm, t_pts, [0.30, 0.22, 0.18], rings=10, cap_end=True)

    # 5 primary spreading limbs
    n_limbs = 5
    base_az = rng.uniform(0, 2 * math.pi)
    for l_i in range(n_limbs):
        az = base_az + (2 * math.pi * l_i / n_limbs) + rng.uniform(-0.3, 0.3)
        elev = rng.uniform(0.55, 1.05) if l_i < n_limbs - 1 else rng.uniform(1.05, 1.30)
        l_len = height * rng.uniform(0.52, 0.68)
        d0 = Vector((math.cos(az) * math.cos(elev), math.sin(az) * math.cos(elev), math.sin(elev))).normalized()

        l_pts = [t_pts[-1]]
        l_rads = [0.14]
        for s in range(1, 5):
            st = s / 4.0
            curve = d0 + Vector((rng.uniform(-0.15, 0.15), rng.uniform(-0.15, 0.15), 0.12 * (1.0 - st)))
            l_pts.append(l_pts[-1] + curve.normalized() * (l_len / 4.0))
            l_rads.append(max(0.02, 0.14 * (1.0 - st * 0.78)))
        _add_tapered_tube(wood_bm, l_pts, l_rads, rings=7, cap_end=True)

        # Secondary limbs + tertiary twigs + lush maple leaf sprays
        for s in range(1, 5):
            pb = l_pts[s]
            tan = (l_pts[s] - l_pts[s - 1]).normalized()
            side_t = tan.cross(Vector((0, 0, 1)))
            if side_t.length < 1e-4:
                side_t = Vector((1, 0, 0))
            side_t.normalize()

            for sign in (-1, 1):
                sub_dir = (tan * 0.55 + side_t * sign * 0.68 + Vector((0, 0, rng.uniform(0.08, 0.45)))).normalized()
                sub_len = l_len * rng.uniform(0.28, 0.44)
                sub_mid = pb + sub_dir * (sub_len * 0.5)
                sub_end = pb + sub_dir * sub_len
                _add_tapered_tube(wood_bm, [pb, sub_mid, sub_end], [l_rads[s] * 0.65, l_rads[s] * 0.35, 0.012], rings=5)

                for pt in (sub_mid, sub_end):
                    for _ in range(5):
                        sd = (sub_dir + Vector((rng.uniform(-0.7, 0.7), rng.uniform(-0.7, 0.7), rng.uniform(-0.25, 0.6)))).normalized()
                        sprays.append((pt, sd.to_track_quat("Y", "Z").to_euler(), rng.uniform(0.95, 1.40), rng.randrange(len(spray_protos))))

            # Tip cluster
            if s == 4:
                for _ in range(4):
                    sd = (tan + Vector((rng.uniform(-0.55, 0.55), rng.uniform(-0.55, 0.55), rng.uniform(-0.1, 0.55)))).normalized()
                    sprays.append((pb, sd.to_track_quat("Y", "Z").to_euler(), rng.uniform(0.90, 1.35), rng.randrange(len(spray_protos))))

    w_mesh = bpy.data.meshes.new(f"{col.name}_Wood")
    wood_bm.to_mesh(w_mesh)
    wood_bm.free()
    for p in w_mesh.polygons:
        p.use_smooth = True
    w_obj = bpy.data.objects.new(f"{col.name}_Wood", w_mesh)
    w_obj.data.materials.append(mat_bark)
    col.objects.link(w_obj)

    for idx, (pos, rot, sc, pi) in enumerate(sprays):
        so = bpy.data.objects.new(f"{col.name}_S{idx}", spray_protos[pi])
        so.location = pos
        so.rotation_euler = rot
        so.scale = (sc, sc, sc)
        col.objects.link(so)


def init_tree_variants(scene):
    """Build 3 Muskoka White Pine & 2 Sugar Maple prototype collections for GPU instancing."""
    mat_pine_bark = _make_pine_bark_mat()
    mat_pine_needles = _make_pine_needle_mat()
    mat_maple_bark = _make_maple_bark_mat()
    mat_maple_leaves = _make_maple_leaf_mat()

    pine_sprays = [
        _create_pine_spray_proto("ScenePineSprayA", 11, mat_pine_needles, mat_pine_bark, needle_count=260, spray_len=0.72),
        _create_pine_spray_proto("ScenePineSprayB", 22, mat_pine_needles, mat_pine_bark, needle_count=240, spray_len=0.66),
    ]
    maple_sprays = [
        _create_maple_spray_proto("SceneMapleSprayA", 33, mat_maple_leaves, mat_maple_bark, leaf_count=56, spray_len=0.86),
        _create_maple_spray_proto("SceneMapleSprayB", 44, mat_maple_leaves, mat_maple_bark, leaf_count=50, spray_len=0.80),
    ]

    proto_root = bpy.data.collections.new("TreePrototypes")
    scene.collection.children.link(proto_root)

    pines = []
    for i, (sd, ht) in enumerate([(101, 11.2), (202, 10.6), (303, 11.8)]):
        c = bpy.data.collections.new(f"PineVar{i}")
        proto_root.children.link(c)
        _build_pine_variant(c, sd, ht, pine_sprays, mat_pine_bark)
        pines.append(c)

    maples = []
    for i, (sd, ht) in enumerate([(404, 8.2), (505, 8.8)]):
        c = bpy.data.collections.new(f"MapleVar{i}")
        proto_root.children.link(c)
        _build_maple_variant(c, sd, ht, maple_sprays, mat_maple_bark)
        maples.append(c)

    # Exclude prototypes at origin from rendering; only instances render!
    vl = bpy.context.view_layer
    vl.layer_collection.children["TreePrototypes"].exclude = True
    return pines, maples
