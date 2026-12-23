"""Cuisson de la lumière du décor (Blender, Cycles sur processeur) à partir de l'export du jeu (tools/lumiere/export.py).
Usage : python3 tools/lumiere/bake.py <dossier_export> <circuit> <dossier_sortie> [taille_sol] [échantillons]
  (pip install bpy : module Blender pour Python ; testé avec bpy 5.3 et Python 3.13)
Sortie : <circuit>-sol.webp (vue de dessus : sol, piste), <circuit>-murs.webp (atlas des murs), <circuit>.json (calage).
Canal R = soleil reçu (ombres portées), G = ciel visible (ombrage d'ambiance). Valeurs linéaires."""
import sys, os, json, math, time
import numpy as np
import bpy, bmesh
from mathutils import Vector
from PIL import Image, ImageFilter

src, cid, out = sys.argv[1], sys.argv[2], sys.argv[3]
SOL = int(sys.argv[4]) if len(sys.argv) > 4 else 4096
SPP = int(sys.argv[5]) if len(sys.argv) > 5 else 32
SUN = Vector((-0.62, 0.64, 0.45)).normalized()          # LUM.sun d'arcade.js (vers le soleil, repère du jeu : y en haut)
AO_DIST = 40.0                                            # portée de l'ombrage d'ambiance (m)
os.makedirs(out, exist_ok=True)
meta = json.load(open(os.path.join(src, cid + ".json")))
raw = open(os.path.join(src, cid + ".bin"), "rb").read()

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.render.engine = "CYCLES"; sc.cycles.device = "CPU"
sc.cycles.use_denoising = False
sc.render.bake.margin_type = "EXTEND"
w = bpy.data.worlds.new("ciel"); sc.world = w; w.use_nodes = True
bg = w.node_tree.nodes["Background"]; bg.inputs[0].default_value = (1, 1, 1, 1); bg.inputs[1].default_value = 0.0
w.light_settings.distance = AO_DIST
# Soleil : repère Blender (x, -z, y) ; la lampe éclaire selon son -Z local
sb = Vector((SUN.x, -SUN.z, SUN.y))
lamp = bpy.data.lights.new("soleil", "SUN"); lamp.energy = 1.0; lamp.angle = math.radians(1.0)
lo = bpy.data.objects.new("soleil", lamp); sc.collection.objects.link(lo); lo.rotation_euler = sb.to_track_quat("Z", "Y").to_euler()

off = 0
P = meta["plan"]
objs = {"terrain": [], "strip": [], "flat": [], "atlas": [], "occ": []}
def mk(name, pos, uv):
    n = len(pos) // 3
    v = np.empty((n, 3), np.float32); v[:, 0] = pos[0::3]; v[:, 1] = -pos[2::3]; v[:, 2] = pos[1::3]
    me = bpy.data.meshes.new(name)
    me.vertices.add(n); me.vertices.foreach_set("co", v.ravel())
    nt = n // 3
    me.loops.add(n); me.loops.foreach_set("vertex_index", np.arange(n, dtype=np.int32))
    me.polygons.add(nt); me.polygons.foreach_set("loop_start", np.arange(0, n, 3, dtype=np.int32)); me.polygons.foreach_set("loop_total", np.full(nt, 3, np.int32))
    if uv is not None:
        l = me.uv_layers.new(name="uvL"); l.data.foreach_set("uv", uv)
    me.update(calc_edges=True)
    o = bpy.data.objects.new(name, me); sc.collection.objects.link(o); return o
for i, m in enumerate(meta["meshes"]):
    nv = m["nv"]; pos = np.frombuffer(raw, np.float32, nv * 3, off); off += nv * 12
    uv = None
    if m["uv"]: uv = np.frombuffer(raw, np.float32, nv * 2, off).copy(); off += nv * 8
    if nv < 3: continue
    if m["kind"] == "plan":
        uv = np.empty(nv * 2, np.float32); uv[0::2] = (pos[0::3] - P["x0"]) / P["sx"]; uv[1::2] = (pos[2::3] - P["z0"]) / P["sz"]
        o = mk(f"plan{i}", pos, uv); objs[m.get("role", "flat")].append(o)
        # normales vers le haut (sol vu de dessus)
        bm = bmesh.new(); bm.from_mesh(o.data)
        for f in bm.faces:
            f.normal_update()
            if f.normal.z < 0: f.normal_flip()
        bm.to_mesh(o.data); bm.free()
    elif m["kind"] == "atlas": o = mk(f"atlas{i}", pos, uv); o["cast"] = m["cast"]; objs["atlas"].append(o)
    else: o = mk(f"occ{i}", pos, None); objs["occ"].append(o)
assert off == len(raw), (off, len(raw))
# Terrain : sommets réunis et normales lissées (sinon chaque triangle de la grille de 20 m se voit), fond de mer relevé à la surface
# de l'eau (le jeu creuse le terrain sous la mer : ces creux donnaient un faux ombrage d'ambiance sur le port)
seaZ = None
for o in objs["flat"]:
    d = o.dimensions
    if d.x > 5000 and d.y > 5000: seaZ = o.matrix_world.translation.z + o.data.vertices[0].co.z
for o in objs["terrain"]:
    bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.002)
    if seaZ is not None:
        for v in bm.verts: v.co.z = max(v.co.z, seaZ)
    bm.to_mesh(o.data); bm.free(); o.data.shade_smooth()
print("niveau de la mer :", seaZ, flush=True)
# Objets « murs » réunis en deux (avec / sans ombre portée) : Cycles traite l'image entière pour chaque objet cuit, 75 objets = 75 passages
def join(lst, name):
    lst = [o for o in lst if len(o.data.polygons)]
    if not lst: return []
    bpy.ops.object.select_all(action="DESELECT")
    for o in lst: o.select_set(True)
    bpy.context.view_layer.objects.active = lst[0]; bpy.ops.object.join(); lst[0].name = name; return [lst[0]]
_c = [o for o in objs["atlas"] if o["cast"]]; _n = [o for o in objs["atlas"] if not o["cast"]]
castJ = join(_c, "murs_ombre"); nocJ = join(_n, "murs_sans_ombre")
for o in nocJ: o.visible_shadow = False; o.visible_diffuse = False
objs["atlas"] = castJ + nocJ; [o.__setitem__("cast", o in castJ) for o in objs["atlas"]]
PARTS = os.environ.get("PARTS", "sol,murs").split(",")
print("scène :", {k: (len(v), sum(len(o.data.polygons) for o in v)) for k, v in objs.items()}, flush=True)

def material_for(o, img):
    mat = bpy.data.materials.new("m_" + o.name); mat.use_nodes = True
    n = mat.node_tree.nodes.new("ShaderNodeTexImage"); n.image = img
    uvn = mat.node_tree.nodes.new("ShaderNodeUVMap"); uvn.uv_map = "uvL"; mat.node_tree.links.new(uvn.outputs[0], n.inputs[0])
    mat.node_tree.nodes.active = n; o.data.materials.clear(); o.data.materials.append(mat)

def show(lst):
    keep = set(id(o) for o in lst)
    for o in sc.objects:
        if o.type == "MESH": o.hide_render = id(o) not in keep

def bake(receivers, visible, kind, img, clear, margin):
    show(list(receivers) + list(visible))
    for o in receivers: material_for(o, img)
    bpy.ops.object.select_all(action="DESELECT")
    for o in receivers: o.select_set(True)
    bpy.context.view_layer.objects.active = receivers[0]
    sc.cycles.samples = SPP if kind == "AO" else max(8, SPP // 2)
    t0 = time.time()
    bpy.ops.object.bake(type=kind, margin=margin, use_clear=clear, target="IMAGE_TEXTURES")
    print(f"  cuisson {kind} sur {len(receivers)} objets : {time.time() - t0:.0f} s", flush=True)

def arr(img, w, h): a = np.empty(w * h * 4, np.float32); img.pixels.foreach_get(a); return a.reshape(h, w, 4)

def flip_all(lst):
    for o in lst: o.data.flip_normals()

casters = [o for o in objs["atlas"] if o["cast"]] + objs["occ"]

# 1) Image « sol » (vue de dessus) : d'abord le terrain, puis les bandes de piste par-dessus (piste plus haute que le sol)
SX = SOL; SZ = int(round(SOL * P["sz"] / P["sx"] / 4) * 4)
if P["sz"] > P["sx"]: SZ = SOL; SX = int(round(SOL * P["sx"] / P["sz"] / 4) * 4)
res = {}
for kind in (("SHADOW", "AO") if "sol" in PARTS else ()):
    img = bpy.data.images.new("sol_" + kind, SX, SZ, float_buffer=True, alpha=True); img.generated_color = (1, 1, 1, 0)
    occ = casters + (objs["terrain"] if kind == "SHADOW" else [])
    bake(objs["terrain"], casters, kind, img, True, 4)
    bake(objs["strip"], occ, kind, img, False, 2)
    res[kind] = arr(img, SX, SZ)[..., 0].copy()
def to8(a): return np.clip(a * 255 + 0.5, 0, 255).astype(np.uint8)
if "sol" in PARTS:
  sol = np.zeros((SZ, SX, 3), np.uint8);   sol[..., 0] = to8(np.clip(res["SHADOW"], 0, 1)); sol[..., 1] = to8(res["AO"])
  im = Image.fromarray(sol[::-1])                        # ligne du haut de l'image = v = 1
  im = im.filter(ImageFilter.GaussianBlur(0.6))
  im.save(os.path.join(out, f"{cid}-sol.webp"), quality=82, method=6)
  im.save(os.path.join(src, f"{cid}-sol.png"))

# 2) Atlas « murs » (murs vus des deux côtés dans le jeu). Soleil : chaque face tournée vers le soleil avant la cuisson (Cycles
# donne « plein soleil » à une face tournée à l'opposé ; côté ombre, le soleil ne compte pas dans le jeu). Ciel : cuit des deux
# côtés, on garde le plus clair (l'intérieur fermé d'un immeuble est noir).
# Cycles ne compte pas l'ombre portée par l'objet cuit lui-même (immeubles réunis = pas d'ombre entre eux) : le soleil est cuit sur
# une copie sans ombre propre, décalée de 3 cm vers le soleil (sinon elle se heurte à l'original), les originaux servant d'obstacles.
def sun_copies(lst):
    out = []
    for o in lst:
        r = o.copy(); r.data = o.data.copy(); r.name = o.name + "_soleil"; sc.collection.objects.link(r)
        for k in ("visible_shadow", "visible_diffuse", "visible_glossy", "visible_transmission", "visible_volume_scatter"): setattr(r, k, False)
        bm = bmesh.new(); bm.from_mesh(r.data)
        for f in bm.faces:
            f.normal_update()
            if f.normal.dot(sb) < 0: f.normal_flip()
            d = f.normal * 0.03
            for v in f.verts: v.co += d          # triangles déjà séparés (aucun sommet partagé)
        bm.to_mesh(r.data); bm.free(); out.append(r)
    return out
S = int(os.environ.get("ATLAS", meta["S"])); A = {}
for kind in (("SHADOW", "AO") if "murs" in PARTS else ()):
    occ = casters + (objs["terrain"] if kind == "SHADOW" else [])
    best = None
    rec = sun_copies(objs["atlas"]) if kind == "SHADOW" else objs["atlas"]
    for side in ((0,) if kind == "SHADOW" else (0, 1)):
        img = bpy.data.images.new(f"murs_{kind}{side}", S, S, float_buffer=True, alpha=True); img.generated_color = (0, 0, 0, 0)
        bake(rec, occ, kind, img, True, 1)
        a = arr(img, S, S)
        best = a if best is None else np.maximum(best, a)
        flip_all(objs["atlas"])
    A[kind] = best
if "murs" in PARTS:
  cover = A["AO"][..., 3] > 0.5
  mur = np.zeros((S, S, 3), np.uint8); mur[..., 0] = to8(np.clip(A["SHADOW"][..., 0], 0, 1)); mur[..., 1] = to8(A["AO"][..., 0])
  mur[~cover] = (200, 200, 0)
  mur = np.asarray(Image.fromarray(mur).filter(ImageFilter.GaussianBlur(0.5)))   # moins de bruit (cartes séparées d'au moins 2 pixels)                            # pixels inutilisés : valeur moyenne (meilleure compression)
  Image.fromarray(mur[::-1]).save(os.path.join(out, f"{cid}-murs.webp"), quality=82, method=6)
  Image.fromarray(mur[::-1]).save(os.path.join(src, f"{cid}-murs.png"))
json.dump({"v": 1, "S": meta["S"], "img": S, "k": meta["k"], "used": meta["used"], "n": meta["n"], "plan": P, "sol": [SX, SZ],
           "atlas": [m["nv"] for m in meta["meshes"] if m["kind"] == "atlas"]}, open(os.path.join(out, f"{cid}.json"), "w"))
print("fini :", os.listdir(out), flush=True)
