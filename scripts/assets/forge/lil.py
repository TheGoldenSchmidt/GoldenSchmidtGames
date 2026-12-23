"""
Lil Schmidt: ribbed beanie, oversized hoodie with a hood on the back, stacked track pants, cuban chain with a big £.
Beanie, cuffs, pants and soles are neutral grey and take the player colour ("tint"). Own sculpture on the Max
skeleton; face and hands start from Quaternius' base man (CC0).
"""
import os
import numpy as np
import human
from anatomy import B, BONES
from forge import Figure, body, decimate, mix, rigid
from garments import *  # noqa: F403
from human import enlarge, lock, scatter
from paint import Canvas, line, rgb, stitches
from schmidt import W_of
from shapes import F32, both, box, cells, flip, lathe, move, rotation, torus

FILE = "lil_forge.glb"
HEAD = 1.14
P0 = v3(0, 1.49, -.01)
RIM = 1.700


def face(V):
    """Lean, high cheekbones, one brow up, half a grin."""
    V = human.pull(V, (.050, 1.565, .085), (.022, .026, .05), (-.0045, 0, -.002))
    V = human.pull(V, (.060, 1.618, .085), (.020, .014, .035), (.0035, .001, .004))
    V = human.swell(V, (0, 1.598, .165), (.020, .015, .03), (1.10, 1.0, 1.04), False)
    c = v3(.034, 1.676, .130)
    V = V + np.exp(-(((V - c) / v3(.020, .011, .03)) ** 2).sum(1))[:, None] * v3(0, .0062, .0005)
    c = v3(-.030, 1.562, .135)
    return V + np.exp(-(((V - c) / v3(.013, .011, .03)) ** 2).sum(1))[:, None] * v3(-.0025, .0055, -.001)


def beard(head, rng):
    """Full, trimmed beard with a moustache grown into it and a pointed chin."""
    V, F = head.high(1)
    N = normals(V, F)
    x, y, z = V.T
    ax = np.abs(x)
    mouth = ((x / .0315) ** 2 + ((y - 1.5575) / .0125) ** 2) > 1
    line_ = np.interp(ax, [0, .012, .026, .034, .045, .060, .074, .090, .100], [1.547, 1.547, 1.553, 1.578, 1.575, 1.578, 1.596, 1.640, 1.650])
    jaw = (y < line_) & (y > 1.497) & (z > .010) & mouth
    lip = (ax < .033) & (y > 1.5715) & (y < 1.5815) & (z > .10)
    area = np.nonzero((jaw & ((ax < .076) | (z > .015))) | lip)[0]
    locks = []
    for i in area[scatter(V[area], .0056, rng, 700)]:
        p, n = V[i], N[i]
        up = y[i] > 1.568 and ax[i] < .036
        g = (v3(.55 * np.sign(p[0]), -1, 0) if up else v3(-.10 * np.sign(p[0]), -1, .12)) + n * .22 + rng.normal(size=3) * .12
        g = g - n * max(-(g @ n), 0)
        g /= np.linalg.norm(g)
        chin = smoothstep(1.553, 1.515, p[1]) * smoothstep(.040, .012, ax[i]) * smoothstep(.09, .12, p[2])
        L = (.0085 + .021 * chin) * rng.uniform(.85, 1.2)
        flat = smoothstep(.062, .080, ax[i])
        locks.append(lock([p - n * .002, p + n * .0028 * (1 - .6 * flat) + g * L * .5, p + n * .0010 * (1 - flat) + g * L + v3(-.35 * p[0] * chin, 0, .004 * chin)], .0040 + .0008 * flat, .75 - .35 * flat, 9, 6, n, .12, .85))
    return human.fuse(locks, None, .00125, 1)


def crown(P):
    """Beanie body: tall, a little slouched to the back."""
    lv = [(RIM - .012, .1220, .1390, 0, .012), (RIM + .040, .1250, .1410, 0, .010), (RIM + .085, .1130, .1290, 0, .000), (RIM + .126, .0840, .0980, 0, -.016), (RIM + .148, .0420, .0500, 0, -.034), (RIM + .154, .0080, .0100, 0, -.040)]
    return loft(P, lv, 1, power=2.05)


def beanie():
    def f(P):
        x, y, z = P[..., 0], P[..., 1], P[..., 2]
        a = np.arctan2(x, z - .005 + .035 * smoothstep(RIM + .05, RIM + .14, y))
        d = crown(P)
        fade = smoothstep(RIM + .154, RIM + .126, y)
        ribs = np.abs(np.sin(a * 23)) ** .7
        d = d - .0042 * ribs * fade
        # Soft dents of the slouch.
        d = d - .0050 * np.sin(y * 95 + 1.6 * np.sin(a * 2)) * bump(y, RIM + .085, .030) * (.5 - .5 * np.cos(a - .4)) - .0025 * fbm(P, 16, 3, 5)
        d = np.maximum(d, -(crown(P) + .010))
        cuffd = loft(P, [(RIM - .022, .1235, .1410, 0, .012), (RIM + .030, .1270, .1440, 0, .011)], 1, power=2.05)
        s = np.clip((y - RIM + .022) / .052, 0, 1)
        cuffd = cuffd - .0075 * np.sqrt(np.clip(np.sin(np.pi * s), 0, 1)) - .0036 * np.abs(np.sin(a * 23 + .8)) ** .7
        cuffd = np.maximum(cuffd, -(loft(P, [(RIM - .03, .1160, .1330, 0, .012), (RIM + .04, .1180, .1350, 0, .011)], 1, power=2.05)))
        return union(d, cuffd, .002)
    return mesh_of(f, (-.15, RIM - .03, -.16), (.15, RIM + .175, .18), .0024)


def pound(P, size=.09, depth=.008, weight=.0085):
    """The £ sign, standing in the x/y plane around the origin; rounded and bevelled."""
    x, y, z = P[..., 0] / size, P[..., 1] / size, P[..., 2]
    w = weight / size
    pts = [(.30, .27), (.27, .40), (.14, .49), (-.02, .47), (-.12, .36), (-.12, .20), (-.08, .02), (-.08, -.18), (-.15, -.34), (-.27, -.42)]
    path = curve([(a, b, 0) for a, b in pts], 26)[:, :2]
    d = np.full(x.shape, 9, F32)

    def seg(a, b, r, d):
        a, b = np.array(a), np.array(b)
        t = np.clip(((x - a[0]) * (b - a)[0] + (y - a[1]) * (b - a)[1]) / ((b - a) @ (b - a)), 0, 1)
        return np.minimum(d, np.hypot(x - a[0] - t * (b - a)[0], y - a[1] - t * (b - a)[1]) - r)
    for a, b in zip(path[:-1], path[1:]):
        d = seg(a, b, w, d)
    d = seg((-.26, .02), (.16, .02), w * .85, d)
    base = curve([(-.28, -.42, 0), (-.10, -.38, 0), (.08, -.45, 0), (.24, -.44, 0), (.33, -.30, 0)], 14)[:, :2]
    for a, b in zip(base[:-1], base[1:]):
        d = seg(a, b, w * 1.05, d)
    d = d * size
    return both(d, np.abs(z) - depth, .005), d


CHAIN = [(-.092, 1.455, -.02), (-.088, 1.440, .06), (-.070, 1.385, .128), (-.040, 1.300, .168), (0, 1.232, .182), (.040, 1.300, .168), (.070, 1.385, .128), (.088, 1.440, .06), (.092, 1.455, -.02), (.060, 1.458, -.085), (0, 1.462, -.105), (-.060, 1.458, -.085)]


def chain_path(n):
    p = curve(CHAIN + CHAIN[:1], 400)[:-1]
    for _ in range(10):
        q = p.astype(F32)
        fn = lambda X: hoodie_body(X)
        g = np.stack([fn(q + v3(*(np.eye(3)[i] * .005))) - fn(q - v3(*(np.eye(3)[i] * .005))) for i in range(3)], 1)
        g /= np.maximum(np.linalg.norm(g, axis=1, keepdims=True), 1e-6)
        front = smoothstep(.0, .06, p[:, 2])
        p = p - g * ((fn(q) - .0085) * front)[:, None]
    from scipy.ndimage import gaussian_filter1d
    p = gaussian_filter1d(p, 5, axis=0, mode="wrap")
    i = np.linspace(0, len(p), n, endpoint=False)
    k = np.arange(len(p) + 1)
    P = np.stack([np.interp(i, k, np.append(p[:, j], p[0, j])) for j in range(3)], 1)
    G = np.stack([np.interp(i, k, np.append(g[:, j], g[0, j])) for j in range(3)], 1)
    return P, G / np.linalg.norm(G, axis=1, keepdims=True)


def cuban():
    """Dense: interlocking flattened links; light: a flat band that carries them as relief."""
    n = 58
    P, G = chain_path(n)
    T = np.roll(P, -1, 0) - np.roll(P, 1, 0)
    T /= np.linalg.norm(T, axis=1, keepdims=True)
    parts = []
    b = np.linspace(0, 2 * np.pi, 28, endpoint=False)
    for i in range(n):
        t, g = T[i], G[i]
        s = np.cross(t, g)
        s /= np.linalg.norm(s)
        lean = (t * np.cos(.62) + s * np.sin(.62))
        cross_ = np.cross(g, lean)
        out = np.cos(b)[:, None] * lean * .0158 + np.sin(b)[:, None] * cross_ * .0090
        path = P[i] + out + g * (.0022 * np.sin(b) + .0016)[:, None]
        parts.append(outward(tube(path, np.tile([.0040, .0042], (28, 1)), 10, normal=g, closed=True)))
    L, H = chain_path(96)
    light = outward(tube(L + H * .001, np.tile([.0142, .0058], (96, 1)), 6, normal=H, closed=True))
    return join(*parts), light


HANG = v3(0, 1.166, .176)
TILT = rotation(x=-6)


def pendant():
    def f(P):
        q = (P - HANG) @ TILT
        body_, _ = pound(q, .118, .0085, .0098)
        bail = torus(q, (0, .067, .004), (1, 0, 0), .0095, .0036)
        return np.minimum(body_, bail)
    return mesh_of(f, HANG - .075, HANG + v3(.075, .09, .04), .0017)


SLEEVE = [(.10, .092), (.20, .098), (.32, .095), (.44, .092), (.54, .092), (.61, .088), (.655, .070), (.69, .050)]


def hoodie_body(P):
    return coat(P, .040, SLEEVE, .84, .10, .668)[0]


def hoodie(rng):
    front, back = body_folds(1.25)
    creases = sleeve_folds(rng, 1.25)
    extra = [(-.13, 1.30, .13, 1.305, .003, .02)]

    def field(P):
        x, y, z = P[..., 0], P[..., 1], P[..., 2]
        d, s, a = coat(P, .040, SLEEVE, .835, .10, .668)
        # Blousing over the ribbed hem.
        d = d - .012 * bump(y, .885, .035) * (1 - s)
        f = folds(np.abs(x) + np.where(x < 0, .013, 0), np.where(x < 0, a + .5, a), creases) * s
        b = np.where(z > 0, drape(x, y, front + extra), drape(x, y, back)) * (1 - s)
        # The pocket is sewn on and stays flat.
        flat = smoothstep(.150, .115, np.abs(x)) * smoothstep(.865, .90, y) * smoothstep(1.085, 1.045, y) * (z > 0)
        b = b * (1 - .88 * flat)
        d = d - f - b - .0028 * fbm(P, 11, 3, 6) - .0010 * fbm(P, 38, 2, 8)
        pocket = np.maximum(np.abs(x) - .128 + .62 * np.maximum(y - .955, 0), np.maximum(.885 - y, y - 1.050))
        d = d - .0065 * (1 - smoothstep(-.004, .003, pocket)) * (z > 0)
        # Seams: shoulder, sides.
        d = d + .0020 * line(np.abs(x) - .222 - .03 * (1.417 - y), .004, .002) * (y > 1.28)
        neck = np.hypot(x / .116, (z - .004) / (.105 + .048 * (z > 0) * smoothstep(1.34, 1.44, y))) - 1
        d = np.maximum(d, -np.maximum(neck * .1, 1.345 + 3.2 * np.maximum(np.abs(x) - .02, 0) ** 1.4 - y))
        return np.maximum(d, -np.maximum(coat(P, .026, [(q, r - .014) for q, r in SLEEVE], .5, .10, .9)[0], y - .87))
    return mesh_of(field, (-.69, .82, -.22), (.69, 1.53, .24), .0043)


def hood_down(rng):
    """The hood lying on shoulders and back: thick roll around the neck, bag with folds behind."""
    creases = fold_set(rng, 16, .0, .06, .0070, .013, .8, (.5, 1.3))

    def f(P):
        x, y, z = P[..., 0], P[..., 1], P[..., 2]
        q = np.stack([np.abs(x), y, z], -1)
        pts = [(.0, 1.338, .172), (.036, 1.368, .168), (.078, 1.412, .142), (.114, 1.462, .074), (.124, 1.496, -.018), (.096, 1.508, -.104), (.0, 1.502, -.142)]
        roll = chain(q, pts, [.022, .028, .034, .039, .042, .044, .046], .026)
        bagd = ellipsoid(P, (0, 1.395, -.200), (.140, .112, .056))
        bagd = union(bagd, ellipsoid(P, (0, 1.310, -.206), (.088, .058, .038)), .04)
        d = union(roll, bagd, .035)
        a = np.arctan2(x, -(y - 1.43))
        d = d - folds(z * .6 + (y - 1.42), np.arctan2(x, -z), creases) * smoothstep(.06, -.02, z)
        d = d - .0048 * np.sin((y + .9 * np.abs(x) ** 1.5 * 2.4) * 135) * smoothstep(-.14, -.20, z) * bump(y, 1.37, .08)
        d = d - .0020 * fbm(P, 22, 3, 7)
        well = ellipsoid(P, (0, 1.525, -.040), (.094, .100, .104))
        d = cut(d, well, .014)
        cavity = ellipsoid(P, (0, 1.492, -.160), (.074, .040, .030))
        return cut(d, cavity, .012)
    V, F = mesh_of(f, (-.20, 1.22, -.28), (.20, 1.58, .22), .0034)
    return V, F


def shirt():
    """White shirt in the neckline."""
    def f(P):
        x, y, z = P[..., 0], P[..., 1], P[..., 2]
        d = np.maximum(torso(P, .012, chest=.6), np.maximum(np.maximum(np.maximum(1.335 - y, -.01 - z), np.abs(x) - .084), y - 1.452 + .30 * np.maximum(z, 0) - .12 * np.maximum(-z, 0)))
        rib = np.abs(y - 1.440 + .30 * np.maximum(z, 0) - .12 * np.maximum(-z, 0))
        d = d - .0030 * smoothstep(.013, .010, rib) - .0006 * np.sin(np.arctan2(x, z) * 130) * smoothstep(.013, .010, rib)
        return np.maximum(d, -np.maximum(torso(P, .004, chest=.6), 1.32 - y))
    return mesh_of(f, (-.20, 1.29, -.16), (.20, 1.49, .19), .0032)


def ribbing(kind):
    """Knitted cuff (left) or hem, in the player colour."""
    if kind == "cuff":
        def f(P):
            x, y, z = P[..., 0], P[..., 1], P[..., 2]
            cy, cz = arm_axis(x)
            a = np.arctan2(z - cz, y - cy)
            r = np.interp(x, [.64, .655, .69, .712, .716], [.060, .058, .0475, .0455, .043]).astype(F32) + .0022 * np.abs(np.sin(a * 17)) ** .7 + .0015 * np.sin(x * 260)
            d = np.hypot(y - cy, z - cz) - r
            d = np.maximum(d, np.maximum(.640 - x, x - .714))
            return np.maximum(d, -np.maximum(np.hypot(y - cy, z - cz) - .0405, .69 - x))
        return mesh_of(f, (.63, 1.34, -.08), (.73, 1.49, .08), .0022)

    def f(P):
        x, y, z = P[..., 0], P[..., 1], P[..., 2]
        a = np.arctan2(x, z)
        d = torso(P / v3(1.08, 1, 1.08), .034, chest=0)
        d = d - .0030 * np.abs(np.sin(a * 46)) ** .7 - .006 * np.sqrt(np.clip(np.sin(np.pi * np.clip((y - .790) / .062, 0, 1)), 0, 1))
        d = np.maximum(d, np.maximum(.790 - y, y - .852))
        return np.maximum(d, -(torso(P / v3(1.08, 1, 1.08), .020, chest=0)))
    return mesh_of(f, (-.24, .78, -.20), (.24, .86, .20), .0030)


def cords():
    parts, tips = [], []
    for s in (1, -1):
        p = curve([(.030 * s, 1.372, .160), (.048 * s, 1.345, .172), (.052 * s, 1.25, .182), (.058 * s, 1.13, .180)], 60)
        for _ in range(6):
            q = p.astype(F32)
            d = hoodie_body(q) - .011
            p[:, 2] -= d * smoothstep(0, .15, np.linspace(0, 1, 60))
        parts.append(outward(tube(p, .0042 + .0008 * np.sin(np.arange(60) * 2.1), 9)))
        tips.append(outward(tube([p[-1] + v3(0, .002, 0), p[-1] + v3(0, -.030, .001)], .0056, 10)))
    m = join(*parts, *tips)
    e = np.zeros((len(m[0]), 3), F32)
    e[sum(len(t[0]) for t in parts):, 0] = 1
    return m, e


RADII = [(.075, .083), (.13, .090), (.21, .094), (.30, .095), (.40, .097), (.48, .096), (.60, .102), (.72, .106), (.82, .103), (.92, .092)]


def pants_field():
    rng = np.random.default_rng(5)
    creases = fold_set(rng, 20, .165, .085, .0100, .014, .5, (.9, 2.6), sag=.007)
    creases += fold_set(rng, 7, .47, .05, .0060, .013, .8, (.5, 1.2), (-.9, .9)) + fold_set(rng, 9, .46, .07, .0080, .014, .5, (.7, 1.5), (np.pi - 1.0, np.pi + 1.0))
    creases += fold_set(rng, 8, .66, .10, .0055, .020, 1.4, (.5, 1.3))
    lines = [(.02, .80, .17, .87, .0075, .012), (.02, .785, .17, .81, .0065, .012), (.03, .765, .16, .73, .006, .013), (.03, .73, .14, .65, .005, .014)]

    def f(P):
        q = np.stack([np.abs(P[..., 0]), P[..., 1], P[..., 2]], -1)
        d, a = leg(q, RADII, 2.15, 1.10)
        fall = smoothstep(.070, .130, P[..., 1])
        d = d - folds(q[..., 1] + np.where(P[..., 0] < 0, .012, 0), np.where(P[..., 0] < 0, a + .4, a), creases) * fall
        # Turned hem.
        d = d - .0035 * smoothstep(.100, .094, P[..., 1]) + .0030 * line(P[..., 1] - .097, .0015, .0015)
        hips = np.maximum(np.maximum(loft(P, [l for l in TORSO if l[0] < 1.1], 1, power=2.5) - .014, .80 - P[..., 1]), P[..., 1] - 1.0)
        d = union(d, hips, .035)
        d = d - drape(q[..., 0], q[..., 1], lines) * smoothstep(-.02, .06, np.abs(P[..., 2])) - .0022 * fbm(P, 15, 3, 9) * fall
        return np.maximum(d, P[..., 1] - 1.0), a
    return f


def pants():
    f = pants_field()

    def field(P):
        d, _ = f(P)
        # Hollow at the bottom: the trainers sit inside.
        q = np.stack([np.abs(P[..., 0]), P[..., 1], P[..., 2]], -1)
        inner, _ = leg(q, [(.05, .074), (.13, .070), (.20, .060)], 2.15, 1.10)
        return np.maximum(d, -np.maximum(inner, P[..., 1] - .135))
    return mesh_of(field, (-.27, .065, -.2), (.27, 1.01, .2), .0045)


def stripe(high, low):
    """Double tape down the outside of the left leg, sewn on: (dense, light), each lying on its trousers."""
    from mathutils import Vector
    from mathutils.bvhtree import BVHTree
    from scipy.ndimage import gaussian_filter1d, maximum_filter1d

    def tape(mesh, rows, across, lift, sink):
        tree = BVHTree.FromPolygons(mesh[0].tolist(), np.asarray(mesh[1]).tolist())
        ys = np.linspace(.925, .072, rows)
        parts = []
        for mid in (.0135, -.0135):
            u = np.linspace(-1, 1, across)
            r = np.zeros((rows, across), F32)
            out = np.zeros((rows, across, 3), F32)
            lx, lz = leg_line(ys.astype(F32))
            for i, y in enumerate(ys):
                for k, s in enumerate(u):
                    a = np.pi / 2 + (mid + .0090 * s) / .098
                    o = Vector((float(lx[i]) + .30 * np.sin(a), float(y), float(lz[i]) + .30 * np.cos(a)))
                    hit = tree.ray_cast(o, Vector((-np.sin(a), 0, -np.cos(a))))
                    r[i, k] = .30 - hit[3] if hit[3] else np.nan
                    out[i, k] = np.sin(a), 0, np.cos(a)
            for k in range(across):
                ok = np.isfinite(r[:, k])
                r[:, k] = np.interp(np.arange(rows), np.nonzero(ok)[0], r[ok, k])
            # The tape bridges the creases of the cloth.
            w = max(1, rows // 22)
            r = gaussian_filter1d(maximum_filter1d(r, 2 * w + 1, axis=0), w * .8, axis=0)
            r = np.broadcast_to(r.mean(1, keepdims=True), r.shape)
            edge = np.abs(u) > .97
            r = r + np.where(edge, sink, lift)
            axis = np.stack([lx, ys, lz], 1)
            V = (axis[:, None] + out * r[..., None]).reshape(-1, 3).astype(F32)
            F = tris(grid(rows, across))
            N = normals(V, F)
            parts.append((V, F if (N * out.reshape(-1, 3)).sum() > 0 else F[:, ::-1]))
        return join(*parts)
    return tape(high, 420, 15, .0026, -.0010), tape(low, 46, 4, .0036, -.0060)


def bangles():
    """Two golden bracelets on the right wrist, watch on the left."""
    parts = []
    for x, r in ((-.7225, .0052), (-.7350, .0040)):
        b = np.linspace(0, 2 * np.pi, 60, endpoint=False)
        parts.append(outward(tube(np.stack([np.full(60, x), 1.413 + .0385 * np.cos(b), .009 + .0360 * np.sin(b)], 1), r, 10, closed=True)))
    return join(*parts)


def watch():
    b = np.linspace(0, 2 * np.pi, 80, endpoint=False)
    out = np.stack([0 * b, np.cos(b), np.sin(b)], 1)
    ring = v3(.7265, 1.413, .009) + out * v3(1, .0385, .0365)
    band = outward(tube(ring, np.tile([.0095, .0036], (80, 1)), 12, normal=out, closed=True))
    face_ = lathe([(0, .0075), (.0150, .0075), (.0156, .0100), (.0195, .0100), (.0205, .0060), (.0205, -.004), (0, -.004)], 48)
    V, F = outward(face_)
    e = np.zeros((len(band[0]) + len(V), 3), F32)
    e[len(band[0]):, 0] = 1
    e[len(band[0]):, 1:] = V[:, [0, 2]] * 20 + .5
    return join(band, (V + v3(.7265, 1.413 + .0405, .009), F)), e


def build():
    rng = np.random.default_rng(3)
    fig = Figure("lil", 2048)
    head = human.Head(shape=face, eyes=1.0)
    fig.head = head
    big = lambda m: (enlarge(m[0], HEAD), m[1])
    lowV, lowF, uv = head.low()
    keep = (lowV[lowF][..., 1] < 1.755).any(1)
    fig.add("head", big(head.high(2)), (enlarge(lowV, HEAD), lowF[keep], uv.reshape(-1, 3, 2)[keep].reshape(-1, 2)), body, 1.7, cage=.006)
    fig.add("eyes", big((head.eyes, head.eyeF)), big((head.eyes, head.eyeF)), rigid("Head"), 2.6)
    fig.add("brows", big((head.brows, head.browF)), big((head.brows, head.browF)), rigid("Head"), 1.8)
    b, be = beard(head, rng)
    fig.add("beard", big(b), 3000, rigid("Head"), 1.3, extra=be, seams=80, cage=.006)
    fig.add("beanie", big(beanie()), 3000, rigid("Head"), 1.0, material="tint")
    fig.add("patch", big(patch()), 260, rigid("Head"), 2.0)

    fig.add("hoodie", hoodie(rng), 6600, lambda V: body(V, arm=(.14, .27), hem=.45), .95)
    fig.add("hood", hood_down(rng), 2600, lambda V: body(V, arm=(.2, .4)), .9)
    fig.add("shirt", shirt(), 500, body, .8)
    fig.add("cuff", ribbing("cuff"), 520, body, .9, mirror=True, material="tint")
    fig.add("hem", ribbing("hem"), 900, lambda V: body(V, hem=.5), .9, material="tint")
    c, ce = cords()
    fig.add("cords", c, 500, lambda V: body(V, arm=(.3, .4)), .8, extra=ce)
    hi, lo = cuban()
    fig.add("chain", hi, lo, lambda V: body(V, arm=(.3, .4)), 1.3, cage=.009)
    fig.add("pendant", pendant(), 1100, rigid("UpperChest"), 1.8)

    p = pants()
    light = decimate(*p, 5000)
    fig.add("pants", p, light, body, .9, material="tint")
    fig.add("stripe", *stripe(p, light), body, .7, mirror=True)
    up = mesh_of(lambda P: sneaker(P, toe=.222, width=.057)[0], (.04, 0, -.13), (.24, .17, .25), .0026)
    fig.add("shoe", up, 1300, body, 1.0, mirror=True)
    so = mesh_of(lambda P: sneaker(P, toe=.222, width=.057)[1], (.04, -.01, -.13), (.24, .07, .25), .0026)
    fig.add("sole", so, 600, body, .8, mirror=True, material="tint")
    fig.add("laces", laces(lambda P: sneaker(P, toe=.222, width=.057)[0], [.046, .069, .092, .113]), 340, body, .8, mirror=True)
    lo, hi, W = human.fists(1.26, sleeve=.655)
    fig.add("fist", hi, lo, W_of(lo, W), 1.4, cage=.006, mirror=True)
    fig.add("bangles", bangles(), 560, rigid("HandR"), 1.0)
    w, we = watch()
    fig.add("watch", w, 560, rigid("HandL"), 1.3, extra=we)
    return fig


def patch():
    """Little plate with a £ on the cuff of the beanie."""
    c = v3(0, RIM + .004, .1645)
    rot = rotation(x=-3)

    def f(P):
        q = (P - c) @ rot
        q = np.stack([q[..., 0], q[..., 1], q[..., 2] + 3.4 * q[..., 0] ** 2], -1)
        plate = np.linalg.norm(np.maximum(np.abs(q) - v3(.0225, .0145, .0010), 0), axis=-1) - .0030
        sign, _ = pound(q - v3(0, 0, .0052), .031, .0022, .0026)
        return np.minimum(plate, sign)
    return mesh_of(f, c - v3(.032, .022, .016), c + v3(.032, .022, .012), .0011)


CLAY = (((0, 3, .95, 3.6), (35, 3, .95, 3.6), (180, 3, .95, 3.6), (-60, 3, .95, 3.6), (18, 0, 1.55, 1.35)), (440, 640))
COLORS = dict(head=0xb98058, eyes=0xffffff, brows=0x24160e, beard=0x33200f, beanie=0x3d8fe0, patch=0xe0a52e, hoodie=0xe9e2d2, hood=0xe9e2d2, cuff=0x3d8fe0, hem=0x3d8fe0, cords=0xf5f1e6, chain=0xe0a52e, pendant=0xe0a52e, shirt=0xffffff,
              pants=0x3d8fe0, stripe=0xf5f1e6, shoe=0xf3f1ec, sole=0x3d8fe0, laces=0xffffff, fist=0xb98058, bangles=0xe0a52e, watch=0xe0a52e)


# ---- painting --------------------------------------------------------------------------------

GOLD, CREAM, SKIN = 0xe6a92f, 0xe8e0cf, 0xbd865f
STROKES = {"L": [(-.22, .5, -.22, -.44), (-.22, -.44, .25, -.44)], "I": [(0, .5, 0, -.5)], "S": [(.24, .40, -.10, .47), (-.10, .47, -.24, .28), (-.24, .28, .22, -.20), (.22, -.20, .10, -.46), (.10, -.46, -.25, -.40)],
           "C": [(.24, .38, .0, .48), (.0, .48, -.24, .22), (-.24, .22, -.24, -.22), (-.24, -.22, .0, -.48), (.0, -.48, .24, -.38)], "H": [(-.23, .5, -.23, -.5), (.23, .5, .23, -.5), (-.23, .02, .23, .06)],
           "M": [(-.30, -.5, -.26, .5), (-.26, .5, 0, -.12), (0, -.12, .26, .5), (.26, .5, .30, -.5)], "D": [(-.22, .47, -.22, -.47), (-.22, .47, .10, .42), (.10, .42, .24, .12), (.24, .12, .22, -.20), (.22, -.20, .06, -.44), (.06, -.44, -.22, -.47)],
           "T": [(-.27, .46, .27, .46), (0, .46, 0, -.5)]}


def lettering(x, y, word, height, weight=.085, step=.74, arc=0.0):
    """Mask of a word in own strokes, centred at the origin; `arc` bends the line (1/m)."""
    d = np.full_like(x, 9)
    wide = [step * (.62 if c == "I" else 1.12 if c == "M" else 1) for c in word]
    at = -sum(wide) / 2
    y = y + arc * x * x
    for c, w in zip(word, wide):
        u, v = x / height - at - w / 2, y / height
        for x0, y0, x1, y1 in STROKES[c]:
            a, b = np.array([x0, y0]), np.array([x1, y1])
            t = np.clip(((u - a[0]) * (b - a)[0] + (v - a[1]) * (b - a)[1]) / ((b - a) @ (b - a)), 0, 1)
            d = np.minimum(d, np.hypot(u - a[0] - t * (b - a)[0], v - a[1] - t * (b - a)[1]))
        at += w
    return 1 - smoothstep(weight - .012, weight + .012, d), 1 - smoothstep(weight + .045, weight + .07, d)


def at_head(layer):
    layer.P = (layer.P - P0) / HEAD + P0
    layer.x, layer.y, layer.z = layer.P.T
    return layer


def ice(layer, mask, seed=3, scale=330):
    """Small set stones: bright facets with dark rims."""
    d1, d2, val = cells(layer.P, scale, seed)
    stone = 1 - smoothstep(.42, .52, d1)
    layer.fill(0x6b4a14, .5, .3, mask * (1 - stone))
    layer.fill(0xdfeaf4, .08, .1, mask * stone)
    layer.shade(.62 + .75 * (val * .5 + .5), mask * stone)
    layer.fill(0xffffff, mask=mask * stone * (val > .55))
    layer.relief(.0007 * np.sqrt(np.clip(1 - (d1 / .5) ** 2, 0, 1)), mask)


def paint(fig, path):
    c, head = Canvas(fig), fig.head
    skin = at_head(c.on("head"))
    human.paint_skin(skin, head, SKIN, blush=0xa8553f, lips=0x9c5a4a, stubble=0x24150c, stubble_amount=.62, moustache=.8)
    # Buzzed hair under the beanie.
    ax = np.abs(skin.x)
    scalp = smoothstep(1.62, 1.66, skin.y + .8 * np.minimum(skin.z, 0) + .02 * (skin.z < 0)) * smoothstep(.03, -.0, skin.z) * (1 - smoothstep(.094, .098, ax))
    skin.fill(0x2a1a10, .85, 0, scalp * (.5 + .4 * noise(skin.P, 700, 3)))
    human.paint_eyes(at_head(c.on("eyes")), head, iris=0x5a3a20, ring=0x1c100a)
    b = c.on("brows")
    b.fill(0x22140c, .8, 0).shade(1 + .3 * np.sin((b.x * .5 + b.y) * 2600)).relief(.0003 * np.sin((b.x * .5 + b.y) * 2600))
    # A shaved slit in his left brow.
    s = at_head(c.on("brows"))
    s.fill(SKIN, mask=line(s.x - .052 - .35 * (s.y - 1.675), .0030, .0005))
    human.paint_hair(c.on("beard"), 0x23140b, 0x5a3820, root=.6, strands=14, depth=.0003)

    k = at_head(c.on("beanie"))
    k.fill(0xd6d6d6, .92, 0)
    a = np.arctan2(k.x, k.z - .005 + .035 * smoothstep(RIM + .05, RIM + .14, k.y))
    knit = np.sin(k.y * 1500 + 3.0 * np.abs(np.sin(a * 23))) * .5
    k.shade(1 + .13 * knit).relief(.00030 * knit)
    k.shade(1 + .06 * fbm(k.P, 30, 3, 3)).form(dark=.30, bright=1.22, cavity=.85, tint=(1, 1, 1))
    p = c.on("patch")
    q = at_head(c.on("patch"))
    front = q.z + 3.4 * q.x ** 2 - .1645
    p.fill(0x2a1a10, .55, 0)
    sign = smoothstep(.0044, .0052, front)
    p.fill(GOLD, .28, .5, sign)
    p.fill(0xffe39a, mask=.35 * sign * smoothstep(.0068, .0074, front))
    edge = smoothstep(.0225, .0235, np.maximum(np.abs(q.x) - 0, (np.abs(q.y - RIM - .004) + .008)))
    p.fill(GOLD, .3, .5, edge * (1 - sign))

    h = c.on("hoodie")
    h.cloth(CREAM, 700, .00006, vary=.07)
    h.shade(1 + .05 * noise(h.P, 420, 6)).relief(.00012 * noise(h.P, 600, 7))
    pocket = np.maximum(np.abs(h.x) - .128 + .62 * np.maximum(h.y - .955, 0), np.maximum(.885 - h.y, h.y - 1.050))
    st = np.maximum(stitches(h.x + h.y, pocket + .006, .008, .62, .0016), stitches(h.x + h.y, pocket + .011, .008, .62, .0016)) * (h.z > .05)
    arm = np.abs(h.x) - .222 - .03 * (1.417 - h.y)
    st = np.maximum(st, stitches(h.y + h.z, arm - .006, .008, .62, .0016) * (h.y > 1.28))
    h.fill(0xa99c82, mask=st * .9).relief(-.0004 * st)
    # Back print: gold £ in a ring, his name around it.
    back = (h.z < -.02) * (h.N[:, 2] < .2)
    X, Y = -h.x, h.y - 1.085
    word, rim = lettering(X, h.y - 1.195, "LIL", .052, .11)
    word2, rim2 = lettering(X, h.y - .950, "SCHMIDT", .040, .10)
    d3, d2 = pound(np.stack([X, h.y - 1.075, 0 * X], -1).astype(F32), .125, .01, .0125)
    big_, brim = 1 - smoothstep(-.0005, .0012, d2), 1 - smoothstep(.0045, .0062, d2)
    h.fill(0x17202e, .6, 0, np.clip(rim + rim2 + brim, 0, 1) * back)
    h.fill(GOLD, .42, .25, big_ * back)
    h.fill(0xffd66b, mask=big_ * back * smoothstep(1.03, 1.13, h.y) * .7)
    h.fill(0xf7f3ea, .6, 0, np.clip(word + word2, 0, 1) * back)
    h.relief(.0005 * np.clip(rim + rim2 + brim, 0, 1) * back)
    h.form(dark=.40, bright=1.10, cavity=.85, tint=(1, .96, .92))
    d = c.on("hood")
    d.cloth(CREAM, 700, .00006, vary=.07).shade(1 + .05 * noise(d.P, 420, 6)).form(dark=.36, bright=1.12, cavity=.85, tint=(1, .96, .92))
    c.on("shirt").cloth(0xf6f4ee, 900, .00005, vary=.05).form(dark=.42, cavity=.8)
    for n in ("cuff", "hem"):
        r = c.on(n)
        r.fill(0xcfcfcf, .92, 0).shade(1 + .05 * noise(r.P, 400, 3)).form(dark=.32, bright=1.2, cavity=.9, tint=(1, 1, 1))
    r = c.on("cords")
    r.fill(0xf4efe2, .85, 0).shade(1 + .22 * np.sin((r.y * 1.0 + r.x) * 1300)).fill(GOLD, .28, .5, r.E[:, 0]).form(dark=.5)
    c.on("chain").gold(GOLD, .22, .55, tarnish=.9, edges=.35)
    g = c.on("pendant")
    g.gold(GOLD, .22, .55, tarnish=.5)
    q = (g.P - HANG) @ TILT
    _, flat = pound(q.astype(F32), .118, .0085, .0098)
    ice(g, (1 - smoothstep(-.0046, -.0034, flat)) * (q[:, 2] > .005))
    c.on("bangles").gold(GOLD, .22, .55, tarnish=.4)
    w = c.on("watch")
    w.gold(GOLD, .24, .55, tarnish=.6)
    dial = w.E[:, 0]
    u, v = (w.E[:, 1] - .5) / 20, (w.E[:, 2] - .5) / 20
    rad = np.hypot(u, v)
    links = np.sin(np.arctan2(w.z - .009, w.y - 1.413) * 26)
    w.shade(1 + .3 * links, 1 - dial).relief(.0004 * links, 1 - dial)
    w.fill(0x10203a, .15, .2, dial * (rad < .0150))
    ang = np.arctan2(u, v)
    w.fill(0xf4f7fa, .3, 0, dial * (np.abs(rad - .0125) < .0014) * (np.cos(ang * 12) > .85))
    w.fill(0xf4f7fa, .3, 0, dial * (rad < .011) * ((np.abs(u - .3 * v) < .0009) * (v > 0) + (np.abs(v + .2 * u) < .0008) * (u > 0) * (rad < .008)))
    ice(w, dial * (rad > .0156) * (rad < .0197), 5, 420)

    t = c.on("pants")
    t.fill(0xc9c9c9, .62, 0).shade(1 + .06 * fbm(t.P, 12, 3, 2)).relief(.00006 * np.sin(t.y * 1500))
    t.form(dark=.30, bright=1.25, cavity=.9, tint=(1, 1, 1))
    s = c.on("stripe")
    s.fill(0xf2eee3, .6, 0).form(dark=.42, bright=1.1, cavity=.7).dirt(0x9a8a6c, .25, .16)
    for n in ("shoe", "laces"):
        s = c.on(n)
        s.fill(0xf4f1ea, .5, 0)
        if n == "shoe":
            wave = line(s.y - (.050 + .34 * (s.z + .02) * (s.z > -.02) - .10 * (s.z + .02)), .012, .0008) * (s.z > -.065) * (s.z < .085) * (np.abs(np.abs(s.x) - .137) > .025)
            s.fill(GOLD, .35, .35, wave)
            s.fill(GOLD, .35, .35, smoothstep(-.058, -.064, s.z + .25 * (s.y - .06)) * (s.y < .125))
            d1, _, _ = cells(s.P, 330, 4)
            s.relief(-.00025 * (1 - smoothstep(.15, .35, d1)) * (s.z > .10))
        s.form(dark=.42, bright=1.06, cavity=.6).dirt(0x9a8a6c, .15, .06)
    s = c.on("sole")
    s.fill(0xdadada, .6, 0).form(dark=.35, bright=1.1, cavity=.6, tint=(1, 1, 1))
    f = c.on("fist")
    f.fill(SKIN, .55, 0).shade(1 + .06 * fbm(f.P, 40, 3, 2))
    f.fill(0xa8553f, mask=.25 * smoothstep(.79, .82, np.abs(f.x)))
    f.form(dark=.38, cavity=.7, tint=(1, .86, .8))
    # Rings on the fingers.
    return fig.export(c, path, extras={"figure": "Lil Schmidt"}, double=True)
