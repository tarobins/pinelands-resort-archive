import bpy
import math
import os
import random
import sys

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
if BASE_DIR not in sys.path:
    sys.path.insert(0, BASE_DIR)
from muskoka_trees import init_tree_variants

# Clear default scene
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
scene.cycles.samples = 96
scene.cycles.use_denoising = True
scene.cycles.max_bounces = 8
scene.cycles.transmission_bounces = 6
scene.cycles.glossy_bounces = 4

scene.render.resolution_x = 1440
scene.render.resolution_y = 810
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = "PNG"

# AgX / Filmic color management
scene.view_settings.view_transform = "AgX" if "AgX" in [i.identifier for i in scene.view_settings.bl_rna.properties["view_transform"].enum_items] else "Filmic"
scene.view_settings.exposure = -3.3

OUT_DIR = os.path.join(BASE_DIR, "images", "renders")
os.makedirs(OUT_DIR, exist_ok=True)

# --- Nishita Physical Sky ---
world = bpy.data.worlds.new("MuskokaSky")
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
w_sky.sun_elevation = math.radians(40)
w_sky.sun_rotation = math.radians(140)
w_sky.air_density = 1.1
w_bg.inputs["Strength"].default_value = 0.9
wlinks.new(w_sky.outputs["Color"], w_bg.inputs["Color"])
wlinks.new(w_bg.outputs["Background"], w_out.inputs["Surface"])

# --- Material Helpers (Photo-Cropped & Procedural PBR) ---
def make_photo_crop_mat(name, img_rel, u0, v0, du, dv, roughness=0.72, bump_strength=0.18, repeat=(1, 1)):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nodes = nt.nodes
    links = nt.links
    nodes.clear()

    out = nodes.new("ShaderNodeOutputMaterial")
    bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = roughness

    tc = nodes.new("ShaderNodeTexCoord")
    vscale = nodes.new("ShaderNodeVectorMath")
    vscale.operation = "MULTIPLY"
    vscale.inputs[1].default_value = (repeat[0], repeat[1], 1.0)
    vfrac = nodes.new("ShaderNodeVectorMath")
    vfrac.operation = "FRACTION"

    mp = nodes.new("ShaderNodeMapping")
    mp.inputs["Location"].default_value = (u0, v0, 0.0)
    mp.inputs["Scale"].default_value = (du, dv, 1.0)

    tex = nodes.new("ShaderNodeTexImage")
    img_path = os.path.join(BASE_DIR, img_rel)
    tex.image = bpy.data.images.load(img_path, check_existing=True)
    tex.extension = "EXTEND"

    bump = nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = bump_strength
    bump.inputs["Distance"].default_value = 0.04

    links.new(tc.outputs["Generated"], vscale.inputs[0])
    links.new(vscale.outputs["Vector"], vfrac.inputs[0])
    links.new(vfrac.outputs["Vector"], mp.inputs["Vector"])
    links.new(mp.outputs["Vector"], tex.inputs["Vector"])
    links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    links.new(tex.outputs["Color"], bump.inputs["Height"])
    links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat

def make_pbr_mat(name, color, roughness=0.75, metallic=0.0, noise_scale=0.0, bump_str=0.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if noise_scale > 0:
        tc = nt.nodes.new("ShaderNodeTexCoord")
        noise = nt.nodes.new("ShaderNodeTexNoise")
        noise.inputs["Scale"].default_value = noise_scale
        noise.inputs["Detail"].default_value = 6.0
        bump = nt.nodes.new("ShaderNodeBump")
        bump.inputs["Strength"].default_value = bump_str
        bump.inputs["Distance"].default_value = 0.05
        nt.links.new(tc.outputs["Object"], noise.inputs["Vector"])
        nt.links.new(noise.outputs["Fac"], bump.inputs["Height"])
        nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    return mat

# Photo-textured materials from real Pinelands archive images
mat_clapboard = make_photo_crop_mat(
    "LodgeClapboardPhoto", "images/pinelands-main-lodge.jpg",
    0.24, 0.50, 0.03, 0.06, roughness=0.68, bump_strength=0.14, repeat=(3, 2)
)
mat_red_shingle = make_photo_crop_mat(
    "RedShinglePhoto", "images/pinelands-main-lodge.jpg",
    0.68, 0.53, 0.05, 0.04, roughness=0.74, bump_strength=0.22, repeat=(4, 3)
)
mat_dock_planks = make_photo_crop_mat(
    "DockPlanksPhoto", "images/fb/fb-22-dock-motorboats-tower.jpg",
    0.08, 0.16, 0.14, 0.10, roughness=0.82, bump_strength=0.28, repeat=(2, 6)
)
mat_cedar = make_photo_crop_mat(
    "CedarSidingPhoto", "images/pinelands-postcard-collage.jpg",
    0.35, 0.18, 0.10, 0.04, roughness=0.80, bump_strength=0.20, repeat=(3, 1)
)

mat_trim = make_pbr_mat("WhiteTrim", (0.93, 0.91, 0.86), roughness=0.55)
mat_dark_skirt = make_pbr_mat("DarkSkirt", (0.09, 0.13, 0.10), roughness=0.85)
mat_dark_timber = make_pbr_mat("DarkTimber", (0.16, 0.10, 0.07), roughness=0.84, noise_scale=12, bump_str=0.15)
mat_dark_roof = make_pbr_mat("DarkRoof", (0.11, 0.14, 0.12), roughness=0.82, noise_scale=18, bump_str=0.15)
mat_deck = make_pbr_mat("WoodDeck", (0.45, 0.34, 0.22), roughness=0.82, noise_scale=15, bump_str=0.12)
mat_yellow = make_pbr_mat("YellowAwning", (0.78, 0.54, 0.12), roughness=0.75)
mat_brick = make_pbr_mat("ChimneyBrick", (0.38, 0.15, 0.11), roughness=0.86, noise_scale=20, bump_str=0.2)
mat_iron = make_pbr_mat("BlackIron", (0.06, 0.06, 0.06), roughness=0.4, metallic=0.75)
mat_clay = make_pbr_mat("ClayCourt", (0.62, 0.46, 0.31), roughness=0.92, noise_scale=25, bump_str=0.08)
mat_tennis_green = make_pbr_mat("TennisGreen", (0.12, 0.30, 0.23), roughness=0.85)
mat_pool_water = make_pbr_mat("PoolWater", (0.10, 0.65, 0.82), roughness=0.06)
mat_granite = make_pbr_mat("Granite", (0.38, 0.36, 0.34), roughness=0.85, noise_scale=8, bump_str=0.35)
mat_bark = make_pbr_mat("PineBark", (0.18, 0.12, 0.08), roughness=0.95, noise_scale=16, bump_str=0.3)
mat_pine = make_pbr_mat("WhitePine", (0.07, 0.18, 0.09), roughness=0.88, noise_scale=12, bump_str=0.2)
mat_maple = make_pbr_mat("MapleLeaf", (0.14, 0.30, 0.11), roughness=0.85, noise_scale=10, bump_str=0.2)
mat_path = make_pbr_mat("GravelPath", (0.65, 0.59, 0.49), roughness=0.95, noise_scale=30, bump_str=0.12)

# Reflective Glass Window Material
mat_glass = bpy.data.materials.new("WindowGlass")
mat_glass.use_nodes = True
g_bsdf = mat_glass.node_tree.nodes.get("Principled BSDF")
g_bsdf.inputs["Base Color"].default_value = (0.06, 0.11, 0.14, 1.0)
g_bsdf.inputs["Roughness"].default_value = 0.04
g_bsdf.inputs["IOR"].default_value = 1.52

# Muskoka Grass Material with subtle organic color variation
mat_grass = bpy.data.materials.new("MuskokaLawn")
mat_grass.use_nodes = True
gnt = mat_grass.node_tree
gbsdf = gnt.nodes.get("Principled BSDF")
gbsdf.inputs["Roughness"].default_value = 0.92
gtc = gnt.nodes.new("ShaderNodeTexCoord")
gnoise = gnt.nodes.new("ShaderNodeTexNoise")
gnoise.inputs["Scale"].default_value = 0.18
gnoise.inputs["Detail"].default_value = 8.0
gramp = gnt.nodes.new("ShaderNodeValToRGB")
gramp.color_ramp.elements[0].position = 0.35
gramp.color_ramp.elements[0].color = (0.14, 0.28, 0.09, 1.0)
gramp.color_ramp.elements[1].position = 0.7
gramp.color_ramp.elements[1].color = (0.24, 0.40, 0.13, 1.0)
gnt.links.new(gtc.outputs["Object"], gnoise.inputs["Vector"])
gnt.links.new(gnoise.outputs["Fac"], gramp.inputs["Fac"])
gnt.links.new(gramp.outputs["Color"], gbsdf.inputs["Base Color"])

# Muskoka Sand & Lakebed Material
mat_sand = make_pbr_mat("CoxBaySand", (0.72, 0.61, 0.44), roughness=0.90, noise_scale=32, bump_str=0.08)

# True Cycles Raytraced Water (Refractive + Reflective with Rippled Wave Bump!)
mat_water = bpy.data.materials.new("LakeJosephWater")
mat_water.use_nodes = True
wnt = mat_water.node_tree
wbsdf = wnt.nodes.get("Principled BSDF")
wbsdf.inputs["Base Color"].default_value = (0.16, 0.25, 0.24, 1.0)
wbsdf.inputs["Roughness"].default_value = 0.025
wbsdf.inputs["IOR"].default_value = 1.333
wbsdf.inputs["Transmission Weight"].default_value = 0.88
wtc = wnt.nodes.new("ShaderNodeTexCoord")
wn1 = wnt.nodes.new("ShaderNodeTexNoise")
wn1.inputs["Scale"].default_value = 0.45
wn1.inputs["Detail"].default_value = 5.0
wbump = wnt.nodes.new("ShaderNodeBump")
wbump.inputs["Strength"].default_value = 0.07
wbump.inputs["Distance"].default_value = 0.04
wnt.links.new(wtc.outputs["Object"], wn1.inputs["Vector"])
wnt.links.new(wn1.outputs["Fac"], wbump.inputs["Height"])
wnt.links.new(wbump.outputs["Normal"], wbsdf.inputs["Normal"])

# --- Coordinate Conversion: Three.js (x, y_up, z_south) -> Blender (x, y_north=-z, z_up=y) ---
def t2b(x, y, z):
    return (x, -z, y)

def shoreline_z(x):
    return 14.5 - 0.0014 * x * x + math.sin(x * 0.04) * 1.4

def smoothstep(e0, e1, val):
    t = max(0.0, min(1.0, (val - e0) / (e1 - e0)))
    return t * t * (3.0 - 2.0 * t)

def terrain_h(x, z_three):
    shore = shoreline_z(x)
    y = 0.15
    if z_three > shore - 0.2:
        y = max(-2.6, -(z_three - (shore - 0.2)) * 0.25 - 0.35)
    elif z_three > shore - 4.8:
        t = (shore - 0.2 - z_three) / 4.6
        y = t * 0.63 - 0.35
    else:
        inland = shore - 4.8 - z_three
        y = 0.28 + (max(0.0, inland - 12.0) * 0.055) ** 1.32
        if inland > 38.0:
            y += math.sin(x * 0.03) * 2.2 + math.cos(z_three * 0.04) * 1.5
        y = min(16.0, y)

    for cx, cz, r0, r1, h_pad in [(-58, -46, 9, 15, 2.2), (-56, -58, 8, 13.5, 3.0), (14, -28, 16, 24, 1.35)]:
        dist = math.hypot(x - cx, z_three - cz)
        b = 1.0 - smoothstep(r0, r1, dist)
        if b > 0:
            y = y + (h_pad - y) * b
    return y

def add_box(name, size, loc_three, mat, rot_z=0.0, rot_x=0.0, parent=None):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=t2b(*loc_three))
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = (size[0], size[2], size[1])
    obj.rotation_euler = (rot_x, 0.0, rot_z)
    obj.data.materials.append(mat)
    if parent:
        obj.parent = parent
    return obj

def add_cyl(name, r1, r2, depth, loc_three, mat, verts=16, rot=(0, 0, 0), parent=None):
    bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r1, radius2=r2, depth=depth, location=t2b(*loc_three))
    obj = bpy.context.active_object
    obj.name = name
    obj.rotation_euler = rot
    obj.data.materials.append(mat)
    if parent:
        obj.parent = parent
    return obj

def add_gable(name, width, height, length, loc_three, mat, align_ew=True, parent=None):
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    hw, hl = width / 2.0, length / 2.0
    if align_ew:
        verts = [(-hl, -hw, 0), (hl, -hw, 0), (hl, hw, 0), (-hl, hw, 0), (-hl, 0, height), (hl, 0, height)]
        faces = [(0, 1, 5, 4), (2, 3, 4, 5), (0, 4, 3), (1, 2, 5), (0, 3, 2, 1)]
    else:
        verts = [(-hw, -hl, 0), (hw, -hl, 0), (hw, hl, 0), (-hw, hl, 0), (0, -hl, height), (0, hl, height)]
        faces = [(0, 3, 5, 4), (1, 4, 5, 2), (0, 1, 4), (3, 2, 5), (0, 1, 2, 3)]
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    obj.location = t2b(*loc_three)
    obj.data.materials.append(mat)
    if parent:
        obj.parent = parent
    return obj

# --- Terrain Mesh ---
t_mesh = bpy.data.meshes.new("ResortTerrain")
t_obj = bpy.data.objects.new("ResortTerrain", t_mesh)
bpy.context.collection.objects.link(t_obj)
nx, nz = 120, 100
t_verts, t_faces = [], []
for iz in range(nz):
    z_three = -170.0 + (iz / (nz - 1)) * 390.0
    for ix in range(nx):
        x = -220.0 + (ix / (nx - 1)) * 440.0
        t_verts.append((x, -z_three, terrain_h(x, z_three)))
for iz in range(nz - 1):
    for ix in range(nx - 1):
        a = iz * nx + ix
        t_faces.append((a, a + 1, a + nx + 1, a + nx))
t_mesh.from_pydata(t_verts, [], t_faces)
for p in t_mesh.polygons:
    p.use_smooth = True
t_obj.data.materials.append(mat_grass)

# --- Thin Organic Sandy Beach Ribbon ---
b_mesh = bpy.data.meshes.new("SandyBeach")
b_obj = bpy.data.objects.new("SandyBeach", b_mesh)
bpy.context.collection.objects.link(b_obj)
bnx, bnv = 80, 5
b_verts, b_faces = [], []
for iv in range(bnv):
    v = iv / (bnv - 1)
    for ix in range(bnx):
        bx = -80.0 + (ix / (bnx - 1)) * 160.0
        cove = math.exp(-((bx + 4.0) / 36.0) ** 2)
        scallop = math.sin(bx * 0.14) * 0.45 + math.cos(bx * 0.29) * 0.25
        w = 2.8 + cove * 2.6 + scallop
        bz = shoreline_z(bx) - w * 0.55 + v * w
        by = (1.0 - v) * 0.78 - 0.50
        b_verts.append((bx, -bz, by))
for iv in range(bnv - 1):
    for ix in range(bnx - 1):
        a = iv * bnx + ix
        b_faces.append((a, a + 1, a + bnx + 1, a + bnx))
b_mesh.from_pydata(b_verts, [], b_faces)
for p in b_mesh.polygons:
    p.use_smooth = True
b_obj.data.materials.append(mat_sand)

# --- Lake Joseph Water Plane ---
bpy.ops.mesh.primitive_plane_add(size=1.0, location=(0, -140, -0.35))
water_obj = bpy.context.active_object
water_obj.name = "LakeJosephWater"
water_obj.scale = (520, 340, 1)
water_obj.data.materials.append(mat_water)

# --- #18 Main Lodge ---
lodge_root = bpy.data.objects.new("MainLodge", None)
bpy.context.collection.objects.link(lodge_root)
ly = terrain_h(14, -28)
lodge_root.location = t2b(14, ly, -28)
lodge_root.rotation_euler = (0, 0, -0.05)

add_box("Skirt", (27.2, 1.35, 13.8), (-0.8, 0.68, 1.6), mat_dark_skirt, parent=lodge_root)
add_box("MainBody", (25.0, 6.4, 10.0), (0, 4.5, 0), mat_clapboard, parent=lodge_root)
add_gable("MainGable", 11.4, 3.6, 26.2, (0, 7.7, 0), mat_red_shingle, align_ew=True, parent=lodge_root)
add_box("WestWing", (4.2, 4.6, 8.6), (-14.2, 3.6, 0.2), mat_clapboard, parent=lodge_root)
add_gable("WestWingRoof", 9.6, 2.2, 4.8, (-14.2, 5.9, 0.2), mat_red_shingle, align_ew=True, parent=lodge_root)

for x, z, w, h, capH in [(-9.8, 3.6, 3.3, 8.8, 2.7), (-2.6, 4.0, 3.6, 10.2, 3.1), (4.0, 3.7, 3.4, 9.2, 2.8), (10.6, 3.6, 3.3, 8.6, 2.6)]:
    add_box("TowerShaft", (w, h, w), (x, 1.3 + h / 2, z), mat_clapboard, parent=lodge_root)
    add_box("TowerCornice", (w + 0.35, 0.22, w + 0.35), (x, 1.3 + h, z), mat_trim, parent=lodge_root)
    add_cyl("TowerCap", (w + 0.3) * 0.72, (w * 0.42) * 0.72, capH, (x, 1.4 + h + capH / 2, z), mat_red_shingle, verts=4, rot=(0, 0, math.pi / 4), parent=lodge_root)
    add_box("TowerDormer", (1.15, 1.35, 0.7), (x, 1.4 + h + 0.85, z + w * 0.42), mat_trim, parent=lodge_root)
    add_box("TowerDormerGlass", (0.82, 1.0, 0.12), (x, 1.4 + h + 0.85, z + w * 0.42 + 0.32), mat_glass, parent=lodge_root)

for dx in [-6.8, -5.0, 6.4, 8.4]:
    add_box("RoofDormer", (1.15, 1.35, 1.6), (dx, 9.45, 3.9), mat_trim, parent=lodge_root)
    add_gable("RoofDormerCap", 1.4, 0.7, 1.85, (dx, 10.12, 3.9), mat_red_shingle, align_ew=False, parent=lodge_root)
    add_box("RoofDormerWin", (0.78, 0.95, 0.1), (dx, 9.45, 4.71), mat_glass, parent=lodge_root)

# Central Sunroom + King-Post Gable + Veranda + Half-Barrel Awning + Stairs + Railings
add_box("CenterSunroom", (3.5, 2.2, 2.2), (-2.6, 4.9, 5.4), mat_trim, parent=lodge_root)
add_box("CenterSunWin", (3.0, 1.45, 0.14), (-2.6, 5.0, 6.52), mat_glass, parent=lodge_root)
add_gable("CenterGableRed", 4.3, 1.65, 2.6, (-2.6, 6.0, 5.4), mat_red_shingle, align_ew=False, parent=lodge_root)
add_gable("CenterGableWhite", 3.7, 1.38, 0.18, (-2.6, 6.02, 6.66), mat_trim, align_ew=False, parent=lodge_root)
add_box("KingPost", (0.14, 1.25, 0.1), (-2.6, 6.65, 6.76), mat_red_shingle, parent=lodge_root)

add_box("Veranda", (27.0, 2.6, 3.6), (-0.8, 2.65, 6.6), mat_clapboard, parent=lodge_root)
add_box("VerandaRoof", (27.6, 0.32, 4.1), (-0.8, 4.08, 6.6), mat_red_shingle, parent=lodge_root)
wx = -13.2
while wx <= 11.4:
    if abs(wx + 2.6) >= 1.5:
        add_box("VPane", (1.3, 1.45, 0.14), (wx, 2.85, 8.42), mat_glass, parent=lodge_root)
        add_box("VMullion", (0.18, 2.5, 0.18), (wx - 0.82, 2.65, 8.43), mat_trim, parent=lodge_root)
    wx += 1.65

for wx2 in [-14.2, -9.8, -8.0, -6.2, 4.0, 6.2, 8.2, 10.6]:
    wz2 = 5.15 if wx2 in (-9.8, 4.0, 10.6) else 5.02
    add_box("W2Frame", (1.12, 1.62, 0.10), (wx2, 5.5, wz2 - 0.02), mat_trim, parent=lodge_root)
    add_box("W2", (0.92, 1.42, 0.14), (wx2, 5.5, wz2), mat_glass, parent=lodge_root)

# True Half-Barrel Yellow Entrance Awning (arched top, flat bottom at y=3.15)
import bmesh as _bm
aw_mesh = bpy.data.meshes.new("HalfBarrelAwning")
aw_bm = _bm.new()
aw_w, aw_r, aw_d = 1.10, 0.95, 1.25  # half-width, arch height, forward projection
n_arc = 14
back_ring = [aw_bm.verts.new((-aw_w * math.cos(math.pi * i / n_arc), 0.0, aw_r * math.sin(math.pi * i / n_arc))) for i in range(n_arc + 1)]
front_ring = [aw_bm.verts.new((-aw_w * math.cos(math.pi * i / n_arc), -aw_d, aw_r * math.sin(math.pi * i / n_arc))) for i in range(n_arc + 1)]
for i in range(n_arc):
    aw_bm.faces.new((back_ring[i], back_ring[i + 1], front_ring[i + 1], front_ring[i]))
aw_bm.faces.new(front_ring)
aw_bm.faces.new(list(reversed(back_ring)))
aw_bm.faces.new((back_ring[0], front_ring[0], front_ring[-1], back_ring[-1]))
aw_bm.to_mesh(aw_mesh)
aw_bm.free()
for p in aw_mesh.polygons:
    p.use_smooth = True
aw_obj = bpy.data.objects.new("Awning", aw_mesh)
bpy.context.collection.objects.link(aw_obj)
aw_obj.location = t2b(-2.6, 3.10, 8.42)
aw_obj.data.materials.append(mat_yellow)
aw_obj.parent = lodge_root

# Black Wrought-Iron Carriage Lanterns flanking the yellow awning
for lx in [-4.05, -1.15]:
    add_box("LanternBody", (0.22, 0.34, 0.22), (lx, 3.55, 8.54), mat_yellow, parent=lodge_root)
    add_cyl("LanternCap", 0.20, 0.02, 0.18, (lx, 3.80, 8.54), mat_iron, verts=4, rot=(0, 0, math.pi / 4), parent=lodge_root)

# Red Double Doors with Glass Panes
add_box("RedDoor", (1.95, 2.2, 0.15), (-2.6, 2.45, 8.44), mat_red_shingle, parent=lodge_root)
for ddx in [-3.05, -2.15]:
    add_box("DoorGlass", (0.55, 1.45, 0.18), (ddx, 2.55, 8.45), mat_glass, parent=lodge_root)

# Solid Raised Front Landing + Under-Skirt + White Railings
add_box("LandingUnder", (4.4, 1.2, 2.4), (-2.6, 0.6, 9.6), mat_dark_skirt, parent=lodge_root)
add_box("FrontLanding", (4.6, 0.24, 2.6), (-2.6, 1.28, 9.6), mat_deck, parent=lodge_root)
add_box("LandRailTop", (4.6, 0.12, 0.12), (-2.6, 2.15, 10.82), mat_trim, parent=lodge_root)
add_box("LandRailMid", (4.6, 0.08, 0.08), (-2.6, 1.72, 10.82), mat_trim, parent=lodge_root)
for px in [-4.8, -3.3, -1.8, -0.4]:
    add_box("LandPost", (0.14, 0.96, 0.14), (px, 1.75, 10.82), mat_trim, parent=lodge_root)

# 5 Solid-Backed Wooden Stairs Descending Left + Angled White Handrails
for s in range(5):
    tread_h = 1.12 - s * 0.22
    add_box("StairRiser", (0.44, max(0.22, tread_h), 2.14), (-5.05 - s * 0.42, tread_h / 2.0, 9.6), mat_dark_skirt, parent=lodge_root)
    add_box("Stair", (0.48, 0.14, 2.24), (-5.05 - s * 0.42, tread_h + 0.04, 9.6), mat_deck, parent=lodge_root)
for rz in [8.55, 10.65]:
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=t2b(-5.95, 1.52, rz))
    sr = bpy.context.active_object
    sr.scale = (2.4, 0.1, 0.1)
    sr.rotation_euler = (0, -0.46, 0)
    sr.data.materials.append(mat_trim)
    sr.parent = lodge_root
    add_box("StairBotPost", (0.12, 0.9, 0.12), (-7.0, 0.48, rz), mat_trim, parent=lodge_root)

# Full-Facade Veranda Railing Posts & Top Rail
add_box("VerandaRailTop", (27.0, 0.1, 0.12), (-0.8, 1.95, 8.55), mat_trim, parent=lodge_root)
px = -14.0
while px <= 12.0:
    if abs(px + 2.6) >= 2.3:
        add_box("VerandaPost", (0.08, 0.72, 0.08), (px, 1.6, 8.55), mat_trim, parent=lodge_root)
    px += 2.0

for cx in [-5.5, 7.0]:
    add_box("Chimney", (0.95, 3.0, 0.95), (cx, 10.6, -1.2), mat_brick, parent=lodge_root)

# --- #1 The Dock with Photo-Textured Planks, X-Braced Diving Tower & Runabouts ---
pier_z0 = shoreline_z(-42) - 1.0
pier_len = 25.0
add_box("DockPier", (3.6, 0.32, pier_len), (-42, 0.44, pier_z0 + pier_len / 2), mat_dock_planks)
add_box("DockT", (9.4, 0.32, 3.8), (-42, 0.44, pier_z0 + pier_len), mat_dock_planks)
tower_z = pier_z0 + pier_len - 0.5
for tx in [-43.1, -40.9]:
    for tz in [tower_z - 0.85, tower_z + 0.85]:
        add_box("TowerPost", (0.15, 4.4, 0.15), (tx, 2.75, tz), mat_trim)
for tz in [tower_z - 0.85, tower_z + 0.85]:
    for ang in [-0.68, 0.68]:
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=t2b(-42, 2.15, tz))
        br = bpy.context.active_object
        br.scale = (0.11, 0.11, 3.2)
        br.rotation_euler = (0, ang, 0)
        br.data.materials.append(mat_trim)
    add_box("TopRail", (2.35, 0.12, 0.12), (-42, 4.9, tz), mat_trim)
add_box("DivPlat", (2.4, 0.16, 1.9), (-42, 3.75, tower_z), mat_trim)
add_box("DivBoard", (0.65, 0.1, 2.6), (-42, 3.84, tower_z + 1.4), mat_trim)
add_box("BoatLeft", (1.9, 0.65, 4.8), (-45.5, 0.15, pier_z0 + 14.5), mat_red_shingle)
add_box("BoatLeftTop", (1.6, 0.45, 1.9), (-45.5, 0.72, pier_z0 + 14.1), mat_trim)
add_box("BoatRight", (1.9, 0.65, 4.8), (-38.3, 0.15, pier_z0 + 16.5), mat_dark_timber)
add_box("BoatRightTop", (1.6, 0.45, 1.9), (-38.3, 0.72, pier_z0 + 16.1), mat_trim)

# Sailboat #217
sb_root = bpy.data.objects.new("Sailboat217", None)
bpy.context.collection.objects.link(sb_root)
sb_root.location = t2b(-14, 0.05, 33)
sb_root.rotation_euler = (0, 0, 0.55)
add_box("SBHull", (1.8, 0.65, 5.2), (0, 0, 0), mat_trim, parent=sb_root)
add_cyl("SBMast", 0.07, 0.09, 7.5, (0, 3.75, 0), mat_deck, verts=8, parent=sb_root)
smesh = bpy.data.meshes.new("Sail")
sobj = bpy.data.objects.new("Sail", smesh)
bpy.context.collection.objects.link(sobj)
smesh.from_pydata([(0, 0, 0.9), (0, 0, 7.2), (0, -3.5, 1.1)], [], [(0, 1, 2)])
sobj.data.materials.append(mat_trim)
sobj.parent = sb_root

# --- Terraces, Boathouse, Cottages, Pavilion, Courts, Pool ---
def add_terrace(x, z, length, body_mat, roof_mat, rot_z=0.0):
    grp = bpy.data.objects.new("Terrace", None)
    bpy.context.collection.objects.link(grp)
    grp.location = t2b(x, terrain_h(x, z), z)
    grp.rotation_euler = (0, 0, rot_z)
    add_box("TBody", (length, 3.0, 5.2), (0, 1.5, 0), body_mat, parent=grp)
    add_gable("TRoof", 5.9, 1.3, length + 0.8, (0, 3.0, 0), roof_mat, align_ew=True, parent=grp)
    add_box("TDeck", (length, 0.35, 2.3), (0, 0.55, 3.6), mat_deck, parent=grp)
    bays = max(2, int(length / 3.2))
    for i in range(bays):
        wx = -length / 2 + 1.8 + i * (length / bays)
        add_box("TWin", (1.7, 1.3, 0.12), (wx, 1.65, 2.62), mat_glass, parent=grp)

add_terrace(37, -15, 22, mat_cedar, mat_red_shingle, rot_z=-0.50)
add_cyl("Umbrella", 1.3, 0.05, 0.65, (27, terrain_h(27, -16) + 2.1, -16), mat_yellow, verts=10)

hs_grp = bpy.data.objects.new("HillsideTerrace", None)
bpy.context.collection.objects.link(hs_grp)
hs_grp.location = t2b(42, terrain_h(42, -23), -23)
hs_grp.rotation_euler = (0, 0, -0.50)
add_box("HSBody", (24, 5.2, 5.6), (0, 2.6, 0), mat_dark_timber, parent=hs_grp)
add_gable("HSRoof", 6.4, 1.6, 25.0, (0, 5.2, 0), mat_dark_roof, align_ew=True, parent=hs_grp)
add_box("HSBalcony", (24, 0.25, 1.8), (0, 2.6, 3.5), mat_deck, parent=hs_grp)
for hx in range(-10, 11, 3):
    add_box("HSWin", (1.4, 1.15, 0.12), (hx, 3.8, 2.84), mat_glass, parent=hs_grp)

add_terrace(-47, 3, 9.5, mat_dark_timber, mat_red_shingle, rot_z=0.55)
add_terrace(-45, -7, 13, mat_cedar, mat_red_shingle, rot_z=0.65)

for cx, cz, rot_z in [(-40, -18, 0.45), (-44, -26, 0.35), (-37, -27, 0.25), (-27, -9, 0.12), (-64, -64, 0.2), (-54, -66, 0.1)]:
    cg = bpy.data.objects.new("Cottage", None)
    bpy.context.collection.objects.link(cg)
    cg.location = t2b(cx, terrain_h(cx, cz), cz)
    cg.rotation_euler = (0, 0, rot_z)
    add_box("CWall", (4.4, 2.5, 4.0), (0, 1.25, 0), mat_cedar, parent=cg)
    add_gable("CRoof", 4.8, 1.6, 4.6, (0, 2.5, 0), mat_red_shingle, align_ew=False, parent=cg)
    add_box("CWin", (1.4, 1.0, 0.12), (0, 1.4, 2.02), mat_glass, parent=cg)

# #26 Pavilion, #15 Clay Tennis, #16 Volleyball, #9 Pool, #8 Tennis, #25 Swim Raft
add_cyl("PavilionBody", 5.0, 5.0, 3.1, (-14, terrain_h(-14, -29) + 1.55, -29), mat_clapboard, verts=16)
add_cyl("PavilionRoof", 5.8, 0.1, 2.2, (-14, terrain_h(-14, -29) + 4.2, -29), mat_dark_roof, verts=16)
add_box("ClayTennis", (12.5, 0.16, 8.2), (1, terrain_h(1, -15) + 0.08, -15), mat_clay)
add_box("VolleyCourt", (9.5, 0.14, 6.2), (-2, terrain_h(-2, -5.5) + 0.05, -5.5), mat_clay)
add_box("PoolDeck", (12.2, 0.36, 8.6), (-56, terrain_h(-56, -58) + 0.12, -58), mat_trim)
add_cyl("PoolWater", 4.2, 4.2, 0.3, (-56, terrain_h(-56, -58) + 0.2, -58), mat_pool_water, verts=24)
add_box("TennisPad", (14, 0.25, 10), (-58, terrain_h(-58, -46) + 0.25, -46), mat_tennis_green)
add_box("SwimRaft", (4.4, 0.32, 4.4), (24, -0.1, 28), mat_deck)

# Granite rocks
for rx, rz, rs in [(-56, 10, 3.4), (54, 9, 3.8)]:
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=rs, location=t2b(rx, terrain_h(rx, rz) + 0.15, rz))
    rk = bpy.context.active_object
    rk.scale = (1.4, 1.1, 0.5)
    rk.data.materials.append(mat_granite)

# --- Realistic Muskoka White Pines & Sugar Maples (Collection Instances) ---
pine_cols, maple_cols = init_tree_variants(scene)
_tree_rng = random.Random(77)

def add_pine(x, z, s=1.0):
    y = terrain_h(x, z)
    col = _tree_rng.choice(pine_cols)
    inst = bpy.data.objects.new(f"PineInst_{len(bpy.data.objects)}", None)
    inst.instance_type = "COLLECTION"
    inst.instance_collection = col
    inst.location = t2b(x, y - 0.05, z)
    inst.rotation_euler = (0, 0, _tree_rng.uniform(0, 2 * math.pi))
    sc = s * _tree_rng.uniform(0.94, 1.08)
    inst.scale = (sc, sc, sc)
    bpy.context.collection.objects.link(inst)

def add_maple(x, z, s=1.0):
    y = terrain_h(x, z)
    col = _tree_rng.choice(maple_cols)
    inst = bpy.data.objects.new(f"MapleInst_{len(bpy.data.objects)}", None)
    inst.instance_type = "COLLECTION"
    inst.instance_collection = col
    inst.location = t2b(x, y - 0.05, z)
    inst.rotation_euler = (0, 0, _tree_rng.uniform(0, 2 * math.pi))
    sc = s * _tree_rng.uniform(0.94, 1.08)
    inst.scale = (sc, sc, sc)
    bpy.context.collection.objects.link(inst)

for px, pz, ps in [
    (-51, 5, 1.25), (-45, 7, 1.1), (-34, 4, 1.2), (-24, 2, 1.25),
    (13, 6, 1.35), (19, 4.5, 1.4), (23, 7, 1.2), (53, 5.5, 1.25),
    (-20, -14, 1.15), (1, -38, 1.35), (18, -42, 1.3), (30, -36, 1.25),
    (-55, -14, 1.35), (-68, -48, 1.25), (55, -24, 1.3),
]:
    add_pine(px, pz, ps)

random.seed(42)
for i_f in range(75):
    fx = random.uniform(-110, 110)
    fz = random.uniform(-92, -28)
    if abs(fx - 14) < 22 and abs(fz + 28) < 13:
        continue
    if abs(fx - 42) < 19 and abs(fz + 22) < 13:
        continue
    if math.hypot(fx + 56, fz + 58) < 12 or math.hypot(fx + 58, fz + 46) < 13:
        continue
    if i_f % 7 == 0:
        add_maple(fx, fz, random.uniform(0.95, 1.30))
    else:
        add_pine(fx, fz, random.uniform(0.95, 1.45))

for mx, mz, ms in [(-12, 6, 1.1), (-3, 5, 1.05), (18.5, -16.5, 0.95), (48, 7, 1.0)]:
    add_maple(mx, mz, ms)

# --- Render 3 Camera Presets ---
cam_data = bpy.data.cameras.new("RenderCam")
cam_data.lens = 34
cam_obj = bpy.data.objects.new("RenderCam", cam_data)
bpy.context.collection.objects.link(cam_obj)
scene.camera = cam_obj

def aim_camera(pos_three, target_three):
    cam_obj.location = t2b(*pos_three)
    direction = (
        t2b(*target_three)[0] - cam_obj.location[0],
        t2b(*target_three)[1] - cam_obj.location[1],
        t2b(*target_three)[2] - cam_obj.location[2],
    )
    from mathutils import Vector
    rot_quat = Vector(direction).to_track_quat("-Z", "Y")
    cam_obj.rotation_euler = rot_quat.to_euler()

views = [
    ("cycles-aerial.png", (-18, 40, 74), (0, 2.5, -18), 32),
    ("cycles-lodge.png", (8.5, 9.2, 2.5), (13, 6.4, -25), 28),
    ("cycles-dock.png", (-44, 9.5, 56), (-26, 1.8, 16), 34),
]

for fname, pos, tgt, lens in views:
    cam_data.lens = lens
    aim_camera(pos, tgt)
    scene.render.filepath = os.path.join(OUT_DIR, fname)
    bpy.ops.render.render(write_still=True)
    print("RENDERED:", fname)
