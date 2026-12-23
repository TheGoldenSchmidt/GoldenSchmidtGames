using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.Universal;

namespace GSG.Racing
{
    /// <summary>Light and air of a racing world. The scene is built for the first world, the others repaint it when the track is loaded.</summary>
    public sealed class RaceTheme
    {
        public Color skyTop, skyHorizon, skyBottom, sun, key, ambientSky, ambientEquator, ambientGround, fog;
        public float sunSize, light, fogStart, fogEnd, bloom, exposure;
        public Vector3 from;

        public static readonly RaceTheme Neon = new()
        {
            skyTop = Palette.Hex("#0b0a2c"), skyHorizon = Palette.Hex("#6b3aa8"), skyBottom = Palette.Hex("#1a1248"), sun = Palette.Door, sunSize = 5f,
            key = new Color(0.8f, 0.78f, 1f), light = 1.15f, from = new Vector3(48f, -35f, 0f),
            ambientSky = new Color(0.5f, 0.46f, 0.98f), ambientEquator = new Color(0.62f, 0.44f, 0.82f), ambientGround = new Color(0.3f, 0.2f, 0.48f),
            fog = new Color(0.3f, 0.2f, 0.52f), fogStart = 150f, fogEnd = 580f, bloom = 0.95f, exposure = 0.22f
        };
        public static readonly RaceTheme Frost = new()
        {
            skyTop = Palette.Hex("#2f6fd6"), skyHorizon = Palette.Hex("#ffe0cf"), skyBottom = Palette.Hex("#a9c8f0"), sun = Palette.Hex("#fff3cf"), sunSize = 8f,
            key = new Color(1f, 0.94f, 0.84f), light = 1.3f, from = new Vector3(34f, 40f, 0f),
            ambientSky = new Color(0.56f, 0.66f, 0.98f), ambientEquator = new Color(0.76f, 0.76f, 0.9f), ambientGround = new Color(0.46f, 0.52f, 0.7f),
            fog = new Color(0.8f, 0.87f, 0.99f), fogStart = 130f, fogEnd = 600f, bloom = 0.45f, exposure = 0f
        };
        public static readonly RaceTheme Sky = new()
        {
            skyTop = Palette.Hex("#2f7df0"), skyHorizon = Palette.Hex("#ffd9ea"), skyBottom = Palette.Hex("#cfe0ff"), sun = Palette.Hex("#fff2c4"), sunSize = 8f,
            key = new Color(1f, 0.95f, 0.86f), light = 1.35f, from = new Vector3(44f, -42f, 0f),
            ambientSky = new Color(0.64f, 0.7f, 1f), ambientEquator = new Color(0.86f, 0.78f, 0.9f), ambientGround = new Color(0.6f, 0.62f, 0.78f),
            fog = new Color(0.88f, 0.88f, 1f), fogStart = 160f, fogEnd = 560f, bloom = 0.45f, exposure = 0.12f
        };
        public static readonly RaceTheme Mine = new()
        {
            skyTop = Palette.Hex("#2a2266"), skyHorizon = Palette.Hex("#ff9a5c"), skyBottom = Palette.Hex("#6a3f66"), sun = Palette.Hex("#ffd58a"), sunSize = 10f,
            key = new Color(1f, 0.83f, 0.6f), light = 1.4f, from = new Vector3(36f, 24f, 0f),
            ambientSky = new Color(0.56f, 0.48f, 0.88f), ambientEquator = new Color(0.8f, 0.58f, 0.62f), ambientGround = new Color(0.42f, 0.28f, 0.36f),
            fog = new Color(0.78f, 0.5f, 0.5f), fogStart = 110f, fogEnd = 480f, bloom = 0.65f, exposure = 0.16f
        };

        /// <summary>Repaints sky, sun, ambience, fog and glow of the running scene.</summary>
        public void Apply()
        {
            var look = Object.FindFirstObjectByType<SceneLook>();
            if (look)
            {
                var sky = new Material(look.sky) { name = "Himmel" };
                sky.SetColor("_Top", skyTop); sky.SetColor("_Horizon", skyHorizon); sky.SetColor("_Bottom", skyBottom); sky.SetColor("_SunColor", sun); sky.SetFloat("_SunSize", sunSize);
                look.sky = sky; look.ambientSky = ambientSky; look.ambientEquator = ambientEquator; look.ambientGround = ambientGround;
                look.fog = fog; look.fogStart = fogStart; look.fogEnd = fogEnd;
                look.Apply();
            }
            var lamp = RenderSettings.sun;
            foreach (var l in Object.FindObjectsByType<Light>(FindObjectsSortMode.None)) if (l.type == LightType.Directional) lamp = l;
            if (lamp) { lamp.color = key; lamp.intensity = light; lamp.transform.rotation = Quaternion.Euler(from); }
            var volume = Object.FindFirstObjectByType<Volume>();
            if (!volume) return;
            // „profile“ is a copy for this scene; the asset stays as it is.
            if (volume.profile.TryGet<Bloom>(out var b)) b.intensity.Override(bloom);
            if (volume.profile.TryGet<ColorAdjustments>(out var c)) c.postExposure.Override(exposure);
        }
    }

    /// <summary>What both games know about the surroundings of a track without asking which track it is.</summary>
    public sealed class RaceSite
    {
        readonly RaceTrack track;
        public readonly float low, high;
        public readonly Vector3 centre;
        public readonly float reach;

        public RaceSite(RaceTrack track)
        {
            this.track = track; low = float.MaxValue; high = float.MinValue; Vector3 min = Vector3.one * 1e6f, max = -min;
            foreach (var o in track.samples) { var p = o.pos.U(); low = Mathf.Min(low, p.y); high = Mathf.Max(high, p.y); min = Vector3.Min(min, p); max = Vector3.Max(max, p); }
            centre = (min + max) / 2f; reach = Mathf.Max(max.x - min.x, max.z - min.z) / 2f;
        }

        /// <summary>Distance on the map from a place to the edge of the nearest road.</summary>
        public float Away(Vector3 at) => Away(at, out _);
        public float Away(Vector3 at, out int nearest)
        {
            float best = float.MaxValue; nearest = 0;
            for (int i = 0; i < track.Count; i += 4)
            {
                ref readonly var o = ref track.samples[i]; float dx = o.pos.X - at.x, dz = o.pos.Z - at.z, d = Mathf.Sqrt(dx * dx + dz * dz) - o.half - Mathf.Max(o.shoulderL, o.shoulderR);
                if (d < best) { best = d; nearest = i; }
            }
            return best;
        }

        /// <summary>A repeatable place at the given distance from the road; its height is that of the road there.</summary>
        public bool Spot(System.Random random, float from, float to, out Vector3 at, out int nearest)
        {
            at = default; nearest = 0;
            for (int tries = 0; tries < 30; tries++)
            {
                float a = (float)random.NextDouble() * Mathf.PI * 2f, d = from + (float)random.NextDouble() * (to - from); int i = random.Next(track.Count);
                ref readonly var o = ref track.samples[i]; float r = o.half + Mathf.Max(o.shoulderL, o.shoulderR) + d;
                at = new Vector3(o.pos.X + Mathf.Cos(a) * r, 0f, o.pos.Z + Mathf.Sin(a) * r);
                float away = Away(at, out nearest);
                if (away < from || away > to) continue;
                at.y = track.samples[nearest].pos.Y;
                return true;
            }
            return false;
        }
    }
}
