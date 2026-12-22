"""
TheGoldenSchmidt as the smith of the sun: own sculpture on the Max skeleton. Golden arms, layered
sun pauldron and a glowing forge gauntlet on the right, cape on the left. Face and hands start from
Quaternius' base man (CC0); everything else is built here.

  python build.py schmidt [--clay|--paint]
"""
import numpy as np
import human
from forge import Figure, body, clay, mix, rigid, swap
from anatomy import B, BONES
from garments import (ELBOW, WRIST, around, arm_axis, boot, chain, cone, curve, cut, drape, ellipsoid, fold_set, folds, grid, join, loft, mesh_of,
                      leg, muscles, normals, outward, ring_band, rivets, shell, smooth, smoothstep, torso, trousers, tube, union, v3, voxel, fbm, leg_line)
from paint import Canvas, line, rgb, stitches
from shapes import F32, bump, cells, flip, lathe, move, nearest, noise, rotation, tris
from human import enlarge, lock, scatter

HEAD = 1.13
EXTRA = [("PauldronR", "ShoulderR", (-.201, 1.417, 0), {"follow": {"bone": "UpperArmR", "share": .5}})]
CAPE_X, CAPE_Y = (.215, .02, -.175), (1.40, 1.13, .86, .60)
EXTRA += [(f"Cape{c}{r}", "UpperChest" if r == 0 else f"Cape{c}{r - 1}", (CAPE_X[c] * (1 + .12 * r), CAPE_Y[r], -.125 - .035 * r), None) for c in range(3) for r in range(4)]
INDEX = {n: i for i, n in enumerate(BONES + [e[0] for e in EXTRA])}


def only_bone(name):
    def f(V):
        w = np.zeros((len(V), len(INDEX)), F32)
        w[:, INDEX[name]] = 1
        return w
    return f


# ---- head ------------------------------------------------------------------------------------

def face(V):
    """Stronger jaw and chin, fuller cheeks, straight nose, a hint of a grin on his left."""
    V = human.swell(V, (.052, 1.545, .075), (.035, .035, .05), (1.13, 1.04, 1.03))
    V = human.pull(V, (0, 1.520, .13), (.026, .020, .035), (0, -.004, .006), False)
    V = human.pull(V, (.054, 1.612, .095), (.024, .020, .035), (.003, .001, .005))
    V = human.pull(V, (0, 1.640, .15), (.013, .028, .03), (0, 0, .0025), False)
    # Brows a little calmer than the grim source.
    V = human.pull(V, (.020, 1.674, .13), (.022, .012, .03), (0, .0020, 0))
    c = v3(.030, 1.561, .135)
    w = np.exp(-(((V - c) / v3(.014, .012, .03)) ** 2).sum(1))
    return V + w[:, None] * v3(.0015, .0032, -.0005)


def hair(head, rng):
    """Swept-up spikes: long in front and on top, short and lying close at the sides."""
    V, F = head.high(1)
    N = normals(V, F)
    x, y, z = V.T
    az = np.arctan2(np.abs(x), z)
    # Hairline: high forehead, temple, around the ear, nape.
    line_ = np.interp(az, [0, .45, .75, 1.05, 1.28, 1.42, 1.75, 1.98, 2.4, np.pi], [1.722, 1.727, 1.722, 1.692, 1.655, 1.676, 1.682, 1.630, 1.588, 1.580])
    scalp = y > line_
    keep = scalp[F].all(1)
    used = np.unique(F[keep])
    back = np.full(len(V), -1)
    back[used] = np.arange(len(used))
    top = smoothstep(1.70, 1.755, y)
    base = shell(V[used] + N[used] * (.0035 + .0045 * top[used])[:, None], back[F[keep]], .010)
    locks = []
    tops, sides = used[top[used] > .35], used[top[used] <= .35]
    roots = np.concatenate([tops[scatter(V[tops], .0125, rng)], sides[scatter(V[sides], .0095, rng)]])
    for i in roots:
        p, n = V[i], N[i]
        t, front = top[i], smoothstep(.03, .10, p[2])
        side = smoothstep(.45, .9, abs(n[0]))
        r = rng.normal(size=3)
        # Direction: up, in front slightly forward then back; the crown lies back; sides back and down.
        up = v3(.35 * n[0] + .15 * r[0], 1, .30 * front - .55 * (1 - front) + .12 * r[2])
        flat = v3(.10 * n[0], -.55 + .22 * r[1], -1)
        flat = flat - n * (flat @ n)
        g = up * t + flat * (1 - t)
        g = g / np.linalg.norm(g)
        length = (.036 + .038 * front + .020 * rng.random()) * t + (.030 + .010 * rng.random()) * (1 - t)
        sweep = v3(.25 * np.sign(p[0] + .012) * abs(n[0]) + .10 * r[0], .15, -.55 if front > .4 else -.35) * t
        a = p - n * .003
        mid = p + n * (.006 + .008 * t) + g * length * .45
        end = p + n * .004 * t + g * length + sweep * length * .55
        if t < .4:
            # Close to the head: the tip follows the skull.
            mid = p + n * .0050 + g * length * .5
            end = p + g * length
            j = np.argmin(((V - end) ** 2).sum(1))
            end = V[j] + N[j] * .0035
        width = (.0088 + .0055 * rng.random()) * t + (.0050 + .0020 * rng.random()) * (1 - t)
        locks.append(lock([a, mid, end], width, .42 + .28 * t, normal=n, tip=.04, root=.75))
    return human.fuse(locks, base, .0016, 1)


def glasses(head):
    """Round golden frames with bridge and temples; returns light and dense frames and the glass discs."""
    out = {}
    for name, sides, n in (("low", 5, 26), ("high", 14, 90)):
        parts = []
        for s in (1, -1):
            c = v3(.0405 * s, 1.6455, .147)
            a = np.linspace(0, 2 * np.pi, n, endpoint=False)
            ring = c + np.stack([np.cos(a) * .0305, np.sin(a) * .0275, -.010 * np.abs(np.cos(a)) * (np.sign(np.cos(a)) == s) - .002], 1)
            parts.append(tube(ring, .0021, sides, closed=True))
            parts.append(tube(curve([(.0705 * s, 1.650, .135), (.090 * s, 1.653, .108), (.0995 * s, 1.652, .040), (.1010 * s, 1.640, .012)], max(6, n // 5)), .0019, sides))
        parts.append(tube(curve([(.0115, 1.650, .1475), (0, 1.6535, .1535), (-.0115, 1.650, .1475)], max(5, n // 8)), .0020, sides))
        out[name] = join(*parts)
    lens = []
    for s in (1, -1):
        c = v3(.0405 * s, 1.6455, .1475)
        a = np.linspace(0, 2 * np.pi, 18, endpoint=False)
        V = np.concatenate([[c + v3(0, 0, .0035)], c + np.stack([np.cos(a) * .0300, np.sin(a) * .0270, -.010 * np.abs(np.cos(a)) * (np.sign(np.cos(a)) == s) - .002], 1)])
        i = np.arange(18)
        lens.append((V.astype(F32), np.stack([np.zeros(18, int), 1 + i, 1 + (i + 1) % 18], 1)))
    return out["low"], out["high"], join(*lens)


# ---- armour ----------------------------------------------------------------------------------

AXIS, OUT, FRONT = v3(.50, .866, 0), v3(.866, -.50, 0), v3(0, 0, 1)
JOINT_L = v3(.201, 1.417, 0)


def dome(theta, phi, r):
    """Point of the shoulder dome: theta from its pole (up and outwards), phi 0 = outwards."""
    t, p, r = np.broadcast_arrays(theta, phi, r)
    d = np.cos(t)[..., None] * AXIS + np.sin(t)[..., None] * (np.cos(p)[..., None] * OUT + np.sin(p)[..., None] * FRONT)
    return JOINT_L + d * v3(1.0, 1.0, 1.06) * r[..., None]


def lame(t0, t1, r0, r1, reach, spikes, spike, n=220, m=36, thick=.006, closed=False, rim=.0035):
    """One curved plate; its lower edge runs out into `spikes` pointed rays."""
    phi = np.linspace(-reach, reach, n, endpoint=not closed)
    s = np.linspace(0, 1, m)
    saw = np.abs(((phi / (2 * reach) + .5) * spikes) % 1 * 2 - 1)
    edge = t1 + spike * (1 - saw) ** 1.25
    T = t0 + (edge[:, None] - t0) * s[None]
    R = r0 + (r1 - r0) * s[None] + .004 * np.sin(np.pi * s[None])
    # Raised rim along the edge and a ridge down every ray.
    R = R + rim * smoothstep(.86, .93, s[None])
    R = R + .0045 * (1 - saw)[:, None] ** 2 * smoothstep(.15, .7, s[None])
    V = dome(T, phi[:, None], R).reshape(-1, 3)
    F = tris(grid(n, m, closed=closed))
    mesh = shell(V, F, thick)
    N = normals(V, F)
    if ((V - JOINT_L) * N).sum() < 0:
        mesh = shell(V, F[:, ::-1], thick)
    ext = np.stack([np.tile(s, n), np.repeat(1 - saw, m), np.zeros(n * m)], 1)
    return mesh, np.concatenate([ext, ext + [0, 0, 1]])


def pauldron():
    """Three layers of rays and a sun boss, on the left shoulder; flipped to the right by the caller."""
    parts, ext, tag = [], [], 0
    deg = np.pi / 180
    for (mesh, e), k in ((lame(74 * deg, 112 * deg, .097, .106, 1.75, 7, 9 * deg), 0), (lame(44 * deg, 80 * deg, .104, .110, 1.95, 9, 9 * deg), 1),
                         (lame(4 * deg, 48 * deg, .106, .113, np.pi, 12, 9 * deg, closed=True), 2)):
        parts.append(mesh)
        e = e.copy()
        e[:, 2] = k / 4 + e[:, 2] * .0
        ext.append(e)
    # Boss: stepped disc with a domed heart.
    prof = [(0, .020), (.010, .0185), (.017, .013), (.019, .009), (.024, .010), (.028, .008), (.031, .003), (.031, -.004), (0, -.004)]
    V, F = outward(lathe(prof, 40))
    basis = np.stack([OUT, AXIS, np.cross(OUT, AXIS)], 1)
    boss = (V @ basis.T + JOINT_L + AXIS * .110).astype(F32), F
    parts.append(boss)
    ext.append(np.tile([0, 0, .9], (len(V), 1)))
    return join(*parts), np.concatenate(ext).astype(F32)


def gauntlet():
    """Forge gauntlet for the left arm: flared cuff of five plates, elbow guard and rivets."""
    parts, ext = [], []
    n = 72
    a = np.linspace(0, 2 * np.pi, n, endpoint=False)
    for k in range(5):
        x0, x1 = .692 - .046 * k, .692 - .046 * k - .040
        r0, r1 = .053 + .0052 * k, .0590 + .0062 * k
        s = np.linspace(0, 1, 26)
        X = x0 + (x1 - x0) * s
        R = r0 + (r1 - r0) * s + .0035 * smoothstep(.72, .86, s) + .0012 * np.sin(np.pi * s)
        cy, cz = arm_axis(X)
        # Pointed towards the elbow on the outer (upper) side.
        point = .030 * np.maximum(np.cos(a), 0)[:, None] ** 3 * (k == 4)
        V = np.stack([X[None] - point * s[None], cy[None] + np.cos(a)[:, None] * R[None] * 1.02, cz[None] + np.sin(a)[:, None] * R[None]], -1).reshape(-1, 3)
        F = tris(grid(n, len(s), closed=True))
        V = V.astype(F32)
        c = np.stack([V[:, 0], np.interp(V[:, 0], X[::-1], cy[::-1]), np.interp(V[:, 0], X[::-1], cz[::-1])], 1)
        if ((V - c) * normals(V, F)).sum() < 0:
            F = F[:, ::-1]
        parts.append(shell(V, F, .006))
        e = np.stack([np.tile(s, n), np.repeat(a / (2 * np.pi), len(s)), np.full(n * len(s), (k + 1) / 8)], 1)
        ext.append(np.concatenate([e, e]))
    # Inner sleeve: glows in the gaps between the plates.
    sleeve = outward(tube([(x, 1.414, .003) for x in np.linspace(.466, .694, 40)], np.linspace(.0685, .0475, 40), 64))
    parts.append(sleeve)
    ext.append(np.tile([0, 0, 0], (len(sleeve[0]), 1)))
    # Rivets on each plate.
    P, D = [], []
    for k in range(5):
        x = .690 - .046 * k - .010
        cy, cz = arm_axis(np.array(x))
        for ang in np.arange(8) * np.pi / 4 + np.pi / 8:
            d = v3(0, np.cos(ang), np.sin(ang))
            P.append(v3(x, cy, cz) + d * (.052 + .0053 * k))
            D.append(d)
    r = rivets(P, D, .0052, .8)
    parts.append(r)
    ext.append(np.tile([0, 0, .9], (len(r[0]), 1)))
    return join(*parts), np.concatenate(ext).astype(F32)


def knuckle_plate(fist):
    """Armour over the back of the left fist: plate with four studs over the knuckles and finger lames."""
    V, F = fist
    lo, hi = V.min(0), V.max(0)
    c = v3(.775, 1.412, .012)

    def field(P):
        # Shell around the back of the hand, taken from the fist itself.
        return None
    return c


def fist_armour(fist):
    """Plates grown from the fist's own surface: back of the hand and the finger rows, by offset and cut."""
    from scipy.spatial import cKDTree
    V, F = fist
    N = normals(V, F)
    tree = cKDTree(V)

    def hand(P):
        d, i = tree.query(P.reshape(-1, 3), k=4)
        n = N[i]
        s = ((P.reshape(-1, 3)[:, None] - V[i]) * n).sum(-1)
        w = 1 / (d + 1e-4) ** 2
        return ((s * w).sum(1) / w.sum(1)).reshape(P.shape[:-1]).astype(F32)
    return hand


# ---- clothing --------------------------------------------------------------------------------

CHEST = lambda P, g=0.0: torso(P, g)


def tunic(rng):
    """Teal undertunic: high collar, folds towards the belt, cut off at the shoulders."""
    lines = [(-.10, 1.30, .06, 1.12, .004, .012), (.12, 1.28, -.03, 1.08, .004, .012), (-.14, 1.18, -.02, 1.02, .005, .010), (.15, 1.16, .03, 1.01, .005, .010),
             (-.15, 1.08, -.05, .99, .005, .008), (.15, 1.07, .06, .985, .005, .008), (-.16, 1.37, -.09, 1.22, .004, .010), (.16, 1.37, .09, 1.22, .004, .010)]

    def field(P):
        x, y, z = P[..., 0], P[..., 1], P[..., 2]
        d = torso(P, .008)
        q = np.stack([np.abs(x), y, z], -1)
        d = union(d, cone(q, (.12, 1.405, -.004), (.235, 1.417, 0), .082, .076), .04)
        d = np.maximum(d, np.abs(x) - .222 - .012 * np.sin(np.arctan2(z, y - 1.417) * 3))
        collar = np.maximum(np.maximum(loft(P, [(1.38, .104, .098, 0, -.010), (1.43, .092, .096, 0, -.008), (1.475, .089, .095, 0, -.002), (1.51, .093, .099, 0, .002)], 1, power=2.1), y - 1.500 - .10 * (np.maximum(-z, 0))), 1.38 - y)
        inside = loft(P, [(1.42, .080, .086, 0, -.008), (1.52, .086, .092, 0, .002)], 1, power=2.1)
        collar = np.maximum(collar, -inside)
        d = union(d, collar, .012)
        front = np.where(z > 0, drape(x, y, lines), drape(x, y, [(-a, b, -c, e, h, w) for a, b, c, e, h, w in lines]))
        d = d - front
        d = d - .004 * np.sin((y - .02 * np.sin(np.arctan2(x, z) * 3)) * 190 + 3 * np.sin(np.arctan2(x, z) * 2)) * bump(y, 1.03, .035)
        d = d - .0015 * fbm(P, 20, 3, 3)
        d = np.maximum(d, .955 - y)
        return np.maximum(d, -np.maximum(torso(P, -.010), y - 1.40))
    return mesh_of(field, (-.29, .94, -.2), (.29, 1.53, .2), .0036)


def clear(V, field, gap, near, steps=8):
    """Pushes a sheet out of a body along the gradient of its distance."""
    V = V.copy()
    i = np.nonzero(near)[0]
    for _ in range(steps):
        q = V[i]
        g = np.stack([field(q + v3(*(np.eye(3)[k] * .004))) - field(q - v3(*(np.eye(3)[k] * .004))) for k in range(3)], 1)
        g /= np.maximum(np.linalg.norm(g, axis=1, keepdims=True), 1e-6)
        V[i] = q + g * np.maximum(gap - field(q), 0)[:, None]
    return V


RADII = [(.25, .060), (.34, .066), (.385, .078), (.425, .087), (.48, .078), (.58, .085), (.70, .093), (.80, .095), (.92, .088)]


def skirt(rng):
    """Skirt of the tunic below the belt: open at the front under the apron."""
    n, m = 260, 60
    a = np.linspace(.50, 2 * np.pi - .50, n)
    s = np.linspace(0, 1, m)
    ring, D = around(lambda P: torso(P, .014), .985, 400)
    ang = np.linspace(0, 2 * np.pi, 400, endpoint=False)
    top = np.stack([np.interp(a, ang, ring[:, i]) for i in range(3)], 1)
    wave = sum(h * np.cos(k * a + p) for h, k, p in ((.50, 9, .3), (.30, 14, 1.9), (.25, 21, .7)))
    hem = .635 + .022 * np.cos(a * 2) + .010 * np.sin(5 * a)
    y = .985 + (hem[:, None] - .985) * s[None]
    flare = 1 + .30 * s[None] ** .8 + .055 * wave[:, None] * smoothstep(0, 1, s)[None] ** .8
    V = np.stack([top[:, 0, None] * flare, y, top[:, 2, None] * (flare + .10 * s[None])], -1).reshape(-1, 3).astype(F32)
    F = tris(grid(n, m))
    if (normals(V, F) * np.stack([V[:, 0], 0 * V[:, 0], V[:, 2]], 1)).sum() < 0:
        F = F[:, ::-1]
    def under(P):
        q = np.stack([np.abs(P[..., 0]), P[..., 1], P[..., 2]], -1)
        return union(torso(P, .012), leg(q, RADII)[0] - .010, .03)
    V = smooth(clear(V, under, .010, V[:, 1] < 2), F, 3, .5)
    e = np.stack([np.tile(s, n), np.repeat(a / 6.283, m), np.zeros(n * m)], 1)
    return shell(V, F, .005), np.concatenate([e, e]).astype(F32)


def apron():
    """Smith's leather apron: bib over the chest and a skirt to the knees, thick leather with a rolled edge."""
    n, m = 150, 260
    u, s = np.linspace(-1, 1, n), np.linspace(0, 1, m)
    y = 1.335 + (.515 - 1.335) * s
    # Half width over the height: bib, waist, wide skirt with a rounded end.
    half = np.interp(y, [.515, .53, .58, .80, .95, 1.03, 1.20, 1.30, 1.335], [.060, .098, .122, .132, .128, .112, .118, .092, .080])
    X = u[:, None] * half[None]
    Y = np.repeat(y[None], n, 0) - .018 * (1 - np.abs(u[:, None]) ** 2) * smoothstep(1.28, 1.335, y)[None]
    lo, hi = np.zeros_like(X), np.full_like(X, .3)
    for _ in range(24):
        mid = (lo + hi) / 2
        P = np.stack([X, np.maximum(Y, .90), mid], -1).astype(F32)
        inside = torso(P, .019) < 0
        lo, hi = np.where(inside, mid, lo), np.where(inside, hi, mid)
    Z = lo
    below = smoothstep(.93, .62, Y)
    Z = Z * (1 - .15 * below) + .045 * below - .020 * below * u[:, None] ** 2
    Z = Z + .0055 * below * (np.cos(u[:, None] * 7 + 1.2) + .6 * np.cos(u[:, None] * 13 + 3 * Y)) * smoothstep(.90, .70, Y)
    Z = Z + .0022 * fbm(np.stack([X, Y, Z * 0], -1).astype(F32), 16, 3, 5)
    edge = np.minimum((1 - np.abs(u[:, None])) * half[None], np.minimum(np.abs(y - 1.335), np.abs(y - .515))[None] + .0)
    Z = Z + .0030 * bump(edge, .004, .004)
    V = np.stack([X, Y, Z], -1).reshape(-1, 3).astype(F32)
    F = tris(grid(n, m))
    if normals(V, F)[:, 2].sum() < 0:
        F = F[:, ::-1]
    e = np.stack([edge.ravel() * 10, np.repeat(u, m) * .5 + .5, np.zeros(n * m)], 1)
    return shell(V, F, .0065), np.concatenate([e, e + [0, 0, 1]]).astype(F32)


def straps():
    """Two leather straps from the bib over the shoulders, crossing on the back down to the belt."""
    parts = []
    for s in (1, -1):
        pts = [(.070 * s, 1.300, .16), (.082 * s, 1.40, .11), (.088 * s, 1.47, -.005), (.070 * s, 1.38, -.13), (0, 1.22, -.16), (-.075 * s, 1.08, -.15), (-.100 * s, .975, -.13)]
        path = curve(pts, 90)
        # Onto the body: along the gradient of the torso's distance.
        for _ in range(6):
            P = path.astype(F32)
            d = torso(P, .0) - .0145 - (.0045 if s > 0 else 0) * np.exp(-((path[:, 1] - 1.22) / .05) ** 2) * (path[:, 2] < 0)
            g = np.stack([(torso(P + v3(*(np.eye(3)[i] * .004)), 0) - torso(P - v3(*(np.eye(3)[i] * .004)), 0)) for i in range(3)], 1)
            g /= np.maximum(np.linalg.norm(g, axis=1, keepdims=True), 1e-6)
            path = path - g * d[:, None]
        parts.append(outward(tube(path, np.tile([.0165, .0040], (90, 1)), 12, normal=g)))
    return join(*parts)


def belt(n=140, sides=12, trim=8):
    ring, D = around(lambda P: torso(P, .029), .960, n)
    band = outward(ring_band(ring, .030, .0055, sides, normal=D))
    ring2, D2 = around(lambda P: torso(P, .0345), .960, n)
    return join(band, *[outward(ring_band(ring2 + v3(0, k * .0235, 0), .0035, .0028, trim, normal=D2)) for k in (1, -1)][:trim])


def buckle(n=192):
    """Sun buckle: disc with twelve rays in two lengths and a face-like hammered heart."""
    a = np.linspace(0, 2 * np.pi, n, endpoint=False)
    k = (a / (2 * np.pi) * 16) % 1
    saw = np.abs(k * 2 - 1)
    long_ = (np.floor(a / (2 * np.pi) * 16) % 2 == 0)
    outer = .036 + (1 - saw) ** 1.1 * np.where(long_, .026, .015)
    rows = [(.0, .017), (.35, .016), (.62, .012), (.70, .0085), (.74, .0085), (.80, .0125), (.90, .0125), (1.0, .007)]
    V, m = [], len(rows) + 3
    for i in range(n):
        ridge = (1 - saw[i])
        ray = [(.036 * r, h) for r, h in rows] + [(.036 + (outer[i] - .036) * .5, .0065 + .006 * ridge), (outer[i], .004 + .002 * ridge), (outer[i] * .99, -.004)]
        V += [(np.sin(a[i]) * r, np.cos(a[i]) * r, h) for r, h in ray]
    mesh = outward((np.array(V, F32), tris(grid(n, m, closed=True))))
    return move(mesh, (0, .960, .1560))


def hammer():
    """Smith's hammer in a belt loop on the right hip: octagonal head, wrapped handle."""
    def head(P):
        x, y, z = P[..., 0], P[..., 1], P[..., 2]
        r = np.maximum(np.maximum(np.abs(x), np.abs(y)), (np.abs(x) + np.abs(y)) * .72)
        body_ = np.maximum(r - .027, np.abs(z) - .052)
        waist = np.maximum(r - .022 - .10 * np.abs(np.abs(z) - .02), np.abs(z) - .030)
        faces = np.maximum(r - .0295, np.abs(np.abs(z) - .044) - .009)
        return union(union(waist, faces, .004), body_ + .004, .004) - .0008
    h = mesh_of(head, (-.05, -.05, -.07), (.05, .05, .07), .0022)
    grip = outward(tube([(0, -.24 + .30 * t, 0) for t in np.linspace(0, 1, 60)], np.array([.0095 + .0018 * np.sin(t * 70) * (t < .45) + .004 * (t < .03) for t in np.linspace(0, 1, 60)]), 14))
    m = join(h, grip)
    rot = rotation(x=10, z=9)
    return move(move(m, (0, 0, 0), rot), (-.186, .955, -.055)), np.concatenate([np.tile([1, 0, 0], (len(h[0]), 1)), np.zeros((len(grip[0]), 3))]).astype(F32)


def pouch():
    def f(P):
        q = P - v3(.172, .905, .045)
        q = q @ rotation(y=62)
        d = np.linalg.norm(np.maximum(np.abs(q) - v3(.026, .030, .010), 0), axis=-1) - .012
        flap = np.maximum(np.linalg.norm(np.maximum(np.abs(q - v3(0, .012, .002)) - v3(.029, .020, .012), 0), axis=-1) - .013, -.012 - q[..., 1] + .10 * q[..., 0] ** 2 * 60 * 0)
        flap = np.maximum(flap, -(q[..., 1] + .010 + 6 * q[..., 0] ** 2))
        return union(d, flap)
    return mesh_of(f, (.09, .84, -.03), (.25, .97, .12), .0024)


# -- cape

def cape_top(u):
    """Upper edge: from the medallion on the left chest over the shoulder and across the back."""
    return curve([(.104, 1.464, .010), (.122, 1.464, -.025), (.124, 1.470, -.065), (.090, 1.480, -.108), (.010, 1.478, -.128), (-.080, 1.472, -.118), (-.140, 1.458, -.090), (-.170, 1.445, -.040)], 200)[np.clip((u * 199).astype(int), 0, 199)]


def shoulders(P):
    """Torso with the slopes and heads of the shoulders."""
    q = np.stack([np.abs(P[..., 0]), P[..., 1], P[..., 2]], -1)
    return union(torso(P, .008), cone(q, (.10, 1.41, -.004), (.215, 1.417, 0), .080, .078), .04)


def cape(n=300, m=220):
    u, v = np.linspace(0, 1, n), np.linspace(0, 1, m)
    top = cape_top(u)
    # Lower edge: a wide arc behind the legs.
    bottom = np.stack([.340 - .68 * u, .345 + .050 * np.cos(u * np.pi * 2) + .06 * (1 - u) ** 6, -.175 - .125 * np.sin(np.pi * np.clip(u * 1.02, 0, 1)) ** .8], 1)
    s = v[None, :, None]
    # The front part turns quickly behind the shoulder.
    fall = smoothstep(0, 1, v) * .35 + v * .65
    out = np.sin(np.pi * np.clip(v * 1.15, 0, 1)) * .030
    P = top[:, None] * (1 - fall[None, :, None]) + bottom[:, None] * fall[None, :, None]
    P[..., 2] -= out[None] * smoothstep(.12, .4, u)[:, None]
    # The edge at the neck turns behind the shoulder at once.
    turn = smoothstep(0, .10, v)[None] * smoothstep(.34, .10, u)[:, None]
    P[..., 2] = P[..., 2] * (1 - turn) + np.minimum(P[..., 2], -.125) * turn
    # Folds: fan out from the medallion and the right shoulder.
    phase = u[:, None] * 2 * np.pi
    wave = .55 * np.cos(phase * 6.0 + .5 + .8 * v[None]) + .35 * np.cos(phase * 10.3 + 2.0 - .6 * v[None]) + .22 * np.cos(phase * 17.0 + 4.0)
    amp = .006 + .026 * v[None] ** .8
    dx = .5 * np.sin(phase * 6.0 + .5 + .8 * v[None]) * amp
    P[..., 2] -= wave * amp * 1.0
    P[..., 0] += dx
    # Diagonal pull across the shoulder blades.
    P[..., 2] += .007 * np.cos((u[:, None] * 3.2 + v[None] * 9) * 2.2) * smoothstep(.55, .05, v)[None] * smoothstep(.2, .4, u)[:, None]
    V = P.reshape(-1, 3).astype(F32)
    F = tris(grid(n, m))
    if normals(V, F)[:, 2].sum() > 0:
        F = F[:, ::-1]
    V = smooth(clear(V, shoulders, .020, V[:, 1] > .92), F, 6, .5)
    e = np.stack([np.repeat(u, m), np.tile(v, n), np.zeros(n * m)], 1)
    return shell(V, F, .0045), np.concatenate([e, e + [0, 0, 1]]).astype(F32)


def cape_weights(ext):
    u, v = ext[:, 0], ext[:, 1]
    w = np.zeros((len(ext), len(INDEX)), F32)
    col = np.interp(u, [.12, .50, .90], [0, 1, 2])
    row = np.interp(v, [.0, .08, .36, .64, .92], [-1, 0, 1, 2, 3])
    for c in range(3):
        for r in range(4):
            w[:, INDEX[f"Cape{c}{r}"]] = np.clip(1 - np.abs(col - c), 0, 1) * np.clip(1 - np.abs(row - r), 0, 1)
    w[:, INDEX["UpperChest"]] += np.clip(-row, 0, 1)
    # The part over the shoulder follows the collar bone a little.
    s = smoothstep(.30, .12, u) * np.clip(-row, 0, 1) * .4
    w[:, INDEX["UpperChest"]] -= s
    w[:, INDEX["ShoulderL"]] += s
    return w / w.sum(1, keepdims=True)


def cowl(rng):
    """Roll of cape cloth around the neck, twisted folds."""
    n, k = 260, 72
    a = np.linspace(0, 2 * np.pi, n, endpoint=False)
    b = np.linspace(0, 2 * np.pi, k, endpoint=False)
    # Middle line around the neck, low in front, open towards the medallion.
    R = np.stack([np.sin(a) * .114, 1.474 - .034 * np.cos(a) * (np.cos(a) > 0) - .006 * np.cos(a) * (np.cos(a) < 0), np.cos(a) * .104 - .004], 1)
    R[:, 0] += .006
    r1, r2 = .034 + .005 * np.sin(a * 2 + 1), .030 + .004 * np.sin(a * 3)
    twist = 2.0 * a
    rad = 1 + .17 * np.cos(3 * (b[None] - twist[:, None]) + .6 * np.sin(2 * a)[:, None]) + .09 * np.cos(7 * (b[None] - 1.4 * twist[:, None]) + 2)
    out = np.stack([np.sin(a), np.zeros(n), np.cos(a)], 1)
    V = R[:, None] + out[:, None] * (np.cos(b)[None] * r1[:, None] * rad)[..., None] + v3(0, 1, 0)[None, None] * (np.sin(b)[None] * r2[:, None] * rad)[..., None]
    return outward((V.reshape(-1, 3).astype(F32), tris(np.array([[i * k + j, ((i + 1) % n) * k + j, ((i + 1) % n) * k + (j + 1) % k, i * k + (j + 1) % k] for i in range(n) for j in range(k)]))))


def medallion(at, normal, r=.036):
    """Sun clasp of the cape."""
    n = 144
    a = np.linspace(0, 2 * np.pi, n, endpoint=False)
    saw = np.abs((a / (2 * np.pi) * 12) % 1 * 2 - 1)
    rows = [(0, .013), (.25, .0125), (.40, .009), (.44, .006), (.50, .006), (.80, .006), (.84, .011), (.95, .011), (1, .006), (1, -.004)]
    V = []
    for i in range(n):
        for q, h in rows:
            rise = .0035 * (1 - saw[i]) ** 1.5 if .44 < q < .82 else 0
            V.append((np.sin(a[i]) * r * q, np.cos(a[i]) * r * q, h + rise))
    V = np.array(V, F32)
    n_ = np.asarray(normal, float) / np.linalg.norm(normal)
    x = np.cross([0, 1, 0], n_)
    x /= np.linalg.norm(x)
    V = V @ np.stack([x, np.cross(n_, x), n_]) + v3(*at)
    return outward((V.astype(F32), tris(grid(n, len(rows), closed=True))))


# ---- the figure ------------------------------------------------------------------------------

def build():
    rng = np.random.default_rng(7)
    fig = Figure("schmidt", 2048)
    head = human.Head(shape=face, eyes=1.05)
    fig.head = head
    big = lambda m: (enlarge(m[0], HEAD), m[1])
    lowV, lowF, uv = head.low()
    fig.add("head", big(head.high(2)), (enlarge(lowV, HEAD), lowF, uv), body, 1.75, cage=.006)
    fig.add("eyes", big((head.eyes, head.eyeF)), big((head.eyes, head.eyeF)), rigid("Head"), 2.6)
    fig.add("brows", big((head.brows, head.browF)), big((head.brows, head.browF)), rigid("Head"), 1.8)
    (hv, hf), he = hair(head, rng)
    fig.add("hair", big((hv, hf)), 4800, rigid("Head"), 1.05, extra=he, seams=80)
    low, high, lens = glasses(head)
    fig.add("frames", big(high), big(low), rigid("Head"), .9, cage=.004)
    fig.add("lenses", big(lens), big(lens), rigid("Head"), .1, material="glass")

    fig.add("tunic", tunic(rng), 2800, lambda V: body(V, arm=(.15, .30)), 1.0)
    sk, ske = skirt(rng)
    # The thighs are thinner below the skirt, so they stay under it in a deep stance.
    fig.add("skirt", sk, 1300, lambda V: body(V, hem=.92), .75, extra=ske)
    fig.add("trousers", trousers(RADII, rng, blouse=.425, extra=lambda P, d: d + .014 * smoothstep(.57, .68, P[..., 1])), 2800, body, .8)
    ap, ape = apron()
    fig.add("apron", ap, 1000, lambda V: body(V, hem=.72), 1.0, extra=ape)
    fig.add("straps", straps(), 600, body, .8)
    fig.add("belt", belt(), belt(40, 6, 4), body, .8)
    fig.add("buckle", buckle(), buckle(32), rigid("Hips"), 1.6)
    h, he_ = hammer()
    fig.add("hammer", h, 600, mix(("Hips", .75), ("UpperLegR", .25)), .9, extra=he_)
    fig.add("pouch", pouch(), 420, mix(("Hips", .8), ("UpperLegL", .2)), .9)

    # Golden arms: shared texture for both sides.
    arm = mesh_of(lambda P: np.maximum(muscles(P, 1.06), .165 - P[..., 0]), (.15, 1.27, -.14), (.74, 1.56, .14), .0032)
    fig.add("arm", arm, 1750, lambda V: body(V, arm=(.12, .24)), 1.0, mirror=True)
    lo, hi, W = human.fists(1.24)
    fig.add("fistL", hi, lo, W_of(lo, W), 1.35, cage=.006)
    # Bracer left: smooth plate with leather straps.
    fig.add("bracer", bracer(), 800, rigid("LowerArmL"), .95)
    # Right: gauntlet and armoured fist, bigger than the left one.
    g, ge = gauntlet()
    fig.add("gauntlet", flip(g), 2000, lambda V: gauntlet_weights(V), 1.0, extra=ge)
    lo2, hi2, W2 = human.fists(1.52, sleeve=.66)
    armour, ae = plated(hi2)
    fig.add("fistR", flip(armour), 2400, swap(human.spread(W2, lo2[0], armour[0])), 1.15, extra=ae)
    p, pe = pauldron()
    fig.add("pauldron", flip(p), 2200, only_bone("PauldronR"), 1.0, extra=pe)

    up = mesh_of(lambda P: boot_upper(P), (.03, -.01, -.14), (.24, .40, .24), .003)
    fig.add("boot", up, 1300, body, 1.0, mirror=True)
    so = mesh_of(lambda P: boot(P, sole=.032)[1], (.03, -.01, -.14), (.24, .05, .24), .003)
    fig.add("sole", so, 520, body, .7, mirror=True)
    fig.add("toecap", toecap(), 450, lambda V: body(V), 1.0, mirror=True)
    fig.add("greave", greave(), 600, rigid("LowerLegL"), 1.0, mirror=True)

    c, ce = cape()
    fig.add("cape", c, cape(38, 18)[0], cape_weights(ce), .8, extra=ce, cage=.016)
    fig.add("cowl", cowl(rng), 1000, mix(("UpperChest", .85), ("Neck", .15)), .9)
    fig.add("medallion", medallion((.074, 1.440, .134), (.45, .15, 1)), 520, rigid("UpperChest"), 1.5)
    return fig


KNEE_Y = .47


def W_of(low, W):
    from scipy.spatial import cKDTree
    tree = cKDTree(low[0])
    return lambda V: W[tree.query(V)[1]]


def gauntlet_weights(V):
    """Stiff on the forearm; the last plate gives a little at the wrist."""
    w = np.zeros((len(V), len(BONES)), F32)
    t = smoothstep(.676, .70, np.abs(V[:, 0])) * .5
    w[:, B["LowerArmR"]] = 1 - t
    w[:, B["HandR"]] = t
    return w


def plated(fist):
    """Fist with armour: plates follow the hand, grooves between them (extra x: 1 on plates)."""
    V, F = fist
    N = normals(V, F)
    V = V + N * .003
    # Back of the hand (up in the T-pose) and the outer side of the finger rows.
    x, y, z = V.T
    on = smoothstep(.25, .55, N[:, 1] * .8 + N[:, 0] * .65)
    seams = np.minimum(np.abs(x - .762), np.abs(x - .735))
    groove = smoothstep(.0008, .0035, seams)
    plate = on * groove
    V = V + N * (.0045 * plate)[:, None]
    # Studs over the knuckles.
    lo, hi = z.min(), z.max()
    e = np.stack([plate, on, np.zeros_like(x)], 1)
    top = V[np.argsort(-V[:, 0] - V[:, 1] * .7)[:400]]
    return (smooth(V, F, 2, .4), F), e.astype(F32)


def bracer():
    """Closed plate cuff on the left forearm with raised rims and a sun ridge."""
    n = 110
    a = np.linspace(0, 2 * np.pi, n, endpoint=False)
    s = np.linspace(0, 1, 90)
    x = .512 + (.678 - .512) * s
    r = np.interp(s, [0, .3, 1], [.0585, .0560, .0415]) + .0042 * (bump(s, .03, .035) + bump(s, .97, .035)) + .0025 * (bump(s, .33, .02) + bump(s, .66, .02))
    cy, cz = arm_axis(x)
    ridge = .006 * np.maximum(np.cos(a), 0)[:, None] ** 14 * np.sin(np.pi * s)[None]
    R = r[None] + ridge
    V = np.stack([np.repeat(x[None], n, 0) - .016 * (np.maximum(np.cos(a), 0)[:, None] ** 6) * (1 - s[None]), cy[None] + np.cos(a)[:, None] * R, cz[None] + np.sin(a)[:, None] * R], -1).reshape(-1, 3).astype(F32)
    F = tris(grid(n, len(s), closed=True))
    c = np.stack([V[:, 0], np.full(len(V), 1.414), np.full(len(V), .002)], 1)
    if ((V - c) * normals(V, F)).sum() < 0:
        F = F[:, ::-1]
    return shell(V, F, .0045)


def boot_upper(P):
    d, _ = boot(P, top=.345, shaft=.070, width=.050, ankle=.053)
    y, z = P[..., 1], P[..., 2]
    a = np.arctan2(P[..., 0] - .131, z + .012)
    # Creases at the ankle and a turned cuff.
    d = d - .004 * np.sin((y + .022 * np.cos(a)) * 210) * bump(y, .150, .035) * (1 + np.cos(a)) * .5
    cuff = np.maximum(cone(P, (.1285, .30, -.008), (.1272, .345, -.006), .0745, .0790), np.maximum(y - .352, .305 - y + .008 * np.cos(a * 2)))
    return union(d, cuff, .004)


def toecap():
    """Golden cap over the toes with a rim."""
    def f(P):
        up, _ = boot(P, top=.345, shaft=.070, width=.050, ankle=.053)
        z, y = P[..., 2], P[..., 1]
        start = .112 - .25 * (y - .06)
        plate = np.maximum(up - .005, start - z)
        rim = np.maximum(up - .0085, np.abs(z - start - .005) - .005)
        return np.maximum(np.maximum(union(plate, rim, .003), -up - .002), .024 - y)
    return mesh_of(f, (.06, .0, .07), (.22, .13, .235), .0022)


def greave():
    """Shin plate with a pointed knee edge and a centre ridge."""
    n, m = 90, 150
    a, s = np.linspace(-1.25, 1.25, n), np.linspace(0, 1, m)
    y = .125 + (.360 - .125) * s
    lift = .055 * np.maximum(np.cos(a * 1.25), 0) ** 2
    Y = y[None] + lift[:, None] * smoothstep(.55, 1, s)[None] - .012 * np.cos(a)[:, None] * (1 - s)[None] ** 3
    r = np.interp(s, [0, .25, .6, 1], [.0715, .0765, .0870, .0965]) + .0035 * bump(s, .03, .03) + .0045 * bump(s, .965, .03)
    ridge = .010 * np.exp(-(a / .16) ** 2)[:, None] * np.sin(np.pi * np.clip(s * .9 + .1, 0, 1))[None]
    x0, z0 = leg_line(Y)
    R = r[None] + ridge + .004 * bump(np.abs(a), 1.2, .06)[:, None]
    V = np.stack([x0 + np.sin(a)[:, None] * R, Y, z0 - .006 + np.cos(a)[:, None] * R * 1.04], -1).reshape(-1, 3).astype(F32)
    F = tris(grid(n, m))
    if (normals(V, F) * (V - np.stack([x0.ravel(), V[:, 1], z0.ravel()], 1))).sum() < 0:
        F = F[:, ::-1]
    return shell(V, F, .005)

CLAY = (((0, 3, .9, 3.5), (35, 3, .9, 3.5), (180, 3, .9, 3.5), (-60, 3, .9, 3.5), (18, 0, 1.55, 1.15)), (440, 640))
COLORS = dict(head=0xd9a183, eyes=0xffffff, brows=0x3a2617, hair=0x4a2f1d, frames=0xd8a43a, tunic=0x1f6a68, skirt=0x1f6a68, trousers=0x2b3a42, apron=0x7a4a28, straps=0x5a3318, belt=0x3a2114, buckle=0xd8a43a,
              hammer=0x8b929a, pouch=0x5a3318, arm=0xd8a43a, fistL=0xd8a43a, bracer=0xb88428, gauntlet=0xb88428, fistR=0xb88428, pauldron=0xd8a43a, boot=0x5a3318, sole=0x222222, toecap=0xd8a43a, greave=0xd8a43a, cape=0xe8dcc0, cowl=0xe8dcc0, medallion=0xd8a43a, lenses=0xffffff)


# ---- painting --------------------------------------------------------------------------------

FILE = "schmidt_forge.glb"
GOLD, TEAL, CREAM, LEATHER = 0xe3a52e, 0x1c6f6b, 0xe9dcbb, 0x7d4a28


def sun(dx, dy, r, rays=16):
    """Mask of a drawn sun of radius r: ring, heart and pointed rays."""
    q, a = np.hypot(dx, dy) / r, np.arctan2(dx, dy) / (2 * np.pi) * rays
    saw = 1 - np.abs((a % 1) * 2 - 1)
    long_ = np.where(np.floor(a) % 2 == 0, 1.0, .78)
    w = .012 / r * .12
    ray = smoothstep(-.02, .06, saw - (q - .50) / (long_ - .50) * .95 - .0) * smoothstep(.50 - w, .50 + w, q) * (q < long_)
    ring = smoothstep(.375, .39, q) * (1 - smoothstep(.44, .455, q))
    heart = 1 - smoothstep(.27, .285, q)
    return np.clip(ray + ring + heart, 0, 1)


def paint(fig, path):
    c = Canvas(fig)
    head = fig.head
    P0 = v3(0, 1.49, -.01)

    def at_head(layer):
        # Landmarks are given on the common head: undo the enlargement.
        layer.P = (layer.P - P0) / HEAD + P0
        layer.x, layer.y, layer.z = layer.P.T
        return layer
    human.paint_skin(at_head(c.on("head")), head, 0xdba888, lips=0xb4685a, stubble=0x4a2f20, stubble_amount=.40, moustache=.8)
    human.paint_eyes(at_head(c.on("eyes")), head, iris=0x7b98a0)
    b = c.on("brows")
    b.fill(0x3b2416, .8, 0).shade(1 + .3 * np.sin((b.x * .5 + b.y) * 2600)).relief(.0003 * np.sin((b.x * .5 + b.y) * 2600))
    human.paint_hair(c.on("hair"), 0x3a2314, 0x7d5230)
    c.on("frames").gold(GOLD, .22, .6)

    # Cloth
    t = c.on("tunic")
    t.cloth(TEAL, 1100, .00007, vary=.14)
    neck = np.hypot(t.x, t.z)
    trim = line(t.y - 1.488, .013) * (neck < .118)
    hole = line(np.abs(t.x) - .213, .012) * (t.y > 1.3)
    side = line(np.abs(np.arctan2(t.x, t.z)) - 1.25, .05, .01) * (t.y < 1.30)
    t.fill(0x14504f, mask=side * .7)
    for m in (trim, hole):
        t.fill(GOLD, .45, .35, m)
        t.relief(.0012 * m)
        t.shade(1 - .5 * line(np.mod(np.arctan2(t.x, t.z) * 9, 1) - .5, .16, .04), m)
    t.form(dark=.38, cavity=.7)
    k = c.on("skirt")
    k.cloth(TEAL, 1100, .00007, vary=.14)
    s_, a_ = k.E[:, 0], k.E[:, 1]
    band = line(s_ - .90, .085, .008)
    zig = np.abs((a_ * 46) % 1 * 2 - 1)
    k.fill(0x123f40, mask=band)
    k.fill(GOLD, .42, .35, np.clip(line(s_ - .845, .014, .003) + line(s_ - .955, .014, .003) + line(s_ - (.875 + .05 * zig), .016, .004) * band, 0, 1))
    k.relief(.0009 * np.clip(line(s_ - .845, .014, .003) + line(s_ - .955, .014, .003), 0, 1))
    k.form(dark=.36, cavity=.6)
    q = c.on("trousers")
    q.cloth(0x43525f, 800, .00010, vary=.16)
    q.fill(0x2c3845, mask=.5 * smoothstep(.40, .50, q.y) * (1 - smoothstep(.52, .60, q.y)) * smoothstep(0, .04, q.z))
    q.form(dark=.34, bright=1.3, cavity=.8).dirt(0x7a6a50, .25, .55)

    # Leather
    a = c.on("apron")
    a.leather(LEATHER, wear=.35)
    edge = a.E[:, 0] / 10
    a.fill(0x4d2a15, mask=.75 * (1 - smoothstep(.006, .010, edge)))
    st = stitches(a.y + a.x * .6, edge - .0135, .0125, .62, .0028)
    a.fill(0xe0c084, .8, 0, st * .9).relief(.0009 * st)
    a.relief(-.0006 * line(edge - .0135, .006))
    # Branded sun on the bib, soot and burnt spots below.
    m = sun(a.x, a.y - 1.205, .072)
    a.shade(1 - .15 * (np.hypot(a.x, a.y - 1.205) < .078))
    a.fill(GOLD, .35, .5, m).relief(.0016 * m)
    soot = smoothstep(.05, .55, fbm(a.P, 7, 4, 41)) * smoothstep(1.0, .6, a.y)
    a.fill(0x1d120b, mask=.55 * soot)
    d1, _, val = cells(a.P * v3(1, 1, .2), 26, 5)
    burn = (1 - smoothstep(.06, .16, d1)) * (val > .45) * (a.y < .95)
    a.fill(0x120a06, .9, 0, burn * .85)
    a.fill(0xb9793f, mask=line(d1 - .17, .05, .02) * (val > .45) * (a.y < .95) * .35)
    for n in ("straps", "belt", "pouch"):
        l = c.on(n)
        l.leather(0x6a3c20 if n == "pouch" else 0x55301a, seed=21, wear=.5)
        if n == "belt":
            l.fill(GOLD, .32, .5, smoothstep(.0195, .021, np.abs(l.y - .960)))
            st = stitches(np.arctan2(l.x, l.z) * .15, np.abs(l.y - .960) - .0155, .012, .6, .0024)
            l.fill(0xd8b878, mask=st * .8).relief(.0006 * st)
    c.on("buckle").gold(GOLD, .24, .55)
    h = c.on("hammer")
    iron = h.E[:, 0]
    h.leather(0x6b3d1f, seed=8)
    wrap = np.sin((h.y * 1.0 + h.x * .3) * 520)
    h.shade(1 + .25 * wrap).relief(.0006 * wrap, 1 - iron)
    h.fill(0x808992, .36, .5, iron)
    h.shade(1 - .4 * bump(h.N[:, 1], -.1, .3), iron)
    h.fill(0xe8f0f5, mask=iron * np.clip(h.cur * 5, 0, .8))
    h.form(dark=.4)

    # Gold
    r = c.on("arm")
    r.gold(GOLD, .30, .5, tarnish=.45)
    yy, zz = r.y - 1.415, r.z
    ang = np.arctan2(zz, yy)
    for x0 in (.292, .306, .404, .418):
        g = line(r.x - x0, .0032)
        r.fill(0x5a2f08, .6, .3, g * .85).relief(-.0011 * g)
    zig = np.abs((ang / (2 * np.pi) * 14) % 1 * 2 - 1)
    g = line(r.x - (.325 + .060 * zig), .0055) * (np.abs(r.x - .355) < .048)
    r.fill(0x5a2f08, .6, .3, g * .75).relief(-.0009 * g)
    c.on("fistL").gold(GOLD, .32, .45, tarnish=.75)
    b = c.on("bracer")
    b.gold(0xc98a22, .30, .5, hammered=.0005)
    ang = np.arctan2(b.z - .002, b.y - 1.414)
    t = (b.x - .512) / .166
    field = smoothstep(.36, .385, t) * (1 - smoothstep(.61, .635, t))
    b.fill(TEAL, .28, .1, field)
    zig = np.abs((ang / (2 * np.pi) * 12) % 1 * 2 - 1)
    m = line(t - (.40 + .19 * zig), .035, .01) * field
    b.fill(0xffd469, .25, .5, m).relief(.0008 * m)
    g = c.on("gauntlet")
    g.gold(0xb87a1e, .32, .5, hammered=.0006, tarnish=.8)
    s_, k_ = g.E[:, 0], g.E[:, 2] * 8
    g.fill(0xf3bd49, .24, .5, smoothstep(.70, .74, s_) * (k_ > .5) * (k_ < 5.5) * .8)
    # Glow of the forge in the gaps.
    inner = (g.E[:, 2] < .05).astype(F32)
    g.fill(0x2a0d04, .9, 0, inner)
    heat = .55 + .45 * fbm(g.P, 40, 3, 6)
    g.light(0xff6a12, 1.0, inner * np.clip(heat, .25, 1))
    halo = (1 - smoothstep(.0, .10, s_)) * (k_ > .5) * (k_ < 5.5) + smoothstep(.93, 1, s_) * (k_ > .5) * (k_ < 5.5)
    g.light(0xff5a10, .16, np.clip(halo, 0, 1))
    f = c.on("fistR")
    plate = f.E[:, 0]
    f.steel(0x3c3a3c, .5, .4)
    f.fill(0x2b2422, .6, .2, 1 - plate)
    f.fill(0xd59a2c, .28, .5, smoothstep(.3, .7, plate))
    f.shade(1 - .5 * bump(f.N[:, 1], -.12, .3), plate)
    f.fill(0xffe39a, mask=.45 * smoothstep(.2, .9, f.N[:, 1]) * plate)
    groove = f.E[:, 1] * (1 - smoothstep(.15, .6, plate)) * smoothstep(.6, .95, f.E[:, 1])
    f.light(0xff6a12, 1.0, groove)
    f.form(dark=.35, cavity=.8)
    p = c.on("pauldron")
    p.gold(GOLD, .26, .55, tarnish=.7)
    s_, ray, k_ = p.E.T
    enamel = (1 - smoothstep(.80, .84, s_)) * smoothstep(.02, .06, s_) * (1 - smoothstep(.62, .70, ray)) * (k_ < .4)
    p.fill(TEAL, .22, .1, enamel)
    p.shade(1 + .3 * smoothstep(.2, .9, p.N[:, 1]), enamel)
    c.on("medallion").gold(GOLD, .24, .55)
    for n in ("toecap", "greave"):
        l = c.on(n)
        l.gold(GOLD, .30, .5, hammered=.0004, tarnish=.7)
    l = c.on("greave")
    m = sun(l.x - .127, l.y - .290, .034, 12) * smoothstep(0, .03, l.z)
    l.fill(0x5a2f08, .6, .3, m * .7).relief(-.0010 * m)
    b = c.on("boot")
    b.leather(0x5e3519, seed=31, wear=.45)
    for yy_ in (.165, .215):
        m = line(b.y - yy_ - .006 * b.N[:, 2], .016, .001)
        b.fill(0x3a1f0f, mask=m).relief(.0016 * m)
    b.dirt(0x7a6248, .22, .16)
    c.on("sole").fill(0x211a16, .95, 0).form(dark=.5).dirt(0x8a7558, .4, .06)

    # Cape: cream outside with the sun, teal lining.
    c.settle("cape", 2)
    e = c.on("cape")
    u, v, inside = e.E.T
    inside = smoothstep(.4, .6, inside)
    e.cloth(CREAM, 900, .00009, vary=.10)
    m = sun(e.x - .02, e.y - 1.02, .165) * (e.z < 0)
    e.fill(GOLD, .5, .25, m).relief(.0010 * m)
    hem = line(v - .945, .010, .002) + line(v - .885, .007, .002)
    zig = np.abs((u * 24) % 1 * 2 - 1)
    e.fill(TEAL, mask=line(v - .915, .050, .003))
    e.fill(GOLD, .45, .3, np.clip(hem + line(v - (.900 + .030 * zig), .008, .002) * line(v - .915, .045, .003), 0, 1)).relief(.0008 * np.clip(hem, 0, 1))
    e.fill(GOLD, .45, .3, np.clip((u < .012) + (u > .988) + 0.0, 0, 1))
    e.fill(rgb(0x1a5f60), .9, 0, inside)
    e.shade(1 + .10 * fbm(e.P, 9, 4, 3), inside)
    e.form(dark=.42, bright=1.1, cavity=.7).dirt(0x8a7350, .5, .62)
    w = c.on("cowl")
    w.cloth(CREAM, 900, .00012, vary=.10).form(dark=.40, bright=1.12, cavity=.8)
    c.glow_strength = 2.6
    return fig.export(c, path, extras={"figure": "TheGoldenSchmidt"}, bones=EXTRA)
