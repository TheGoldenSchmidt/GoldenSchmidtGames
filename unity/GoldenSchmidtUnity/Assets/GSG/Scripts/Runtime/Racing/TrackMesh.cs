using System.Collections.Generic;
using UnityEngine;

namespace GSG.Racing
{
    /// <summary>Colours of a race track.</summary>
    public struct TrackLook
    {
        public Color road, roadAlt, line, curbA, curbB, shoulder, shoulderAlt, dirt, dirtAlt, ice, iceAlt, wall, wallAlt, rail, side, arrow;
        public float wallHeight;
    }

    /// <summary>
    /// Turns the samples of a <see cref="RaceTrack"/> into road, kerbs, barriers, arrows and supports. It knows
    /// nothing about a particular track, so generated ones look finished without extra work.
    /// </summary>
    public static class TrackMesh
    {
        const float Kerb = 0.75f, Depth = 1.1f;

        public static GameObject Build(RaceTrack track, TrackLook look, Transform parent, System.Func<float, float, float> ground)
        {
            var bag = new MeshBag(110f);
            int n = track.Count, last = track.closed ? n : n - 1;
            for (int i = 0; i < last;)
            {
                ref readonly var a = ref track.samples[i];
                if (a.ground == Ground.None) { i++; continue; }
                // Two metres per piece on the straight, one where it bends or stands on its head.
                int step = Mathf.Abs(a.curve) > 0.03f || a.up.Y < 0.7f || i + 2 > last || track.samples[(i + 1) % n].ground == Ground.None ? 1 : 2;
                ref readonly var b = ref track.samples[(i + step) % n];
                if (b.ground == Ground.None && step == 2) { step = 1; b = ref track.samples[(i + 1) % n]; }
                if (b.ground == Ground.None) { Lip(bag, a, look, 1f); i++; continue; }
                if (track.samples[(i - 1 + n) % n].ground == Ground.None || (!track.closed && i == 0)) Lip(bag, a, look, -1f);
                Piece(bag, track, i, step, a, b, look);
                i += step;
            }
            Supports(bag, track, look, ground);
            return bag.Build(parent, "Strecke");
        }

        static void Piece(MeshBag bag, RaceTrack track, int i, int step, TrackSample a, TrackSample b, TrackLook look)
        {
            Vector3 pa = a.pos.U(), pb = b.pos.U(), ra = a.right.U(), rb = b.right.U(), ua = a.up.U(), ub = b.up.U();
            void Strip(float la0, float la1, float lb0, float lb1, Color c, float ha = 0f) =>
                bag.Quad(pa + ra * la0 + ua * ha, pa + ra * la1 + ua * ha, pb + rb * lb1 + ub * ha, pb + rb * lb0 + ub * ha, ua, ub, c, c);

            bool alt = i / 10 % 2 == 0, dirt = a.ground == Ground.Dirt, ice = a.ground == Ground.Ice, bend = Mathf.Abs(a.curve) > 0.007f;
            var road = ice ? (alt ? look.ice : look.iceAlt) : dirt ? (alt ? look.dirt : look.dirtAlt) : alt ? look.road : look.roadAlt;
            var kerb = dirt ? look.dirtAlt : bend ? (i / 3 % 2 == 0 ? look.curbA : look.curbB) : look.line;
            float ha = a.half, hb = b.half, ka = bend ? Kerb : 0.3f;
            Strip(-ha, -ha + ka, -hb, -hb + ka, kerb); Strip(ha - ka, ha, hb - ka, hb, kerb);
            // Middle line as short dashes: they rush past and show the speed.
            const float mid = 0.14f;
            Strip(-ha + ka, -mid, -hb + ka, -mid, road); Strip(mid, ha - ka, mid, hb - ka, road);
            Strip(-mid, mid, -mid, mid, !dirt && !ice && i % 14 < 5 ? look.line : road);
            // Polished streaks lie across the ice, so everybody sees it early.
            var shine = Color.Lerp(look.ice, Color.white, 0.6f);
            if (ice && i / 3 % 5 < 2) Strip(-ha * 0.62f, -ha * 0.5f, -hb * 0.54f, -hb * 0.42f, shine, 0.02f);
            if (ice && i / 3 % 7 is >= 3 and <= 5) Strip(ha * 0.3f, ha * 0.36f, hb * 0.36f, hb * 0.42f, shine, 0.02f);
            var grass = i / 14 % 2 == 0 ? look.shoulder : look.shoulderAlt;
            if (a.shoulderL > 0.05f || b.shoulderL > 0.05f) Strip(-ha - a.shoulderL, -ha, -hb - b.shoulderL, -hb, grass);
            if (a.shoulderR > 0.05f || b.shoulderR > 0.05f) Strip(ha, ha + a.shoulderR, hb, hb + b.shoulderR, grass);
            Side(a.wallL, -1f, ha + a.shoulderL, hb + b.shoulderL);
            Side(a.wallR, 1f, ha + a.shoulderR, hb + b.shoulderR);
            if (a.bridge) bag.Quad(pa - ra * ha - ua * Depth, pa + ra * ha - ua * Depth, pb + rb * hb - ub * Depth, pb - rb * hb - ub * Depth, -ua, look.side);

            void Side(bool wall, float side, float ea, float eb)
            {
                float h = wall ? look.wallHeight : 0f, thick = wall ? 0.45f : 0f;
                Vector3 A(float lat, float y) => pa + ra * (side * (ea + lat)) + ua * y;
                Vector3 B(float lat, float y) => pb + rb * (side * (eb + lat)) + ub * y;
                bag.Quad(A(thick, h), A(thick, -Depth), B(thick, -Depth), B(thick, h), ra * side, look.side);
                if (!wall) return;
                var paint = i / 8 % 2 == 0 ? look.wall : look.wallAlt;
                bag.Quad(A(0f, 0f), A(0f, h * 0.72f), B(0f, h * 0.72f), B(0f, 0f), -ra * side, paint);
                bag.Quad(A(0f, h * 0.72f), A(0f, h), B(0f, h), B(0f, h * 0.72f), -ra * side, look.rail);
                bag.Quad(A(0f, h), A(thick, h), B(thick, h), B(0f, h), ua, look.rail);
                // Arrows on the outer barrier of tight bends.
                if (a.curve * side > -0.012f || i / 6 % 2 != 0) return;
                Vector3 along = (pb - pa).normalized, inward = -ra * side, foot = A(0f, 0.12f) + inward * 0.04f;
                float size = h * 0.55f;
                Vector3 V(float x, float y) => foot + along * (x * size) + ua * (y * size);
                if (i % 6 >= step) return;
                bag.Quad(V(0f, 0f), V(0.55f, 0f), V(1.15f, 0.5f), V(0.6f, 0.5f), inward, look.arrow);
                bag.Quad(V(0.6f, 0.5f), V(1.15f, 0.5f), V(0.55f, 1f), V(0f, 1f), inward, look.arrow);
            }
        }

        /// <summary>The cut edge of the road at a gap.</summary>
        static void Lip(MeshBag bag, in TrackSample a, TrackLook look, float dir)
        {
            Vector3 p = a.pos.U(), r = a.right.U(), u = a.up.U(), f = a.fwd.U() * dir;
            for (int k = 0; k < 8; k++)
            {
                float x0 = Mathf.Lerp(-a.half, a.half, k / 8f), x1 = Mathf.Lerp(-a.half, a.half, (k + 1) / 8f);
                bag.Quad(p + r * x0, p + r * x1, p + r * x1 - u * Depth, p + r * x0 - u * Depth, f, k % 2 == 0 ? look.curbA : look.curbB);
            }
        }

        static void Supports(MeshBag bag, RaceTrack track, TrackLook look, System.Func<float, float, float> ground)
        {
            for (int i = 6; i < track.Count; i += 22)
            {
                ref readonly var a = ref track.samples[i];
                if (!a.bridge || a.ground == Ground.None || a.up.Y < 0.35f) continue;
                Vector3 p = a.pos.U(), r = a.right.U(), u = a.up.U();
                foreach (float side in new[] { -1f, 1f })
                {
                    var top = p + r * (side * a.half * 0.72f) - u * Depth;
                    if (Blocked(track, i, top)) continue;
                    float foot = ground(top.x, top.z) - 1.5f;
                    if (top.y - foot < 1.6f) continue;
                    var yaw = Quaternion.LookRotation(Vector3.ProjectOnPlane(a.fwd.U(), Vector3.up).normalized);
                    bag.Box(new Vector3(top.x, (top.y + foot) / 2f, top.z), new Vector3(1.1f, top.y - foot, 1.1f), look.side, yaw);
                    bag.Box(new Vector3(top.x, top.y - 0.5f, top.z), new Vector3(2f, 1f, 2f), look.rail, yaw);
                }
            }
        }

        /// <summary>Another stretch of road runs below: no pillar in its way.</summary>
        static bool Blocked(RaceTrack track, int i, Vector3 p)
        {
            for (int j = 0; j < track.Count; j += 3)
            {
                if (Mathf.Abs(j - i) < 30) continue;
                ref readonly var o = ref track.samples[j];
                if (o.pos.Y > p.y) continue;
                float dx = o.pos.X - p.x, dz = o.pos.Z - p.z, reach = o.half + Mathf.Max(o.shoulderL, o.shoulderR) + 1.8f;
                if (dx * dx + dz * dz < reach * reach) return true;
            }
            return false;
        }

        /// <summary>Glowing boost pads; returns the material so the game can let it pulse.</summary>
        public static Material Pads(RaceTrack track, Transform parent, Color normal, Color super)
        {
            Material glow = null;
            foreach (bool strong in new[] { false, true })
            {
                var plate = new MeshBag(); var arrows = new MeshBag(); int count = 0;
                foreach (var pad in track.pads)
                {
                    if (pad.super != strong) continue;
                    count++;
                    int rows = Mathf.Max(2, Mathf.RoundToInt(pad.length / 2.6f)); float step = pad.length / rows;
                    for (int k = 0; k < rows; k++)
                    {
                        float s0 = pad.s + k * step, s1 = s0 + step, sm = (s0 + s1) / 2f, gap = step * 0.42f;
                        Vector3 P(float s, float lat, float h) => track.On(s, pad.lat + lat, h);
                        var up = track.At(sm).up.U();
                        plate.Quad(P(s0, -pad.half, 0.03f), P(s0, pad.half, 0.03f), P(s1, pad.half, 0.03f), P(s1, -pad.half, 0.03f), up, Palette.Ink);
                        foreach (float side in new[] { -1f, 1f })
                            arrows.Quad(P(s0 + gap * 0.2f, side * pad.half * 0.86f, 0.06f), P(sm, 0f, 0.06f), P(sm + gap, 0f, 0.06f), P(s0 + gap * 1.2f, side * pad.half * 0.86f, 0.06f), up, Color.white);
                    }
                }
                if (count == 0) continue;
                plate.Build(parent, "Boostfelder", null, false);
                var c = strong ? super : normal;
                var m = Kit.Toon(c, 0f, 0f, c * 1.3f);
                arrows.Build(parent, "Boostpfeile", m, false);
                glow = m;
            }
            return glow;
        }
    }

    /// <summary>
    /// The land around a track as a height grid: it runs just below the road, never through it, and takes its
    /// shape further out from the scenery of the game.
    /// </summary>
    public sealed class RaceLand
    {
        readonly float x0, z0, cell;
        readonly int nx, nz;
        readonly float[] h, away;
        readonly RaceTrack track;

        /// <param name="shape">Height from (road height nearby, distance to the road edge, x, z).</param>
        /// <param name="below">How far the land lies under free standing stretches (≤ 0: they do not touch the land at all).</param>
        public RaceLand(RaceTrack track, float cell, float margin, float below, System.Func<float, float, float, float, float> shape)
        {
            this.cell = cell; this.track = track;
            float minX = float.MaxValue, minZ = float.MaxValue, maxX = float.MinValue, maxZ = float.MinValue;
            foreach (var o in track.samples) { minX = Mathf.Min(minX, o.pos.X); maxX = Mathf.Max(maxX, o.pos.X); minZ = Mathf.Min(minZ, o.pos.Z); maxZ = Mathf.Max(maxZ, o.pos.Z); }
            x0 = minX - margin; z0 = minZ - margin;
            nx = Mathf.CeilToInt((maxX - minX + 2f * margin) / cell) + 1; nz = Mathf.CeilToInt((maxZ - minZ + 2f * margin) / cell) + 1;
            h = new float[nx * nz]; away = new float[nx * nz];
            var anchors = new List<Vector4>(); // x, z, height of the lowest edge, half width
            for (int i = 0; i < track.Count; i += 5)
            {
                ref readonly var o = ref track.samples[i];
                if (o.up.Y < 0.3f || (o.bridge && below <= 0f)) continue;
                float w = o.half + Mathf.Max(o.shoulderL, o.shoulderR), low = o.pos.Y - w * Mathf.Abs(o.right.Y);
                anchors.Add(new Vector4(o.pos.X, o.pos.Z, o.bridge ? low - below : low, w));
            }
            float keep = cell * 1.5f;
            for (int k = 0; k < nz; k++)
                for (int i = 0; i < nx; i++)
                {
                    float x = x0 + i * cell, z = z0 + k * cell, sum = 0f, mean = 0f, near = float.MaxValue, cap = float.MaxValue;
                    foreach (var a in anchors)
                    {
                        float dx = a.x - x, dz = a.y - z, d = Mathf.Max(0f, Mathf.Sqrt(dx * dx + dz * dz) - a.w);
                        float w = 1f / ((d * d + 9f) * (d * d + 9f));
                        sum += w; mean += w * a.z; near = Mathf.Min(near, d);
                        if (d < keep) cap = Mathf.Min(cap, a.z - 0.45f);
                    }
                    h[k * nx + i] = Mathf.Min(cap, shape(mean / sum, near, x, z));
                    away[k * nx + i] = near;
                }
        }

        public float Height(float x, float z)
        {
            float u = Mathf.Clamp((x - x0) / cell, 0f, nx - 1.001f), v = Mathf.Clamp((z - z0) / cell, 0f, nz - 1.001f);
            int i = (int)u, k = (int)v; u -= i; v -= k;
            return Mathf.Lerp(Mathf.Lerp(h[k * nx + i], h[k * nx + i + 1], u), Mathf.Lerp(h[(k + 1) * nx + i], h[(k + 1) * nx + i + 1], u), v);
        }

        /// <summary>Distance to the nearest road edge.</summary>
        public float Away(float x, float z)
        {
            int i = Mathf.Clamp(Mathf.RoundToInt((x - x0) / cell), 0, nx - 1), k = Mathf.Clamp(Mathf.RoundToInt((z - z0) / cell), 0, nz - 1);
            return away[k * nx + i];
        }

        /// <summary>No road within the distance, bridges overhead included: the grid is too coarse for that.</summary>
        bool Clear(Vector3 at, float from)
        {
            for (int i = 0; i < track.Count; i += 4)
            {
                ref readonly var o = ref track.samples[i];
                float dx = o.pos.X - at.x, dz = o.pos.Z - at.z, r = o.half + Mathf.Max(o.shoulderL, o.shoulderR) + from;
                if (dx * dx + dz * dz < r * r) return false;
            }
            return true;
        }

        /// <summary>A repeatable random place at the given distance from the road.</summary>
        public bool Spot(System.Random random, float from, float to, out Vector3 at)
        {
            for (int tries = 0; tries < 30; tries++)
            {
                float x = x0 + (float)random.NextDouble() * (nx - 1) * cell, z = z0 + (float)random.NextDouble() * (nz - 1) * cell, d = Away(x, z);
                at = new Vector3(x, Height(x, z), z);
                if (d >= from && d <= to && Clear(at, from)) return true;
            }
            at = default;
            return false;
        }

        /// <param name="paint">Colour from (centre of the triangle, its normal, distance to the road).</param>
        public GameObject Build(Transform parent, string name, System.Func<Vector3, Vector3, float, Color> paint)
        {
            var bag = new MeshBag(cell * 14f);
            Vector3 P(int i, int k) => new Vector3(x0 + i * cell, h[k * nx + i], z0 + k * cell);
            void Face(Vector3 a, Vector3 b, Vector3 c, float d)
            {
                var n = Vector3.Cross(b - a, c - a).normalized; if (n.y < 0f) n = -n;
                bag.Tri(a, b, c, Vector3.up, paint((a + b + c) / 3f, n, d));
            }
            for (int k = 0; k + 1 < nz; k++)
                for (int i = 0; i + 1 < nx; i++)
                {
                    float d = away[k * nx + i];
                    Vector3 a = P(i, k), b = P(i + 1, k), c = P(i + 1, k + 1), e = P(i, k + 1);
                    // Split along the flatter diagonal: cliffs keep straight edges.
                    if (Mathf.Abs(a.y - c.y) < Mathf.Abs(b.y - e.y)) { Face(a, b, c, d); Face(a, c, e, d); }
                    else { Face(a, b, e, d); Face(b, c, e, d); }
                }
            return bag.Build(parent, name, null, false);
        }
    }
}
