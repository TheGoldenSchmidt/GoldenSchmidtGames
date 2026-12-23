"""Painting the baked maps: colours, roughness, metal, glow and fine relief as functions of place, normal and piece."""
import numpy as np
from shapes import F32, bump, cells, fbm, noise, smoothstep


def rgb(h):
    """sRGB hex to linear."""
    c = np.array([(h >> 16) & 255, (h >> 8) & 255, h & 255], F32) / 255
    return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4).astype(F32)


class Canvas:
    def __init__(self, figure):
        m = figure.maps
        self.figure, self.pos, self.nrm, self.ext, self.id = figure, m["pos"], m["nrm"], m["ext"], m["id"]
        self.ao, self.cur, self.bake = np.clip(m["ao"], 0, 1), m["cur"], m["normal"]
        s = self.id.shape
        self.color = np.full(s + (3,), .2, F32)
        self.rough, self.metal = np.full(s, .75, F32), np.zeros(s, F32)
        self.glow, self.glow_strength = np.zeros(s + (3,), F32), 2.0
        self.height = np.zeros(s, F32)
        self.names = {p.name: i for i, p in enumerate(figure.pieces)}

    def on(self, *names):
        """Layer limited to pieces: arrays of their texels only."""
        ok = np.zeros(self.id.shape, bool)
        for n in names:
            ok |= self.id == self.names[n]
        return Layer(self, np.nonzero(ok))

    def settle(self, name, channel, size=9):
        """Evens out stray texels of an extra channel (thin sheets: rays that met the other side)."""
        from scipy.ndimage import median_filter
        on = self.id == self.names[name]
        r = np.nonzero(on.any(1))[0], np.nonzero(on.any(0))[0]
        box = slice(r[0][0], r[0][-1] + 1), slice(r[1][0], r[1][-1] + 1)
        v = self.ext[box][..., channel]
        self.ext[box][..., channel] = np.where(on[box], median_filter(v, size), v)

    def srgb(self):
        c = np.clip(self.color, 0, 1)
        return np.where(c <= .0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - .055)

    def occlusion(self):
        return np.clip(self.ao, 0, 1)

    def normal_map(self):
        """Baked normals plus the painted relief (metres), by finite differences along the texture axes."""
        h, p = self.height, self.pos
        n = self.bake * 2 - 1
        same_x = np.roll(self.id, -1, 1) == np.roll(self.id, 1, 1)
        same_y = np.roll(self.id, -1, 0) == np.roll(self.id, 1, 0)
        dx = np.linalg.norm(np.roll(p, -1, 1) - np.roll(p, 1, 1), axis=-1)
        dy = np.linalg.norm(np.roll(p, -1, 0) - np.roll(p, 1, 0), axis=-1)
        ok = same_x & same_y & (dx < .02) & (dy < .02) & (dx > 1e-6) & (dy > 1e-6)
        gx = np.where(ok, (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / np.maximum(dx, 1e-6), 0)
        # Rows run downwards, the texture's v axis upwards.
        gy = np.where(ok, (np.roll(h, 1, 0) - np.roll(h, -1, 0)) / np.maximum(dy, 1e-6), 0)
        n = n + np.stack([-np.clip(gx, -1.6, 1.6), -np.clip(gy, -1.6, 1.6), np.zeros_like(gx)], -1)
        n[..., 2] = np.maximum(n[..., 2], .05)
        n /= np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-6)
        return n * .5 + .5


class Layer:
    """Texels of some pieces. `mask` values are 0..1 per texel; every method returns the layer."""

    def __init__(self, canvas, at):
        self.c, self.at = canvas, at
        self.P, self.N, self.E = canvas.pos[at], canvas.nrm[at], canvas.ext[at]
        self.ao, self.cur = canvas.ao[at], canvas.cur[at]
        self.x, self.y, self.z = self.P.T

    def fill(self, color, rough=None, metal=None, mask=1.0):
        c = rgb(color) if isinstance(color, int) else np.asarray(color, F32)
        m = np.broadcast_to(np.asarray(mask, F32), self.x.shape)
        self.c.color[self.at] += (c - self.c.color[self.at]) * m[:, None]
        for key, v in (("rough", rough), ("metal", metal)):
            if v is not None:
                a = getattr(self.c, key)
                a[self.at] += (v - a[self.at]) * m
        return self

    def shade(self, factor, mask=1.0):
        """Multiplies the colour (scalar, per texel or per texel and channel)."""
        f = np.asarray(factor, F32)
        f = f[:, None] if f.ndim == 1 and len(f) == len(self.x) else f
        m = np.broadcast_to(np.asarray(mask, F32), self.x.shape)[:, None]
        self.c.color[self.at] *= 1 + (f - 1) * m
        return self

    def relief(self, h, mask=1.0):
        self.c.height[self.at] += np.asarray(h, F32) * mask
        return self

    def light(self, color, amount=1.0, mask=1.0):
        m = np.broadcast_to(np.asarray(mask, F32), self.x.shape)
        self.c.glow[self.at] += (rgb(color) if isinstance(color, int) else np.asarray(color, F32)) * (m * amount)[:, None]
        return self

    # -- recipes ---------------------------------------------------------------------------------
    def form(self, dark=.55, bright=1.12, cavity=.5, top=.12, tint=(1.0, .93, .9)):
        """Painted light on form: baked shadow (slightly warm), cavities, edges and light from above."""
        a = smoothstep(.05, .95, self.ao)
        f = dark + (1 - dark) * a
        f = f * (1 - cavity * np.clip(-self.cur * 5, 0, 1)) * (1 + (bright - 1) * np.clip(self.cur * 5, 0, 1))
        f = f * (1 + top * self.N[:, 1])
        warm = np.stack([f ** (1 / t) if t != 1 else f for t in tint], 1)
        return self.shade(warm)

    def gold(self, color=0xe0a02c, rough=.3, metal=.55, hammered=0.0, tarnish=.6, seed=3, edges=.6):
        """Painted gold: a warm core, dark reflections towards the horizon and below, bright edges, brown in the cavities."""
        self.fill(color, rough, metal)
        up = self.N[:, 1]
        horizon = bump(up, -.12, .3)
        sky = smoothstep(.1, .95, up)
        self.shade(np.stack([1 - .45 * horizon, 1 - .55 * horizon, 1 - .72 * horizon], 1))
        self.fill(0xffd573, mask=.50 * sky)
        self.fill(0xffe6a4, mask=np.clip(self.cur * 6, 0, edges))
        dirt = np.clip(np.clip(-self.cur * 6, 0, 1) + (1 - smoothstep(.15, .75, self.ao)), 0, 1) * tarnish
        self.fill(0x4a2408, rough=.7, metal=.2, mask=dirt)
        spots = smoothstep(.15, .6, fbm(self.P, 22, 3, seed))
        self.shade(np.stack([1 - .1 * spots, 1 - .16 * spots, 1 - .24 * spots], 1))
        if hammered:
            d1, d2, _ = cells(self.P, 75, seed)
            self.relief(hammered * smoothstep(0, .8, d1))
        return self.relief(.00012 * fbm(self.P, 260, 2, seed + 5))

    def steel(self, color=0x7f8a94, rough=.38, metal=.5, rust=.0, seed=7):
        self.fill(color, rough, metal)
        up = self.N[:, 1]
        self.shade(1 - .5 * bump(up, -.12, .3))
        self.fill(0xdfe9f0, mask=.45 * smoothstep(.2, .95, up))
        self.fill(0xffffff, mask=np.clip(self.cur * 6, 0, .7))
        dirt = np.clip(np.clip(-self.cur * 6, 0, 1) + (1 - smoothstep(.15, .7, self.ao)), 0, 1)
        self.fill(0x1c2026, rough=.75, metal=.2, mask=dirt * .7)
        if rust:
            r = smoothstep(.1, .5, fbm(self.P, 30, 4, seed)) * rust
            self.fill(0x7a3b17, rough=.9, metal=0, mask=r)
        return self.relief(.0001 * fbm(self.P * np.array([1, .15, 1], F32), 500, 2, seed))

    def leather(self, color, seed=11, wear=.5, grain=.00035):
        self.fill(color, .62, 0)
        n = fbm(self.P, 16, 4, seed)
        self.shade(1 + .22 * n)
        d1, d2, _ = cells(self.P, 260, seed)
        self.relief(-grain * (1 - smoothstep(0, .22, d2 - d1)))
        self.fill(np.minimum(rgb(color) * 2.1 + .02, 1), rough=.5, mask=np.clip(self.cur * 5, 0, 1) * wear)
        return self.form(dark=.42, cavity=.6)

    def cloth(self, color, weave=900, depth=.00016, seed=13, rough=.9, vary=.1):
        """Woven cloth with threads in two directions across the main faces."""
        self.fill(color, rough, 0)
        self.shade(1 + vary * fbm(self.P, 9, 4, seed))
        a, b = self.surface()
        self.relief(depth * (np.sin(a * weave) * .5 + np.sin(b * weave) * .5))
        return self

    def surface(self):
        """Two rough surface coordinates in metres: along the arms and around, or across and up the body."""
        N = np.abs(self.N)
        arm = (np.abs(self.x) > .24) & (self.y > 1.2)
        side = N[:, 0] > N[:, 2]
        a = np.where(arm, self.x, np.where(side, self.z, self.x))
        b = np.where(arm, np.where(N[:, 1] > N[:, 2], self.z, self.y), self.y)
        return a, b

    def dirt(self, color, amount, below=.25, seed=5):
        """Dust and dirt towards the ground."""
        m = (1 - smoothstep(0, below, self.y)) * (.45 + .55 * smoothstep(-.4, .5, fbm(self.P, 14, 4, seed)))
        return self.fill(color, rough=.95, metal=0, mask=m * amount)


def line(d, width, soft=.0006):
    """Mask of a line: distance d in metres to its middle."""
    return 1 - smoothstep(width / 2 - soft, width / 2 + soft, np.abs(d))


def stitches(along, across, pitch=.011, length=.62, width=.0026):
    """Seam stitches: `along` and `across` the seam in metres."""
    u = np.mod(along / pitch, 1)
    return smoothstep(0, .12, u) * (1 - smoothstep(length - .12, length, u)) * line(across, width)
