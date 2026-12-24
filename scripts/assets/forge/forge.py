"""
Figure forge: sculpted pieces (dense meshes) → light meshes with baked detail, painted textures and
skin weights on the Max skeleton → one GLB. Uses Blender as a Python module (bpy) for decimating,
unwrapping and baking; painting happens in numpy on maps of position, normal and piece.
"""
import io
import json
import math
import os
import time
import bpy
import numpy as np
from anatomy import B, BONES, JOINT, REPO
from glb import Gltf, Writer
from shapes import F32, flip, laplacian, nearest, normals, smoothstep, tris

CLIPS = os.path.join(REPO, "public/models/lab/max_hornhelm.claude.glb")
MIRROR = [B[b[:-1] + ("R" if b.endswith("L") else "L")] if b[-1] in "LR" and b[:-1] + "R" in B else i for i, b in enumerate(BONES)]


# ---- skin weights ----------------------------------------------------------------------------

def rigid(bone):
    def f(V):
        w = np.zeros((len(V), len(BONES)), F32)
        w[:, B[bone]] = 1
        return w
    return f


def mix(*parts):
    """Fixed shares of bones: mix(("Hips", .7), ("UpperLegL", .3))."""
    def f(V):
        w = np.zeros((len(V), len(BONES)), F32)
        for bone, share in parts:
            w[:, B[bone]] += share
        return w
    return f


def body(V, arm=(.13, .27), hem=0.0, soft=.05, armpit=.1):
    """
    Skin weights of a body or loose clothing in the T-pose. `arm`: |x| from the torso to the upper arm,
    `hem`: share of the thighs below the hips in one piece garments (jacket, skirt), `soft`: half
    width of elbow and knee bends.
    """
    x, y, z = V.T
    ax = np.abs(x)
    w = np.zeros((len(V), len(BONES)), F32)
    left = x >= 0
    # Arms: from shoulder line outwards, but not the flank below the armpit.
    high = smoothstep(1.417 - armpit - .09, 1.417 - armpit + .02, y + np.maximum(ax - .2, 0) * 2)
    out = smoothstep(arm[0], arm[1], ax) * high
    elbow, wrist = smoothstep(.466 - soft, .466 + soft, ax), smoothstep(.68, .715, ax)
    for side, on in (("L", left), ("R", ~left)):
        a = out * on
        w[:, B["LowerArm" + side]] = a * elbow * (1 - wrist)
        w[:, B["Hand" + side]] = a * elbow * wrist
        w[:, B["UpperArm" + side]] = a * (1 - elbow)
        # The shoulder bone carries a little of the slope to the neck.
        w[:, B["Shoulder" + side]] = (1 - out) * on * smoothstep(.05, .17, ax) * smoothstep(1.33, 1.42, y) * .75
    rest = 1 - w.sum(1)
    leg = 1 - smoothstep(.76, .92, y)
    middle = smoothstep(-.045, .045, x)
    if hem:
        leg = leg * hem
        middle = smoothstep(-.11, .11, x)
    knee, ankle = 1 - smoothstep(.47 - soft * 1.2, .47 + soft * 1.2, y), 1 - smoothstep(.095, .15, y)
    if hem:
        knee = ankle = np.zeros_like(y)
    toes = smoothstep(.085, .135, z) * (y < .16)
    for side, on in (("L", middle), ("R", 1 - middle)):
        a = rest * leg * on
        w[:, B["UpperLeg" + side]] = a * (1 - knee)
        w[:, B["LowerLeg" + side]] = a * knee * (1 - ankle)
        w[:, B["Foot" + side]] = a * knee * ankle * (1 - toes)
        w[:, B["Toes" + side]] = a * knee * ankle * toes
    up = rest * (1 - leg)
    stops = [("Hips", None), ("Spine", (.93, 1.05)), ("Chest", (1.13, 1.27)), ("UpperChest", (1.24, 1.36)), ("Neck", (1.40, 1.46)), ("Head", (1.50, 1.56))]
    above = np.ones_like(y)
    levels = [np.ones_like(y)] + [smoothstep(*s, y) for _, s in stops[1:]]
    for i, (bone, _) in enumerate(stops):
        w[:, B[bone]] += up * levels[i] * (1 - (levels[i + 1] if i + 1 < len(stops) else 0)) * above
        above = above * 1
    return w / np.maximum(w.sum(1, keepdims=True), 1e-9)


def swap(w):
    return w[:, MIRROR]


# ---- pieces ----------------------------------------------------------------------------------

class Piece:
    """
    name; high: dense mesh (V, F); low: triangle target or an own light mesh (V, F[, UV]); weights:
    function of light vertices or an array over the dense ones; detail: texture density; extra: three
    values per dense vertex for the painter; mirror: also build the other side with the same texture;
    material: "main", "tint" (player colour) or "glass"; cage: bake distance.
    """

    def __init__(self, name, high, low, weights, detail=1.0, extra=None, mirror=False, material="main", cage=.007, hard=None, seams=66, two=False):
        self.name, self.high, self.low, self.weights = name, (np.asarray(high[0], F32), tris(high[1])), low, weights
        self.detail, self.extra, self.mirror, self.material, self.cage, self.hard, self.seams, self.two = detail, extra, mirror, material, cage, hard, seams, two


def to_blender(V):
    return np.stack([V[:, 0], -V[:, 2], V[:, 1]], 1)


def from_blender(V):
    return np.stack([V[:, 0], V[:, 2], -V[:, 1]], 1)


def mesh_object(name, V, F, attributes=None):
    me = bpy.data.meshes.new(name)
    F = tris(F)
    me.vertices.add(len(V))
    me.vertices.foreach_set("co", to_blender(V).astype(F32).ravel())
    me.loops.add(len(F) * 3)
    me.loops.foreach_set("vertex_index", F.ravel().astype(np.int32))
    me.polygons.add(len(F))
    me.polygons.foreach_set("loop_start", np.arange(0, len(F) * 3, 3, dtype=np.int32))
    me.polygons.foreach_set("use_smooth", np.ones(len(F), bool))
    for key, values in (attributes or {}).items():
        a = me.color_attributes.new(key, "FLOAT_COLOR", "POINT")
        rgba = np.ones((len(V), 4), F32)
        rgba[:, :values.shape[1]] = values
        a.data.foreach_set("color", rgba.ravel())
    me.update(calc_edges=True)
    me.validate()
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    return o


def arrays(o):
    """Vertices and triangles of an evaluated object (game space)."""
    me = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    me.calc_loop_triangles()
    V = np.empty(len(me.vertices) * 3, F32)
    me.vertices.foreach_get("co", V)
    F = np.empty(len(me.loop_triangles) * 3, np.int32)
    me.loop_triangles.foreach_get("vertices", F)
    return from_blender(V.reshape(-1, 3)), F.reshape(-1, 3)


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.device = "CPU"
    return sc


def decimate(V, F, target):
    F = tris(F)
    if len(F) <= target:
        return V, F
    o = mesh_object("dec", V, F)
    m = o.modifiers.new("d", "DECIMATE")
    m.ratio = target / len(F)
    out = arrays(o)
    bpy.data.objects.remove(o)
    return out


def only(o):
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True)
    bpy.context.view_layer.objects.active = o


def uv_of(o):
    d = o.data.uv_layers.active.data
    uv = np.empty(len(d) * 2, F32)
    d.foreach_get("uv", uv)
    return uv.reshape(-1, 2)


def emission(attribute):
    m = bpy.data.materials.new("emit-" + attribute)
    m.use_nodes = True
    t = m.node_tree
    t.nodes.clear()
    a = t.nodes.new("ShaderNodeVertexColor")
    a.layer_name = attribute
    e = t.nodes.new("ShaderNodeEmission")
    out = t.nodes.new("ShaderNodeOutputMaterial")
    t.links.new(a.outputs["Color"], e.inputs["Color"])
    t.links.new(e.outputs[0], out.inputs[0])
    return m


class Figure:
    def __init__(self, name, size=2048, out=None):
        self.name, self.size, self.pieces = name, size, []
        self.out = out or os.path.join(os.environ.get("FORGE_OUT", "/tmp/forge"), name)
        os.makedirs(self.out, exist_ok=True)

    def add(self, *a, **k):
        p = Piece(*a, **k)
        self.pieces.append(p)
        return p

    # -- light meshes, texture layout and bakes -------------------------------------------------
    def bake(self, ao_samples=40, preview=False):
        t0 = time.time()
        sc = reset()
        size = self.size
        n = len(self.pieces)
        side = math.ceil(math.sqrt(n))
        lows, highs, values = [], [], []
        for i, p in enumerate(self.pieces):
            V, F = p.high
            if isinstance(p.low, tuple):
                Vl, Fl = np.asarray(p.low[0], F32), tris(p.low[1])
            else:
                Vl, Fl = decimate(V, F, p.low)
            shift = np.array([(i % side - side / 2) * 2.5, (i // side - side / 2) * 2.5, 0], F32)
            lo = mesh_object(f"low{i}", Vl + shift, Fl)
            lo.data.uv_layers.new(name="UV")
            only(lo)
            if isinstance(p.low, tuple) and len(p.low) > 2:
                uv = np.asarray(p.low[2], F32)
                if len(uv) == len(Fl) * 3:
                    # Per corner, in the order of the faces.
                    lo.data.uv_layers.active.data.foreach_set("uv", uv.ravel())
                    uv = None
                # The mesh may have been validated: take corners from the vertices.
                loops = np.empty(len(lo.data.loops), np.int32)
                lo.data.loops.foreach_get("vertex_index", loops)
                if uv is not None:
                    lo.data.uv_layers.active.data.foreach_set("uv", uv[loops].ravel())
            else:
                bpy.ops.object.mode_set(mode="EDIT")
                bpy.ops.mesh.select_all(action="SELECT")
                bpy.ops.uv.smart_project(angle_limit=math.radians(p.seams), island_margin=.002)
                bpy.ops.object.mode_set(mode="OBJECT")
            # Same texel density on every piece, times its detail.
            uv = uv_of(lo)
            loops = np.empty(len(lo.data.loops), np.int32)
            lo.data.loops.foreach_get("vertex_index", loops)
            f = loops.reshape(-1, 3)
            co = Vl
            area = np.linalg.norm(np.cross(co[f[:, 1]] - co[f[:, 0]], co[f[:, 2]] - co[f[:, 0]]), axis=1).sum()
            u = uv.reshape(-1, 3, 2)
            d1, d2 = u[:, 1] - u[:, 0], u[:, 2] - u[:, 0]
            flat = np.abs(d1[:, 0] * d2[:, 1] - d1[:, 1] * d2[:, 0]).sum()
            uv = uv * math.sqrt(area / max(flat, 1e-9)) * p.detail
            lo.data.uv_layers.active.data.foreach_set("uv", uv.astype(F32).ravel())
            ids = lo.data.attributes.new("piece", "INT", "FACE")
            ids.data.foreach_set("value", np.full(len(lo.data.polygons), i, np.int32))
            if p.hard:
                lo.data.set_sharp_from_angle(angle=math.radians(p.hard))
            lows.append(lo)
            N = normals(V, F)
            L = laplacian(V, F)
            # Curvature: how far a vertex sticks out of its neighbours, relative to the edge length.
            edge = np.maximum(np.linalg.norm(V[F[:, 0]] - V[F[:, 1]], axis=1).mean(), 1e-6)
            c = -np.einsum("ij,ij->i", (L @ V) - V, N) / edge
            for _ in range(4):
                c = .5 * c + .5 * (L @ c)
            extra = np.zeros((len(V), 3), F32) if p.extra is None else np.asarray(p.extra, F32).reshape(len(V), -1)
            extra = np.pad(extra, ((0, 0), (0, 3 - extra.shape[1])))
            values.append((V, N, extra, np.clip(c, -1, 1)))
            highs.append(mesh_object(f"high{i}", V + shift, F, {"pos": V}))
        bpy.ops.object.select_all(action="DESELECT")
        for o in lows:
            o.select_set(True)
        bpy.context.view_layer.objects.active = lows[0]
        bpy.ops.object.join()
        low = lows[0]
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.select_all(action="SELECT")
        bpy.ops.uv.select_all(action="SELECT")
        bpy.ops.uv.pack_islands(rotate=True, margin_method="ADD", margin=.0022, scale=True)
        bpy.ops.object.mode_set(mode="OBJECT")
        print(f"  Layout {time.time() - t0:.1f}s, {len(low.data.polygons)} Dreiecke (ohne Spiegelteile)", flush=True)

        # One dense object: Cycles starts anew for every selected one.
        bpy.ops.object.select_all(action="DESELECT")
        for h in highs:
            h.select_set(True)
        bpy.context.view_layer.objects.active = highs[0]
        bpy.ops.object.join()
        highs = [highs[0]]

        sc.cycles.samples = 1
        sc.cycles.use_denoising = False
        w = bpy.data.worlds.new("w")
        sc.world = w
        lowmat = bpy.data.materials.new("low")
        lowmat.use_nodes = True
        node = lowmat.node_tree.nodes.new("ShaderNodeTexImage")
        lowmat.node_tree.nodes.active = node
        low.data.materials.clear()
        low.data.materials.append(lowmat)
        b = sc.render.bake
        b.margin = 6
        b.use_clear = True
        self.maps = {}

        def run(kind, key, samples=1, highmesh=True, size=size, **k):
            img = bpy.data.images.new(key, size, size, alpha=False, float_buffer=True)
            img.colorspace_settings.name = "Non-Color"
            node.image = img
            bpy.ops.object.select_all(action="DESELECT")
            low.select_set(True)
            bpy.context.view_layer.objects.active = low
            sc.cycles.samples = samples
            if highmesh:
                for h in highs:
                    h.select_set(True)
            bpy.ops.object.bake(type=kind, use_selected_to_active=highmesh, margin=6, **k)
            px = np.empty(size * size * 4, F32)
            img.pixels.foreach_get(px)
            self.maps[key] = px.reshape(size, size, 4)[..., :3].copy()
            bpy.data.images.remove(img)
            print(f"  {key} {time.time() - t0:.1f}s", flush=True)

        # Own cage: every piece looks for its dense surface within its own distance.
        me = low.data
        co, no = np.empty(len(me.vertices) * 3, F32), np.empty(len(me.vertices) * 3, F32)
        me.vertices.foreach_get("co", co)
        me.vertices.foreach_get("normal", no)
        near = np.full(len(me.vertices), .007, F32)
        which = np.empty(len(me.polygons), np.int32)
        me.attributes["piece"].data.foreach_get("value", which)
        corner = np.empty(len(me.loops), np.int32)
        me.loops.foreach_get("vertex_index", corner)
        near[corner] = np.repeat(np.array([p.cage for p in self.pieces], F32)[which], 3)
        cage = low.copy()
        cage.data = me.copy()
        cage.name = "cage"
        cage.data.vertices.foreach_set("co", (co.reshape(-1, 3) + no.reshape(-1, 3) * near[:, None]).ravel())
        cage.data.update()
        sc.collection.objects.link(cage)
        far = dict(use_cage=True, cage_object="cage", max_ray_distance=max(p.cage for p in self.pieces) * 2)
        run("NORMAL", "normal", 4, **far)
        m = emission("pos")
        for h in highs:
            h.data.materials.clear()
            h.data.materials.append(m)
        run("EMIT", "pos", 1, **far)
        for h in highs + [cage]:
            bpy.data.objects.remove(h)
        # Piece number per texel, from the light mesh itself.
        ids = np.empty(len(low.data.polygons), np.int32)
        low.data.attributes["piece"].data.foreach_get("value", ids)
        a = low.data.color_attributes.new("id", "FLOAT_COLOR", "CORNER")
        rgba = np.ones((len(ids) * 3, 4), F32)
        rgba[:, 0] = np.repeat((ids + 1) / 64, 3)
        a.data.foreach_set("color", rgba.ravel())
        idmat = emission("id")
        idnode = idmat.node_tree.nodes.new("ShaderNodeTexImage")
        idmat.node_tree.nodes.active = idnode
        low.data.materials[0] = idmat
        keep = node
        node = idnode
        run("EMIT", "id", 1, highmesh=False)
        node = keep
        low.data.materials[0] = lowmat

        # Ambient occlusion on the assembled figure, with the mirrored pieces standing in.
        co = np.empty(len(low.data.vertices) * 3, F32)
        low.data.vertices.foreach_get("co", co)
        co = from_blender(co.reshape(-1, 3))
        loops = np.empty(len(low.data.loops), np.int32)
        low.data.loops.foreach_get("vertex_index", loops)
        F = loops.reshape(-1, 3)
        vid = np.zeros(len(co), np.int32)
        vid[F.ravel()] = np.repeat(ids, 3)
        shifts = np.array([[(i % side - side / 2) * 2.5, (i // side - side / 2) * 2.5, 0] for i in range(n)], F32)
        V = co - shifts[vid]
        low.data.vertices.foreach_set("co", to_blender(V).ravel())
        low.data.update()
        others = []
        for i, p in enumerate(self.pieces):
            if p.mirror:
                f = F[ids == i]
                others.append(mesh_object("m", *flip((V, f))))
            if p.material == "glass":
                pass
        run("AO", "ao", ao_samples, highmesh=False, size=size // 2)
        self.maps["ao"] = self.maps["ao"].repeat(2, 0).repeat(2, 1)
        for o in others:
            bpy.data.objects.remove(o)

        # Corner normals (with hard edges) and texture coordinates.
        cn = np.empty(len(loops) * 3, F32)
        low.data.corner_normals.foreach_get("vector", cn)
        cn = from_blender(cn.reshape(-1, 3))
        self.mesh = dict(V=V, F=F, uv=uv_of(low), normal=cn, piece=ids)
        # Rows from top to bottom, as glTF reads images.
        self.maps = {k: m[::-1] for k, m in self.maps.items()}
        self.maps["id"] = np.rint(self.maps["id"][..., 0] * 64).astype(int) - 1
        # Even out the grain of the shadows, not across pieces.
        from scipy.ndimage import uniform_filter
        ao, total, weight = self.maps["ao"][..., 0], 0, 1e-6
        for i in range(n):
            on = self.maps["id"] == i
            r = np.nonzero(on.any(1))[0], np.nonzero(on.any(0))[0]
            if not len(r[0]):
                continue
            box = slice(r[0][0], r[0][-1] + 1), slice(r[1][0], r[1][-1] + 1)
            m = on[box].astype(F32)
            blur = uniform_filter(ao[box] * m, 5) / np.maximum(uniform_filter(m, 5), 1e-3)
            ao[box] = np.where(on[box], blur, ao[box])
        self.maps["ao"] = ao
        # Normal, extras and curvature of the dense meshes at the baked places.
        from scipy.spatial import cKDTree
        nrm, ext, cur = np.zeros((size, size, 3), F32), np.zeros((size, size, 3), F32), np.zeros((size, size), F32)
        nrm[..., 1] = 1
        for i, (V, N, extra, c) in enumerate(values):
            at = np.nonzero(self.maps["id"] == i)
            if not len(at[0]):
                continue
            d, j = cKDTree(V).query(self.maps["pos"][at], k=3, workers=-1)
            w = 1 / (d + 1e-5)
            w = (w / w.sum(1, keepdims=True)).astype(F32)
            nrm[at], ext[at], cur[at] = np.einsum("nk,nkj->nj", w, N[j]), np.einsum("nk,nkj->nj", w, extra[j]), (w * c[j]).sum(1)
        self.maps.update(nrm=nrm, ext=ext, cur=cur)
        np.savez(os.path.join(self.out, "bake.npz"), **{"m_" + k: v for k, v in self.maps.items()}, **self.mesh)
        print(f"  Gebacken in {time.time() - t0:.1f}s", flush=True)

    def load(self):
        d = np.load(os.path.join(self.out, "bake.npz"))
        self.maps = {k[2:]: d[k] for k in d.files if k.startswith("m_")}
        self.mesh = {k: d[k] for k in d.files if not k.startswith("m_")}

    # -- export -----------------------------------------------------------------------------------
    def export(self, canvas, path, extras=None, clips=None, bones=(), sizes=(None, 1024, 1024), quality=(78, 86, 78), double=False):
        """
        Writes the GLB: vertices split at texture and hard-edge seams, one primitive per material.
        `bones`: additional joints [(name, parent, position, extras)]. `sizes`, `quality`: colour, relief and material map;
        phones load these files, so only the colour keeps the full size and normals take one byte per axis.
        """
        from PIL import Image
        m = self.mesh
        V, F, uv, cn, ids = m["V"], m["F"], m["uv"], m["normal"], m["piece"]
        names = BONES + [b[0] for b in bones]
        groups = {}
        for i, p in enumerate(self.pieces):
            sel = np.nonzero(ids == i)[0]
            f = F[sel]
            corner = (sel[:, None] * 3 + np.arange(3)).ravel()
            pos, nor, tex = V[f.ravel()], cn[corner], uv[corner]
            if callable(p.weights):
                w = p.weights(pos)
            else:
                _, near = nearest(pos, p.high[0])
                w = np.asarray(p.weights)[near]
            if w.shape[1] < len(names):
                w = np.pad(w, ((0, 0), (0, len(names) - w.shape[1])))
            groups.setdefault(p.material, []).append((pos, nor, tex, w))
            if p.mirror:
                order = np.arange(len(pos)).reshape(-1, 3)[:, ::-1].ravel()
                groups[p.material].append(((pos * [-1, 1, 1])[order], (nor * [-1, 1, 1])[order], tex[order], swap(w[:, :len(BONES)])[order] if w.shape[1] == len(BONES) else np.pad(swap(w[:, :len(BONES)]), ((0, 0), (0, len(names) - len(BONES))))[order]))
        out = Writer()
        rig = Gltf(os.path.join(REPO, "public/models/max_hornhelm.glb"))
        # The skeleton with its two frames, exactly as in Max' file: the shared clips bind to it.
        J = out.json["nodes"]
        back = {}

        def copy(i):
            n = rig.nodes[i]
            node = {k: n[k] for k in ("name", "translation", "rotation", "scale", "matrix") if k in n}
            J.append(node)
            at = len(J) - 1
            back[n.get("name")] = at
            children = [copy(c) for c in n.get("children", []) if "mesh" not in rig.nodes[c]]
            if children:
                node["children"] = children
            return at
        root = copy(rig.index["Max_Rig"])
        world = {b: rig.world(rig.index[b]) for b in BONES}
        for name, parent, at, extra in bones:
            M = np.eye(4)
            M[:3, 3] = at
            local = np.linalg.inv(world[parent]) @ M
            world[name] = M
            J.append({"name": name, "matrix": local.T.ravel().round(9).tolist(), **({"extras": extra} if extra else {})})
            back[name] = len(J) - 1
            J[back[parent]].setdefault("children", []).append(len(J) - 1)
        inverse = np.stack([np.linalg.inv(world[b]).T for b in names]).reshape(-1, 16).astype(F32)
        out.json["skins"].append({"joints": [back[b] for b in names], "skeleton": back["Root"], "inverseBindMatrices": out.accessor(inverse, "MAT4")})

        def jpeg(x, size, quality, name):
            im = Image.fromarray((np.clip(x, 0, 1) * 255 + .5).astype(np.uint8))
            if size and im.width != size:
                im = im.resize((size, size), Image.LANCZOS)
            f = io.BytesIO()
            im.save(f, "JPEG", quality=quality, optimize=True, progressive=True, subsampling=0 if name in ("Relief", "Glut") else 2)
            im.save(os.path.join(self.out, name + ".png"))
            return out.texture(f.getvalue(), "image/jpeg", name)
        color = jpeg(canvas.srgb(), sizes[0], quality[0], "Farbe")
        normal = jpeg(canvas.normal_map(), sizes[1], quality[1], "Relief")
        orm = jpeg(np.stack([canvas.occlusion(), canvas.rough, canvas.metal], -1), sizes[2], quality[2], "Material")
        glow = jpeg(canvas.glow ** (1 / 2.2), 1024, 80, "Glut") if canvas.glow.max() > 0 else None
        out.extension("KHR_mesh_quantization", required=True)  # normals as bytes
        total = 0
        root_node = {"name": self.name, "children": [root]}
        if extras:
            root_node["extras"] = extras
        for material, parts in groups.items():
            pos, nor, tex, w = (np.concatenate([p[i] for p in parts]) for i in range(4))
            # Join equal corners again.
            key = np.concatenate([np.round(pos * 2e4), np.round(nor * 200), np.round(tex * 8192)], 1).astype(np.int64)
            _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
            index = inv.ravel().reshape(-1, 3)
            index = index[(index[:, 0] != index[:, 1]) & (index[:, 1] != index[:, 2]) & (index[:, 0] != index[:, 2])]
            total += len(index)
            pos, nor, tex, w = pos[first], nor[first], tex[first], w[first]
            top = np.argsort(-w, 1)[:, :4]
            ww = np.take_along_axis(w, top, 1)
            ww = np.round(ww / ww.sum(1, keepdims=True) * 255)
            ww[:, 0] += 255 - ww.sum(1)  # bytes that add up to one exactly
            top = np.where(ww > 0, top, 0).astype(np.uint8)
            mesh = {"name": material, "primitives": [{"attributes": {
                "POSITION": out.accessor(pos.astype(F32), "VEC3", 34962, bounds=True),
                "NORMAL": out.accessor(np.round(nor / np.maximum(np.linalg.norm(nor, axis=1, keepdims=True), 1e-9) * 127).astype(np.int8), "VEC3", 34962, True),
                "TEXCOORD_0": out.accessor(np.round(np.clip(np.stack([tex[:, 0], 1 - tex[:, 1]], 1), 0, 1) * 65535).astype(np.uint16), "VEC2", 34962, True),
                "JOINTS_0": out.accessor(top, "VEC4", 34962),
                "WEIGHTS_0": out.accessor(ww.astype(np.uint8), "VEC4", 34962, True)},
                "indices": out.accessor(index.ravel().astype(np.uint16 if len(pos) < 65535 else np.uint32), "SCALAR", 34963), "material": len(out.json["materials"])}]}
            mat = {"name": material, "pbrMetallicRoughness": {"baseColorTexture": {"index": color}, "metallicRoughnessTexture": {"index": orm}},
                   "normalTexture": {"index": normal, "scale": 1}, "occlusionTexture": {"index": orm, "strength": .7}}
            if material == "glass":
                mat = {"name": "glass", "pbrMetallicRoughness": {"baseColorFactor": [.75, .9, 1, .16], "roughnessFactor": .06, "metallicFactor": 0}, "alphaMode": "BLEND"}
            if material == "tint":
                # Player colour: the game replaces this factor.
                mat["pbrMetallicRoughness"]["baseColorFactor"] = [.04, .27, .76, 1]
            if double and material != "glass":
                # Loose clothes: where a sleeve folds at the armpit, the inside of the cloth shows.
                mat["doubleSided"] = True
            if material == "main" and glow is not None:
                mat["emissiveTexture"] = {"index": glow}
                mat["emissiveFactor"] = [1, 1, 1]
                mat["extensions"] = {"KHR_materials_emissive_strength": {"emissiveStrength": canvas.glow_strength}}
                out.extension("KHR_materials_emissive_strength")
            out.json["materials"].append(mat)
            out.json["meshes"].append(mesh)
            J.append({"name": material, "mesh": len(out.json["meshes"]) - 1, "skin": 0})
            root_node["children"].append(len(J) - 1)
        J.append(root_node)
        out.json["scenes"][0]["nodes"] = [len(J) - 1]
        self.clips(out, back, clips or CLIPS)
        size = out.save(path)
        print(f"{os.path.relpath(path, REPO)}: {total} Dreiecke, {size / 1024:.0f} KiB")
        return total, size

    def clips(self, out, back, path):
        src = Gltf(path)
        for a in src.json["animations"]:
            samplers, channels = [], []
            for c in a["channels"]:
                name = src.nodes[c["target"]["node"]]["name"]
                if name not in back:
                    continue
                s = a["samplers"][c["sampler"]]
                key = src.json["accessors"][s["output"]]["type"]
                samplers.append({"input": out.accessor(src.raw(s["input"]).ravel(), "SCALAR", bounds=True), "output": out.accessor(src.raw(s["output"]), key), "interpolation": s.get("interpolation", "LINEAR")})
                channels.append({"sampler": len(samplers) - 1, "target": {"node": back[name], "path": c["target"]["path"]}})
            out.json["animations"].append({"name": a["name"], "samplers": samplers, "channels": channels})


# ---- clay preview ----------------------------------------------------------------------------

def clay(pieces, path, cams=((0, 0, .9, 3.4), (40, 0, .9, 3.4), (180, 0, .9, 3.4)), size=(420, 640), colors=None, samples=16):
    """Quick Cycles picture of the dense meshes: cams = [(angle, elevation, height, distance)]."""
    from PIL import Image
    sc = reset()
    sc.cycles.samples = samples
    sc.cycles.use_denoising = False
    w = bpy.data.worlds.new("w")
    w.use_nodes = True
    w.node_tree.nodes["Background"].inputs[0].default_value = (.62, .70, .80, 1)
    w.node_tree.nodes["Background"].inputs[1].default_value = .7
    sc.world = w
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy, sun.data.angle = 3.2, .15
    sun.rotation_euler = (math.radians(50), 0, math.radians(-35))
    sc.collection.objects.link(sun)
    for i, p in enumerate(pieces):
        c = (colors or {}).get(p.name, 0xb9aea2)
        m = bpy.data.materials.new(p.name)
        m.use_nodes = True
        rgb = [((c >> s & 255) / 255) ** 2.2 for s in (16, 8, 0)]
        node = m.node_tree.nodes["Principled BSDF"]
        node.inputs["Base Color"].default_value = (*rgb, 1)
        node.inputs["Roughness"].default_value = .55
        for mesh in [p.high] + ([flip(p.high)] if p.mirror else []):
            mesh_object(p.name, *mesh).data.materials.append(m)
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    cam.data.lens, cam.data.sensor_width, cam.data.sensor_fit = 70, 36, "HORIZONTAL"
    sc.collection.objects.link(cam)
    sc.camera = cam
    sc.render.resolution_x, sc.render.resolution_y = size
    sc.view_settings.view_transform = "Standard"
    shots = []
    for a, e, y, d in cams:
        a, e = math.radians(a), math.radians(e)
        cam.location = (math.sin(a) * math.cos(e) * d, -math.cos(a) * math.cos(e) * d, y + math.sin(e) * d)
        cam.rotation_euler = (math.pi / 2 - e, 0, a)
        sc.render.filepath = path + ".tmp.png"
        bpy.ops.render.render(write_still=True)
        shots.append(Image.open(path + ".tmp.png").convert("RGB"))
    out = Image.new("RGB", (size[0] * len(shots), size[1]))
    for i, s in enumerate(shots):
        out.paste(s, (i * size[0], 0))
    out.save(path)
    os.remove(path + ".tmp.png")
