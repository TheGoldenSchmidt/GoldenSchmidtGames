"""Heads, eyes, hair and fists for the human forge figures: reshaping, sculpted hair clumps and painted skin."""
import bpy
import numpy as np
import anatomy as A
from forge import arrays, mesh_object
from paint import rgb
from shapes import (F32, bump, cone, curve, fbm, flip, frames, join, mesh_of, nearest, noise, normals, smooth, smoothstep, tris, union, v3)


def subdivide(V, F, levels=2):
    """Smooth subdivision after turning triangle pairs back into quads."""
    o = mesh_object("sub", V, F)
    bpy.context.view_layer.objects.active = o
    o.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.tris_convert_to_quads()
    bpy.ops.object.mode_set(mode="OBJECT")
    m = o.modifiers.new("s", "SUBSURF")
    m.levels = m.render_levels = levels
    out = arrays(o)
    bpy.data.objects.remove(o)
    return out


def pull(V, at, radius, by, sides=True):
    """Moves the surroundings of a point (both sides of the face unless it lies in the middle)."""
    W = V.copy()
    for s in ((1, -1) if sides else (1,)):
        c = v3(at[0] * s, at[1], at[2])
        r = np.asarray(radius, F32) * np.ones(3)
        w = np.exp(-(((V - c) / r) ** 2).sum(1))
        W += w[:, None] * v3(by[0] * s, by[1], by[2])
    return W


def swell(V, at, radius, factor, sides=True):
    """Scales the surroundings of a point about it."""
    W = V.copy()
    for s in ((1, -1) if sides else (1,)):
        c = v3(at[0] * s, at[1], at[2])
        w = np.exp(-(((V - c) / (np.asarray(radius, F32) * np.ones(3))) ** 2).sum(1))
        W += w[:, None] * (V - c) * (np.asarray(factor, F32) - 1)
    return W


class Head:
    """`shape(V)` reshapes skin, eyes and brows alike (after the common stylising)."""
    EYE = (.0365, 1.6485, .118)

    def __init__(self, scale=1.2, shape=None, lift=0.0, eyes=1.16):
        parts = A.head(scale, lift)
        V, F, UV = parts["skin"]
        corner = np.stack([UV[:, 0], 1 - UV[:, 1]], 1)[F].reshape(-1, 2)
        # The neck ends inside the collar: nothing of the shoulders.
        keep = ((V[:, 1] > 1.425 + .9 * np.maximum(-V[:, 2] - .035, 0)) & (np.abs(V[:, 0]) < .075) | (V[:, 1] > 1.50))[F].all(1)
        F, corner = F[keep], corner.reshape(-1, 3, 2)[keep].reshape(-1, 2)
        key = np.round(V * 2e4).astype(np.int64)
        _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
        self.F = inv.ravel()[F].astype(np.int32)
        self.V = V[first]
        used = np.unique(self.F)
        back = np.full(len(self.V), -1, np.int32)
        back[used] = np.arange(len(used))
        self.V, self.F = self.V[used], back[self.F]
        ok = (self.F[:, 0] != self.F[:, 1]) & (self.F[:, 1] != self.F[:, 2]) & (self.F[:, 0] != self.F[:, 2])
        self.uv = corner.reshape(-1, 3, 2)[ok].reshape(-1, 2)
        self.F = self.F[ok]
        self.eyes, self.eyeF, _ = parts["eyes"]
        self.brows, self.browF, _ = parts["brows"]

        def style(X):
            # Larger eyes read on a phone; stronger jaw line and a rounder skull than the source.
            X = swell(X, self.EYE, (.032, .026, .05), (eyes, eyes * 1.04, 1.06))
            return shape(X) if shape else X
        self.V, self.eyes, self.brows = style(self.V), style(self.eyes), style(self.brows)
        # Landmarks for the painter, measured on the common head; `shape` functions may correct them.
        self.nose, self.mouth, self.lip, self.smile, self.beard = (0, 1.5985, .171), (0, 1.5598, .145), (.029, .0135, .0135), 0.0, 1.592

    def low(self):
        return self.V, self.F, self.uv

    def high(self, levels=2):
        return subdivide(self.V, self.F, levels)

    def eye_centres(self):
        out = []
        for s in (1, -1):
            P = self.eyes[self.eyes[:, 0] * s > 0]
            a = np.concatenate([2 * P, np.ones((len(P), 1))], 1)
            sol = np.linalg.lstsq(a, (P ** 2).sum(1), rcond=None)[0]
            out.append((sol[:3], float(np.sqrt(sol[3] + sol[:3] @ sol[:3]))))
        return out

    def surface(self, x, y, back=False):
        """z of the face at x, y (front)."""
        V = self.V[(self.V[:, 2] < 0) if back else (self.V[:, 2] > 0)]
        d = np.hypot(V[:, 0] - x, V[:, 1] - y)
        i = np.argsort(d)[:4]
        w = 1 / (d[i] + 1e-4)
        return float((V[i, 2] * w).sum() / w.sum())


def paint_eyes(layer, head, iris=0x6d8fa3, ring=0x1d2c36, look=(0, 0, 1), size=.46):
    """White, iris with fibres, pupil and a painted light."""
    layer.fill(0xf1ece4, rough=.16, metal=0)
    for (c, r) in head.eye_centres():
        side = np.sign(c[0])
        on = (np.sign(layer.x) == side)
        d = (layer.P - v3(*c)) / r
        n = v3(*look) / np.linalg.norm(look)
        a = np.arccos(np.clip(d @ n / np.linalg.norm(d, axis=1), -1, 1))
        ang = np.arctan2(d[:, 1], d[:, 0])
        red = smoothstep(.45, 1.0, a)
        layer.fill(0xd9a596, mask=red * .5 * on)
        i = (1 - smoothstep(size - .03, size + .015, a)) * on
        layer.fill(iris, mask=i)
        fib = .5 + .5 * np.sin(ang * 34 + 4 * np.sin(ang * 7))
        layer.fill(np.minimum(rgb(iris) * 2.4 + .03, 1), mask=i * fib * bump(a, size * .62, size * .22) * .7)
        layer.fill(ring, mask=i * smoothstep(size * .74, size, a))
        layer.fill(0x050505, mask=(1 - smoothstep(size * .40, size * .47, a)) * on)
        light = v3(-.30, .34, 1)
        g = np.arccos(np.clip(d @ (light / np.linalg.norm(light)) / np.linalg.norm(d, axis=1), -1, 1))
        layer.fill(0xffffff, mask=(1 - smoothstep(.10, .14, g)) * on)
    # The lid shades the upper part.
    y0 = head.EYE[1]
    layer.shade(1 - .45 * smoothstep(y0 + .001, y0 + .013, layer.y))


def paint_skin(layer, head, tone=0xd9a183, blush=0xc4604c, lips=0xb0574b, stubble=None, stubble_amount=.6, moustache=.0, shadow=.52, freckles=0.0):
    """Skin with warm zones, brows' ground, lips and beard shadow by place on the face."""
    P, x, y, z = layer.P, layer.x, layer.y, layer.z
    ey, dy = head.EYE[1], head.dy if hasattr(head, "dy") else 0
    layer.fill(tone, rough=.55, metal=0)
    layer.shade(1 + .07 * fbm(P, 30, 3, 2) + .05 * noise(P, 160, 4))
    face = smoothstep(.02, .07, z)
    ax = np.abs(x)
    nose, mouth = head.nose, head.mouth
    # Red: nose tip, cheeks, ears, lids. Yellow forehead, cool jaw as painters do.
    layer.fill(blush, mask=.34 * np.exp(-(((ax - .052) / .024) ** 2 + ((y - (nose[1] + .012)) / .02) ** 2)) * face)
    layer.fill(blush, mask=.30 * np.exp(-((x / .017) ** 2 + ((y - nose[1]) / .014) ** 2)) * smoothstep(nose[2] - .03, nose[2], z))
    layer.fill(blush, mask=.40 * smoothstep(.088, .1, ax) * (y > ey - .05) * (y < ey + .035))
    layer.fill(0xe7bd8c, mask=.18 * smoothstep(ey + .03, ey + .06, y) * face)
    ring = np.exp(-(((ax - head.EYE[0]) / .026) ** 2 + ((y - ey) / .0165) ** 2))
    layer.fill(np.minimum(rgb(tone) * v3(.62, .42, .40), 1), mask=.42 * ring * face)
    # Dark line of the upper lid, close to the eyeballs.
    d, i = nearest(P, head.eyes)
    upper = head.eyes[i, 1] > ey - .001
    layer.fill(0x20120d, mask=(1 - smoothstep(.0012, .0040, d)) * np.where(upper, .95, .45))
    # Lips from their own shape: the redness follows the measured mouth line.
    lx, ly = ax / head.lip[0], (y - mouth[1] - head.smile * (ax / head.lip[0]) ** 2)
    top, low = head.lip[1] * (1 - lx ** 2) * (1 - .25 * np.exp(-(lx / .16) ** 2)), head.lip[2] * np.sqrt(np.maximum(1 - lx ** 2, 0))
    m = (1 - smoothstep(-.0012, .0012, ly - top)) * smoothstep(-.0012, .0012, ly + low) * (lx < 1) * (z > mouth[2] - .035)
    layer.fill(lips, rough=.42, mask=m * .6)
    layer.fill(0x35130f, mask=np.exp(-(ly / .0012) ** 2) * smoothstep(1.1, .8, lx) * (z > mouth[2] - .035) * .85)
    if stubble is not None:
        jaw = smoothstep(head.beard + .012, head.beard - .012, y + .010 * np.sin(ax * 60)) * smoothstep(-.035, .0, z)
        jaw = np.maximum(jaw * smoothstep(1.475, 1.50, y), 0)
        side = smoothstep(.066, .082, ax) * smoothstep(ey - .008, ey - .03, y) * smoothstep(-.02, .012, z)
        lip = np.exp(-(((ax - .0) / .036) ** 4 + ((y - (mouth[1] + .0135)) / .0075) ** 2)) * moustache * (z > mouth[2] - .035)
        area = np.clip(np.maximum(np.maximum(jaw, side), lip) * (1 - m), 0, 1)
        dots = smoothstep(-.15, .55, noise(P, 720, 21) + .5 * noise(P, 430, 8))
        layer.fill(stubble, rough=.8, mask=area * stubble_amount * (.45 + .55 * dots))
        layer.relief(.00025 * dots, area)
    if freckles:
        f = smoothstep(.55, .75, noise(P, 210, 31)) * np.exp(-(((ax - .035) / .03) ** 2 + ((y - nose[1] - .012) / .016) ** 2)) * face
        layer.fill(0x9a5a3a, mask=f * freckles)
    d2 = noise(P, 520, 3)
    layer.relief(.00007 * d2)
    layer.form(dark=shadow, bright=1.06, cavity=.35, top=.06, tint=(1.0, .86, .80))


def clump(points, width, n=26, flat=.55, sides=10, normal=None, tip=.06, root=.55, twist=0.0):
    """A lock of hair: a flattened, tapering tube with a pointed end along a curve."""
    from shapes import tube
    path = curve(points, n)
    t = np.linspace(0, 1, n)
    r = width * np.minimum(root + (1 - root) * smoothstep(0, .25, t), 1) * np.maximum((1 - t ** 2.2), tip)
    rr = np.stack([r, r * flat], 1)
    return tube(path, rr, sides, normal=normal)


def strands(V, F, path_dir, freq=420, depth=.0008, seed=0):
    """Combed grooves along a direction field (per vertex)."""
    N = normals(V, F)
    D = path_dir - N * (path_dir * N).sum(1, keepdims=True)
    D /= np.maximum(np.linalg.norm(D, axis=1, keepdims=True), 1e-6)
    S = np.cross(N, D)
    q = np.stack([(V * S).sum(1) * freq, (V * D).sum(1) * freq * .06, np.zeros(len(V))], 1)
    return V + N * (depth * fbm(q, 1.0, 2, seed))[:, None]


def fists(scale=1.18, sleeve=.60, curl=1.0, levels=2):
    V, F, W = A.fist(scale, sleeve, curl)
    key = np.round(V * 2e4).astype(np.int64)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    f = inv.ravel()[F].astype(np.int32)
    f = f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])]
    V, W = V[first], W[first]
    hi = subdivide(V, f, levels)
    return (V, f), hi, W


def spread(W, V, high):
    """Weights of light vertices for a dense mesh (nearest three)."""
    from scipy.spatial import cKDTree
    d, i = cKDTree(V).query(high, k=3)
    w = 1 / (d + 1e-5)
    w /= w.sum(1, keepdims=True)
    return np.einsum("nk,nkb->nb", w, W[i]).astype(F32)


# ---- hair ------------------------------------------------------------------------------------

def scatter(V, spacing, rng, limit=400):
    """Points about `spacing` apart (dart throwing)."""
    order, out = rng.permutation(len(V)), []
    for i in order:
        if all(np.linalg.norm(V[i] - V[j]) > spacing for j in out):
            out.append(i)
        if len(out) >= limit:
            break
    return np.array(out)


def fuse(locks, base=None, size=.0017, steps=1):
    """
    Locks (V, F, sides, rings) and an optional base mesh as one closed skin, with strand coordinates
    per vertex: across the lock (0..1), along it (0..1), random value of the lock.
    """
    from garments import voxel
    from scipy.spatial import cKDTree
    meshes, info = [], []
    rng = np.random.default_rng(1)
    for V, F, sides, rings in locks:
        meshes.append((V, F))
        k = np.arange(len(V) - 2)
        a = 2 * np.pi * (k % sides) / sides
        e = np.stack([np.cos(a) * .5 + .5, (k // sides) / (rings - 1), np.full(len(k), rng.random())], 1)
        info.append(np.concatenate([e, [[.5, 0, e[0, 2]], [.5, 1, e[0, 2]]]]))
    if base is not None:
        meshes.append(base)
        info.append(np.tile([.5, .0, .5], (len(base[0]), 1)))
    V, F = join(*meshes)
    Vv, Fv = voxel((V, F), size, steps)
    d, i = cKDTree(V).query(Vv, k=3)
    w = 1 / (d + 2e-4) ** 2
    w /= w.sum(1, keepdims=True)
    E = np.concatenate(info)
    ex = np.einsum("nk,nkj->nj", w, E[i]).astype(F32)
    ex[:, 2] = E[i[:, 0], 2]
    return (Vv, Fv), ex


def lock(points, width, flat=.5, rings=22, sides=10, normal=None, tip=.05, root=.6):
    V, F = clump(points, width, rings, flat, sides, normal, tip, root)
    return V, F, sides, rings


def paint_hair(layer, dark, light, root=.45, strands=26, depth=.0005, rough=.5):
    """Combed strands from the lock coordinates; roots darker, tips lighter."""
    u, v, r = layer.E.T
    layer.fill(dark, rough=rough, metal=0)
    mix = np.clip(.15 + .75 * v + .35 * (r - .5), 0, 1)
    layer.fill(light, mask=mix)
    s = np.sin(u * strands + r * 40 + .8 * noise(layer.P, 90, 3)) * .6 + .4 * np.sin(u * strands * 2.3 + r * 77)
    layer.shade(1 + .20 * s)
    layer.relief(depth * s)
    layer.shade(root + (1 - root) * smoothstep(0, .35, v))
    # A soft band of light, as on combed hair.
    layer.shade(1 + .35 * bump(v, .45, .16) * smoothstep(0, .7, layer.N[:, 1]))
    return layer.form(dark=.42, bright=1.25, cavity=.55, top=.12)


def enlarge(V, k, pivot=(0, 1.49, -.01)):
    """Grows everything belonging to the head about the neck."""
    p = v3(*pivot)
    return ((V - p) * k + p).astype(F32)
