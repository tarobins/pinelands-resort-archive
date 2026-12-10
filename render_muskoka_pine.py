import bpy
import bmesh
import math
import os
import random
from mathutils import Vector, Matrix, Euler

# Clear scene
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

# Configure Cycles + RTX OptiX + OpenImageDenoise
scene.render.engine = "CYCLES"
prefs = bpy.context.preferences.addons["cycles"].preferences
prefs.compute_device_type = "OPTIX"
prefs.refresh_devices()
for dev in prefs.devices:
    dev.use = dev.type in ("OPTIX", "CUDA")
scene.cycles.device = "GPU"
scene.cycles.samples = 160
scene.cycles.use_denoising = True
scene.cycles.max_bounces = 8
scene.cycles.diffuse_bounces = 4
scene.cycles.glossy_bounces = 4
scene.cycles.transmission_bounces = 6

scene.render.resolution_x = 1280
scene.render.resolution_y = 1440
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = "PNG"

# AgX color management
scene.view_settings.view_transform = (
    "AgX" if "AgX" in [i.identifier for i in scene.view_settings.bl_rna.properties["view_transform"].enum_items] else "Filmic"
)
scene.view_settings.look = "AgX - Medium High Contrast" if scene.view_settings.view_transform == "AgX" else "None"
scene.view_settings.exposure = -3.1

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
OUT_DIR = os.path.join(BASE_DIR, "images", "renders")
os.makedirs(OUT_DIR, exist_ok=True)

# --- Muskoka Golden Afternoon Physical Sky ---
world = bpy.data.worlds.new("MuskokaPineSky")
scene.world = world
world.use_nodes = True
wnodes = world.node_tree.nodes
wlinks = world.node_tree.links
wnodes.clear()
w_out = wnodes.new("ShaderNodeOutputWorld")
w_bg = wnodes.new("ShaderNodeBackground")
w_sky = wnodes.new("ShaderNodeTexSky")
w_sky.sky_type = "MULTIPLE_SCATTERING"
w_sky.sun_disc = True
w_sky.sun_elevation = math.radians(24)
w_sky.sun_rotation = math.radians(125)
w_sky.air_density = 1.15
w_bg.inputs["Strength"].default_value = 0.95
wlinks.new(w_sky.outputs["Color"], w_bg.inputs["Color"])
wlinks.new(w_bg.outputs["Background"], w_out.inputs["Surface"])

# --- Materials ---
def make_bark_material():
    mat = bpy.data.materials.new("WhitePineBark")
    mat.use_nodes = True
    nt = mat.node_tree
    nodes = nt.nodes
    links = nt.links
    nodes.clear()

    out = nodes.new("ShaderNodeOutputMaterial")
    bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = 0.90

    tc = nodes.new("ShaderNodeTexCoord")
    mp = nodes.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (2.8, 2.8, 0.55)  # vertically elongated furrows

    # Deep vertical bark plates + fine roughness noise
    vor = nodes.new("ShaderNodeTexVoronoi")
    vor.feature = "DISTANCE_TO_EDGE"
    vor.inputs["Scale"].default_value = 6.5

    noise_big = nodes.new("ShaderNodeTexNoise")
    noise_big.inputs["Scale"].default_value = 3.5
    noise_big.inputs["Detail"].default_value = 8.0
    noise_big.inputs["Roughness"].default_value = 0.65

    noise_fine = nodes.new("ShaderNodeTexNoise")
    noise_fine.inputs["Scale"].default_value = 28.0
    noise_fine.inputs["Detail"].default_value = 6.0

    # Combine Voronoi furrows + noise for height
    mix_h = nodes.new("ShaderNodeMix")
    mix_h.data_type = "FLOAT"
    mix_h.inputs["Factor"].default_value = 0.38
    links.new(vor.outputs["Distance"], mix_h.inputs["A"])
    links.new(noise_fine.outputs["Fac"], mix_h.inputs["B"])

    # Color ramp: dark charcoal-brown crevices -> warm gray-brown ridges
    ramp = nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.12
    ramp.color_ramp.elements[0].color = (0.028, 0.020, 0.016, 1.0)
    e1 = ramp.color_ramp.elements.new(0.48)
    e1.color = (0.095, 0.068, 0.050, 1.0)
    ramp.color_ramp.elements[2].position = 0.85
    ramp.color_ramp.elements[2].color = (0.175, 0.138, 0.110, 1.0)

    bump = nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.85
    bump.inputs["Distance"].default_value = 0.065

    links.new(tc.outputs["Object"], mp.inputs["Vector"])
    links.new(mp.outputs["Vector"], vor.inputs["Vector"])
    links.new(mp.outputs["Vector"], noise_big.inputs["Vector"])
    links.new(mp.outputs["Vector"], noise_fine.inputs["Vector"])
    links.new(mix_h.outputs["Result"], ramp.inputs["Fac"])
    links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
    links.new(mix_h.outputs["Result"], bump.inputs["Height"])
    links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat

def make_needle_material():
    mat = bpy.data.materials.new("WhitePineNeedles")
    mat.use_nodes = True
    nt = mat.node_tree
    nodes = nt.nodes
    links = nt.links
    nodes.clear()

    out = nodes.new("ShaderNodeOutputMaterial")
    bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = 0.42
    # Subsurface scattering for realistic backlit pine needle translucency
    if "Subsurface Weight" in bsdf.inputs:
        bsdf.inputs["Subsurface Weight"].default_value = 0.35
        bsdf.inputs["Subsurface Scale"].default_value = 0.06
    elif "Subsurface" in bsdf.inputs:
        bsdf.inputs["Subsurface"].default_value = 0.35

    tc = nodes.new("ShaderNodeTexCoord")
    obj_info = nodes.new("ShaderNodeObjectInfo")
    noise = nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 1.4
    noise.inputs["Detail"].default_value = 4.0

    # Mix world noise + per-instance random so every bough has subtle natural color shifts
    mix_r = nodes.new("ShaderNodeMix")
    mix_r.data_type = "FLOAT"
    mix_r.inputs["Factor"].default_value = 0.5
    links.new(noise.outputs["Fac"], mix_r.inputs["A"])
    links.new(obj_info.outputs["Random"], mix_r.inputs["B"])

    ramp = nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.20
    ramp.color_ramp.elements[0].color = (0.025, 0.075, 0.022, 1.0)  # deep pine interior
    e1 = ramp.color_ramp.elements.new(0.55)
    e1.color = (0.055, 0.145, 0.038, 1.0)  # rich white-pine green
    ramp.color_ramp.elements[2].position = 0.88
    ramp.color_ramp.elements[2].color = (0.11, 0.21, 0.052, 1.0)  # sunlit new growth

    links.new(tc.outputs["Object"], noise.inputs["Vector"])
    links.new(mix_r.outputs["Result"], ramp.inputs["Fac"])
    links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
    links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat

def make_ground_material():
    mat = bpy.data.materials.new("MuskokaForestFloor")
    mat.use_nodes = True
    nt = mat.node_tree
    nodes = nt.nodes
    links = nt.links
    nodes.clear()

    out = nodes.new("ShaderNodeOutputMaterial")
    bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = 0.92

    tc = nodes.new("ShaderNodeTexCoord")
    noise_macro = nodes.new("ShaderNodeTexNoise")
    noise_macro.inputs["Scale"].default_value = 0.28
    noise_macro.inputs["Detail"].default_value = 6.0
    noise = nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 4.5
    noise.inputs["Detail"].default_value = 12.0
    noise.inputs["Roughness"].default_value = 0.78

    mix_f = nodes.new("ShaderNodeMix")
    mix_f.data_type = "FLOAT"
    mix_f.inputs["Factor"].default_value = 0.35
    links.new(noise_macro.outputs["Fac"], mix_f.inputs["A"])
    links.new(noise.outputs["Fac"], mix_f.inputs["B"])

    ramp = nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.32
    ramp.color_ramp.elements[0].color = (0.045, 0.028, 0.016, 1.0)  # rich dark pine needle duff
    e1 = ramp.color_ramp.elements.new(0.54)
    e1.color = (0.032, 0.068, 0.020, 1.0)  # deep forest moss
    ramp.color_ramp.elements[2].position = 0.76
    ramp.color_ramp.elements[2].color = (0.14, 0.11, 0.095, 1.0)  # exposed Shield granite

    bump = nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.85
    bump.inputs["Distance"].default_value = 0.08

    links.new(tc.outputs["Object"], noise_macro.inputs["Vector"])
    links.new(tc.outputs["Object"], noise.inputs["Vector"])
    links.new(mix_f.outputs["Result"], ramp.inputs["Fac"])
    links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
    links.new(mix_f.outputs["Result"], bump.inputs["Height"])
    links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat

def make_granite_material():
    mat = bpy.data.materials.new("MuskokaGranite")
    mat.use_nodes = True
    nt = mat.node_tree
    nodes = nt.nodes
    links = nt.links
    nodes.clear()
    out = nodes.new("ShaderNodeOutputMaterial")
    bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = 0.85
    tc = nodes.new("ShaderNodeTexCoord")
    noise = nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 4.5
    noise.inputs["Detail"].default_value = 9.0
    ramp = nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.28
    ramp.color_ramp.elements[0].color = (0.10, 0.09, 0.085, 1.0)
    ramp.color_ramp.elements[1].position = 0.78
    ramp.color_ramp.elements[1].color = (0.24, 0.20, 0.18, 1.0)  # weathered Muskoka granite
    bump = nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.75
    bump.inputs["Distance"].default_value = 0.08
    links.new(tc.outputs["Object"], noise.inputs["Vector"])
    links.new(noise.outputs["Fac"], ramp.inputs["Fac"])
    links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
    links.new(noise.outputs["Fac"], bump.inputs["Height"])
    links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat

mat_bark = make_bark_material()
mat_needles = make_needle_material()
mat_floor = make_ground_material()
mat_granite = make_granite_material()

# --- Tube / Tapered Branch Mesh Builder ---
def add_tapered_tube(bm, points, radii, rings=10, cap_end=True):
    """Append a smooth tapered tube along 3D points into an existing BMesh."""
    rings_verts = []
    prev_up = Vector((0, 0, 1))
    for i, (pt, rad) in enumerate(zip(points, radii)):
        if i == 0:
            tangent = (points[1] - points[0]).normalized()
        elif i == len(points) - 1:
            tangent = (points[-1] - points[-2]).normalized()
        else:
            tangent = (points[i + 1] - points[i - 1]).normalized()
        if tangent.length < 1e-6:
            tangent = Vector((0, 0, 1))

        # Stable frame
        ref = Vector((1, 0, 0)) if abs(tangent.z) > 0.92 else Vector((0, 0, 1))
        side = tangent.cross(ref).normalized()
        up = side.cross(tangent).normalized()

        ring = []
        for j in range(rings):
            ang = 2.0 * math.pi * j / rings
            # Subtle organic root flare / bark fluting at base
            r = rad
            if i == 0 and rad > 0.25:
                r *= 1.0 + 0.16 * math.sin(ang * 5.0)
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

# --- Build 3 Realistic Needle-Spray Prototypes (Pinus strobus soft needle fans) ---
def create_needle_spray_proto(name, seed, needle_count=150, spray_len=0.72):
    rng = random.Random(seed)
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()

    # Tiny woody twiglet center (material index 1 = bark, 0 = needles)
    twig_pts = [Vector((0, 0, 0)), Vector((0, spray_len * 0.45, 0.02)), Vector((0, spray_len * 0.85, 0.05))]
    add_tapered_tube(bm, twig_pts, [0.011, 0.007, 0.003], rings=5, cap_end=True)
    for f in bm.faces:
        f.material_index = 1

    # Radiating 5-needle fascicles / lush feathery tufts around twig
    for k in range(needle_count):
        t = rng.uniform(0.06, 1.0)
        base_y = t * spray_len * 0.88
        base_z = 0.05 * (t ** 1.3)
        origin = Vector((rng.uniform(-0.025, 0.025), base_y, base_z))

        # Fascicle fans out in 3D cone around twig like soft Eastern White Pine tufts
        roll = rng.uniform(0, 2.0 * math.pi)
        cone = rng.uniform(0.28, 1.15) * (1.0 - 0.25 * t)
        n_len = rng.uniform(0.22, 0.36) * (1.0 - 0.20 * t)
        n_w = 0.0085

        dir_v = Vector((
            math.sin(cone) * math.cos(roll),
            math.cos(cone),
            math.sin(cone) * math.sin(roll) + 0.18,
        )).normalized()
        side_v = dir_v.cross(Vector((0, 0, 1)))
        if side_v.length < 1e-4:
            side_v = Vector((1, 0, 0))
        side_v.normalize()
        up_v = side_v.cross(dir_v).normalized()

        # 3-segment gently drooping needle blade
        p0 = origin - side_v * n_w
        p1 = origin + side_v * n_w
        mid = origin + dir_v * (n_len * 0.55) + up_v * (n_len * 0.04)
        p2 = mid + side_v * (n_w * 0.6)
        p3 = mid - side_v * (n_w * 0.6)
        tip = origin + dir_v * n_len - Vector((0, 0, n_len * 0.08))

        v0 = bm.verts.new(p0)
        v1 = bm.verts.new(p1)
        v2 = bm.verts.new(p2)
        v3 = bm.verts.new(p3)
        v4 = bm.verts.new(tip)
        f1 = bm.faces.new((v0, v1, v2, v3))
        f2 = bm.faces.new((v3, v2, v4))
        f1.material_index = 0
        f2.material_index = 0

    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(mat_needles)
    mesh.materials.append(mat_bark)
    return mesh

spray_protos = [
    create_needle_spray_proto("PineSprayA", 101, needle_count=420, spray_len=0.88),
    create_needle_spray_proto("PineSprayB", 202, needle_count=390, spray_len=0.80),
    create_needle_spray_proto("PineSprayC", 303, needle_count=440, spray_len=0.94),
]

# --- Build Muskoka Eastern White Pine (Pinus strobus) ---
rng = random.Random(42)
wood_bm = bmesh.new()
spray_placements = []  # list of (pos, rot_euler, scale, proto_idx)

tree_height = 16.5
trunk_pts = []
trunk_radii = []
n_trunk = 22
lean_x, lean_y = 0.35, -0.25

for i in range(n_trunk):
    t = i / (n_trunk - 1)
    z = t * tree_height
    # Subtle natural wind-sway S-curve
    wx = math.sin(t * 2.6) * 0.28 + lean_x * (t ** 1.4)
    wy = math.cos(t * 2.1) * 0.18 + lean_y * (t ** 1.4) - 0.18
    trunk_pts.append(Vector((wx, wy, z)))

    # Root flare at bottom, steady taper to crown
    if t < 0.08:
        rad = 0.44 * (1.0 - t * 3.0) + 0.34 * (t * 3.0)
    else:
        rad = 0.34 * ((1.0 - t * 0.92) ** 0.88)
    trunk_radii.append(max(0.03, rad))

add_tapered_tube(wood_bm, trunk_pts, trunk_radii, rings=16, cap_end=True)

def trunk_point_at(t):
    idx = min(len(trunk_pts) - 2, max(0, int(t * (len(trunk_pts) - 1))))
    frac = t * (len(trunk_pts) - 1) - idx
    return trunk_pts[idx].lerp(trunk_pts[idx + 1], frac)

# Lower bare dead branch stubs (classic mature white pine!)
for stub_t in [0.18, 0.24, 0.29, 0.34, 0.38]:
    p0 = trunk_point_at(stub_t)
    ang = rng.uniform(0, 2 * math.pi)
    dir_s = Vector((math.cos(ang), math.sin(ang), rng.uniform(-0.25, 0.05))).normalized()
    slen = rng.uniform(0.45, 0.95)
    add_tapered_tube(wood_bm, [p0, p0 + dir_s * (slen * 0.5), p0 + dir_s * slen], [0.045, 0.03, 0.015], rings=6)

# Root buttresses radiating into forest floor
base_p = trunk_pts[0]
for r_i in range(5):
    rang = (2 * math.pi * r_i / 5.0) + rng.uniform(-0.25, 0.25)
    r_dir = Vector((math.cos(rang), math.sin(rang), 0.0))
    r_pts = [
        base_p + Vector((0, 0, 0.55)) + r_dir * 0.18,
        base_p + Vector((0, 0, 0.16)) + r_dir * 0.62,
        base_p + Vector((0, 0, -0.06)) + r_dir * 1.15,
    ]
    add_tapered_tube(wood_bm, r_pts, [0.16, 0.10, 0.04], rings=8)

# Main living branch whorls (12 distinct tiered Muskoka layers with sky gaps)
whorl_ts = [0.38, 0.44, 0.50, 0.56, 0.62, 0.68, 0.74, 0.79, 0.84, 0.89, 0.94, 0.98]
for w_idx, wt in enumerate(whorl_ts):
    origin = trunk_point_at(wt)
    n_branches = 4 if wt < 0.85 else 3
    base_az = rng.uniform(0, 2 * math.pi)
    u = (wt - 0.36) / 0.64  # 0 at lowest bough, 1 at top
    # Broadest in lower-mid crown (u=0.15..0.40), tapering to irregular peak
    crown_profile = (1.0 - u * 0.78) * (0.75 + 0.45 * math.sin(min(1.0, u * 2.2) * math.pi * 0.5))

    for b in range(n_branches):
        az = base_az + (2 * math.pi * b / n_branches) + rng.uniform(-0.35, 0.35)
        b_len = (1.1 + 3.6 * crown_profile) * rng.uniform(0.75, 1.25)
        b_rad0 = 0.10 * (1.0 - wt * 0.62)

        # Build sweeping horizontal-then-gently-upturned bough
        b_pts = []
        b_rads = []
        n_seg = 7
        dx, dy = math.cos(az), math.sin(az)
        for s in range(n_seg):
            st = s / (n_seg - 1)
            bz = origin.z + (-0.28 * math.sin(st * math.pi) + 0.24 * (st ** 2.2) + 0.12 * st * (wt - 0.45)) * (b_len * 0.28)
            bx = origin.x + dx * (st * b_len) + math.sin(st * 4.0 + b) * 0.14
            by = origin.y + dy * (st * b_len) + math.cos(st * 3.5 + w_idx) * 0.14
            b_pts.append(Vector((bx, by, bz)))
            b_rads.append(max(0.012, b_rad0 * (1.0 - st * 0.85)))

        add_tapered_tube(wood_bm, b_pts, b_rads, rings=7, cap_end=True)

        # Secondary lateral twigs + dense needle sprays along outer 70% of branch
        for s in range(2, n_seg):
            st = s / (n_seg - 1)
            p_b = b_pts[s]
            tan = (b_pts[s] - b_pts[s - 1]).normalized()
            side_t = tan.cross(Vector((0, 0, 1))).normalized()

            # Spray directly along main bough
            if s >= 3:
                for k in range(2):
                    d_m = (tan + Vector((rng.uniform(-0.35, 0.35), rng.uniform(-0.35, 0.35), rng.uniform(0.05, 0.35)))).normalized()
                    spray_placements.append((
                        p_b,
                        d_m.to_track_quat("Y", "Z").to_euler(),
                        rng.uniform(0.85, 1.25),
                        rng.randrange(len(spray_protos)),
                    ))

            for side_sign in (-1, 1):
                if rng.random() < 0.10 and s < n_seg - 1:
                    continue
                tw_dir = (tan * 0.62 + side_t * side_sign * 0.74 + Vector((0, 0, rng.uniform(0.04, 0.30)))).normalized()
                tw_len = b_len * rng.uniform(0.24, 0.40) * (1.15 - 0.38 * st)
                tw_end = p_b + tw_dir * tw_len
                add_tapered_tube(wood_bm, [p_b, p_b.lerp(tw_end, 0.5), tw_end], [b_rads[s] * 0.65, b_rads[s] * 0.38, 0.008], rings=5)

                for sp_t in (0.30, 0.62, 0.90, 1.05):
                    sp_pos = p_b.lerp(tw_end, min(1.0, sp_t))
                    sp_dir = (tw_dir + Vector((rng.uniform(-0.32, 0.32), rng.uniform(-0.32, 0.32), rng.uniform(-0.05, 0.38)))).normalized()
                    spray_placements.append((
                        sp_pos,
                        sp_dir.to_track_quat("Y", "Z").to_euler(),
                        rng.uniform(0.82, 1.28),
                        rng.randrange(len(spray_protos)),
                    ))

        # Terminal crown cluster at tip of primary branch
        tip_p = b_pts[-1]
        tip_dir = (b_pts[-1] - b_pts[-2]).normalized()
        for k in range(5):
            d_k = (tip_dir + Vector((rng.uniform(-0.4, 0.4), rng.uniform(-0.4, 0.4), rng.uniform(-0.05, 0.42)))).normalized()
            spray_placements.append((
                tip_p,
                d_k.to_track_quat("Y", "Z").to_euler(),
                rng.uniform(0.90, 1.32),
                rng.randrange(len(spray_protos)),
            ))

# Top leader crown sprays
top_p = trunk_pts[-1]
for k in range(10):
    ang = 2 * math.pi * k / 10.0 + rng.uniform(-0.2, 0.2)
    d_top = Vector((math.cos(ang) * 0.55, math.sin(ang) * 0.55, rng.uniform(0.45, 0.95))).normalized()
    spray_placements.append((
        top_p - Vector((0, 0, rng.uniform(0.0, 0.45))),
        d_top.to_track_quat("Y", "Z").to_euler(),
        rng.uniform(0.75, 1.10),
        rng.randrange(len(spray_protos)),
    ))

# Finalize Trunk & Branches object
wood_mesh = bpy.data.meshes.new("WhitePineWood")
wood_bm.to_mesh(wood_mesh)
wood_bm.free()
for p in wood_mesh.polygons:
    p.use_smooth = True
wood_obj = bpy.data.objects.new("MuskokaWhitePine_Wood", wood_mesh)
bpy.context.collection.objects.link(wood_obj)
wood_obj.data.materials.append(mat_bark)

# Create instanced Needle Sprays in a dedicated collection
spray_col = bpy.data.collections.new("PineNeedleSprays")
scene.collection.children.link(spray_col)
for idx, (pos, rot, sc, proto_i) in enumerate(spray_placements):
    sp_obj = bpy.data.objects.new(f"Spray_{idx}", spray_protos[proto_i])
    sp_obj.location = pos
    sp_obj.rotation_euler = rot
    sp_obj.scale = (sc, sc, sc)
    spray_col.objects.link(sp_obj)

print(f"Created Muskoka White Pine with {len(spray_placements)} instanced needle sprays!")

# --- Ground Terrain + Granite Outcrop + Lake Joseph Shoreline ---
bpy.ops.mesh.primitive_grid_add(x_subdivisions=64, y_subdivisions=64, size=64.0, location=(0, 4, 0))
ground = bpy.context.active_object
ground.name = "ForestFloor"
g_bm = bmesh.new()
g_bm.from_mesh(ground.data)
for v in g_bm.verts:
    wx, wy = v.co.x, v.co.y + 4.0
    shore_drop = max(0.0, wy - 9.0) * 0.14
    v.co.z = (
        0.18 * math.sin(wx * 0.28) * math.cos(wy * 0.24)
        + 0.07 * math.sin(wx * 1.1 + wy * 0.9)
        - shore_drop
    )
g_bm.to_mesh(ground.data)
g_bm.free()
for p in ground.data.polygons:
    p.use_smooth = True
ground.data.materials.append(mat_floor)

# Lake Joseph water plane behind the pine
mat_lake = bpy.data.materials.new("LakeJoseph")
mat_lake.use_nodes = True
lnt = mat_lake.node_tree
lbsdf = lnt.nodes.get("Principled BSDF")
lbsdf.inputs["Base Color"].default_value = (0.04, 0.08, 0.09, 1.0)
lbsdf.inputs["Roughness"].default_value = 0.04
lbsdf.inputs["IOR"].default_value = 1.333
ltc = lnt.nodes.new("ShaderNodeTexCoord")
ln = lnt.nodes.new("ShaderNodeTexNoise")
ln.inputs["Scale"].default_value = 1.2
ln.inputs["Detail"].default_value = 6.0
lb = lnt.nodes.new("ShaderNodeBump")
lb.inputs["Strength"].default_value = 0.08
lb.inputs["Distance"].default_value = 0.03
lnt.links.new(ltc.outputs["Object"], ln.inputs["Vector"])
lnt.links.new(ln.outputs["Fac"], lb.inputs["Height"])
lnt.links.new(lb.outputs["Normal"], lbsdf.inputs["Normal"])

bpy.ops.mesh.primitive_plane_add(size=1.0, location=(0, 110, -0.55))
lake = bpy.context.active_object
lake.scale = (450, 220, 1)
lake.data.materials.append(mat_lake)

# Distant Muskoka wooded shoreline across Pinelands Bay
mat_ridge = bpy.data.materials.new("DistantPines")
mat_ridge.use_nodes = True
mat_ridge.node_tree.nodes.get("Principled BSDF").inputs["Base Color"].default_value = (0.012, 0.028, 0.014, 1.0)
mat_ridge.node_tree.nodes.get("Principled BSDF").inputs["Roughness"].default_value = 0.95
bpy.ops.mesh.primitive_grid_add(x_subdivisions=48, y_subdivisions=6, size=420.0, location=(0, 165, 0))
ridge = bpy.context.active_object
ridge.scale = (1.3, 0.12, 1.0)
rbm = bmesh.new()
rbm.from_mesh(ridge.data)
for v in rbm.verts:
    edge = max(0.0, 1.0 - abs(v.co.y) / 180.0)
    v.co.z = edge * (6.5 + 2.8 * math.sin(v.co.x * 0.05) + 1.5 * math.cos(v.co.x * 0.14)) - 0.6
rbm.to_mesh(ridge.data)
rbm.free()
for p in ridge.data.polygons:
    p.use_smooth = True
ridge.data.materials.append(mat_ridge)

# Craggy Canadian Shield granite outcrops near base
for gx, gy, gr, gs in [(-1.35, -0.75, 0.4, (1.1, 0.85, 0.42)), (1.55, 0.55, 1.1, (1.4, 1.0, 0.52)), (-0.8, 1.6, 2.2, (0.95, 0.75, 0.36))]:
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=4, radius=0.75, location=(gx, gy, -0.08))
    rock = bpy.context.active_object
    rock.scale = gs
    rock.rotation_euler = (0.1, -0.08, gr)
    r_bm = bmesh.new()
    r_bm.from_mesh(rock.data)
    for v in r_bm.verts:
        v.co *= 1.0 + 0.18 * math.sin(v.co.x * 6.5 + gx) * math.cos(v.co.y * 5.8) + 0.08 * math.sin(v.co.z * 11.0)
    r_bm.to_mesh(rock.data)
    r_bm.free()
    for p in rock.data.polygons:
        p.use_smooth = True
    rock.data.materials.append(mat_granite)

# --- Hero Camera ---
cam_data = bpy.data.cameras.new("PineCam")
cam_data.lens = 40
cam_data.dof.use_dof = True
cam_data.dof.focus_distance = 26.2
cam_data.dof.aperture_fstop = 5.6
cam_obj = bpy.data.objects.new("PineCam", cam_data)
bpy.context.collection.objects.link(cam_obj)
scene.camera = cam_obj

cam_pos = Vector((1.2, -26.0, 5.8))
target = Vector((0.2, 0.0, 8.6))
cam_obj.location = cam_pos
cam_obj.rotation_euler = (target - cam_pos).to_track_quat("-Z", "Y").to_euler()

out_path = os.path.join(OUT_DIR, "cycles-muskoka-pine.png")
scene.render.filepath = out_path
bpy.ops.render.render(write_still=True)
print("RENDERED:", out_path)
