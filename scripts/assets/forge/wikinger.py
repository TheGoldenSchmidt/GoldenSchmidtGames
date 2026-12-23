"""
Wikinger Max: horned helmet over a cream hood, fur mantle on a purple puffer jacket, belt bag, leather leg wraps
and white trainers. Own sculpture on the Max skeleton; face and hands start from Quaternius' base man (CC0).
"""
import numpy as np
import human
from anatomy import B, BONES
from forge import Figure, body, mix, rigid
from garments import *  # noqa: F403
from garments import KNEE
from human import enlarge, lock, scatter
from paint import Canvas, line, rgb, stitches
from schmidt import W_of
from shapes import F32, both, box, cells, flip, lathe, move, rotation, torus

FILE = "wikinger_forge.glb"
HEAD = 1.13
P0 = v3(0, 1.49, -.01)
RIM = 1.694


def face(V):
    """Rounder, friendlier: full cheeks, broader nose, a grin."""
    V = human.swell(V, (.050, 1.585, .085), (.034, .034, .05), (1.10, 1.02, 1.04))
    V = human.swell(V, (0, 1.600, .165), (.022, .016, .03), (1.16, 1.02, 1.05), False)
    V = human.pull(V, (.056, 1.608, .098), (.022, .018, .035), (.003, .003, .006))
    V = human.pull(V, (.020, 1.674, .13), (.024, .012, .03), (0, .0045, 0))
    return human.pull(V, (.030, 1.560, .135), (.013, .011, .03), (.0025, .0050, -.001))


def beard(head, rng):
    V, F = head.high(1)
    N = normals(V, F)
    x, y, z = V.T
    ax = np.abs(x)
    mouth = ((x / .033) ** 2 + ((y - 1.559) / .0165) ** 2) > 1
    jaw = (y < 1.590 - .55 * np.maximum(.060 - ax, 0)) & (y > 1.496) & (z > .012) & mouth & (y < np.interp(ax, [0, .030, .055, .075, .095], [1.543, 1.548, 1.572, 1.600, 1.640]))
    side = (ax > .078) & (y < 1.645) & (y > 1.55) & (z > .018) & (z < .055)
    locks = []
    area = np.nonzero(jaw | side)[0]
    for i in area[scatter(V[area], .0062, rng)]:
        p, n = V[i], N[i]
        g = v3(.25 * np.sign(p[0]) * (ax[i] > .03), -1, .10) + n * .30 + rng.normal(size=3) * .16
        g = g - n * max(-(g @ n), 0)
        g /= np.linalg.norm(g)
        L = (.010 + .010 * smoothstep(1.55, 1.51, y[i]) * smoothstep(.06, .10, z[i])) * rng.uniform(.8, 1.25)
        locks.append(lock([p - n * .002, p + n * .003 + g * L * .5, p + n * .0015 + g * L], .0042, .7, 9, 6, n, .1, .8))
    # Moustache: two swept wings of locks.
    for s in (1, -1):
        for t in np.linspace(0, 1, 11):
            for row in range(3):
                x0 = s * (.003 + .024 * t)
                y0 = 1.5745 + .0045 * row - .004 * t
                z0 = head.surface(x0, y0) - .0005
                L = .026 + .010 * t
                d = v3(s * .9, -.42 + .12 * t + rng.normal() * .06, -.10 - .25 * t)
                p = v3(x0, y0, z0)
                q = p + d * L * .5 + v3(0, .001, .0050)
                e = p + d * L + v3(0, .0045 * t, 0)
                e[2] = max(e[2], head.surface(e[0], e[1]) + .0012)
                q[2] = max(q[2], head.surface(q[0], q[1]) + .0035)
                locks.append(lock([p, q, e], .0044, .75, 12, 7, v3(0, 0, 1), .1, .7))
    return human.fuse(locks, None, .00125, 1)


def glasses():
    """Thin metal frames, rounded trapezoids."""
    out = {}
    def rim(s, n):
        a = np.linspace(0, 2 * np.pi, n, endpoint=False)
        c, d = np.cos(a), np.sin(a)
        x = .0300 * np.sign(c) * np.abs(c) ** .62
        y = .0225 * np.sign(d) * np.abs(d) ** .70 * (1 + .10 * np.sign(d) * 0)
        x = x * (1 + .08 * y / .0225)
        outer = np.maximum(x * s, 0) / .030
        return v3(.0385 * s, 1.6440, .149) + np.stack([x, y, -.0105 * outer ** 1.5], 1)
    for name, sides, n in (("low", 5, 24), ("high", 12, 90)):
        parts = []
        for s in (1, -1):
            parts.append(tube(rim(s, n), .0016, sides, closed=True))
            parts.append(tube(curve([(.0690 * s, 1.655, .138), (.0900 * s, 1.655, .108), (.0985 * s, 1.652, .045)], max(5, n // 6)), .0016, sides))
        parts.append(tube(curve([(.0095, 1.652, .1495), (0, 1.655, .1545), (-.0095, 1.652, .1495)], max(5, n // 8)), .0016, sides))
        out[name] = join(*parts)
    lens = []
    for s in (1, -1):
        r = rim(s, 18)
        V = np.concatenate([[r.mean(0) + v3(0, 0, .003)], r])
        i = np.arange(18)
        lens.append((V.astype(F32), np.stack([np.zeros(18, int), 1 + i, 1 + (i + 1) % 18], 1)))
    return out["low"], out["high"], join(*lens)


HOOD = [(1.36, .150, .125, 0, -.018), (1.41, .118, .108, 0, -.014), (1.46, .098, .100, 0, -.008), (1.52, .101, .108, 0, .004), (1.58, .112, .122, 0, .010), (1.65, .1175, .130, 0, .012), (1.72, .114, .126, 0, .010), (1.78, .088, .098, 0, .006), (1.815, .030, .035, 0, .004)]


def opening(P):
    x, y = P[..., 0], P[..., 1]
    up = y > 1.615
    return np.hypot(x / .0860, (y - 1.615) / np.where(up, .125, .117)) - 1


def hood(rng):
    creases = fold_set(rng, 14, 1.465, .045, .0060, .010, .5, (.6, 1.9), sag=.006) + fold_set(rng, 7, 1.56, .05, .0030, .012, 1.4, (.5, 1.1), (1.6, 4.7))

    def field(P):
        x, y, z = P[..., 0], P[..., 1], P[..., 2]
        d = loft(P, HOOD, 1, power=2.1)
        a = np.arctan2(x, z)
        d = d - folds(y, a, creases) - .0012 * fbm(P, 26, 3, 4)
        d = np.maximum(d, -(d + .011))
        d = np.maximum(d, -np.maximum(opening(P) * .09, .045 - z))
        return np.maximum(np.maximum(d, 1.375 - y), y - RIM - .030)
    shape = mesh_of(field, (-.18, 1.36, -.17), (.18, 1.83, .17), .0030)
    # Rolled hem along the opening.
    n = 150
    b = np.linspace(0, 2 * np.pi, n, endpoint=False)
    X, Y = np.sin(b) * .0860, 1.615 + np.cos(b) * np.where(np.cos(b) > 0, .125, .117)
    lo, hi = np.zeros(n), np.full(n, .2)
    for _ in range(24):
        mid = (lo + hi) / 2
        inside = loft(np.stack([X, Y, mid], 1).astype(F32), HOOD, 1, power=2.1) < -.004
        lo, hi = np.where(inside, mid, lo), np.where(inside, hi, mid)
    hem = outward(tube(np.stack([X, Y, lo], 1), .0072 * (1 + .10 * np.sin(b * 9)), 12, closed=True))
    return voxel(join(shape, hem), .0026, 1)


def helmet():
    """Bronze dome with four golden ribs, brow band, nose guard and rivets."""
    c, R = v3(0, RIM, .010), v3(.1290, .118, .1420)
    prof = np.linspace(0, np.pi / 2, 60)
    n = 220
    a = np.linspace(0, 2 * np.pi, n, endpoint=False)
    rib = np.zeros(n)
    for k in range(4):
        d = np.abs(np.mod(a - k * np.pi / 2 + np.pi, 2 * np.pi) - np.pi)
        rib = np.maximum(rib, 1 - smoothstep(.105, .125, d))
    m = len(prof)
    r = 1 + .032 * rib[:, None] * np.minimum(1, np.cos(prof) * 3)[None] ** .5 * 1.0
    dx = np.sin(a)[:, None] * np.cos(prof)[None] * r
    dz = np.cos(a)[:, None] * np.cos(prof)[None] * r
    dy = np.repeat(np.sin(prof)[None] * (1 + .0 * prof), n, 0) + .010 * rib[:, None] * np.sin(prof)[None]
    dome = (np.stack([dx, dy, dz], -1).reshape(-1, 3) * R + c).astype(F32)
    F = tris(grid(n, m, closed=True))
    if ((dome - c) * normals(dome, F)).sum() < 0:
        F = F[:, ::-1]
    parts = [shell(dome, F, .007)]
    e = np.stack([np.repeat(rib, m), np.tile(prof / prof[-1], n), np.zeros(n * m)], 1)
    ext = [np.concatenate([e, e])]
    # Brow band with two beads.
    ring = np.stack([np.sin(a) * R[0], np.full(n, RIM + .012), .010 + np.cos(a) * R[2]], 1)
    out = np.stack([np.sin(a), np.zeros(n), np.cos(a)], 1)
    for y, w, t, off, tag in ((.0, .021, .0060, .0045, 1), (.020, .0042, .0040, .0085, 2), (-.020, .0042, .0040, .0085, 2)):
        b = outward(tube(ring + v3(0, y, 0) + out * off, np.tile([w, t], (n, 1)), 14, normal=out, closed=True))
        parts.append(b)
        ext.append(np.tile([0, 0, tag / 4], (len(b[0]), 1)))
    # Nose guard: a short spike between the brows.
    guard = mesh_of(lambda P: cone(P * v3(1, 1, 1.9), v3(0, RIM + .012, .1585) * v3(1, 1, 1.9), v3(0, RIM - .036, .1600) * v3(1, 1, 1.9), .0150, .0070),
                    (-.03, RIM - .06, .13), (.03, RIM + .04, .19), .0016)
    parts.append(guard)
    ext.append(np.tile([0, 0, .5], (len(guard[0]), 1)))
    # Rivets: along the band and up the ribs; a knob on top.
    P, D = [], []
    for k in range(20):
        t = (k + .5) / 20 * 2 * np.pi
        o = v3(np.sin(t), 0, np.cos(t))
        P.append(v3(o[0] * R[0], RIM + .012, .010 + o[2] * R[2]) + o * .0100)
        D.append(o)
    for k in range(4):
        for u in (.42, .80, 1.18):
            t = k * np.pi / 2
            o = v3(np.sin(t) * np.cos(u), np.sin(u), np.cos(t) * np.cos(u))
            P.append(c + o * R * 1.036)
            D.append(o / R)
    rv = rivets(P, D, .0062, .75, 10)
    parts.append(rv)
    ext.append(np.tile([0, 0, 1.0], (len(rv[0]), 1)))
    knob = outward(lathe([(0, .030), (.007, .027), (.0095, .019), (.007, .012), (.013, .008), (.020, .003), (.020, -.004), (0, -.004)], 24))
    parts.append((knob[0] + v3(0, RIM + R[1] * 1.035, .010), knob[1]))
    ext.append(np.tile([0, 0, .5], (len(knob[0]), 1)))
    return join(*parts), np.concatenate(ext).astype(F32)


def horn():
    """Left horn: ringed, oval, sweeping outwards and up; golden ferrule with beads."""
    path = curve([(.108, RIM + .046, .006), (.160, RIM + .056, .008), (.214, RIM + .086, .014), (.246, RIM + .142, .018), (.248, RIM + .204, .012), (.226, RIM + .252, .0)], 200)
    t = np.linspace(0, 1, 200)
    r = .0385 * (1 - t) ** .72 * (1 - .06 * t) + .0012
    rings = .0016 * np.sin(t * 95 + 1.5 * np.sin(t * 13)) * (1 - smoothstep(.45, .75, t)) + .0009 * np.sin(t * 41)
    V, F = outward(tube(path, np.stack([r + rings, (r + rings) * .92], 1), 40))
    N = normals(V, F)
    e = np.concatenate([np.repeat(t, 40), [0, 1]])
    a = np.concatenate([np.tile(np.arange(40) / 40 * 2 * np.pi, 200), [0, 0]])
    V = V + N * (.0009 * np.sin(a * 11 + 3 * e) * (1 - e))[:, None]
    parts, ext = [(V.astype(F32), F)], [np.stack([e, a / 6.283, 0 * e], 1)]
    T = np.gradient(path, axis=0)
    T /= np.linalg.norm(T, axis=1, keepdims=True)
    for at, w, thick in ((8, .0105, .0052), (20, .0040, .0068), (0, .0040, .0068)):
        c, d = path[at], T[at]
        u = np.cross(d, [0, 0, 1])
        u /= np.linalg.norm(u)
        v = np.cross(d, u)
        b = np.linspace(0, 2 * np.pi, 72, endpoint=False)
        out = np.cos(b)[:, None] * u + np.sin(b)[:, None] * v
        m = outward(tube(c + out * (r[at] + .001), np.tile([w, thick], (72, 1)), 10, normal=out, closed=True))
        parts.append(m)
        ext.append(np.tile([0, 0, 1], (len(m[0]), 1)))
    return join(*parts), np.concatenate(ext).astype(F32)


SLEEVE = [(.10, .088), (.20, .092), (.30, .086), (.42, .079), (.52, .076), (.62, .070), (.665, .058), (.69, .046)]


def jacket_field(P, rng=None):
    d, s, a = coat(P, .036, SLEEVE, .795, .15, .675)
    x, y = np.abs(P[..., 0]), P[..., 1]
    b = np.arctan2(P[..., 0], P[..., 2])
    # Quilted chambers: around the body and around the sleeves.
    u1, u2 = (y - .81) / .078, (x - .145) / .074
    wob1, wob2 = .10 * np.sin(b * 3 + 1), .08 * np.sin(a * 2 + 2)
    p1, p2 = np.abs(np.sin(np.pi * (u1 + wob1))), np.abs(np.sin(np.pi * (u2 + wob2)))
    puff = (p1 ** .55) * (1 - s) + (p2 ** .55) * s
    # Gathers along the seams.
    n1 = noise(np.stack([b * 9, u1 * .8, 0 * y], -1), 1, 5) + .6 * noise(np.stack([b * 19, u1 * .8, 0 * y], -1), 1, 6)
    n2 = noise(np.stack([a * 7, u2 * .8, np.sign(P[..., 0])], -1), 1, 7) + .6 * noise(np.stack([a * 15, u2 * .8, np.sign(P[..., 0])], -1), 1, 8)
    seam = (1 - smoothstep(0, .65, p1)) * (1 - s) * n1 + (1 - smoothstep(0, .65, p2)) * s * n2
    return d - .0130 * puff + .0055 - .0038 * seam - .0035 * fbm(P, 13, 3, 12), puff


def jacket():
    def field(P):
        x, y, z = P[..., 0], P[..., 1], P[..., 2]
        d, _ = jacket_field(P)
        inner = coat(P, .022, [(a, r - .013) for a, r in SLEEVE], .60, .15, .80)[0]
        d = np.maximum(d, -inner)
        # Open front, wider towards the bottom.
        gap = .062 + .030 * smoothstep(1.35, .85, y) + .004 * np.sin(y * 45)
        d = cut(d, np.maximum(np.abs(x) - gap, .02 - z), .008)
        neck = np.hypot(x / .085, (z + .008) / .085) - 1
        return np.maximum(d, -np.maximum(neck * .08, 1.36 - y))
    return mesh_of(field, (-.70, .77, -.21), (.70, 1.54, .22), .0042)


def hoodie(rng):
    front, _ = body_folds(.9)

    def field(P):
        x, y, z = P[..., 0], P[..., 1], P[..., 2]
        d = torso(P * v3(1, 1, 1), .020, chest=.6)
        d = np.maximum(d, .775 - y)
        d = union(d, np.maximum(loft(P, [(.75, .162, .128, 0, 0), (.80, .168, .132, 0, 0), (.835, .164, .130, 0, 0)], 1, power=2.4), .765 - y), .010)
        d = d - drape(x, y, front) - .0016 * fbm(P, 18, 3, 2)
        rib = smoothstep(.832, .826, y) * .0018 * np.sin(np.arctan2(x, z) * 95)
        # Kangaroo pocket.
        pocket = np.maximum(np.abs(x) - .112 + .55 * np.maximum(y - .90, 0), np.maximum(.845 - y, y - .985))
        d = d - rib - .0045 * (1 - smoothstep(-.003, .003, pocket)) * (z > 0)
        d = np.maximum(d, y - 1.44)
        # Only what shows between the open fronts of the jacket; at the armpit it would push through.
        d = np.maximum(d, np.abs(x) - .116 - .09 * smoothstep(.87, .83, y))
        return np.maximum(d, -.03 - z)
    shape = mesh_of(field, (-.24, .75, -.05), (.24, 1.45, .22), .0038)
    cords = []
    for s in (1, -1):
        pts = curve([(.030 * s, 1.425, .122), (.036 * s, 1.36, .150), (.034 * s, 1.26, .163), (.040 * s, 1.16, .160)], 60)
        cords.append(outward(tube(pts + v3(0, 0, .004), .0036 + .0007 * np.sin(np.arange(60) * 1.9), 8)))
        cords.append(outward(tube(curve([pts[-1] + v3(0, .002, .004), pts[-1] + v3(0, -.024, .004)], 8), .0050, 10)))
    return join(shape, *cords)


def mantle(rng):
    """Fur over shoulders and neck: three rows of overlapping tufts."""
    base = mesh_of(lambda P: np.maximum(np.maximum(shoulders(P, .054, .116), -shoulders(P, .036, .094)), np.maximum(np.maximum(1.355 + .075 * smoothstep(.11, .19, np.abs(P[..., 0])) - P[..., 1], np.abs(P[..., 0]) - .235),
                                                      np.maximum(-np.maximum(np.abs(P[..., 0]) - .050, .04 - P[..., 2]), -np.maximum(np.hypot(P[..., 0] / .088, (P[..., 2] + .004) / .088) * .088 - .088, 1.40 - P[..., 1])))), (-.27, 1.33, -.2), (.27, 1.56, .2), .006)
    base = np.asarray(base[0]), base[1]
    V, F = base
    N = normals(V, F)
    d = shoulders(V, .054, .116)
    # Open at the front: the hoodie and its cords stay visible.
    ok = np.nonzero((d > -.006) & (np.hypot(V[:, 0], V[:, 2]) > .098 + .030 * smoothstep(1.44, 1.48, V[:, 1])) & (N[:, 1] > -.4))[0]
    locks = []
    for i in ok[scatter(V[ok], .0138, rng, 1300)]:
        p, n = V[i], N[i]
        g = v3(np.sign(p[0]) * (.30 + .9 * abs(p[0]) / .2), -1.0, .35 * np.sign(p[2]) * abs(p[2]) / .1) + rng.normal(size=3) * .20
        g = g - n * (g @ n)
        g /= np.linalg.norm(g)
        L = rng.uniform(.044, .078)
        locks.append(lock([p - n * .004, p + n * .013 + g * L * .45, p + n * rng.uniform(.004, .011) + g * L], rng.uniform(.0078, .0115), .55, 13, 7, n, .03, .75))
    return human.fuse(locks, base, .0025, 1)


def bag():
    """Belt bag worn across: soft body, flap with a rune patch, zipper, strap clips."""
    rot = rotation(z=-24)
    c = v3(.070, 1.035, .188)

    def local(P):
        return (P - c) @ rot

    def f(P):
        q = local(P)
        bend = q[..., 2] + 2.2 * q[..., 0] ** 2
        q = np.stack([q[..., 0], q[..., 1], bend], -1)
        d = np.linalg.norm(np.maximum(np.abs(q) - v3(.066, .030, .012), 0), axis=-1) - .024
        pocket = np.linalg.norm(np.maximum(np.abs(q - v3(0, -.010, .020)) - v3(.054, .020, .006), 0), axis=-1) - .017
        d = union(d, pocket, .004)
        zip_ = np.maximum(np.abs(q[..., 1] - .022) - .0045, np.maximum(np.abs(q[..., 0]) - .070, -q[..., 2]))
        d = d + .0025 * (zip_ < 0) - .0012 * fbm(P, 45, 3, 4)
        ends = np.minimum(box(q, (.094, .004, 0), (.012, .013, .005), .004), box(q, (-.094, .004, 0), (.012, .013, .005), .004))
        return union(d, ends, .004)
    V, F = mesh_of(f, (-.06, .92, .10), (.20, 1.15, .27), .0024)
    q = local(V)
    e = np.stack([q[:, 0] * 5 + .5, q[:, 1] * 5 + .5, (q[:, 2] + 2.2 * q[:, 0] ** 2) * 5 + .5], 1)
    return (V, F), e.astype(F32)


def strap(n=130, sides=10):
    pts = [(.000, 1.072, .192), (-.030, 1.098, .186), (-.075, 1.20, .19), (-.105, 1.34, .14), (-.100, 1.475, .02), (-.070, 1.42, -.12), (.03, 1.24, -.18), (.13, 1.06, -.15), (.19, .985, -.02), (.182, .985, .10), (.160, .990, .165), (.135, 1.004, .186)]
    path = curve(pts, n)
    for _ in range(8):
        P = path.astype(F32)
        fn = lambda X: jacket_field(X)[0]
        d = fn(P) - .0045
        g = np.stack([fn(P + v3(*(np.eye(3)[i] * .005))) - fn(P - v3(*(np.eye(3)[i] * .005))) for i in range(3)], 1)
        g /= np.maximum(np.linalg.norm(g, axis=1, keepdims=True), 1e-6)
        inner = smoothstep(0, .09, np.arange(n) / n) * smoothstep(1, .92, np.arange(n) / n)
        path = path - g * (d * inner)[:, None]
    from scipy.ndimage import gaussian_filter1d
    path = gaussian_filter1d(path, 3, axis=0, mode="nearest")
    for _ in range(4):
        # Smoothing may cut through the chambers: out again.
        path = path + g * (np.maximum(.0040 - fn(path.astype(F32)), 0) * inner)[:, None]
    return outward(tube(path, np.tile([.0165, .0032], (n, 1)), sides, normal=g))


def cargo(P, d):
    """Pockets on the outer thighs."""
    q = np.stack([np.abs(P[..., 0]), P[..., 1], P[..., 2]], -1)
    b = box(q, (.196, .640, .004), (.020, .066, .060), .012, rotation(z=3))
    flap = box(q, (.201, .692, .004), (.021, .022, .064), .008, rotation(z=3))
    return union(union(d, b, .006), flap, .003)


RADII = [(.27, .058), (.34, .068), (.385, .083), (.43, .094), (.49, .086), (.60, .095), (.72, .100), (.82, .097), (.92, .090)]


def wraps():
    """Leather bands wound around the shin with a fur edge below the knee and crossed cords."""
    def f(P):
        d, a = leg(P, [(.118, .056), (.20, .064), (.30, .073), (.385, .079), (.41, .078)], 2.0)
        turn = np.mod(P[..., 1] / .036 - a / (2 * np.pi), 1)
        d = d - .0060 * (1 - turn) ** .7 - .0012 * fbm(P, 40, 3, 3)
        return d
    V, F = mesh_of(f, (.03, .10, -.11), (.22, .42, .11), .0026)
    cords = []
    for k in range(2):
        for s in (1, -1):
            t = np.linspace(0, 1, 170)
            y = .135 + .25 * t
            ang = s * (t * 2.0 * np.pi * 1.5) + k * np.pi
            x0, z0 = leg_line(y)
            r = np.interp(y, [.118, .20, .30, .385, .41], [.056, .064, .073, .079, .078]) + .0075
            cords.append(outward(tube(np.stack([x0 + np.sin(ang) * r, y, z0 + np.cos(ang) * r * 1.05], 1), .0036, 8)))
    e = np.zeros((len(V), 3))
    c = join(*cords)
    return join((V, F), c), np.concatenate([e, np.tile([1, 0, 0], (len(c[0]), 1))]).astype(F32)


def furcuff(rng):
    """Fur ring on top of the leg wraps."""
    locks = []
    for row, y0 in enumerate((.400, .383)):
        for k in range(26):
            a = (k + .5 * row) / 26 * 2 * np.pi + rng.normal() * .05
            x0, z0 = leg_line(np.array(y0))
            o = v3(np.sin(a), 0, np.cos(a) * 1.05)
            p = v3(x0, y0, z0) + o * .080
            L = rng.uniform(.030, .044)
            g = v3(0, -1, 0) + rng.normal(size=3) * .15
            locks.append(lock([p - o * .004, p + o * .013 + g * L * .4, p + o * .008 + g * L], .0105, .55, 11, 7, o, .04, .75))
    ring = around(lambda P: leg(P, [(.3, .080), (.45, .080)], 2.0)[0], .397, 60, (.125, 0))[0]
    base = outward(tube(ring, np.tile([.014, .008], (60, 1)), 10, closed=True))
    return human.fuse(locks, base, .0026, 1)


def build():
    rng = np.random.default_rng(11)
    fig = Figure("wikinger", 2048)
    head = human.Head(shape=face, eyes=1.08)
    fig.head = head
    big = lambda m: (enlarge(m[0], HEAD), m[1])
    lowV, lowF, uv = head.low()
    # Under the helmet nothing of the skull is needed.
    keep = (lowV[lowF][..., 1] < 1.745).any(1) & ((lowV[lowF][..., 2] > .0).any(1))
    fig.add("head", big(head.high(2)), (enlarge(lowV, HEAD), lowF[keep], uv.reshape(-1, 3, 2)[keep].reshape(-1, 2)), body, 1.8, cage=.006)
    fig.add("eyes", big((head.eyes, head.eyeF)), big((head.eyes, head.eyeF)), rigid("Head"), 2.6)
    fig.add("brows", big((head.brows, head.browF)), big((head.brows, head.browF)), rigid("Head"), 1.8)
    b, be = beard(head, rng)
    fig.add("beard", big(b), 2300, rigid("Head"), 1.3, extra=be, seams=80, cage=.006)
    low, high, lens = glasses()
    fig.add("frames", big(high), big(low), rigid("Head"), .9, cage=.004)
    fig.add("lenses", big(lens), big(lens), rigid("Head"), .1, material="glass")
    fig.add("hood", big(hood(rng)), 1900, lambda V: body(V, arm=(.2, .4)), 1.0)
    h, he = helmet()
    fig.add("helmet", big(h), 2700, rigid("Head"), 1.15, extra=he)
    o, oe = horn()
    fig.add("horn", big(o), 1100, rigid("Head"), 1.1, extra=oe, mirror=True)

    fig.add("jacket", jacket(), 5500, lambda V: body(V, arm=(.14, .27), hem=.45), .85)
    fig.add("hoodie", hoodie(rng), 1200, lambda V: body(V, hem=.45), .9)
    m, me = mantle(rng)
    fig.add("mantle", m, 4100, lambda V: body(V, arm=(.15, .32)), .75, extra=me, seams=80)
    g, ge = bag()
    fig.add("bag", g, 900, lambda V: body(V, arm=(.3, .4)), 1.25, extra=ge)
    fig.add("strap", strap(), strap(60, 6), lambda V: body(V, arm=(.3, .5), hem=.45), .8)

    fig.add("trousers", trousers(RADII, rng, blouse=.435, extra=cargo, knee=1.2), 2800, body, .85)
    w, we = wraps()
    fig.add("wraps", w, 1300, body, .9, extra=we, mirror=True)
    c, ce = furcuff(rng)
    fig.add("furcuff", c, 1100, rigid("LowerLegL"), .7, extra=ce, mirror=True, seams=80)
    up = mesh_of(lambda P: sneaker(P)[0], (.04, 0, -.13), (.24, .17, .24), .0026)
    fig.add("shoe", up, 1300, body, 1.0, mirror=True)
    so = mesh_of(lambda P: sneaker(P)[1], (.04, -.01, -.13), (.24, .07, .24), .0026)
    fig.add("sole", so, 600, body, .8, mirror=True)
    la = laces(lambda P: sneaker(P)[0], [.020, .043, .066, .089, .110])
    fig.add("laces", la, 420, body, .8, mirror=True)
    lo, hi, W = human.fists(1.26, sleeve=.645)
    fig.add("fist", hi, lo, W_of(lo, W), 1.35, cage=.006, mirror=True)
    return fig


CLAY = (((0, 3, .95, 3.7), (35, 3, .95, 3.7), (180, 3, .95, 3.7), (-60, 3, .95, 3.7), (18, 0, 1.6, 1.35)), (440, 640))
COLORS = dict(head=0xcf9470, eyes=0xffffff, brows=0x2e1d12, beard=0x3a2617, frames=0xb9bec4, lenses=0xffffff, hood=0xe9dfc6, helmet=0x8a5a2a, horn=0xe6dcc0, jacket=0x8a62c4, hoodie=0xe9dfc6, mantle=0x7c6248, bag=0x6a4552, strap=0x2a2a2e,
              trousers=0xb8a27c, wraps=0x6a4022, furcuff=0x7c6248, shoe=0xf0efea, sole=0xd9d6cc, laces=0xffffff, fist=0xcf9470)


# ---- painting --------------------------------------------------------------------------------

PURPLE, CREAM, SAND, BROWN = 0x8f63cf, 0xeadfc4, 0xb79e74, 0x6b4023


def rune(x, y, size, kind):
    """Mask of an angular rune in its own frame (metres)."""
    # Only the signs for M, A and X: several other runes are burdened politically.
    strokes = {"ansuz": [(-.2, -.5, -.2, .5), (-.2, .5, .25, .22), (-.2, .15, .25, -.13)], "gebo": [(-.32, -.5, .32, .5), (.32, -.5, -.32, .5)],
               "mannaz": [(-.28, -.5, -.28, .5), (.28, -.5, .28, .5), (-.28, .5, .28, .1), (.28, .5, -.28, .1)]}[kind]
    d = np.full_like(x, 9)
    for x0, y0, x1, y1 in strokes:
        a, b = np.array([x0, y0]) * size, np.array([x1, y1]) * size
        t = np.clip(((x - a[0]) * (b - a)[0] + (y - a[1]) * (b - a)[1]) / ((b - a) @ (b - a)), 0, 1)
        d = np.minimum(d, np.hypot(x - a[0] - t * (b - a)[0], y - a[1] - t * (b - a)[1]))
    return 1 - smoothstep(size * .065, size * .10, d)


def paint_fur(layer, dark, mid, tip):
    u, v, r = layer.E.T
    layer.fill(dark, .92, 0)
    layer.fill(mid, mask=smoothstep(.05, .55, v))
    layer.fill(tip, mask=smoothstep(.55, 1.0, v) * (.45 + .55 * r))
    s = np.sin(u * 21 + r * 50) * .6 + .4 * np.sin(u * 47 + r * 90)
    layer.shade(1 + .22 * s).relief(.0006 * s)
    layer.shade(.82 + .36 * r)
    return layer.form(dark=.40, bright=1.25, cavity=.5)


def at_head(layer):
    layer.P = (layer.P - P0) / HEAD + P0
    layer.x, layer.y, layer.z = layer.P.T
    return layer


def paint(fig, path):
    c, head = Canvas(fig), fig.head
    human.paint_skin(at_head(c.on("head")), head, 0xd39c78, lips=0xb06657, stubble=0x3b2718, stubble_amount=.55, moustache=1.0)
    human.paint_eyes(at_head(c.on("eyes")), head, iris=0x6b4a2c, ring=0x23150c)
    b = c.on("brows")
    b.fill(0x2f1d12, .8, 0).shade(1 + .3 * np.sin((b.x * .5 + b.y) * 2600)).relief(.0003 * np.sin((b.x * .5 + b.y) * 2600))
    human.paint_hair(c.on("beard"), 0x3a2414, 0x7c5231, root=.6, strands=14, depth=.0003)
    c.on("frames").steel(0xb8bfc6, .2, .6)

    h = at_head(c.on("hood"))
    h.cloth(CREAM, 850, .00009, vary=.10)
    d = opening(h.P)
    st = stitches(np.arctan2(h.x, h.y - 1.615) * .11, d * .1 - .019, .010, .6, .0022) * (h.z > .02)
    h.fill(0xb7a67f, mask=st).relief(.0005 * st)
    h.form(dark=.42, cavity=.7)

    m = c.on("helmet")
    m.gold(0x8d5320, .38, .45, hammered=.0007, tarnish=.75, seed=9)
    rib, t, tag = m.E.T
    band, bead = bump(tag, .25, .06), smoothstep(.40, .45, tag)
    g = np.clip(smoothstep(.45, .55, rib) * (tag < .1) + band + bead, 0, 1)
    m.fill(0xdb9d30, .30, .52, g)
    m.shade(1 - .42 * bump(m.N[:, 1], -.12, .3), g)
    m.fill(0xffe39a, mask=.40 * smoothstep(.2, .95, m.N[:, 1]) * g)
    m.fill(0xfff1c0, mask=g * np.clip(m.cur * 6, 0, .6))
    m.fill(0x43210a, .7, .2, g * np.clip(np.clip(-m.cur * 6, 0, 1) + (1 - smoothstep(.15, .7, m.ao)), 0, 1) * .6)
    # Runes engraved around the band.
    hx = at_head(c.on("helmet"))
    ang = np.arctan2(hx.x, hx.z - .010)
    k = np.floor(ang / (2 * np.pi) * 20 + .5)
    u = (ang - k / 20 * 2 * np.pi) * .135
    names = ["mannaz", "ansuz", "gebo"]
    for j, name in enumerate(names):
        r = rune(u, hx.y - RIM - .0125, .022, name) * (np.mod(k + 10, 4) == j) * band
        hx.fill(0x2d1405, .8, .1, r).relief(-.0011 * r)
    o = c.on("horn")
    t, a, tag = o.E.T
    o.fill(0xeadbb6, .42, 0)
    o.fill(0xcaa877, mask=smoothstep(.30, .05, t) * .7)
    o.fill(0x4a3626, mask=smoothstep(.70, .97, t) * .9)
    s = np.sin(t * 95 + 1.5 * np.sin(t * 13))
    o.shade(1 + .12 * s * (t < .7)).shade(1 + .16 * fbm(np.stack([a * 60, t * 5, 0 * t], -1), 1, 3, 3))
    crack = line(noise(np.stack([a * 40, t * 6, 0 * t], -1), 1, 9), .05, .02) * (t < .8)
    o.fill(0x6b5236, mask=.45 * crack).relief(-.0004 * crack)
    o.form(dark=.45, cavity=.7)
    o.fill(0xdb9d30, .28, .55, tag)
    o.shade(1 - .45 * bump(o.N[:, 1], -.12, .3), tag)
    o.fill(0xffe39a, mask=.45 * smoothstep(.2, .95, o.N[:, 1]) * tag)

    j = c.on("jacket")
    j.fill(PURPLE, .52, 0)
    j.shade(1 + .10 * fbm(j.P, 8, 3, 1))
    j.fill(0xb592ea, mask=.30 * smoothstep(.2, .95, j.N[:, 1]))
    j.relief(.00010 * (np.sin(j.x * 2600) + np.sin(j.y * 2600)))
    # Black zipper tape along the opening, purple-grey inside.
    gap = .062 + .030 * smoothstep(1.35, .85, j.y) + .004 * np.sin(j.y * 45)
    tape = (1 - smoothstep(.0045, .0075, np.abs(np.abs(j.x) - gap))) * (j.z > .03) * (np.abs(j.x) < .11)
    j.fill(0x24202c, .7, 0, tape)
    teeth = smoothstep(.2, .6, np.sin(j.y * 950)) * line(np.abs(j.x) - gap - .001, .004) * (j.z > .03)
    j.fill(0xd2d6dc, .3, .5, teeth * tape)
    cuff = smoothstep(.640, .646, np.abs(j.x))
    a_ = np.arctan2(j.z, j.y - 1.415)
    j.fill(0x4d3380, .85, 0, cuff).shade(1 + .3 * np.sin(a_ * 60), cuff).relief(.0009 * np.sin(a_ * 60), cuff)
    j.form(dark=.36, bright=1.28, cavity=.75, tint=(1, .94, 1.0))
    f = c.on("hoodie")
    f.cloth(CREAM, 850, .00009, vary=.10)
    rib = smoothstep(.832, .826, f.y)
    f.shade(1 + .18 * np.sin(np.arctan2(f.x, f.z) * 95), rib)
    f.form(dark=.42, cavity=.8)
    paint_fur(c.on("mantle"), 0x3c2a1c, 0x86684a, 0xd9c19a)
    paint_fur(c.on("furcuff"), 0x3c2a1c, 0x86684a, 0xd9c19a)
    q = c.on("bag")
    q.leather(0x74465a, seed=17, wear=.45)
    qx, qy, qz = ((q.E - .5) / 5).T
    zip_ = line(qy - .022, .008, .001) * (np.abs(qx) < .070) * (qz > -.01)
    q.fill(0x1f1a20, .7, 0, zip_)
    q.fill(0xc9ced4, .3, .5, zip_ * smoothstep(.1, .5, np.sin(qx * 1300)) * line(qy - .022, .0035))
    patch = (1 - smoothstep(.0185, .0195, np.maximum(np.abs(qx), np.abs(qy + .010)))) * (qz > .02)
    q.fill(0xdb9d30, .4, .4, patch)
    q.fill(0x3a1d2a, .7, 0, patch * line(np.maximum(np.abs(qx), np.abs(qy + .010)) - .0168, .0016))
    r = rune(qx, qy + .010, .026, "mannaz") * (qz > .02)
    q.fill(0x3a1d2a, .7, 0, r).relief(-.0008 * r)
    st = stitches(qx + qy, np.maximum(np.abs(qx) - .056, np.abs(qy + .010) - .024) - .006, .008, .6, .0018) * (qz > .02)
    q.fill(0xd9b9c4, mask=st * .8)
    s = c.on("strap")
    s.fill(0x2c2a31, .8, 0).shade(1 + .25 * np.sin((s.x + s.y) * 1500)).relief(.0003 * np.sin((s.x + s.y) * 1500)).form(dark=.5)

    t = c.on("trousers")
    t.cloth(SAND, 800, .00010, vary=.14)
    for z0 in (.036, -.036):
        pass
    ax = np.abs(t.x)
    pocket = np.maximum(np.abs(t.z - .004) - .060, np.abs(t.y - .640) - .066)
    st = stitches(t.y + t.z, pocket + .007, .009, .6, .0018) * (ax > .185)
    flap = np.maximum(np.abs(t.z - .004) - .064, np.abs(t.y - .692) - .022)
    st = np.maximum(st, stitches(t.y + t.z, flap + .006, .009, .6, .0018) * (ax > .185))
    seam = stitches(t.y, t.z - .002, .009, .6, .0018) * (ax > .15) * (pocket > .004)
    t.fill(0x6f5c3b, mask=.8 * np.maximum(st, seam)).relief(-.0004 * np.maximum(st, seam))
    t.fill(0x8d7650, mask=.45 * smoothstep(.42, .52, t.y) * (1 - smoothstep(.52, .60, t.y)) * smoothstep(0, .05, t.z))
    t.form(dark=.38, bright=1.25, cavity=.85)
    w = c.on("wraps")
    w.leather(BROWN, seed=23, wear=.6)
    cord = w.E[:, 0]
    w.fill(0xc7a469, .8, 0, cord).shade(1 + .3 * np.sin((w.y * 1.0 + w.x) * 900), cord)
    w.form(dark=.6).dirt(0x8a7558, .3, .22)
    for n in ("shoe", "sole", "laces"):
        s = c.on(n)
        s.fill(0xf1efe9 if n != "sole" else 0xe4dfd2, .55, 0)
        if n == "shoe":
            s.shade(1 + .04 * fbm(s.P, 40, 3, 2))
            swoosh = line(s.y - (.052 + .32 * (s.z + .02) * (s.z > -.02) - .10 * (s.z + .02)), .013, .0008) * (s.z > -.065) * (s.z < .085) * (np.abs(np.abs(s.x) - .137) > .025)
            s.fill(PURPLE, .5, 0, swoosh)
            heel = smoothstep(-.058, -.064, s.z + .25 * (s.y - .06))
            s.fill(0x6f49ad, .5, 0, heel * (s.y < .125))
            d1, _, _ = cells(s.P, 330, 4)
            s.relief(-.00025 * (1 - smoothstep(.15, .35, d1)) * (s.z > .10))
        if n == "sole":
            s.fill(0x7a52b8, .6, 0, line(s.y - .017, .006, .0008))
        s.form(dark=.42, bright=1.06, cavity=.6).dirt(0x9a8a6c, .28, .07)
    k = c.on("fist")
    k.fill(0xd39c78, .55, 0)
    k.shade(1 + .06 * fbm(k.P, 40, 3, 2))
    k.fill(0xc4604c, mask=.28 * smoothstep(.79, .82, np.abs(k.x)))
    # Fingerless leather gloves.
    glove = 1 - smoothstep(.778, .781, np.abs(k.x) + .10 * (k.y - 1.41))
    k.fill(0x5a3318, .62, 0, glove).relief(.0012 * glove)
    d1, d2, _ = cells(k.P, 260, 2)
    k.relief(-.0003 * (1 - smoothstep(0, .22, d2 - d1)), glove)
    edge = line(np.abs(k.x) + .10 * (k.y - 1.41) - .774, .0022)
    k.fill(0xd8b878, mask=edge * smoothstep(0, .4, np.sin((k.y + k.z) * 700)) * .8)
    k.form(dark=.40, cavity=.7, tint=(1, .86, .8))
    return fig.export(c, path, extras={"figure": "Wikinger Max"}, double=True)
