using System.Collections.Generic;
using UnityEngine;

namespace GSG
{
    /// <summary>
    /// Sounds of all games. Effects are recordings from the <see cref="SoundBank"/> with variations, so blows never sound
    /// the same twice in a row; only the music loop is computed. A static gain layer stands in for an AudioMixer; the
    /// pause menu toggles <see cref="SfxOn"/> and <see cref="MusicOn"/>.
    /// </summary>
    public class Sfx : MonoBehaviour
    {
        public static Sfx Instance { get; private set; }
        public static bool SfxOn = true, MusicOn = true;
        public static float SfxGain = 0.8f, MusicGain = 0.32f;

        const int Rate = 22050, Voices = 16;
        /// <summary>Melodic sounds keep their pitch; everything else varies a little.</summary>
        static readonly HashSet<string> Tonal = new() { "chime", "sting", "fanfare", "lose", "count", "go", "warn", "gong", "armor", "coin", "move", "back", "click" };
        static SoundBank bank;
        /// <summary>Decoded at first use and kept for all scenes.</summary>
        static readonly Dictionary<string, AudioClip[]> recordings = new();
        static AudioClip tune;
        readonly Dictionary<string, (int variant, float time)> played = new();
        readonly List<AudioSource> voices = new();
        AudioSource music, ambience, menu;
        int next;
        float busy, busyAt;

        /// <param name="game">A game follows: the tune is computed now and not at its start.</param>
        public static Sfx Ensure(bool game = true)
        {
            if (!Instance) Instance = new GameObject("Sfx").AddComponent<Sfx>();
            if (game && !tune) tune = Tune();
            return Instance;
        }

        void Awake()
        {
            Instance = this;
            for (int i = 0; i < Voices; i++) voices.Add(Source());
            menu = Source(); menu.ignoreListenerPause = true;
            music = Source(); music.loop = true;
            ambience = Source(); ambience.loop = true;
        }

        AudioSource Source()
        {
            var s = gameObject.AddComponent<AudioSource>();
            s.playOnAwake = false; s.spatialBlend = 0f;
            return s;
        }

        /// <summary>A recording by name; the variations of one sound share it.</summary>
        public static AudioClip Clip(string name, int variant = 0)
        {
            var file = bank == null ? Resources.Load<TextAsset>("GSG/Klaenge") : null;
            if (file) { bank = new SoundBank(file.bytes); Resources.UnloadAsset(file); }
            if (bank == null || !bank.clips.TryGetValue(name, out var list)) return null;
            if (!recordings.TryGetValue(name, out var made)) recordings[name] = made = new AudioClip[list.Count];
            variant %= list.Count;
            if (made[variant]) return made[variant];
            var clip = AudioClip.Create(name, list[variant].length, 1, list[variant].rate, false);
            clip.SetData(bank.Decode(list[variant]), 0);
            return made[variant] = clip;
        }

        static int Variants(string name) => recordings.TryGetValue(name, out var made) ? made.Length : Clip(name) ? recordings[name].Length : 0;

        public void StartLoops()
        {
            if (!music.clip) { if (!tune) tune = Tune(); music.clip = tune; }
            if (!ambience.clip) ambience.clip = Clip("crowd");
            if (!music.isPlaying) music.Play();
            if (!ambience.isPlaying) ambience.Play();
            ApplyGain();
        }

        public void ApplyGain()
        {
            if (music) music.volume = MusicOn ? MusicGain : 0f;
            if (ambience) ambience.volume = SfxOn ? 0.1f * SfxGain : 0f;
        }

        /// <summary>Faster music for a last lap; 1 = normal.</summary>
        public void Tempo(float pitch) { if (music) music.pitch = pitch; }

        public static void Play(string name, float volume = 1f, float pitch = 1f)
        {
            var self = Instance;
            if (!self || !SfxOn || volume <= 0f) return;
            int count = Variants(name);
            if (count == 0) return;
            float now = Time.unscaledTime;
            bool before = self.played.TryGetValue(name, out var last);
            // The same sound twice in one moment only gets louder and hollow.
            if (before && now - last.time < 0.025f) return;
            int variant = count == 1 ? 0 : before ? (last.variant + Random.Range(1, count)) % count : Random.Range(0, count);
            self.played[name] = (variant, now);
            // Many sounds at once step back a little, so that the sum does not distort on small speakers.
            self.busy *= Mathf.Exp((self.busyAt - now) * 12f); self.busyAt = now;
            volume /= 1f + 0.35f * self.busy; self.busy += volume;
            var v = self.voices[self.next++ % Voices];
            v.pitch = Tonal.Contains(name) ? pitch : pitch * Random.Range(0.95f, 1.05f);
            v.PlayOneShot(Clip(name, variant), volume * SfxGain);
        }

        /// <summary>Menu sounds are heard in a paused game, too.</summary>
        public static void Menu(string name)
        {
            if (!SfxOn) return;
            // The title screen of the PC version has no camera of its own to listen with.
            if (!Instance && !FindAnyObjectByType<AudioListener>()) Ensure(false).gameObject.AddComponent<AudioListener>();
            var clip = Clip(name);
            if (clip) Ensure(false).menu.PlayOneShot(clip, SfxGain);
        }

        // ---- music -----------------------------------------------------------------------

        static AudioClip Make(string name, float seconds, System.Func<float, float> wave)
        {
            int n = Mathf.CeilToInt(seconds * Rate);
            var data = new float[n];
            for (int i = 0; i < n; i++) data[i] = Mathf.Clamp(wave(i / (float)Rate), -1f, 1f);
            var clip = AudioClip.Create(name, n, 1, Rate, false);
            clip.SetData(data, 0);
            return clip;
        }

        static float Sine(float phase) => Mathf.Sin(phase * 2f * Mathf.PI);
        static float Square(float phase) => Mathf.Sign(Mathf.Sin(phase * 2f * Mathf.PI)) * 0.6f + Mathf.Sin(phase * 2f * Mathf.PI) * 0.4f;

        static AudioClip Tune()
        {
            var rng = new System.Random(7);
            float Noise() => (float)(rng.NextDouble() * 2.0 - 1.0);
            // Bouncy gameshow loop: 8 bars at 128 bpm, bass, offbeat chords and a plucked arpeggio.
            const float bpm = 128f, beat = 60f / bpm;
            int[] roots = { 0, 0, 5, 5, 7, 7, 3, 7 };
            int[] arp = { 0, 4, 7, 12, 7, 4, 7, 4 };
            float Note(int semis) => 261.63f * Mathf.Pow(2f, semis / 12f);
            return Make("music", beat * 32f, t =>
            {
                int beatIndex = Mathf.FloorToInt(t / beat), bar = (beatIndex / 4) % 8;
                float inBeat = (t % beat) / beat, eighth = (t % (beat * 0.5f)) / (beat * 0.5f);
                int r = roots[bar];
                float bass = Square(t * Note(r - 24)) * 0.32f * Mathf.Exp(-3f * inBeat);
                float chord = (beatIndex % 2 == 1 && inBeat > 0.5f)
                    ? (Sine(t * Note(r)) + Sine(t * Note(r + 4)) + Sine(t * Note(r + 7))) * 0.07f * Mathf.Exp(-6f * (inBeat - 0.5f))
                    : 0f;
                int step = Mathf.FloorToInt(t / (beat * 0.5f)) % 8;
                float pluck = Sine(t * Note(r + 12 + arp[step])) * 0.13f * Mathf.Exp(-7f * eighth);
                float kick = inBeat < 0.25f ? Sine(t * Mathf.Lerp(120f, 45f, inBeat * 4f)) * 0.35f * (1f - inBeat * 4f) : 0f;
                float hat = eighth < 0.08f ? Noise() * 0.06f : 0f;
                return bass + chord + pluck + kick + hat;
            });
        }
    }
}
