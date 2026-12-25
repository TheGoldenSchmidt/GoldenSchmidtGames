using UnityEngine;

namespace GSG.Racing
{
    /// <summary>
    /// Running sounds of one player's vehicle: engine, tyres on asphalt or loose ground, and wind. The engine is one
    /// recording in two versions, open under load and muffled off the gas; its revs climb through the gears.
    /// </summary>
    public class RaceSound : MonoBehaviour
    {
        /// <summary>Speed (1 = top speed) at which each gear reaches full revs.</summary>
        static readonly float[] CarGears = { 0.17f, 0.32f, 0.49f, 0.68f, 0.88f, 1.12f }, KartGears = { 0.38f, 0.72f, 1.08f };

        AudioSource engine, coast, tyres, loose, wind;
        float revs = 0.1f, load, shift, squeal, rolling, wobble;
        int gear;
        bool kart;
        float volume = 1f;

        /// <param name="kart">Small bright engine instead of the deep race engine.</param>
        public static RaceSound Create(Transform parent, bool kart, float volume = 1f)
        {
            var s = new GameObject("Motor").AddComponent<RaceSound>();
            s.transform.SetParent(parent, false);
            s.kart = kart; s.volume = volume;
            s.engine = s.Source(kart ? "engineKart" : "engineCar"); s.coast = s.Source(kart ? "engineKartOff" : "engineCarOff");
            s.tyres = s.Source("skid"); s.loose = s.Source("gravel"); s.wind = s.Source("wind");
            return s;
        }

        AudioSource Source(string name)
        {
            var a = gameObject.AddComponent<AudioSource>();
            a.clip = Sfx.Clip(name); a.loop = true; a.playOnAwake = false; a.spatialBlend = 0f; a.volume = 0f;
            return a;
        }

        /// <param name="speed">0 … 1 of the normal top speed (more while boosting).</param>
        /// <param name="slide">0 … 1 how hard the tyres slide.</param>
        /// <param name="dead">The engine is switched off: only wind and tyres are left.</param>
        /// <param name="tempo">Slow motion lowers every tone.</param>
        /// <param name="soft">Dirt or ice: the tyres rush instead of squealing.</param>
        public void Drive(float speed, bool gas, float slide, bool airborne, bool boosting, float dt, bool dead = false, float tempo = 1f, bool soft = false)
        {
            var gears = kart ? KartGears : CarGears; int was = gear;
            while (gear < gears.Length - 1 && speed > gears[gear]) gear++;
            // A little below the change, so the gears do not flutter at one speed.
            while (gear > 0 && speed < gears[gear - 1] * 0.86f) gear--;
            if (gear > was) shift = 0.11f;
            shift -= dt;
            float want = Mathf.Max(speed / gears[gear], gas && speed < 0.12f ? 0.42f : 0.12f);
            if (airborne) want += gas ? 0.22f : 0.05f;
            if (boosting) want += 0.12f;
            want = Mathf.Min(want, 1.2f);
            revs = Mathf.Lerp(revs, want, 1f - Mathf.Exp(-(want < revs ? 18f : 9f) * dt));
            // The clutch opens for a moment at each change.
            load = Mathf.Lerp(load, dead ? 0f : shift > 0f ? 0.15f : boosting ? 1.15f : gas ? 1f : 0.1f, 1f - Mathf.Exp(-(shift > 0f ? 30f : 10f) * dt));
            wobble += dt * tempo;
            float run = (kart ? 0.72f + 1.35f * revs : 0.46f + 1.5f * revs) * (1f + 0.008f * Mathf.Sin(wobble * 23f) + 0.006f * Mathf.Sin(wobble * 7.3f)) * tempo;
            float gain = (Sfx.SfxOn ? Sfx.SfxGain : 0f) * volume, on = dead ? 0f : 0.55f + 0.45f * Mathf.Clamp01(revs);
            Set(engine, run, gain * (kart ? 0.26f : 0.34f) * on * Mathf.Sqrt(Mathf.Max(0f, load)), !dead);
            Set(coast, run, gain * (kart ? 0.26f : 0.36f) * on * Mathf.Sqrt(Mathf.Clamp01(1f - load)), !dead);

            bool ground = !airborne; slide = ground ? slide : 0f;
            squeal = Mathf.MoveTowards(squeal, soft ? 0f : slide, dt * (slide > squeal ? 9f : 5f));
            rolling = Mathf.MoveTowards(rolling, soft && ground ? 0.35f * Mathf.Clamp01(speed * 1.6f) + 0.65f * slide : 0f, dt * 7f);
            Set(tyres, (0.84f + 0.2f * Mathf.Clamp01(speed) + 0.06f * squeal) * tempo, gain * 0.34f * squeal);
            Set(loose, (0.8f + 0.5f * Mathf.Clamp01(speed)) * tempo, gain * 0.5f * rolling);
            Set(wind, (0.75f + 0.7f * speed) * tempo, gain * (dead || airborne ? 0.6f : 0.34f) * speed * speed);
        }

        static void Set(AudioSource a, float pitch, float volume, bool keep = false)
        {
            a.pitch = pitch; a.volume = volume;
            if (keep || volume > 0.002f) { if (!a.isPlaying) a.Play(); } else if (a.isPlaying) a.Pause();
        }

        public void Mute() { foreach (var a in new[] { engine, coast, tyres, loose, wind }) { a.volume = 0f; a.Pause(); } }
        void OnDisable() { if (engine) Mute(); }
    }
}
