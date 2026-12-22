"""Bodies and clothing in the T-pose of the Max skeleton as distance fields: torso, arms, legs, folds, boots, shells."""
import bpy
import numpy as np
from forge import arrays, mesh_object
from shapes import (F32, bump, chain, cone, curve, cut, ellipsoid, fbm, grid, join, laplacian, loft, mesh_of, nearest, noise, normals, shell, smooth, smoothstep, tris, tube, union, v3)

SHOULDER, ELBOW, WRIST = .201, .466, .695
ARM_Y, HIP, KNEE, ANKLE = 1.417, .855, .47, .121


# ---- folds -----------------------------------------------------------------------------------

def fold_set(rng, n, t, spread, height, width, slope=.25, half=(.6, 1.6), around=(-np.pi, np.pi), sag=.0):
    """Random creases (t0, angle, half width, slope, sag, height, width) of a sleeve or trouser leg."""
    return [(t + rng.uniform(-spread, spread), rng.uniform(*around), rng.uniform(*half), rng.uniform(-slope, slope),
             sag * rng.uniform(.5, 1.5), height * rng.uniform(.55, 1.15), width * rng.uniform(.75, 1.3)) for _ in range(n)]


def folds(t, a, creases):
    """Height of creases over a tube: t along it in metres, a the angle around it. Crisp ridges with a soft valley beside."""
    out = np.zeros_like(t)
    for t0, a0, half, slope, sag, h, w in creases:
        d = np.mod(a - a0 + np.pi, 2 * np.pi) - np.pi
        window = np.clip(1 - (d / half) ** 2, 0, 1) ** 1.5
        u = (t - t0 - slope * d * .06 - sag * d * d) / w
        out += h * window * (1 / (1 + 2.2 * u * u) ** 1.5 - .42 * np.exp(-((u + 1.5) / .9) ** 2))
    return out


def drape(x, y, lines):
    """Creases across a flat area: lines [(x0, y0, x1, y1, height, width)] with fading ends."""
    out = np.zeros_like(x)
    for x0, y0, x1, y1, h, w in lines:
        dx, dy = x1 - x0, y1 - y0
        L = np.hypot(dx, dy)
        s = ((x - x0) * dx + (y - y0) * dy) / L ** 2
        d = ((x - x0) * dy - (y - y0) * dx) / L
        d = d + .12 * L * (s - .5) ** 2 * np.sign(h)
        out += abs(h) * np.clip(1 - (2 * s - 1) ** 2, 0, 1) ** .8 * (1 / (1 + 2 * (d / w) ** 2) ** 1.5 - .35 * np.exp(-((d / w + 1.5) / .9) ** 2))
    return out


# ---- body fields -----------------------------------------------------------------------------

TORSO = [(.74, .130, .100, 0, -.004), (.84, .150, .112, 0, -.004), (.92, .148, .108, 0, -.002), (1.00, .144, .104, 0, 0), (1.08, .152, .110, 0, .002),
         (1.18, .174, .122, 0, .002), (1.27, .190, .126, 0, -.002), (1.34, .186, .115, 0, -.008), (1.40, .140, .090, 0, -.012), (1.445, .080, .070, 0, -.008), (1.50, .060, .060, 0, 0)]


def torso(P, grow=0.0, levels=TORSO, chest=1.0, power=2.5):
    d = loft(P, levels, 1, power=power)
    q = np.stack([np.abs(P[..., 0]), P[..., 1], P[..., 2]], -1)
    d = union(d, ellipsoid(q, (.080, 1.300, .066), (.094, .058, .060)), .05 * chest) if chest else d
    d = union(d, cone(q, (.04, 1.45, -.02), (.185, 1.425, -.012), .034, .044), .05)
    return d - grow


def arm_axis(x):
    """Middle of the arm (y, z) at x."""
    return ARM_Y - .004 * smoothstep(.25, .6, x), .004 * smoothstep(.45, .7, x)


def muscles(P, bulk=1.0):
    """Muscular left arm: deltoid, biceps, triceps, forearm."""
    y = ARM_Y
    d = cone(P, (.17, y, 0), (ELBOW, y, 0), .060 * bulk, .040 * bulk)
    d = union(d, ellipsoid(P, (.215, y + .012, .0), (.080 * bulk, .076 * bulk, .078 * bulk)), .02)
    d = union(d, ellipsoid(P, (.345, y + .012, .024), (.088, .044 * bulk, .042 * bulk)), .018)
    d = union(d, ellipsoid(P, (.335, y - .010, -.028), (.095, .046 * bulk, .042 * bulk)), .018)
    d = union(d, ellipsoid(P, (.462, y - .002, -.022), (.030, .026, .026)), .02)
    d = union(d, ellipsoid(P, (.530, y + .008, .016), (.082, .046 * bulk, .042 * bulk)), .016)
    d = union(d, ellipsoid(P, (.545, y - .010, -.018), (.085, .044 * bulk, .038 * bulk)), .016)
    d = union(d, cone(P, (.55, y, 0), (.72, y - .004, .006), .042 * bulk, .032), .03)
    return d


def leg_line(y):
    """Middle of the left leg (x, z) and its angle basis at height y."""
    x = np.interp(y, [.0, KNEE, HIP, 1.0], [.133, .123, .112, .100]).astype(F32)
    z = np.interp(y, [.12, .30, KNEE, .66, HIP], [-.012, -.010, .004, .006, .000]).astype(F32)
    return x, z


def leg(P, radii, power=2.2, flat=1.05):
    """Leg tube with radii [(y, r)] around the leg's line; returns distance and angle (0 = front)."""
    from scipy.interpolate import PchipInterpolator
    y = P[..., 1]
    L = np.array(radii, float)
    r = PchipInterpolator(L[:, 0], L[:, 1])(np.clip(y, L[0, 0], L[-1, 0])).astype(F32)
    cx, cz = leg_line(y)
    dx, dz = P[..., 0] - cx, P[..., 2] - cz
    k = (np.abs(dx) ** power + np.abs(dz / flat) ** power + 1e-9) ** (1 / power)
    d = np.maximum(k - r, np.maximum(L[0, 0] - y, y - L[-1, 0]))
    return d, np.arctan2(dx, dz)


def trousers(radii, rng, blouse=.40, step=.0045, waist=1.0, knee=1.0, amount=1.0, crotch=.80, grow=.012, extra=None, power=2.2):
    """Both trouser legs with hips up to the belt; folds at knee, crotch and above the boots (`blouse`)."""
    creases = fold_set(rng, 13, blouse, .055, .0085 * amount, .013, .5, (.9, 2.4), sag=.006)
    creases += fold_set(rng, 7, KNEE + .012, .045, .0050 * knee * amount, .011, .7, (.5, 1.1), (-.9, .9))
    creases += fold_set(rng, 8, KNEE + .0, .06, .0065 * knee * amount, .012, .5, (.7, 1.4), (np.pi - 1.0, np.pi + 1.0))
    creases += fold_set(rng, 7, .64, .09, .0045 * amount, .018, 1.4, (.5, 1.2))
    # Pull lines from the crotch over the thigh.
    lines = [(.02, .80, .16, .87, .0065, .011), (.02, .785, .165, .815, .0055, .011), (.03, .765, .15, .74, .005, .012), (.03, .74, .13, .67, .004, .013)]

    def field(P):
        q = np.stack([np.abs(P[..., 0]), P[..., 1], P[..., 2]], -1)
        d, a = leg(q, radii, power)
        a = np.where(P[..., 0] < 0, a + .35, a)
        t = q[..., 1] + np.where(P[..., 0] < 0, .011, 0)
        d = d - folds(t, a, creases)
        hips = loft(P, [l for l in TORSO if l[0] < 1.1], 1, power=2.5) - grow
        hips = np.maximum(hips, crotch - P[..., 1])
        hips = np.maximum(hips, P[..., 1] - waist)
        d = union(d, hips, .035)
        front = drape(q[..., 0], q[..., 1], lines) * smoothstep(-.02, .06, np.abs(P[..., 2]))
        d = d - front * amount
        d = d - .0016 * amount * fbm(P, 24, 3, 9)
        d = np.maximum(d, P[..., 1] - waist)
        return extra(P, d) if extra else d
    return mesh_of(field, (-.27, radii[0][0] - .01, -.2), (.27, waist + .01, .2), step)


# ---- feet ------------------------------------------------------------------------------------

def footprint(x, z, width=.052, heel=.042, back=-.09, toe=.205):
    """Distance to the outline of the left sole in the ground plane, and its middle line."""
    pts = [(.1315, back + heel, heel), (.1350, .030, heel * .92), (.1455, toe - width * 1.75, width * 1.05), (.1450, toe - width * .93, width * .93)]
    d = None
    for (x0, z0, r0), (x1, z1, r1) in zip(pts, pts[1:]):
        dx, dz = x1 - x0, z1 - z0
        t = np.clip(((x - x0) * dx + (z - z0) * dz) / (dx * dx + dz * dz), 0, 1)
        e = np.hypot(x - x0 - t * dx, z - z0 - t * dz) - (r0 + (r1 - r0) * t)
        d = e if d is None else union(d, e, .02)
    return d.astype(F32), np.interp(z, [p[1] for p in pts], [p[0] for p in pts]).astype(F32)


def vamp(y, z, edge, h, reach, floor):
    """Rounded body over a sole outline: `edge` its distance, `h` the height, `reach` the depth of the rounding."""
    k = (np.clip(1 + edge / reach, 0, 4) ** 2.6 + np.clip((y - floor) / np.maximum(h - floor, .01), 0, 4) ** 2.6 + 1e-9) ** (1 / 2.6)
    return np.maximum((k - 1) * np.minimum(reach, h), floor - y)


def boot(P, top=.36, shaft=.062, toe=.205, back=-.092, width=.052, heel=.045, height=.095, sole=.030, ankle=.055):
    """Left boot: sole, vamp, shaft. Returns (upper, sole) distances."""
    x, y, z = P[..., 0], P[..., 1], P[..., 2]
    edge, _ = footprint(x, z, width, heel, back, toe)
    t = np.clip((z - back) / (toe - back), 0, 1)
    h = np.interp(t, [0, .1, .35, .55, .75, .92, 1], [height * 1.1, height * 1.35, height * 1.45, height * 1.12, height * .86, height * .74, height * .62]).astype(F32)
    neck = cone(P, (.133, .09, -.018), (.131, .20, -.014), ankle, ankle * .96)
    tube_ = cone(P, (.131, .20, -.014), (.1275, top, -.006), ankle * .97, shaft)
    upper = union(union(vamp(y, z, edge, h, .046, sole * .4), neck, .045), tube_, .03)
    upper = np.maximum(upper, y - top)
    return upper, np.maximum(edge - .005, np.maximum(-y, y - sole))


# ---- sheets and trims ------------------------------------------------------------------------

def voxel(mesh, size=.0025, steps=2):
    """One closed skin around joined shapes."""
    o = mesh_object("vox", *mesh)
    bpy.context.view_layer.objects.active = o
    m = o.modifiers.new("r", "REMESH")
    m.mode, m.voxel_size = "VOXEL", size
    V, F = arrays(o)
    bpy.data.objects.remove(o)
    return (smooth(V, F, steps, .5), F) if steps else (V, F)


def ring_band(points, width, thickness, sides=10, normal=None):
    """Flat band along a closed loop: `width` lies across, `thickness` towards the normal."""
    n = len(points)
    return tube(points, np.stack([np.full(n, width), np.full(n, thickness)], 1), sides, normal=normal, closed=True)


def around(field, y, n=96, center=(0, 0), reach=.4, grow=0.0, tilt=0.0):
    """Closed loop where a horizontal plane at height y cuts a distance field, seen from `center`."""
    a = np.linspace(0, 2 * np.pi, n, endpoint=False)
    D = np.stack([np.sin(a), np.zeros(n), np.cos(a)], 1)
    lo, hi = np.zeros(n), np.full(n, reach)
    for _ in range(26):
        mid = (lo + hi) / 2
        P = D * mid[:, None] + v3(center[0], 0, center[1])
        P[:, 1] = y + tilt * P[:, 2]
        inside = field(P.astype(F32)) < grow
        lo, hi = np.where(inside, mid, lo), np.where(inside, hi, mid)
    P = D * lo[:, None] + v3(center[0], 0, center[1])
    P[:, 1] = y + tilt * P[:, 2]
    return P, D


def rivets(points, dirs, r=.005, flat=.6, sides=10):
    """Domed rivet heads."""
    out = []
    for p, d in zip(points, dirs):
        d = np.asarray(d, float) / np.linalg.norm(d)
        a = np.cross(d, [0, 1, 0] if abs(d[1]) < .9 else [1, 0, 0])
        a /= np.linalg.norm(a)
        b = np.cross(d, a)
        rows, V = 4, []
        for i in range(rows):
            e = i / rows * np.pi / 2
            for j in range(sides):
                s = j / sides * 2 * np.pi
                V.append(np.asarray(p) + r * (np.cos(e) * (a * np.cos(s) + b * np.sin(s)) + d * np.sin(e) * flat))
        V.append(np.asarray(p) + r * d * flat)
        F = []
        for i in range(rows - 1):
            for j in range(sides):
                k = (j + 1) % sides
                F.append((i * sides + j, i * sides + k, (i + 1) * sides + k, (i + 1) * sides + j))
        T = list(tris(np.array(F)))
        T += [((rows - 1) * sides + j, (rows - 1) * sides + (j + 1) % sides, rows * sides) for j in range(sides)]
        V, T = np.array(V, F32), np.array(T, np.int32)
        n = np.cross(V[T[0, 1]] - V[T[0, 0]], V[T[0, 2]] - V[T[0, 0]])
        out.append((V, T if n @ (V[T[0]].mean(0) - np.asarray(p)) > 0 else T[:, ::-1]))
    return join(*out)


def outward(mesh, center=None):
    """Turns a closed mesh right side out (by its signed volume)."""
    V, F = mesh[0], tris(mesh[1])
    c = V.mean(0)
    vol = np.einsum("ij,ij->i", V[F[:, 0]] - c, np.cross(V[F[:, 1]] - c, V[F[:, 2]] - c)).sum()
    return (V, F) if vol > 0 else (V, F[:, ::-1])


# ---- street clothes --------------------------------------------------------------------------

def shoulders(P, grow=.008, arm=.079):
    """Torso with the slopes and heads of the shoulders."""
    q = np.stack([np.abs(P[..., 0]), P[..., 1], P[..., 2]], -1)
    return union(torso(P, grow), cone(q, (.10, 1.41, -.004), (.215, 1.417, 0), arm, arm - .002), .04)


def coat(P, grow, sleeve, hem, flare=.0, cuff=.70, k=.05):
    """Loose top with sleeves: distance, share of the sleeve (0..1), sleeve angle. `sleeve`: radii [(x, r)]."""
    from scipy.interpolate import PchipInterpolator
    x, y, z = np.abs(P[..., 0]), P[..., 1], P[..., 2]
    q = np.stack([P[..., 0] / (1 + flare * smoothstep(1.15, .85, y)), y, z / (1 + flare * smoothstep(1.15, .85, y))], -1)
    d = torso(q, grow, chest=.6)
    L = np.array(sleeve, float)
    r = PchipInterpolator(L[:, 0], L[:, 1])(np.clip(x, L[0, 0], L[-1, 0])).astype(F32)
    cy, cz = arm_axis(x)
    s = np.hypot(y - cy, z - cz) - r
    s = np.maximum(s, np.maximum(.10 - x, x - cuff))
    out = union(d, s, k)
    return np.maximum(out, hem - y), smoothstep(-.03, .03, d - s), np.arctan2(z - cz, y - cy)


def sleeve_folds(rng, amount=1.0):
    """Creases of a soft sleeve: stacked above the cuff, zigzag in the bend of the elbow (front), pulls at the shoulder."""
    f = fold_set(rng, 12, .625, .045, .0075 * amount, .012, .5, (.9, 2.6), sag=.004)
    f += fold_set(rng, 9, ELBOW, .05, .0065 * amount, .011, .7, (.6, 1.4), (.7, 2.4))
    f += fold_set(rng, 6, .33, .07, .0050 * amount, .015, 1.0, (.6, 1.5))
    return f


def body_folds(amount=1.0):
    """Pull lines of a loose top from the shoulders and armpits to the hem: (x, y) lines for front and back."""
    a = amount
    front = [(-.17, 1.36, -.05, 1.20, .006 * a, .014), (.17, 1.37, .06, 1.18, .006 * a, .014), (-.18, 1.30, -.02, 1.06, .006 * a, .015), (.18, 1.29, .03, 1.02, .006 * a, .015),
             (-.17, 1.16, -.03, .95, .007 * a, .014), (.17, 1.14, .05, .93, .007 * a, .014), (-.16, 1.02, .02, .92, .006 * a, .012), (.16, 1.00, -.02, .90, .006 * a, .012)]
    back = [(.17, 1.38, -.02, 1.24, .006 * a, .014), (-.17, 1.36, .02, 1.17, .006 * a, .014), (.18, 1.22, -.04, 1.02, .007 * a, .015), (-.18, 1.18, .05, .98, .007 * a, .015),
            (.15, 1.05, -.08, .92, .007 * a, .013), (-.16, 1.03, .06, .90, .006 * a, .013)]
    return front, back


def sneaker(P, height=.125, sole=.040, width=.054, toe=.215, back=-.100):
    """Chunky left trainer: (upper, sole) distances; the sole swells and steps, the collar is padded."""
    x, y, z = P[..., 0], P[..., 1], P[..., 2]
    edge, _ = footprint(x, z, width, .047, back, toe)
    t = np.clip((z - back) / (toe - back), 0, 1)
    h = np.interp(t, [0, .10, .30, .48, .62, .80, .93, 1], np.array([.112, .122, .128, .118, .092, .070, .062, .054])).astype(F32)
    up = vamp(y, z, edge + .003, h, .048, .012)
    collar = np.maximum(np.maximum(cone(P, (.133, .07, -.024), (.1325, height + .012, -.026), .056, .053), y - height - .014 + .25 * np.clip(z, -.09, .06) * -1 * .3), .05 - y)
    up = union(up, collar, .03)
    # Toe bumper and heel counter as raised panels.
    up = up - .0022 * smoothstep(.150, .158, z + .10 * (y - .05)) - .0022 * smoothstep(-.052, -.062, z + .25 * (y - .06)) - .0020 * smoothstep(.060, .054, y) * smoothstep(-.05, -.04, z)
    swell = .008 + .0045 * np.cos((y - .020) * 150) - .006 * smoothstep(.030, .048, y)
    top = sole + .010 * smoothstep(.02, -.09, z) + .006 * smoothstep(.12, .21, z)
    s = np.maximum(edge - swell, np.maximum(-y, y - top))
    s = s + .0010 * smoothstep(.55, .8, np.sin(z * 210)) * smoothstep(.016, .010, y)
    return up, s


def laces(field, zs, half=.026, r=.0034, sides=8, n=26):
    """Flat laces across the instep of the left shoe, lying on `field`."""
    out = []
    _, c = footprint(np.array(zs, F32) * 0, np.array(zs, F32))
    for z, cx in zip(zs, c):
        x = np.linspace(-half, half, n)
        lo, hi = np.full(n, .03), np.full(n, .22)
        for _ in range(22):
            mid = (lo + hi) / 2
            P = np.stack([cx + x, mid, np.full(n, z) + .10 * (mid - .10) * 0], 1).astype(F32)
            inside = field(P) < 0
            lo, hi = np.where(inside, mid, lo), np.where(inside, hi, mid)
        path = np.stack([cx + x, lo + .0022 * (1 - (x / half) ** 4) - .0015, np.full(n, z)], 1)
        out.append(outward(tube(path, np.tile([r * 1.35, r * .62], (n, 1)), sides, normal=v3(0, 1, .45))))
    return join(*out)
