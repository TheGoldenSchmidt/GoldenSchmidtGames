"""
Shape toolkit of the forge figures: signed distance fields, tubes, plates and folds in numpy.

Space of the game: +X the figure's left, +Y up, +Z forward, metres, T-pose of the Max skeleton.
A mesh is a pair (V, F): float32 (n, 3) and int32 triangles (m, 3).
"""
import numpy as np
from skimage.measure import marching_cubes

F32 = np.float32


def v3(*a):
    return np.asarray(a, F32)


def smoothstep(a, b, x):
    t = np.clip((np.asarray(x, F32) - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def bump(x, c, w):
    """Smooth bell of half width w around c."""
    return np.exp(-((x - c) / w) ** 2)


# ---- noise ---------------------------------------------------------------------------------

def _hash(i, j, k, seed):
    h = (i * 374761393 + j * 668265263 + k * 2147483647 + seed * 1274126177) & 0xFFFFFFFF
    h = ((h ^ (h >> 13)) * 1274126177) & 0xFFFFFFFF
    return ((h ^ (h >> 16)) & 0xFFFF).astype(F32) / 32767.5 - 1


def noise(P, scale=1.0, seed=0):
    """Smooth value noise, about -1..1. `scale` is the frequency (1/m), scalar or per axis."""
    Q = np.asarray(P, F32) * np.asarray(scale, F32)
    i = np.floor(Q).astype(np.int64)
    f = (Q - i).astype(F32)
    f = f * f * f * (f * (f * 6 - 15) + 10)
    out = 0
    for a in (0, 1):
        wa = f[..., 0] if a else 1 - f[..., 0]
        for b in (0, 1):
            wb = f[..., 1] if b else 1 - f[..., 1]
            for c in (0, 1):
                wc = f[..., 2] if c else 1 - f[..., 2]
                out = out + wa * wb * wc * _hash(i[..., 0] + a, i[..., 1] + b, i[..., 2] + c, seed)
    return out


def fbm(P, scale=1.0, octaves=4, seed=0, gain=.5):
    out, amp, total = 0, 1.0, 0.0
    s = np.asarray(scale, F32)
    for o in range(octaves):
        out = out + amp * noise(P, s, seed + 17 * o)
        total += amp
        amp *= gain
        s = s * 2.03
    return out / total


def cells(P, scale=1.0, seed=0):
    """Worley noise: distance to the nearest and second nearest point (cell units) and the cell's random value."""
    Q = np.asarray(P, F32) * np.asarray(scale, F32)
    i = np.floor(Q).astype(np.int64)
    f = (Q - i).astype(F32)
    d1 = np.full(Q.shape[:-1], 9, F32)
    d2 = d1.copy()
    value = np.zeros_like(d1)
    for a in (-1, 0, 1):
        for b in (-1, 0, 1):
            for c in (-1, 0, 1):
                n = i + np.array([a, b, c])
                p = np.stack([_hash(n[..., 0], n[..., 1], n[..., 2], seed + s) * .5 + .5 for s in (1, 2, 3)], -1)
                d = np.linalg.norm(p + np.array([a, b, c], F32) - f, axis=-1)
                closer = d < d1
                d2 = np.where(closer, d1, np.minimum(d2, d))
                value = np.where(closer, _hash(n[..., 0], n[..., 1], n[..., 2], seed + 9), value)
                d1 = np.where(closer, d, d1)
    return d1, d2, value


# ---- signed distances ----------------------------------------------------------------------

def sphere(P, c, r):
    return np.linalg.norm(P - v3(*c), axis=-1) - r


def ellipsoid(P, c, r):
    q = (P - v3(*c)) / v3(*r)
    k = np.linalg.norm(q, axis=-1)
    g = np.linalg.norm(q / v3(*r), axis=-1)
    return k * (k - 1) / np.maximum(g, 1e-6)


def cone(P, a, b, ra, rb):
    """Capsule between a and b with radii ra, rb."""
    a, b = v3(*a), v3(*b)
    ab = b - a
    t = np.clip(((P - a) @ ab) / float(ab @ ab), 0, 1)
    return np.linalg.norm(P - a - t[..., None] * ab, axis=-1) - (ra + (rb - ra) * t)


def chain(P, points, radii, k=0.0):
    d = None
    for i in range(len(points) - 1):
        e = cone(P, points[i], points[i + 1], radii[i], radii[i + 1])
        d = e if d is None else union(d, e, k)
    return d


def box(P, c, half, r=0.0, rot=None):
    q = P - v3(*c)
    if rot is not None:
        q = q @ np.asarray(rot, F32)
    q = np.abs(q) - (v3(*half) - r)
    return np.linalg.norm(np.maximum(q, 0), axis=-1) + np.minimum(q.max(-1), 0) - r


def rotation(x=0, y=0, z=0):
    """Rotation matrix from degrees, applied z, x, y; its columns are the turned axes."""
    x, y, z = np.radians([x, y, z])
    Rx = np.array([[1, 0, 0], [0, np.cos(x), -np.sin(x)], [0, np.sin(x), np.cos(x)]])
    Ry = np.array([[np.cos(y), 0, np.sin(y)], [0, 1, 0], [-np.sin(y), 0, np.cos(y)]])
    Rz = np.array([[np.cos(z), -np.sin(z), 0], [np.sin(z), np.cos(z), 0], [0, 0, 1]])
    return (Ry @ Rx @ Rz).astype(F32)


def torus(P, c, axis, R, r):
    q = P - v3(*c)
    n = v3(*axis) / np.linalg.norm(axis)
    h = q @ n
    rad = np.linalg.norm(q - h[..., None] * n, axis=-1)
    return np.hypot(rad - R, h) - r


def union(a, b, k=0.0):
    if k <= 0:
        return np.minimum(a, b)
    h = np.maximum(k - np.abs(a - b), 0) / k
    return np.minimum(a, b) - h * h * k * .25


def cut(a, b, k=0.0):
    """a without b."""
    return -union(-a, b, k)


def both(a, b, k=0.0):
    return -union(-a, -b, k)


def loft(P, levels, axis=1, center=(0, 0), power=2.4, twist=None):
    """
    Body of elliptic slices along an axis: levels = [(t, r1, r2, c1, c2)], radii and centre in the two
    other axes, smoothly interpolated. Approximate distance, fine for unions and marching cubes.
    """
    L = np.array([(l + (0, 0))[:5] if len(l) < 5 else l for l in levels], float)
    others = [i for i in range(3) if i != axis]
    t = P[..., axis]
    from scipy.interpolate import PchipInterpolator
    s = np.clip(t, L[0, 0], L[-1, 0])
    r1, r2, c1, c2 = (PchipInterpolator(L[:, 0], L[:, i])(s).astype(F32) for i in (1, 2, 3, 4))
    x = np.abs(P[..., others[0]] - c1) / r1
    y = np.abs(P[..., others[1]] - c2) / r2
    k = (x ** power + y ** power + 1e-9) ** (1 / power)
    d = (k - 1) * np.minimum(r1, r2)
    end = np.maximum(L[0, 0] - t, t - L[-1, 0])
    return np.maximum(d, end)


def mesh_of(field, lo, hi, step=.004, chunk=48):
    """Marching cubes over the box lo..hi of field(P) -> distance."""
    lo, hi = v3(*lo), v3(*hi)
    n = np.ceil((hi - lo) / step).astype(int) + 1
    ax = [lo[i] + step * np.arange(n[i], dtype=F32) for i in range(3)]
    D = np.empty(tuple(n), F32)
    yz = np.stack(np.meshgrid(ax[1], ax[2], indexing="ij"), -1)
    for a in range(0, n[0], chunk):
        xs = ax[0][a:a + chunk]
        P = np.empty((len(xs),) + yz.shape[:2] + (3,), F32)
        P[..., 0] = xs[:, None, None]
        P[..., 1:] = yz[None]
        D[a:a + chunk] = field(P)
    if D.min() > 0:
        raise ValueError("leere Form")
    D = np.pad(D, 1, constant_values=max(.01, float(np.abs(D).max())))
    V, F, _, _ = marching_cubes(D, 0, spacing=(step,) * 3)
    a, b, c = V[F[:, 0]], V[F[:, 1]], V[F[:, 2]]
    if np.einsum("ij,ij->i", a, np.cross(b, c)).sum() < 0:
        F = F[:, ::-1]
    return (V - step + lo).astype(F32), F.astype(np.int32)


# ---- meshes --------------------------------------------------------------------------------

def tris(F):
    """Triangles from faces of three or four corners."""
    F = np.asarray(F)
    return F.astype(np.int32) if F.shape[1] == 3 else np.concatenate([F[:, [0, 1, 2]], F[:, [0, 2, 3]]]).astype(np.int32)


def normals(V, F):
    n = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])
    N = np.zeros_like(V)
    for i in range(3):
        np.add.at(N, F[:, i], n)
    return N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)


def laplacian(V, F):
    import scipy.sparse as sp
    i = np.concatenate([F[:, 0], F[:, 1], F[:, 2]])
    j = np.concatenate([F[:, 1], F[:, 2], F[:, 0]])
    A = sp.coo_matrix((np.ones(len(i)), (i, j)), (len(V), len(V))).tocsr()
    A = ((A + A.T) > 0).astype(float)
    return sp.diags(1 / np.maximum(np.asarray(A.sum(1)).ravel(), 1)) @ A


def smooth(V, F, steps=10, amount=.6, mask=None, keep=True):
    """Laplacian smoothing (Taubin when `keep`: without shrinking)."""
    A = laplacian(V, F)
    V = V.astype(float)
    m = 1 if mask is None else np.asarray(mask)[:, None]
    for _ in range(steps):
        V = V + m * amount * (A @ V - V)
        if keep:
            V = V - m * amount * 1.04 * (A @ V - V)
    return V.astype(F32)


def join(*meshes):
    Vs, Fs, at = [], [], 0
    for V, F in meshes:
        Vs.append(V)
        Fs.append(tris(F) + at)
        at += len(V)
    return np.concatenate(Vs).astype(F32), np.concatenate(Fs).astype(np.int32)


def flip(mesh):
    """The other side of the body."""
    V, F = mesh
    return V * v3(-1, 1, 1), tris(F)[:, ::-1]


def move(mesh, offset=(0, 0, 0), rot=None, scale=1.0, pivot=(0, 0, 0)):
    V, F = mesh
    p = v3(*pivot)
    W = (V - p) * np.asarray(scale, F32)
    if rot is not None:
        W = W @ np.asarray(rot, F32).T
    return (W + p + v3(*offset)).astype(F32), F


def grid(nu, nv, closed=False, caps=False):
    """Quads of a (nu × nv) grid, vertex index u * nv + v; closed joins the last u row to the first."""
    u = np.arange(nu if closed else nu - 1)[:, None]
    v = np.arange(nv - 1)[None]
    a = (u * nv + v).ravel()
    b = (((u + 1) % nu) * nv + v).ravel()
    return np.stack([a, b, b + 1, a + 1], 1).astype(np.int32)


def frames(path):
    """Tangents and a twist-free normal frame along a polyline."""
    path = np.asarray(path, float)
    T = np.gradient(path, axis=0)
    T /= np.linalg.norm(T, axis=1, keepdims=True)
    N = np.zeros_like(T)
    first = np.array([0, 1, 0]) if abs(T[0, 1]) < .9 else np.array([0, 0, 1])
    N[0] = first - T[0] * (first @ T[0])
    N[0] /= np.linalg.norm(N[0])
    for i in range(1, len(T)):
        n = N[i - 1] - T[i] * (N[i - 1] @ T[i])
        N[i] = n / np.linalg.norm(n)
    return T, N, np.cross(T, N)


def curve(points, n=40):
    """Smooth curve through points (centripetal-like cubic through arc length)."""
    from scipy.interpolate import CubicSpline
    P = np.asarray(points, float)
    s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1) ** .7)])
    dense = CubicSpline(s, P)(np.linspace(0, s[-1], 400))
    a = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(dense, axis=0), axis=1))])
    return np.stack([np.interp(np.linspace(0, a[-1], n), a, dense[:, i]) for i in range(3)], 1)


def tube(path, radius, sides=12, flat=1.0, normal=None, closed=False, caps=True):
    """
    Tube along a path; radius scalar, per point, or (n, 2) for width and thickness. `normal`: direction
    the thickness points to per point (bands lying on a surface).
    """
    path = np.asarray(path, float)
    n = len(path)
    T, N, B = frames(path)
    if closed:
        T = np.roll(path, -1, 0) - np.roll(path, 1, 0)
        T /= np.linalg.norm(T, axis=1, keepdims=True)
    if normal is not None:
        N = np.asarray(normal, float) * np.ones((n, 1))
        N = N - T * (N * T).sum(1, keepdims=True)
        N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
        B = np.cross(T, N)
    r = np.asarray(radius, float)
    r = np.stack([r * np.ones(n), r * np.ones(n) * flat], 1) if r.ndim < 2 else r
    a = np.linspace(0, 2 * np.pi, sides, endpoint=False)
    V = path[:, None] + B[:, None] * (np.cos(a)[None, :, None] * r[:, 0, None, None]) + N[:, None] * (np.sin(a)[None, :, None] * r[:, 1, None, None])
    V = V.reshape(-1, 3)
    i = np.arange(n if closed else n - 1)[:, None]
    j = np.arange(sides)[None]
    k = (i + 1) % n
    F = np.stack([(i * sides + j).ravel(), (i * sides + (j + 1) % sides).ravel(), (k * sides + (j + 1) % sides).ravel(), (k * sides + j).ravel()], 1)
    F = tris(F)[:, ::-1]
    if caps and not closed:
        V = np.concatenate([V, path[[0, -1]]])
        c0, c1 = n * sides, n * sides + 1
        j = np.arange(sides)
        F = np.concatenate([F, np.stack([np.full(sides, c0), (j + 1) % sides, j], 1)[:, ::-1] * 1,
                            np.stack([np.full(sides, c1), (n - 1) * sides + j, (n - 1) * sides + (j + 1) % sides], 1)[:, ::-1]])
    return V.astype(F32), F.astype(np.int32)


def lathe(profile, sides=48, axis="y"):
    """Turned body from (radius, height) pairs around +Y (or +Z)."""
    p = np.asarray(profile, float)
    a = np.linspace(0, 2 * np.pi, sides, endpoint=False)
    V = np.stack([p[None, :, 0] * np.sin(a)[:, None], np.repeat(p[None, :, 1], sides, 0), p[None, :, 0] * np.cos(a)[:, None]], -1).reshape(-1, 3)
    if axis == "z":
        V = np.stack([V[:, 0], -V[:, 2], V[:, 1]], 1)
    return V.astype(F32), tris(grid(sides, len(p), closed=True))


def shell(V2, F, thickness):
    """Closed sheet from an open surface: offset copy inwards plus a rim."""
    F = tris(F)
    N = normals(V2, F)
    n = len(V2)
    e = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]])
    key = np.sort(e, 1)
    _, inv, count = np.unique(key, axis=0, return_inverse=True, return_counts=True)
    rim = e[count[inv.ravel()] == 1]
    t = np.asarray(thickness, F32)
    t = t[:, None] if t.ndim else t
    V = np.concatenate([V2, V2 - N * t])
    side = np.stack([rim[:, 1], rim[:, 0], rim[:, 0] + n, rim[:, 1] + n], 1)
    return V.astype(F32), np.concatenate([F, F[:, ::-1] + n, tris(side)]).astype(np.int32)


def nearest(V, target):
    """Index of the nearest target vertex."""
    from scipy.spatial import cKDTree
    return cKDTree(target).query(V)
