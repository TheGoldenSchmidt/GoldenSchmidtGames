"""
Krösus, a new figure: the king who melted together with his own treasure. Obsidian crust with glowing gold in the
cracks, furnace heart, crown run into the skull, a beard of frozen gold, one huge arm of pure gold, charred robe.
Own sculpture on the Max skeleton; face and hands start from Quaternius' base man (CC0), strongly reshaped.
"""
import numpy as np
import human
from anatomy import B, BONES
from forge import Figure, body, mix, rigid, swap
from garments import *  # noqa: F403
from human import enlarge, lock, scatter
from paint import Canvas, line, rgb, stitches
from schmidt import EXTRA, W_of, cape_weights, clear, medallion, only_bone, sun
from shapes import F32, bump, cells, cut, flip, lathe, move, nearest, rotation, sphere, torus

FILE = "kroesus.glb"
HEAD = 1.17
P0 = v3(0, 1.49, -.01)
RIM = 1.712
BIG = [(.74, .150, .115, 0, -.004), (.84, .172, .128, 0, -.004), (.92, .166, .122, 0, 0), (1.00, .170, .126, 0, .004), (1.10, .196, .142, 0, .006), (1.20, .228, .160, 0, .004), (1.29, .246, .166, 0, -.004),
       (1.36, .230, .152, 0, -.014), (1.41, .170, .120, 0, -.018), (1.46, .108, .098, 0, -.012), (1.51, .086, .086, 0, -.004)]
HEART = v3(0, 1.232, .150)


# ---- crust and gold --------------------------------------------------------------------------

def crust(P, scale=11.0, seed=2):
    """Broken plates: gap (0 in a crack) and the plate's random value."""
    W = P + .016 * np.stack([noise(P, 18, 31), noise(P, 18, 32), noise(P, 18, 33)], -1)
    d1, d2, v = cells(W * v3(1, .8, 1), scale, seed)
    return d2 - d1, v


def crusted(P, d, amount=1.0, scale=11.0, gold=None, band=.045):
    """Distance with plates broken out of the surface, computed only close to it."""
    at = np.abs(d) < band
    if not at.any():
        return d
    Q = P[at]
    gap, v = crust(Q, scale)
    g2, v2 = crust(Q, scale * 2.6, 7)
    h = -.0150 * (1 - smoothstep(.0, .20, gap)) + .0060 * v - .0035 * (1 - smoothstep(0, .16, g2)) + .0014 * v2 + .0018 * fbm(Q, 60, 3, 4)
    if gold is not None:
        g = gold(Q)
        h = h * (1 - g) + g * (.0060 + .0022 * fbm(Q * v3(1, .35, 1), 26, 3, 8))
    out = d.copy()
    out[at] = d[at] - amount * h
    return out


def spill(P):
    """0..1: gold running from the right shoulder over chest and back, with drips at its edge."""
    x, y, z = P[..., 0], P[..., 1], P[..., 2]
    a = np.arctan2(x + .05, z)
    drips = .11 * np.abs(np.sin(a * 6.5 + .6)) ** 5 + .07 * np.abs(np.sin(a * 10.3 + 2)) ** 6
    edge = 1.335 + 1.05 * (x + .10) - drips + .018 * noise(P, 22, 3)
    return smoothstep(-.004, .008, y - np.maximum(edge, 1.02))


def thighs(P):
    """Gold run down over the right thigh and splashes on both shins."""
    x, y, z = P[..., 0], P[..., 1], P[..., 2]
    lx, lz = leg_line(y)
    a = np.arctan2(np.abs(x) - lx, z - lz)
    side = (x < 0)
    e1 = .640 - .10 * np.abs(np.sin(a * 2.5 + 1)) ** 4 - .06 * np.abs(np.sin(a * 4.3)) ** 6
    e2 = np.where(side, .260, .205) + .060 * np.abs(np.sin(a * 3.1 + .4)) ** 4
    e3 = np.where(side, .435, .395) - .055 * np.abs(np.sin(a * 2.7 + 2)) ** 5 * 0
    knee = smoothstep(-.004, .006, y - e2) * smoothstep(.006, -.004, y - e3)
    return np.maximum(smoothstep(-.004, .006, y - e1) * side, knee)


def chest(P):
    d = loft(P, BIG, 1, power=2.5)
    q = np.stack([np.abs(P[..., 0]), P[..., 1], P[..., 2]], -1)
    d = union(d, ellipsoid(q, (.098, 1.318, .088), (.112, .072, .072)), .035)
    for y0, w in ((1.165, .050), (1.095, .046), (1.030, .042)):
        d = union(d, ellipsoid(q, (.044, y0, .126), (w, .032, .034)), .014)
    d = union(d, ellipsoid(q, (.150, 1.10, .062), (.052, .085, .070)), .03)
    d = union(d, cone(q, (.05, 1.485, -.030), (.215, 1.440, -.012), .052, .070), .05)
    return union(d, ellipsoid(q, (.125, 1.28, -.095), (.105, .115, .070)), .04)


def torso_mesh():
    def f(P):
        d = crusted(P, chest(P), 1.0, 11.0, spill)
        # Furnace opening.
        d = cut(d, sphere(P * v3(1, 1, .8), HEART * v3(1, 1, .8), .062), .008)
        d = np.maximum(d, .86 - P[..., 1])
        d = np.maximum(d, -np.maximum(loft(P, BIG, 1, power=2.5) + .035, 1.40 - P[..., 1]))
        return np.maximum(d, np.abs(P[..., 0]) - .262)
    return mesh_of(f, (-.28, .84, -.24), (.28, 1.56, .25), .0040)


RADII = [(.085, .070), (.13, .076), (.20, .086), (.30, .100), (.38, .096), (.46, .090), (.53, .096), (.64, .112), (.76, .118), (.84, .112), (.94, .100)]


def legs():
    def f(P):
        q = np.stack([np.abs(P[..., 0]), P[..., 1], P[..., 2]], -1)
        d, a = leg(q, RADII, 2.1, 1.06)
        # Knee cap, calf and thigh muscle.
        d = union(d, ellipsoid(q, (.124, .485, .072), (.050, .062, .036)), .02)
        d = union(d, ellipsoid(q, (.128, .335, -.045), (.066, .105, .056)), .03)
        hips = np.maximum(np.maximum(loft(P, [l for l in BIG if l[0] < 1.05], 1, power=2.4), .80 - P[..., 1]), P[..., 1] - .97)
        d = union(d, hips, .04)
        d = np.maximum(crusted(P, d, 1.0, 11.5, thighs), P[..., 1] - .97)
        return d
    return mesh_of(f, (-.29, .07, -.19), (.29, .98, .19), .0040)


def feet():
    """Clumps of slag as shoes, three blunt toes."""
    def f(P):
        up, so = boot(P, top=.150, shaft=.080, toe=.215, back=-.098, width=.063, heel=.055, height=.100, sole=.022, ankle=.076)
        d = np.minimum(up, so - .004)
        for x0 in (.098, .147, .196):
            d = union(d, ellipsoid(P, (x0, .038, .195 - .5 * abs(x0 - .147)), (.027, .036, .040)), .010)
        return np.maximum(np.maximum(crusted(P, d, .85, 15), P[..., 1] - .150), -P[..., 1])
    return mesh_of(f, (.03, -.01, -.14), (.27, .17, .27), .0036)


def arm_dark():
    """Left arm: crust over heavy muscles."""
    def f(P):
        d = muscles(P, 1.56)
        return np.maximum(crusted(P, d, .95, 13), np.maximum(.150 - P[..., 0], P[..., 0] - .715))
    return mesh_of(f, (.14, 1.24, -.18), (.73, 1.60, .18), .0040)


def arm_gold():
    """Right arm (built on the left): pure gold, swollen, with frozen runs and coins pressed into it."""
    rng = np.random.default_rng(9)
    coins = []
    for k in range(15):
        x0 = rng.uniform(.26, .66)
        t = rng.uniform(0, 2 * np.pi)
        o = v3(rng.normal() * .15, np.cos(t), np.sin(t))
        coins.append((x0, o / np.linalg.norm(o), rng.uniform(.020, .026)))

    def f(P):
        x = P[..., 0]
        d = muscles(P, 1.62)
        d = union(d, cone(P, (.50, 1.415, 0), (.70, 1.412, .004), .078, .082), .04)
        a = np.arctan2(P[..., 2], P[..., 1] - 1.415)
        d = d - .0060 * np.sin(x * 46 + 2.2 * np.sin(a * 2 + 1)) * smoothstep(.24, .34, x) - .0035 * fbm(P * v3(.5, 1, 1), 24, 3, 4)
        # Runs hanging towards the hand.
        run = np.abs(np.sin(a * 4.5 + .5)) ** 6
        d = d - .010 * run * bump(x, .47, .11)
        for x0, o, r in coins:
            c0 = v3(x0, 1.415, .0)
            s = float(np.clip(np.interp(x0, [.2, .35, .55, .7], [.112, .098, .098, .084]), 0, 1))
            q = P - c0 - o * s
            h = q @ o
            rad = np.linalg.norm(q - h[..., None] * o, axis=-1)
            disc = np.maximum(rad - r, np.abs(h) - .0042)
            disc = np.maximum(disc, -np.maximum(np.abs(rad - r * .62) * -1 + r * .20, .0025 - h))
            d = union(d, disc, .004)
        return np.maximum(d, np.maximum(.165 - x, x - .722))
    return mesh_of(f, (.15, 1.22, -.20), (.735, 1.61, .20), .0036)


# ---- head ------------------------------------------------------------------------------------

def face(V):
    """Gaunt and hard: heavy brow, hollow cheeks and temples, broad jaw."""
    V = human.pull(V, (.024, 1.683, .135), (.030, .016, .035), (0, -.0060, .0095))
    V = human.pull(V, (.052, 1.588, .090), (.020, .026, .045), (-.0100, 0, -.0060))
    V = human.pull(V, (.058, 1.622, .092), (.020, .012, .030), (.0060, .001, .0070))
    V = human.pull(V, (.082, 1.690, .055), (.022, .024, .035), (-.0060, 0, 0))
    V = human.swell(V, (.055, 1.540, .070), (.034, .028, .050), (1.18, 1.04, 1.04))
    V = human.pull(V, (0, 1.515, .130), (.030, .020, .035), (0, -.0080, .0090), False)
    V = human.pull(V, (.028, 1.560, .135), (.014, .012, .030), (.001, -.0050, 0))
    return human.swell(V, (0, 1.602, .165), (.020, .014, .030), (1.10, 1.0, .82), False)


def drip(path, r, bulb=1.5, sides=10, flat=.75, normal=None):
    """A frozen run of metal: thin, with a drop at its end."""
    p = curve(path, 26)
    t = np.linspace(0, 1, 26)
    rad = r * (.75 + .25 * np.cos(t * 5)) * (1 - .35 * t) + r * (bulb - .65) * np.exp(-((t - .93) / .06) ** 2)
    rad[-1] *= .45
    V, F = outward(tube(p, np.stack([rad, rad * flat], 1), sides, normal=normal))
    return V, F


def beard(head, rng):
    """Stalactites of gold from jaw, chin and lip."""
    V, F = head.high(1)
    N = normals(V, F)
    x, y, z = V.T
    ax = np.abs(x)
    line_ = np.interp(ax, [0, .024, .032, .050, .075, .095], [1.540, 1.543, 1.565, 1.565, 1.585, 1.625])
    area = np.nonzero((y < line_) & (y > 1.500) & (z > .028) & (((x / .034) ** 2 + ((y - 1.555) / .015) ** 2) > 1))[0]
    parts = []
    for i in area[scatter(V[area], .0115, rng)]:
        p, n = V[i], N[i]
        mid = 1 - smoothstep(.0, .085, ax[i])
        L = (.035 + .075 * mid) * rng.uniform(.65, 1.25)
        a = p - n * .004
        b = p + n * .010 + v3(0, -L * .35, .004)
        e = p + n * .010 + v3(-.25 * p[0], -L, .010 + .012 * mid)
        parts.append(drip([a, b, e], rng.uniform(.0075, .0115), 1.2, 9, .9))
    for s in (1, -1):
        for k in range(5):
            x0 = s * (.005 + .0068 * k)
            z0 = head.surface(x0, 1.577)
            parts.append(drip([(x0, 1.579, z0 - .002), (x0 + s * .012, 1.572 - .002 * k, z0 + .006), (x0 + s * (.020 + .002 * k), 1.548 - .010 * k, z0 + .003 - .004 * k)], .0062, 1.1, 8, .9))
    return voxel(join(*parts), .0019, 3)


def crown(head, rng):
    """Crown sunk into the skull: seven uneven points, beaded rims, runs of gold over forehead and temples."""
    n, m = 336, 46
    a = np.linspace(0, 2 * np.pi, n, endpoint=False)
    s = np.linspace(0, 1, m)
    k = a / (2 * np.pi) * 7
    saw = np.abs((k % 1) * 2 - 1)
    tall = np.array([.150, .098, .125, .072, .112, .088, .120])[np.floor(k + .5).astype(int) % 7]
    tip = np.exp(-(np.minimum(k % 1, 1 - k % 1) / .23) ** 2 * 1.6)
    top = .040 + tall * tip ** 1.4
    lean = .020 * np.sin(a * 2 + .7) * tip
    Y = RIM + top[:, None] * s[None]
    flare = 1 + .20 * s[None] ** 1.5 * tip[:, None] + .02 * s[None]
    R = np.stack([.1235 * flare, .1405 * flare], -1)
    thick = .010 * (1 - .55 * s[None] * tip[:, None])
    X = np.stack([np.sin(a + 0)[:, None] * R[..., 0] + lean[:, None] * s[None] ** 2, Y - .012 * (1 - tip[:, None]) * s[None] * 0, np.cos(a)[:, None] * R[..., 1] + .008], -1)
    V = X.reshape(-1, 3).astype(F32)
    F = tris(grid(n, m, closed=True))
    if (normals(V, F) * (V * v3(1, 0, 1))).sum() < 0:
        F = F[:, ::-1]
    parts = [shell(V, F, np.broadcast_to(thick, (n, m)).ravel().astype(F32))]
    ring = np.stack([np.sin(a) * .1250, np.full(n, RIM), np.cos(a) * .1420 + .008], 1)
    out = np.stack([np.sin(a), 0 * a, np.cos(a)], 1)
    for y0, r, o in ((.002, .0075, .002), (.036, .0050, .004)):
        parts.append(outward(tube(ring + v3(0, y0, 0) + out * o, r * (1 + .10 * np.sin(a * 42)), 10, closed=True)))
    # Runs over the face, down to the cheeks.
    for x0, y1, r in ((-.012, 1.632, .0078), (-.036, 1.690, .0085), (-.062, 1.615, .0100), (-.083, 1.640, .0100), (.030, 1.688, .0070), (.055, 1.700, .0085), (.080, 1.655, .0085), (-.050, 1.672, .0072)):
        ys = np.linspace(RIM + .006, y1, 9)
        path = []
        for i, y0 in enumerate(ys):
            xx = x0 + .004 * np.sin(i * .9 + x0 * 90)
            path.append((xx, y0, head.surface(xx, min(y0, 1.745)) + .0030))
        parts.append(drip(path, r, 1.45, 10, .7, v3(x0 * 4, .1, 1)))
    # And over the back of the head.
    for t in np.linspace(1.9, 4.4, 9):
        L = rng.uniform(.03, .11)
        o = v3(np.sin(t), 0, np.cos(t))
        pts = [(o[0] * .110, RIM, o[2] * .118 + .004), (o[0] * .112, RIM - L * .5, o[2] * .116 + .004), (o[0] * .106, RIM - L, o[2] * .110 + .002)]
        parts.append(drip(pts, rng.uniform(.008, .012), 1.4, 10, .8))
    return voxel(join(*parts), .0021, 2)


def gems():
    """Rubies on the crown, one per point."""
    parts = []
    for k in range(7):
        a = k / 7 * 2 * np.pi
        o = v3(np.sin(a), 0, np.cos(a))
        c = v3(o[0] * .1305, RIM + .020, o[2] * .1475 + .008)
        lo = outward(lathe([(0, .0075), (.0050, .0070), (.0095, .0030), (.0100, .0), (.0085, -.003), (0, -.003)], 8))
        V = lo[0] * v3(1, 1, 1.25)
        u = np.cross([0, 1, 0], o)
        M = np.stack([u, o, np.cross(u, o)], 1)
        parts.append(((V @ M.T + c).astype(F32), lo[1]))
    return join(*parts)


# ---- robe ------------------------------------------------------------------------------------

def king_cape(n=300, m=220):
    """Robe from shoulder to shoulder, burnt away in tongues at the bottom."""
    u, v = np.linspace(0, 1, n), np.linspace(0, 1, m)
    top = curve([(.215, 1.455, -.050), (.190, 1.475, -.105), (.100, 1.490, -.150), (0, 1.492, -.165), (-.100, 1.490, -.150), (-.190, 1.475, -.105), (-.215, 1.455, -.050)], 200)[np.clip((u * 199).astype(int), 0, 199)]
    ragged = .085 * np.abs(np.sin(u * 17 + 1.5 * np.sin(u * 5))) ** 1.6 + .055 * np.abs(np.sin(u * 41 + 1)) ** 2 + .030 * np.abs(np.sin(u * 83)) ** 2
    bottom = np.stack([.40 - .80 * u, .225 + ragged + .05 * np.abs(2 * u - 1) ** 2, -.245 - .125 * np.sin(np.pi * u) ** .8], 1)
    P = top[:, None] * (1 - v[None, :, None]) + bottom[:, None] * v[None, :, None]
    P[..., 2] -= .050 * np.sin(np.pi * np.clip(v * 1.1, 0, 1))[None]
    ph = u[:, None] * 2 * np.pi
    wave = .60 * np.cos(ph * 5.5 + .4 + .7 * v[None]) + .32 * np.cos(ph * 9.7 + 1.2) + .20 * np.cos(ph * 16.0 + 3.0)
    amp = .008 + .030 * v[None] ** .8
    P[..., 2] -= wave * amp
    P[..., 0] += .5 * np.sin(ph * 5.5 + .4 + .7 * v[None]) * amp
    V = P.reshape(-1, 3).astype(F32)
    F = tris(grid(n, m))
    if normals(V, F)[:, 2].sum() > 0:
        F = F[:, ::-1]
    V = smooth(clear(V, chest, .026, V[:, 1] > .90), F, 4, .5)
    e = np.stack([np.repeat(u, m), np.tile(v, n), np.zeros(n * m)], 1)
    return shell(V, F, .0050), np.concatenate([e, e + [0, 0, 1]]).astype(F32)


def collar(rng):
    """Ermine: thick fur roll on the shoulders, open in front."""
    pts = [(.112, 1.392, .178), (.178, 1.440, .118), (.222, 1.487, .015), (.180, 1.512, -.085), (.085, 1.525, -.140), (0, 1.528, -.155)]
    pts = pts + [(-x, y, z) for x, y, z in pts[-2::-1]]
    path = curve(pts, 90)
    base = outward(tube(path, .036 + .006 * np.sin(np.linspace(0, np.pi, 90)), 18))
    V, F = base
    N = normals(V, F)
    ok = np.arange(len(V))
    fine = curve(pts, 400)
    _, near = nearest(V, fine)
    T = np.gradient(fine, axis=0)
    T /= np.linalg.norm(T, axis=1, keepdims=True)
    dense = outward(tube(fine, .036 + .006 * np.sin(np.linspace(0, np.pi, 400)), 60))
    Vd, Fd = dense
    Nd = normals(Vd, Fd)
    locks = []
    for i in scatter(Vd, .0170, rng, 900):
        p, n = Vd[i], Nd[i]
        if n[1] < -.75:
            continue
        g = v3(p[0] * 1.2, -1, p[2] * 1.6) + n * .5 + rng.normal(size=3) * .25
        g = g - n * (g @ n) * .8
        g /= np.linalg.norm(g)
        L = rng.uniform(.036, .058)
        locks.append(lock([p - n * .004, p + n * .013 + g * L * .45, p + n * .006 + g * L], rng.uniform(.0085, .0120), .6, 12, 7, n, .04, .8))
    return human.fuse(locks, base, .0026, 1)


def loin(front=True, n=130, m=200):
    """Panel of royal cloth hanging from the belt, torn at the end."""
    u, s = np.linspace(-1, 1, n), np.linspace(0, 1, m)
    ragged = .060 * np.abs(np.sin(u * 7 + 1)) ** 1.8 + .035 * np.abs(np.sin(u * 17)) ** 2
    end = .440 + ragged + .05 * np.abs(u)
    Y = .965 + (end[:, None] - .965) * s[None]
    half = .105 + .030 * s[None]
    X = u[:, None] * half
    z0 = .150 if front else -.150
    d = np.sign(z0)
    Z = z0 + d * (.030 * s[None] + .008 * np.cos(u[:, None] * 8 + .5) * s[None] + .005 * np.cos(u[:, None] * 17 + 2) * s[None] - .030 * u[:, None] ** 2)
    V = np.stack([X, Y, Z], -1).reshape(-1, 3).astype(F32)
    F = tris(grid(n, m))
    if normals(V, F)[:, 2].sum() * d < 0:
        F = F[:, ::-1]

    def under(P):
        q = np.stack([np.abs(P[..., 0]), P[..., 1], P[..., 2]], -1)
        return union(loft(P, BIG, 1, power=2.4), leg(q, RADII, 2.1, 1.06)[0], .03)
    V = smooth(clear(V, under, .020, V[:, 1] < 2), F, 4, .5)
    e = np.stack([np.repeat(u, m) * .5 + .5, np.tile(s, n), np.zeros(n * m)], 1)
    return shell(V, F, .0050), np.concatenate([e, e + [0, 0, 1]]).astype(F32)


def belt(n=150, sides=12):
    ring, D = around(lambda P: loft(P, BIG, 1, power=2.4), .955, n, grow=.016)
    band = outward(ring_band(ring, .032, .0075, sides, normal=D))
    beads = [outward(tube(ring + D * .006 + v3(0, k * .030, 0), .0068 * (1 + (.16 * np.sin(np.arange(n) * 2 * np.pi / 3) if n > 100 else 0)), max(5, sides // 2), closed=True)) for k in (1, -1)]
    return join(band, *beads)


def coin(at, normal, r, sides=22, turn=0.0):
    """One coin with a raised rim and a sun-like boss."""
    prof = [(0, .0040), (r * .30, .0040), (r * .36, .0026), (r * .74, .0026), (r * .80, .0044), (r * .96, .0044), (r, .0030), (r, -.0030), (r * .96, -.0044), (0, -.0044)]
    V, F = outward(lathe(prof, sides))
    o = np.asarray(normal, float) / np.linalg.norm(normal)
    u = np.cross([.3, .2, 1], o)
    u /= np.linalg.norm(u)
    M = np.stack([u, o, np.cross(u, o)], 1)
    return (V @ M.T + np.asarray(at)).astype(F32), F


def coins(rng):
    """Coins baked into the crust: left shoulder, flanks, belt."""
    field = lambda P: np.minimum(chest(P), muscles(np.stack([np.abs(P[..., 0]), P[..., 1], P[..., 2]], -1), 1.56))
    parts = []

    def put(p, r, lift=.004, tilt=.35):
        p = np.asarray(p, float)
        for _ in range(12):
            g = np.array([float(field((p + np.eye(3)[i] * .004)[None].astype(F32))[0] - field((p - np.eye(3)[i] * .004)[None].astype(F32))[0]) for i in range(3)])
            g /= max(np.linalg.norm(g), 1e-6)
            p = p - g * float(field(p[None].astype(F32))[0] - lift)
        n = g + rng.normal(size=3) * tilt
        parts.append(coin(p, n, r))
    for _ in range(26):
        t = rng.uniform(0, 2 * np.pi)
        put((.245 + rng.normal() * .035, 1.48 + rng.normal() * .02, rng.normal() * .065), rng.uniform(.019, .026))
    for _ in range(12):
        put((.15 + rng.normal() * .03, 1.06 + rng.normal() * .05, .12 + rng.normal() * .03), rng.uniform(.017, .023), .003, .2)
    for _ in range(7):
        put((-.14 + rng.normal() * .02, 1.02 + rng.normal() * .03, .13 + rng.normal() * .02), rng.uniform(.017, .022), .003, .2)
    return join(*parts)


def furnace():
    """Heart: glowing core behind a golden ring with iron bars. Extra x: 1 core, .5 ring, 0 bars."""
    c = HEART
    core = mesh_of(lambda P: sphere(P, c - v3(0, 0, .040), .046) + .0035 * noise(P, 70, 3), c - v3(.06, .06, .1), c + v3(.06, .06, .03), .003)
    b = np.linspace(0, 2 * np.pi, 80, endpoint=False)
    ring = np.stack([np.sin(b) * .064, np.cos(b) * .064, 0 * b], 1) + c + v3(0, 0, .012)
    ring[:, 2] -= 1.5 * ring[:, 0] ** 2
    r1 = outward(tube(ring, .0085 * (1 + .12 * np.sin(b * 16)), 12, closed=True))
    bars = []
    for x0 in (-.036, -.012, .012, .036):
        h = np.sqrt(.064 ** 2 - x0 ** 2)
        bars.append(outward(tube(curve([(x0, c[1] - h, c[2] + .008), (x0 * 1.1, c[1], c[2] + .030 - 3 * x0 ** 2), (x0, c[1] + h, c[2] + .008)], 24), .0048, 8)))
    m = join(core, r1, *bars)
    e = np.zeros((len(m[0]), 3), F32)
    e[:len(core[0]), 0] = 1
    e[len(core[0]):len(core[0]) + len(r1[0]), 0] = .5
    return m, e


def build():
    rng = np.random.default_rng(21)
    fig = Figure("kroesus", 2048)
    head = human.Head(shape=face, eyes=.98)
    fig.head = head
    big = lambda m: (enlarge(m[0], HEAD), m[1])
    lowV, lowF, uv = head.low()
    keep = (lowV[lowF][..., 1] < 1.775).any(1)
    # The face breaks up like the body, more finely.
    V, F = head.high(3)
    N = normals(V, F)
    gap, val = crust(V, 21, 5)
    calm = 1 - .75 * np.exp(-(((np.abs(V[:, 0]) - .038) / .022) ** 2 + ((V[:, 1] - 1.650) / .016) ** 2)) - .4 * np.exp(-((V[:, 0] / .034) ** 2 + ((V[:, 1] - 1.560) / .016) ** 2))
    Vh = V + N * ((-.0042 * (1 - smoothstep(0, .20, gap)) + .0018 * val + .0009 * fbm(V, 120, 3, 3)) * calm)[:, None]
    fig.add("head", big((Vh, F)), (enlarge(lowV, HEAD), lowF[keep], uv.reshape(-1, 3, 2)[keep].reshape(-1, 2)), body, 1.7, cage=.008)
    fig.add("eyes", big((head.eyes, head.eyeF)), big((head.eyes, head.eyeF)), rigid("Head"), 1.8)
    fig.add("beard", big(beard(head, rng)), 2600, rigid("Head"), 1.1, seams=75)
    fig.add("crown", big(crown(head, rng)), 3100, rigid("Head"), 1.0, seams=75)
    fig.add("gems", big(gems()), big(gems()), rigid("Head"), 1.4)

    wide = lambda V: body(V, arm=(.15, .28), armpit=.13)
    fig.add("chest", torso_mesh(), 5100, wide, .95, cage=.012)
    h, he = furnace()
    fig.add("heart", h, 900, mix(("Chest", .6), ("UpperChest", .4)), 1.4, extra=he)
    fig.add("legs", legs(), 4700, body, .85, cage=.012)
    fig.add("feet", feet(), 1300, body, .8, mirror=True, cage=.010)
    fig.add("armL", arm_dark(), 2000, lambda V: body(V, arm=(.12, .26), armpit=.13), .9, cage=.010)
    fig.add("armR", flip(arm_gold()), 2400, lambda V: body(V, arm=(.12, .26), armpit=.15), .95, cage=.010)
    lo, hi, W = human.fists(1.68, sleeve=.660)
    Vf, Ff = hi
    Nf = normals(Vf, Ff)
    g, v = crust(Vf, 24, 9)
    fig.add("fistL", (Vf + Nf * (-.0045 * (1 - smoothstep(0, .2, g)) + .0018 * v)[:, None], Ff), lo, W_of(lo, W), 1.1, cage=.008)
    lo2, hi2, W2 = human.fists(1.98, sleeve=.60)
    Vg, Fg = hi2
    Vg = Vg + normals(Vg, Fg) * (.0030 * fbm(Vg, 22, 3, 2))[:, None]
    fig.add("fistR", flip((Vg, Fg)), (lo2[0] * v3(-1, 1, 1), lo2[1][:, ::-1]), (lambda f: lambda V: swap(f(V * v3(-1, 1, 1))))(W_of(lo2, W2)), 1.0, cage=.010)

    c, ce = king_cape()
    fig.add("cape", c, king_cape(42, 18)[0], cape_weights(ce), .8, extra=ce, cage=.018)
    f, fe = collar(rng)
    fig.add("collar", f, 3300, lambda V: body(V, arm=(.19, .36)), .8, extra=fe, seams=80)
    for name, front in (("loin", True), ("tail", False)):
        l, le = loin(front)
        fig.add(name, l, loin(front, 14, 12)[0], lambda V: body(V, hem=.75), .85, extra=le, cage=.014)
    fig.add("belt", belt(), belt(40, 6), body, .8)
    fig.add("buckle", medallion((0, .955, .158), (0, 0, 1), .062), 700, rigid("Hips"), 1.4)
    fig.add("coins", coins(rng), 2300, coin_weights, 1.0)
    return fig


def coin_weights(V):
    """Every coin stays stiff: it follows the weights at its middle."""
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    from scipy.spatial import cKDTree
    pairs = np.array(list(cKDTree(V).query_pairs(.0065)))
    _, group = connected_components(coo_matrix((np.ones(len(pairs)), (pairs[:, 0], pairs[:, 1])), (len(V), len(V))))
    W = body(V, arm=(.13, .27), armpit=.13)
    for g in np.unique(group):
        on = group == g
        W[on] = W[on].mean(0) if np.ptp(V[on], 0).max() < .06 else W[on]
    return W


CLAY = (((0, 3, .95, 3.7), (35, 3, .95, 3.7), (180, 3, .95, 3.7), (-60, 3, .95, 3.7), (12, 0, 1.55, 1.5)), (440, 640))
COLORS = dict(head=0x3a3436, eyes=0xffc040, beard=0xe0a52e, crown=0xe0a52e, gems=0xc01530, chest=0x3a3436, heart=0xff9020, legs=0x3a3436, feet=0x3a3436, armL=0x3a3436, armR=0xe0a52e, fistL=0x3a3436, fistR=0xe0a52e,
              cape=0x6e1626, collar=0xe9e4da, loin=0x6e1626, tail=0x6e1626, belt=0xe0a52e, buckle=0xe0a52e, coins=0xe0a52e)


# ---- painting --------------------------------------------------------------------------------

GOLD, ROBE = 0xf7b733, 0x8a162c


def embers(P, x0=0.0):
    """How hot the cracks are at a place: most around the heart, patchy elsewhere."""
    near = np.exp(-(np.linalg.norm(P - HEART, axis=1) / .24) ** 2)
    return np.clip(.40 + 1.15 * fbm(P, 6, 3, 12) + .95 * near, .03, 1.5)


def paint_crust(layer, scale, seed=2, heat=1.0, gold=None, fine=True):
    P = layer.P
    gap, v = crust(P, scale, seed)
    layer.fill(0x453d40, .72, .05)
    layer.shade(1 + .35 * v + .25 * fbm(P, 40, 3, 6))
    ash = smoothstep(.1, .6, fbm(P, 15, 4, 17)) * smoothstep(-.2, .7, layer.N[:, 1])
    layer.fill(0x8a7f7a, .95, 0, .45 * ash)
    layer.fill(0xa39a95, mask=np.clip(layer.cur * 5, 0, .55))
    d1, d2, _ = cells(P, 160, 3)
    layer.relief(-.0006 * (1 - smoothstep(.0, .30, d2 - d1)) + .0004 * fbm(P, 210, 2, 9))
    layer.form(dark=.34, bright=1.2, cavity=.5, tint=(1, .97, .95))
    solid = 0 if gold is None else gold
    crack = (1 - smoothstep(.018, .070, gap)) * (1 - solid)
    halo = (1 - smoothstep(.04, .24, gap)) * (1 - solid)
    h = embers(P) * heat
    layer.fill(0x1a0804, .9, 0, crack)
    layer.light(0xff3a06, .60 * h, crack)
    layer.light(0xffa52e, .75 * np.clip(h - .35, 0, 1.2), (1 - smoothstep(.004, .036, gap)) * (1 - solid))
    layer.light(0xff3a06, .026 * h, halo)
    if fine:
        g2, _ = crust(P, scale * 2.6, 7)
        c2 = (1 - smoothstep(.015, .06, g2)) * (1 - solid)
        layer.light(0xff3a06, .16 * np.clip(h - .55, 0, 1), c2)
    return layer


def paint_robe(layer, end, burn=.16):
    """Brocade with golden suns, scorched towards the torn end where embers still glow. `end`: 0..1 to the edge."""
    u, v, inside = layer.E.T
    inside = smoothstep(.4, .6, inside)
    layer.cloth(ROBE, 900, .00008, vary=.16, rough=.78)
    return u, v, inside


def paint(fig, path):
    c, head = Canvas(fig), fig.head
    h = c.on("head")
    P = (h.P - P0) / HEAD + P0
    keep = h.P
    h.P = P
    paint_crust(h, 21, 5, .9, fine=False)
    # Dark sockets, glowing line of the mouth.
    ax = np.abs(P[:, 0])
    socket = np.exp(-(((ax - .038) / .026) ** 2 + ((P[:, 1] - 1.648) / .017) ** 2)) * (P[:, 2] > .05)
    h.fill(0x120807, .9, 0, .75 * socket)
    h.light(0xff5a10, .10, socket)
    mouth = np.exp(-((P[:, 1] - 1.5575) / .0022) ** 2) * (ax < .026) * (P[:, 2] > .10)
    h.light(0xff7a1c, .9, mouth)
    h.P = keep
    e = c.on("eyes")
    P = (e.P - P0) / HEAD + P0
    for m, r in head.eye_centres():
        d = (P - v3(*m)) / r
        on = np.sign(P[:, 0]) == np.sign(m[0])
        ang = np.arccos(np.clip(d[:, 2] / np.linalg.norm(d, axis=1), -1, 1))
        e.fill(0xffb347, .3, 0, on * 1.0)
        e.light(0xff8a1e, .85, on * (1 - smoothstep(.35, .95, ang) * .75))
        e.light(0xffe9a8, .75, on * (1 - smoothstep(.10, .42, ang)))
    for n in ("beard", "crown"):
        g = c.on(n)
        g.gold(GOLD, .22, .55, tarnish=.6, edges=.5)
        g.relief(.0005 * fbm(g.P, 90, 3, 5))
    g = c.on("crown")
    P = (g.P - P0) / HEAD + P0
    k = np.arctan2(P[:, 0], P[:, 2] - .008)
    # Engraving between the points and soot at the tips.
    band = line(P[:, 1] - RIM - .019, .020, .002)
    eng = line(np.mod(k / (2 * np.pi) * 28, 1) - .5, .22, .05) * band
    g.fill(0x5a2c08, .6, .3, eng * .6).relief(-.0009 * eng)
    g.fill(0x2b1408, .8, .2, .55 * smoothstep(RIM + .10, RIM + .19, P[:, 1]))
    r = c.on("gems")
    r.fill(0xb00f26, .08, .1)
    r.fill(0xff6a7a, mask=.6 * smoothstep(.3, .95, r.N[:, 1]))
    r.light(0xff1030, .55)

    t = c.on("chest")
    s = spill(t.P)
    paint_crust(t, 11.0, 2, 1.0, s)
    golden(t, s)
    t.light(0xff6a12, .35, np.exp(-((np.linalg.norm((t.P - HEART) * v3(1, 1, .6), axis=1) - .060) / .030) ** 2))
    t = c.on("legs")
    s = thighs(t.P)
    paint_crust(t, 11.5, 2, .8, s)
    golden(t, s)
    paint_crust(c.on("feet"), 15, 2, .9)
    paint_crust(c.on("armL"), 13, 2, 1.0)
    f = c.on("fistL")
    paint_crust(f, 24, 9, 1.1, fine=False)
    a = c.on("armR")
    a.gold(GOLD, .24, .55, tarnish=.7, edges=.45).relief(.0006 * fbm(a.P * v3(.4, 1, 1), 60, 3, 4))
    # Still hot towards the fist: it glows from within.
    hot = smoothstep(.50, .72, np.abs(a.x))
    a.light(0xff5a10, .10, hot * smoothstep(.2, .7, -a.cur * 8 + .3))
    f = c.on("fistR")
    f.gold(GOLD, .24, .55, tarnish=.8, edges=.45).relief(.0007 * fbm(f.P, 60, 3, 4))
    f.light(0xff4a0c, .55, np.clip(-f.cur * 7, 0, 1) * smoothstep(.72, .80, np.abs(f.x)) + .6 * (1 - smoothstep(.10, .40, f.ao)) * smoothstep(.74, .82, np.abs(f.x)))

    q = c.on("heart")
    k = q.E[:, 0]
    q.fill(0x241a18, .6, .35)
    ring = bump(k, .5, .15)
    q.fill(GOLD, .25, .55, ring).shade(1 - .4 * bump(q.N[:, 1], -.12, .3), ring)
    q.fill(0xff8a20, .8, 0, k > .8)
    q.light(0xff5a0e, .9, (k > .8) * 1.0)
    q.light(0xffd070, .9, (k > .8) * smoothstep(-.2, .5, fbm(q.P, 45, 3, 4)))
    q.light(0xff5a10, .22, (k < .2) * smoothstep(.3, -.6, q.N[:, 2]))

    c.settle("cape", 2)
    e = c.on("cape")
    u, v, inside = paint_robe(e, None)
    out = 1 - inside
    # Large sun in a ring, a scatter of small coins around it; printed straight from behind, so folds do not tear it.
    X, Y = -e.x, e.y - 1.015
    rad = np.hypot(X, Y)
    m = np.clip(sun(X, Y, .112, 14) + line(rad - .146, .009, .0012) + line(rad - .166, .003, .001), 0, 1)
    gu, gv = X / .082, Y / .082
    row = np.floor(gv)
    fu, fv = np.mod(gu + .5 * np.mod(row, 2), 1) - .5, np.mod(gv, 1) - .5
    dot = 1 - smoothstep(.0075, .0085, np.hypot(fu, fv) * .082)
    m = np.clip(m + dot * (rad > .195) * (v < .9), 0, 1)
    e.fill(GOLD, .42, .32, m * out * .95).relief(.0006 * m * out)
    side = np.clip(line(u - .018, .012, .001) + line(u - .982, .012, .001) + line(u - .038, .005, .001) + line(u - .962, .005, .001), 0, 1)
    e.fill(GOLD, .42, .35, side * out)
    e.fill(rgb(0x55161f), .92, 0, inside)
    e.form(dark=.32, bright=1.18, cavity=.75)
    scorch(e, v)
    for n in ("loin", "tail"):
        c.settle(n, 2)
        l = c.on(n)
        u, v, inside = paint_robe(l, None)
        out = 1 - inside
        trim = np.clip(line(np.abs(u - .5) - .455, .040, .004) + line(np.abs(u - .5) - .395, .014, .003), 0, 1)
        l.fill(GOLD, .42, .35, trim * out).relief(.0007 * trim * out)
        m = sun(l.x, l.y - .765, .062)
        l.fill(GOLD, .42, .35, m * out).relief(.0008 * m * out)
        l.fill(rgb(0x55161f), .92, 0, inside)
        l.form(dark=.34, bright=1.18, cavity=.75)
        scorch(l, v)
    f = c.on("collar")
    u, v, r = f.E.T
    f.fill(0xcfc6b8, .92, 0)
    f.fill(0xf6f1e8, mask=smoothstep(.1, .6, v))
    f.fill(0x14100f, mask=smoothstep(.55, .75, v) * (r > .80))
    s = np.sin(u * 21 + r * 50) * .6 + .4 * np.sin(u * 47 + r * 90)
    f.shade(1 + .13 * s).relief(.0006 * s)
    f.form(dark=.36, bright=1.08, cavity=.5)
    f.fill(0x2a1d18, mask=.35 * smoothstep(.25, .7, fbm(f.P, 11, 3, 5)))
    b = c.on("belt")
    b.gold(GOLD, .26, .55, tarnish=.75, edges=.5)
    ang = np.arctan2(b.x, b.z)
    eng = line(np.mod(ang * 7, 1) - .5, .16, .03) * line(b.y - .955, .034, .002) + line(np.abs(b.y - .955) - .019, .003)
    b.fill(0x5a2c08, .6, .3, np.clip(eng, 0, 1) * .75).relief(-.0011 * np.clip(eng, 0, 1))
    c.on("buckle").gold(GOLD, .22, .55, tarnish=.7)
    c.on("coins").gold(GOLD, .24, .55, tarnish=.85)
    c.glow_strength = 3.4
    return fig.export(c, path, extras={"figure": "Krösus"}, bones=EXTRA, quality=(80, 74, 78))


def golden(layer, mask):
    """Gold that has run over the crust."""
    layer.fill(GOLD, .24, .52, mask)
    up = layer.N[:, 1]
    layer.shade(np.stack([1 - .42 * bump(up, -.12, .3), 1 - .52 * bump(up, -.12, .3), 1 - .68 * bump(up, -.12, .3)], 1), mask)
    layer.fill(0xffd573, mask=.50 * smoothstep(.1, .95, up) * mask)
    layer.fill(0xffe6a4, mask=np.clip(layer.cur * 6, 0, .5) * mask)
    layer.fill(0x4a2408, .7, .2, mask * np.clip(1 - smoothstep(.12, .6, layer.ao), 0, 1) * .6)
    rim = np.clip(mask * (1 - mask) * 4, 0, 1)
    layer.fill(0x2a0e04, mask=rim * .7).light(0xff5a10, .5, rim)


def scorch(layer, v):
    """Burnt end of the cloth."""
    n = .5 + .5 * fbm(layer.P, 16, 4, 8)
    black = smoothstep(.62, .92, v + .30 * (n - .5))
    layer.fill(0x0d0908, .97, 0, black * .94)
    edge = smoothstep(.945, .985, v + .05 * (n - .5))
    layer.light(0xff4408, .85, edge * smoothstep(.35, .65, n))
    layer.light(0xff3a06, .5, bump(v + .30 * (n - .5), .80, .012) * smoothstep(.45, .7, noise(layer.P, 30, 4) * .5 + .5))
