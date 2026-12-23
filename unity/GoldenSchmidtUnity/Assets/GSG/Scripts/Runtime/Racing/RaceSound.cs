using UnityEngine;

namespace GSG.Racing
{
    /// <summary>
    /// Running sounds of one player's vehicle: engine (pitch follows speed and gears), tyres and wind.
    /// All loops are computed once; single effects come from <see cref="Sfx"/>.
    /// </summary>
    public class RaceSound : MonoBehaviour
    {
        const int Rate = 22050;
        AudioSource engine, tyres, wind;
        float pitch = 0.6f, load;
        bool kart;
        float volume = 1f;

        /// <param name="kart">Bright two-stroke rattle instead of the deep race engine.</param>
        public static RaceSound Create(Transform parent, bool kart, float volume = 1f)
        {
            var s = new GameObject("Motor").AddComponent<RaceSound>();
            s.transform.SetParent(parent, false);
            s.kart = kart; s.volume = volume;
            s.engine = s.Source(Engine(kart)); s.tyres = s.Source(Tyres()); s.wind = s.Source(Wind());
            return s;
        }

        AudioSource Source(AudioClip clip)
        {
            var a = gameObject.AddComponent<AudioSource>();
            a.clip = clip; a.loop = true; a.playOnAwake = false; a.spatialBlend = 0f; a.volume = 0f;
            return a;
        }

        static AudioClip Loop(string name, float seconds, System.Func<float, float> wave)
        {
            int n = (int)(seconds * Rate); var data = new float[n]; float peak = 0.001f;
            for (int i = 0; i < n; i++) { data[i] = wave(i / (float)Rate); peak = Mathf.Max(peak, Mathf.Abs(data[i])); }
            // Blend the end into the start: no click at the seam.
            int fade = Rate / 20;
            for (int i = 0; i < fade; i++) { float k = i / (float)fade; data[n - fade + i] = Mathf.Lerp(data[n - fade + i], data[i], k); }
            for (int i = 0; i < n; i++) data[i] = data[i] / peak * 0.8f;
            var clip = AudioClip.Create(name, n - fade, 1, Rate, false);
            clip.SetData(data[..(n - fade)], 0);
            return clip;
        }

        static AudioClip engineCar, engineKart, tyreClip, windClip;

        static AudioClip Engine(bool kart)
        {
            ref var clip = ref kart ? ref engineKart : ref engineCar;
            if (clip) return clip;
            float f = kart ? 96f : 64f, low = 0f; var rng = new System.Random(3);
            return clip = Loop(kart ? "Kartmotor" : "Rennmotor", 1.05f, t =>
            {
                float s = 0f;
                // Firing pulses: a saw per cylinder pair, slightly unequal so it growls.
                for (int h = 1; h <= 9; h++) s += Mathf.Sin(t * f * h * 2f * Mathf.PI + h * h * 0.7f) / (kart ? Mathf.Pow(h, 0.8f) : h) * (h % 2 == 0 ? 0.7f : 1f);
                s += 0.5f * Mathf.Sin(t * f * 0.5f * 2f * Mathf.PI);
                float gate = kart ? 0.55f + 0.45f * Mathf.Sign(Mathf.Sin(t * f * 2f * Mathf.PI)) : 1f;
                low += ((float)rng.NextDouble() * 2f - 1f - low) * 0.25f;
                return (float)System.Math.Tanh(s * 1.4f) * gate + low * (kart ? 0.35f : 0.2f);
            });
        }

        static AudioClip Tyres()
        {
            if (tyreClip) return tyreClip;
            var rng = new System.Random(5); float a = 0f, b = 0f;
            return tyreClip = Loop("Reifen", 1.05f, t =>
            {
                a += ((float)rng.NextDouble() * 2f - 1f - a) * 0.5f; b += (a - b) * 0.12f;
                return (a - b) * 0.7f + Mathf.Sin(t * 940f * 6.2832f + Mathf.Sin(t * 31f * 6.2832f) * 2f) * 0.25f + Mathf.Sin(t * 1210f * 6.2832f) * 0.12f;
            });
        }

        static AudioClip Wind()
        {
            if (windClip) return windClip;
            var rng = new System.Random(9); float a = 0f;
            return windClip = Loop("Fahrtwind", 1.55f, t => { a += ((float)rng.NextDouble() * 2f - 1f - a) * 0.09f; return a; });
        }

        /// <param name="speed">0 … 1 of the normal top speed (more while boosting).</param>
        /// <param name="slide">0 … 1 how hard the tyres slide.</param>
        /// <param name="dead">The engine is switched off: only wind and tyres are left.</param>
        /// <param name="tempo">Slow motion lowers every tone.</param>
        public void Drive(float speed, bool gas, float slide, bool airborne, bool boosting, float dt, bool dead = false, float tempo = 1f)
        {
            // Gears: the pitch climbs, drops at the change and climbs again.
            int gears = kart ? 3 : 5; float g = Mathf.Clamp(speed, 0f, 0.999f) * gears, inGear = g - Mathf.Floor(g);
            float want = kart ? 0.75f + 0.55f * speed + 0.35f * inGear : 0.7f + 0.75f * speed + 0.55f * inGear;
            if (airborne) want *= 1.22f;
            if (boosting) want *= 1.18f;
            pitch = Mathf.Lerp(pitch, want, 1f - Mathf.Exp(-(want < pitch ? 16f : 7f) * dt));
            load = Mathf.Lerp(load, dead ? 0f : gas ? 1f : 0.45f, 1f - Mathf.Exp(-8f * dt));
            float gain = (Sfx.SfxOn ? Sfx.SfxGain : 0f) * volume;
            Set(engine, pitch * tempo, gain * (kart ? 0.2f : 0.26f) * load);
            Set(tyres, (0.85f + 0.3f * speed) * tempo, gain * 0.24f * slide);
            Set(wind, (0.7f + 0.9f * speed) * tempo, gain * (dead ? 0.9f : 0.5f) * speed * speed);
        }

        static void Set(AudioSource a, float pitch, float volume)
        {
            a.pitch = pitch; a.volume = volume;
            if (volume > 0.002f) { if (!a.isPlaying) a.Play(); } else if (a.isPlaying) a.Pause();
        }

        public void Mute() { foreach (var a in new[] { engine, tyres, wind }) { a.volume = 0f; a.Pause(); } }
        void OnDisable() { if (engine) Mute(); }
    }
}
