using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Rendering;

namespace GSG
{
    /// <summary>One tongue of fire, gas or smoke: born at <see cref="t"/> in <see cref="at"/>, flies with <see cref="v"/> and comes to rest at the end of its <see cref="life"/>; <see cref="rise"/> lifts it on the way (m, s).</summary>
    public struct Puff
    {
        public float t, life, size, rise;
        public Vector3 at, v;
        /// <summary>Size at the end against the start, length along the flight, 0 dull … 1 white hot.</summary>
        public float grow, big, heat;
        /// <summary>Set: stays where it came to rest until this time and only then fades.</summary>
        public float until;
        public float seed;
    }

    public enum Ramp { Fire, Gas, Soot, Kiss, Sun, Shade, Night }

    /// <summary>How a list of puffs is painted: its colours, a flame with a tip (1) or a round cloud (0), how much it covers what is behind it, and how far it is moved towards the camera (m).</summary>
    public readonly struct PuffLook
    {
        public readonly Ramp ramp; public readonly float tip, opacity, cover, push;
        public PuffLook(Ramp ramp, float tip, float opacity = 1f, float cover = 1f, float push = 0f) { this.ramp = ramp; this.tip = tip; this.opacity = opacity; this.cover = cover; this.push = push; }
        public PuffLook Pushed(float by) => new(ramp, tip, opacity, cover, by);
        public PuffLook Fading(float k) => new(ramp, tip, opacity * k, cover, push);
        public static readonly PuffLook Flame = new(Ramp.Fire, 1f, 1f, .82f), Cloud = new(Ramp.Gas, 0f, .8f), Smoke = new(Ramp.Soot, 0f, .55f), Kiss = new(Ramp.Kiss, 1f, 1f, .82f),
            Sun = new(Ramp.Sun, 1f, 1f, .9f), Shade = new(Ramp.Shade, 0f, .9f), Night = new(Ramp.Night, 1f, 1f, .7f);
    }

    /// <summary>
    /// Fire, gas and smoke of soft tongues that noise eats away (shader GSG/Flame; the web view's fireEffects.ts): one mesh
    /// per frame however many run. A list is a function of the time it is drawn for, so every device shows the same and
    /// pauses need no care. Reduced motion draws every other puff.
    /// </summary>
    public sealed class PuffBrush
    {
        const int Most = 6000;
        // Colours from the cold rim to the hot core; what burns shines beyond 1 (bloom).
        static readonly (string[] ink, float shine)[] Inks = {
            (new[] { "#3a0a04", "#c42606", "#ff650a", "#ffb52a", "#fff2c0" }, 1.35f), (new[] { "#23420d", "#417a16", "#78b020", "#b4da3e", "#eaf79c" }, 1f), (new[] { "#100d0b", "#241f1b", "#3f3832", "#5f564e", "#857b71" }, 1f),
            (new[] { "#56061f", "#d01342", "#ff4a62", "#ff9f5a", "#fff0d2" }, 1.35f), (new[] { "#7a2c03", "#d8620a", "#ff8f1c", "#ffc052", "#fff0cf" }, 1.25f), (new[] { "#030207", "#0a0516", "#170c2b", "#2d1a4f", "#6a45b8" }, 1f), (new[] { "#12071f", "#3b1a75", "#7c3df0", "#c79bff", "#f6ecff" }, 1.4f)
        };

        readonly List<Vector3> at = new(4096);
        readonly List<Color> look = new(4096);
        readonly List<Vector4> uv = new(4096), more = new(4096);
        readonly List<int> faces = new(6144);
        readonly Mesh mesh;
        readonly GameObject view;
        Vector3 eye, right, up;

        public PuffBrush(string name)
        {
            Globals();
            mesh = new Mesh { name = name, indexFormat = IndexFormat.UInt32 };
            mesh.MarkDynamic();
            view = Kit.Part(null, name, mesh, Resources.Load<Material>("GSG/Materials/Flame"), Vector3.zero, Vector3.one, false);
            view.GetComponent<MeshRenderer>().receiveShadows = false;
            view.SetActive(false);
        }

        /// <summary>Noise and colours the shaders GSG/Flame and GSG/Ember read.</summary>
        public static void Globals()
        {
            var ramps = new Vector4[40];
            for (int i = 0; i < Inks.Length; i++) for (int k = 0; k < 5; k++) ramps[i * 5 + k] = Palette.Hex(Inks[i].ink[k]).linear * Mathf.Lerp(1f, Inks[i].shine, k / 3f);
            Shader.SetGlobalVectorArray("_GSGRamp", ramps);
            Shader.SetGlobalTexture("_GSGNoise", noise ? noise : noise = Noise(128));
        }
        static Texture2D noise;
        /// <summary>Soft noise that repeats at its edges, 0 … 1.</summary>
        static Texture2D Noise(int size)
        {
            var dice = Plates.Dice(41); var sum = new float[size * size];
            foreach (var (cells, weight) in new[] { (4, .5f), (8, .27f), (16, .15f), (32, .08f) })
            {
                var grid = new float[cells * cells]; for (int i = 0; i < grid.Length; i++) grid[i] = dice();
                float At(int x, int y) => grid[y % cells * cells + x % cells];
                for (int y = 0; y < size; y++) for (int x = 0; x < size; x++)
                {
                    float fx = x / (float)size * cells, fy = y / (float)size * cells; int ix = (int)fx, iy = (int)fy;
                    float u = Mathf.SmoothStep(0f, 1f, fx - ix), v = Mathf.SmoothStep(0f, 1f, fy - iy);
                    sum[y * size + x] += weight * Mathf.Lerp(Mathf.Lerp(At(ix, iy), At(ix + 1, iy), u), Mathf.Lerp(At(ix, iy + 1), At(ix + 1, iy + 1), u), v);
                }
            }
            float low = Mathf.Min(sum), span = Mathf.Max(sum) - low; var pixels = new Color32[sum.Length];
            for (int i = 0; i < sum.Length; i++) { byte b = (byte)Mathf.RoundToInt((sum[i] - low) / span * 255f); pixels[i] = new Color32(b, b, b, 255); }
            var texture = new Texture2D(size, size, TextureFormat.RGBA32, true, true) { name = "Rauschen", wrapMode = TextureWrapMode.Repeat, filterMode = FilterMode.Bilinear };
            texture.SetPixels32(pixels); texture.Apply(true, true);
            return texture;
        }

        public void Begin(Camera cam)
        {
            var t = cam.transform;
            eye = t.position; right = t.right; up = t.up;
            at.Clear(); look.Clear(); uv.Clear(); more.Clear(); faces.Clear();
        }

        public void End()
        {
            view.SetActive(faces.Count > 0);
            if (faces.Count == 0) return;
            mesh.Clear();
            mesh.SetVertices(at); mesh.SetColors(look); mesh.SetUVs(0, uv); mesh.SetUVs(1, more); mesh.SetTriangles(faces, 0, false);
            mesh.bounds = new Bounds(Vector3.zero, Vector3.one * 60f);
        }

        /// <summary>
        /// Draws a list at the time `now` (s) of its own clock. `frame` places it in the world, `add` moves all of it within the
        /// frame; with `loop` (s) the list repeats. `scale` changes the size of all puffs.
        /// </summary>
        public void Draw(IReadOnlyList<Puff> list, float now, in PuffLook paint, in Matrix4x4 frame, Vector3 add = default, float loop = 0f, float scale = 1f)
        {
            int step = Fx.Reduced ? 2 : 1;
            for (int i = 0; i < list.Count; i += step)
            {
                var f = list[i];
                float t = now - f.t;
                if (loop > 0f) t = Mathf.Repeat(t, loop);
                if (t < 0f) continue;
                const float rest = .3f;
                float move = Mathf.Min(1f, t / f.life);
                bool held = f.until > 0f;
                // A held puff swells, waits and fades when its time has come.
                float age = !held ? t / f.life : now < f.until ? .06f + (rest - .06f) * move : rest + (1f - rest) * (now - f.until) / .3f;
                if (age >= 1f || at.Count / 4 >= Most) continue;
                var p = add + f.at + f.v * (f.life * (move - move * move / 2f)); p.y += f.rise * move * move;
                if (held && move >= .5f) { float w = (move - .5f) * 2f; p.x += Mathf.Sin(now * 1.7f + i) * .03f * w; p.y += Mathf.Sin(now * 1.3f + i * 2.1f) * .03f * w; }
                var dir = f.v * (1f - move); dir.y += f.rise * 2f * move / f.life + .02f;
                One(frame.MultiplyPoint3x4(p), paint.tip > 0f ? frame.MultiplyVector(dir) : Vector3.up * .01f, f.size * scale * (.6f + (f.grow - .6f) * Ease.OutCubic(move)), age, f.seed, f.big, f.heat, now, paint);
            }
        }

        /// <summary>One puff at a place in the world, flying with `dir` (m/s).</summary>
        public void One(Vector3 p, Vector3 dir, float size, float age, float seed, float big, float heat, float flow, in PuffLook paint)
        {
            if (size <= .002f || paint.opacity <= .004f) return;
            var toEye = (eye - p).normalized; p += toEye * (size * .3f + paint.push);
            var way = new Vector2(Vector3.Dot(dir, right), Vector3.Dot(dir, up)); float seen = way.magnitude; way = seen > .001f ? way / seen : Vector2.up;
            Vector3 y = right * way.x + up * way.y, x = right * way.y - up * way.x;
            y *= size * Mathf.Lerp(1f, 1f + (big - 1f) * Mathf.Min(1f, dir.magnitude / 2f), Mathf.Min(1f, seen)); x *= size;
            int first = at.Count; var c = new Color(heat, paint.tip, paint.opacity, paint.cover);
            for (int k = 0; k < 4; k++)
            {
                float u = (k & 1) * 2f - 1f, v = (k >> 1) * 2f - 1f; var q = p + x * u + y * v;
                at.Add(q); look.Add(c); uv.Add(new Vector4(u, v, age, seed)); more.Add(new Vector4((int)paint.ramp, q.y, flow, 0f));
            }
            faces.Add(first); faces.Add(first + 1); faces.Add(first + 2); faces.Add(first + 1); faces.Add(first + 3); faces.Add(first + 2);
        }
    }

    /// <summary>Generators for lists of puffs (burst, ring, column, limb), the same for a seed on every device.</summary>
    public static class Puffs
    {
        public static float Seed(int i, int seed) { float v = Mathf.Sin(i * 12.9898f + seed * 78.233f) * 43758.547f; return v - Mathf.Floor(v); }
        public static Puff Of(float t, float life, Vector3 at, Vector3 v, float size, float rise, float heat, float big, float grow, float seed) => new() { t = t, life = life, at = at, v = v, size = size, rise = rise, heat = heat, big = big, grow = grow, seed = seed };

        /// <summary>Flames thrown out of one place; `wide` 0 all along `along`, 1 to all sides.</summary>
        public static List<Puff> Burst(float t, Vector3 at, int n, float speed, float size, float life, float wide, int seed, Vector3 along = default, float over = 0f, float rise = .1f, float heat = .95f, float grow = 1.6f, float big = 1.35f, float from = .03f)
        {
            var dice = Plates.Dice(seed); var list = new List<Puff>(n);
            for (int i = 0; i < n; i++)
            {
                float a = dice() * Mathf.PI * 2f, h = dice() * 2f - 1f, r = Mathf.Sqrt(1f - h * h); var d = new Vector3(Mathf.Cos(a) * r, h, Mathf.Sin(a) * r) * wide;
                if (along != default) d += along * (1f - wide * .5f);
                d.Normalize(); float pace = speed * (.35f + .75f * dice());
                list.Add(Of(t + over * dice(), life * (.65f + .6f * dice()), at + d * (from * dice()), d * pace, size * (.65f + .7f * dice()), rise, heat, big, grow, dice()));
            }
            return list;
        }
        /// <summary>A ring of flames that runs outwards over the ground.</summary>
        public static List<Puff> Ring(float t, Vector3 at, int n, float speed, float size, float life, int seed, float r = .12f, float up = .3f, float heat = .9f)
        {
            var dice = Plates.Dice(seed); var list = new List<Puff>(n);
            for (int i = 0; i < n; i++)
            {
                float a = (i + .6f * dice()) / n * Mathf.PI * 2f; var d = new Vector3(Mathf.Cos(a), 0f, Mathf.Sin(a)); var v = d * (speed * (.88f + .2f * dice())); v.y = up;
                list.Add(Of(t + .02f * dice(), life * (.8f + .4f * dice()), at + d * r, v, size * (.75f + .5f * dice()), .16f, heat, 1.2f, 1.35f, dice()));
            }
            return list;
        }
        /// <summary>Fire that shoots up out of the ground.</summary>
        public static List<Puff> Column(float t, Vector3 at, int n, float speed, float wide, int seed, float over = .3f)
        {
            var dice = Plates.Dice(seed); var list = new List<Puff>(n);
            for (int i = 0; i < n; i++)
            {
                float a = dice() * 6.283f, r = wide * Mathf.Sqrt(dice());
                list.Add(Of(t + over * Mathf.Pow(dice(), 1.5f), .4f + .3f * dice(), at + new Vector3(Mathf.Cos(a) * r, 0f, Mathf.Sin(a) * r), new Vector3(Mathf.Cos(a) * .7f, speed * (.5f + .7f * dice()), Mathf.Sin(a) * .7f), .22f + .16f * dice(), .2f, 1f, 1.8f, 1.5f, dice()));
            }
            return list;
        }
    }
}
