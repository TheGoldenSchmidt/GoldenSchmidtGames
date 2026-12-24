using System.Collections.Generic;
using UnityEngine;
using static GSG.Kit;

namespace GSG.Kombat
{
    /// <summary>
    /// "Nägel mit Köpfen", the Garde's second fatality, and the ground that breaks under the Meteorhammer. Winner and
    /// loser play one clip each (nailStrike, nailVictim) on one clock: the winner closes in, drives the loser into the
    /// floor with two hammer blows, knocks the head off and catches it. The clips are drawn for one pair of bodies;
    /// <see cref="Fit"/> measures this pair once and moves the winner so that every blow lands. Drawing only: the
    /// rules decide winner and length of the scene. Reduced motion shows the end picture at once.
    /// </summary>
    public partial class KombatGame
    {
        /// <summary>The winner needs this long (ms) to reach the first mark, then the clips start.</summary>
        const float NailSlide = 380f;
        /// <summary>Radius of the broken ground after the first and the second hammer blow (m).</summary>
        static readonly float[] NailHoles = { 0.34f, 0.46f };
        static CombatClip NailStrike => CombatClips.All["nailStrike"];
        static CombatClip NailVictim => CombatClips.All["nailVictim"];

        sealed class NailScene
        {
            public View by, on;
            public int face;
            /// <summary>Where the loser is nailed down, and where both stood at the input.</summary>
            public float x, fromBy, fromOn;
            /// <summary>Per blow: way of the winner towards the target, then up to it (m).</summary>
            public readonly float[] shift = new float[4], rise = new float[4];
            /// <summary>Legs longer than those the clip was drawn for sink deeper.</summary>
            public float deep = 1f;
            public bool started;
            public int blows;
            public bool caught, thumped;
            // The head that comes off: a second copy of the loser of which only the head has a size.
            public Transform head, headBone, handR, fingers;
            public readonly List<GameObject> caps = new();
            public readonly List<Transform> spots = new();
            public Vector3 headScale, flyFrom, flyTo, neckAt;
            public Quaternion turn;
            public Color fluid;
            public float bleed;
        }

        NailScene nail;
        Crater[] nailCraters, meteorCraters;
        readonly (double act, double at, float x)[] meteors = { (-1, 0, 0), (-1, 0, 0) };

        void BuildGround()
        {
            var root = new GameObject("Einschläge").transform;
            nailCraters = new[] { new Crater(root, 1), new Crater(root, 2) };
            meteorCraters = new[] { new Crater(root, 3), new Crater(root, 4) };
            specialCraters = new[] { new Crater(root, 5), new Crater(root, 6) };
        }

        // ---- the scene ------------------------------------------------------------------------------

        /// <summary>The running scene (from the input to the result), null outside it.</summary>
        NailScene Nailing()
        {
            if (sim.phase is not ("fatality" or "end") || sim.loser == null || sim.Finisher()?.id != "nagel") { EndNail(); return null; }
            if (nail != null) return nail;
            int w = Seat(sim.winner), l = Seat(sim.loser);
            if (w < 0 || l < 0 || sim.gone[w] || sim.gone[l] || !views[w].head || !views[l].head) return null;
            Kombatant by = sim.players[w], on = sim.players[l];
            var n = nail = new NailScene { by = views[w], on = views[l], face = on.x >= by.x ? 1 : -1, fromBy = views[w].root.position.x, fromOn = views[l].root.position.x };
            n.fluid = n.on.seat.figureId == "lab_kroesus" ? Palette.Molten : Palette.Blood;
            // The winner starts a good step away; with the back to the wall the loser gives way.
            float first = NailVictim.grip - NailStrike.Way(0f).forward, edge = (float)KombatSim.HalfW;
            n.x = (float)on.x;
            float start = n.x - n.face * first;
            n.x += Mathf.Clamp(start, (float)KombatSim.ArenaX0 + edge, (float)KombatSim.ArenaX1 - edge) - start;
            n.headBone = n.on.head; n.headScale = n.headBone.localScale;
            n.handR = n.by.figure.Hand;
            n.fingers = FindBone(n.by.figure.GetComponentsInChildren<Transform>(true), FingerNames);
            Fit(n);
            return n;
        }

        static readonly string[] FingerNames = { "middle_01_r", "FingersR" };
        static readonly string[] HipsNames = { "Hips", "pelvis" };
        static readonly string[] NeckNames = { "Neck", "neck_01" };

        /// <summary>Ms in both clips at a time of the rules; negative while the winner closes in.</summary>
        float NailTime(double now) => Fx.Reduced ? NailStrike.ms
            : Mathf.Min((float)(now - sim.phaseAt + (sim.phase == "end" ? KombatSim.FatalityMs : 0)) - NailSlide, NailStrike.ms);

        void Pose(View v, CombatClip clip, float ms, int face)
        {
            v.root.SetPositionAndRotation(W(0, Half), Quaternion.Euler(0f, face * 90f, 0f));
            v.figure.Resume();
            v.figure.Sample(clip.State, ms / clip.ms);
            if (v.figure.animator) v.figure.animator.Update(0f);
        }

        /// <summary>Measures both bodies at the four blows (gut, two hammers, the swing that takes the head).</summary>
        void Fit(NailScene n)
        {
            var hips = FindBone(n.on.figure.GetComponentsInChildren<Transform>(true), HipsNames);
            Pose(n.on, CombatClips.All["fightIdle"], 0f, -n.face);
            if (hips) n.deep = Mathf.Clamp((hips.position.y + 0.09f) / 0.83f, 0.85f, 1.3f);
            var handL = n.by.figure.SpellHand;
            for (int i = 0; i < NailStrike.blows.Length && i < 4; i++)
            {
                float ms = NailStrike.blows[i];
                var way = NailStrike.Way(ms / NailStrike.ms); var give = NailVictim.Way(ms / NailVictim.ms);
                Pose(n.by, NailStrike, ms, n.face); Pose(n.on, NailVictim, ms, -n.face);
                if (!n.handR || !handL) continue;
                Vector3 right = Knuckles(n.handR, n.fingers), left = handL.position;
                float fists = (i == 0 ? right.x : (right.x + left.x) / 2f) * n.face - NailVictim.grip + way.forward;
                var skull = n.headBone.position + n.headBone.up * 0.1f;
                float target = (i == 0 ? n.on.spine.position.x * n.face - 0.2f : skull.x * n.face) - give.forward;
                n.shift[i] = Mathf.Clamp(target - fists, -0.35f, 0.35f);
                // The hammers come to lie on top of the head, however tall it stands; never below the winner's own floor.
                if (i == 1 || i == 2) n.rise[i] = Mathf.Clamp(skull.y + 0.13f + give.up * n.deep - (Mathf.Min(right.y, left.y) - 0.05f + way.up), -way.up, 0.4f);
            }
            // Where the catching hand waits.
            float at = NailStrike.caught;
            Pose(n.by, NailStrike, at, n.face);
            n.by.root.Rotate(0f, Turn(n, at), 0f);
            if (n.handR) n.flyTo = new Vector3(n.x, 0f, 0f) + Vector3.right * (n.face * (-NailVictim.grip + NailStrike.Way(at / NailStrike.ms).forward + Shift(n, at))) + Palm(n);
        }

        static Vector3 Knuckles(Transform hand, Transform fingers) => fingers ? Vector3.Lerp(hand.position, fingers.position, 0.8f) : hand.position;
        /// <summary>Middle of the head while it lies in the palm.</summary>
        static Vector3 Palm(NailScene n) => Knuckles(n.handR, n.fingers) + Vector3.up * 0.13f;

        static float Shift(NailScene n, float ms)
        {
            var at = NailStrike.blows;
            int i = 0;
            while (i + 1 < at.Length && at[i + 1] <= ms) i++;
            if (ms <= at[i] || i + 1 >= at.Length) return n.shift[i];
            return Mathf.Lerp(n.shift[i], n.shift[i + 1], Smooth((ms - at[i] - 100f) / (at[i + 1] - at[i] - 150f)));
        }

        static float Rise(NailScene n, float ms)
        {
            float up = 0f;
            for (int i = 1; i <= 2; i++) { float at = NailStrike.blows[i]; up += n.rise[i] * Smooth((ms - at + 170f) / 170f) * (1f - Smooth((ms - at) / 75f)); }
            return up;
        }

        /// <summary>The trophy is shown to the camera: a winner looking left keeps spinning after the last blow for that.</summary>
        static float Turn(NailScene n, float ms) => n.face > 0 ? 0f : 180f * Smooth((ms - NailStrike.blows[3]) / 520f);

        /// <summary>One of the two in the scene, in place of the usual drawing.</summary>
        void DrawNail(NailScene n, View v, double now, float dt)
        {
            bool winner = v == n.by;
            float ms = NailTime(now), at = Mathf.Max(0f, ms), k = Smooth(ms / NailSlide + 1f);
            var clip = winner ? NailStrike : NailVictim;
            var (forward, up) = clip.Way(at / clip.ms);
            float along = winner ? forward - NailVictim.grip + Shift(n, at) : -forward, y = winner ? up + Rise(n, at) : up * n.deep;
            v.offset = Vector2.zero; v.sink = 0f; v.stopUntil = -1;
            v.root.position = W(Mathf.Lerp(winner ? n.fromBy : n.fromOn, n.x + n.face * along, k), y + Half);
            float yaw = (winner ? n.face : -n.face) * 90f;
            v.yaw = Fx.Reduced ? yaw : Mathf.MoveTowardsAngle(v.yaw, yaw, 500f * dt);
            v.root.rotation = Quaternion.Euler(0f, v.yaw + (winner ? Turn(n, at) : 0f), 0f);
            v.figure.Resume();
            v.blend.ClearContact();
            if (ms < 0f)
            {
                bool closer = (n.x + n.face * along - n.fromBy) * n.face > 0f;
                v.blend.Loop(-1, winner ? (closer ? "k_advance" : "k_retreat") : "k_dizzy", 0.1f, winner ? 1.5f : 1f);
            }
            else
            {
                if (!n.started && !Fx.Reduced) { n.by.blend.Begin(0, 130); n.on.blend.Begin(0, 130); }
                n.started = true;
                v.blend.Sample(at);
                v.figure.Sample(clip.State, at / clip.ms);
            }
            v.blend.Fist(winner ? at < NailStrike.caught - 350f : at < NailStrike.blows[3]);
            v.figure.Tick(Vector3.zero, dt);
            v.lastAct = sim.players[views.IndexOf(v)].act; v.wasGround = true;
            foreach (var t in new[] { v.guard, v.parry, v.stars }) t.gameObject.SetActive(false);
            if (v.marker) v.marker.gameObject.SetActive(winner);
            v.ring.gameObject.SetActive(winner);
            v.ring.position = new Vector3(v.root.position.x, 0.02f, 0f);
        }

        /// <summary>Ground, sound and shake at the blows. The head follows in <see cref="LateNail"/>, once the bones stand.</summary>
        void NailEffects(NailScene n)
        {
            float ms = NailTime(sim.time);
            for (int i = 0; i < nailCraters.Length; i++) nailCraters[i].Draw(new Vector3(n.x, 0f, 0f), NailHoles[i], (ms - NailStrike.blows[i + 1]) / 1000f);
            while (n.blows < NailStrike.blows.Length && ms >= NailStrike.blows[n.blows])
            {
                int i = n.blows++;
                // A late first picture (rejoining, reduced motion) starts without the noise of the past.
                if (ms > NailStrike.blows[i] + 300f) continue;
                var head = n.headBone.position;
                if (i == 0) { Sfx.Play("hit", 0.9f, 0.8f); Fx.Sparks(head + Vector3.down * 0.3f, Palette.Paper, 10); Shake(0.25f); }
                else if (i < 3)
                {
                    Sfx.Play("thud", 1f, 0.7f); Sfx.Play("crack", 0.9f, 0.8f); Sfx.Play("rumble", 0.8f, i == 1 ? 1.2f : 0.9f);
                    Fx.Dust(new Vector3(n.x, 0.12f, -0.2f), Palette.StoneShadow, 14 + 6 * i); Fx.Drops(head + Vector3.up * 0.1f, n.fluid, 6);
                    Shake(i == 1 ? 0.6f : 0.85f);
                }
                else { Sfx.Play("whoosh", 0.9f, 1.2f); Sfx.Play("splash", 0.9f, 0.7f); Sfx.Play("hit", 1f, 0.6f); Shake(0.6f); }
            }
            if (!n.caught && ms >= NailStrike.caught) { n.caught = true; if (ms < NailStrike.caught + 300f) Sfx.Play("shove", 0.8f, 0.7f); }
        }

        void LateNail(float dt)
        {
            var n = nail;
            if (n == null || !n.headBone) return;
            float ms = NailTime(sim.time), off = NailStrike.blows[3];
            if (ms < off) return;
            if (!n.head) Sever(n);
            n.headBone.localScale = n.headScale * Tiny;
            float span = (NailStrike.caught - off) / 1000f, t = Mathf.Clamp((ms - off) / 1000f, 0f, span), u = t / span;
            if (u < 1f)
            {
                float rise = (n.flyTo.y - n.flyFrom.y) / span + 9.81f / 2f * span;
                n.head.position = Vector3.Lerp(n.flyFrom, n.flyTo, u) + Vector3.up * (n.flyFrom.y + rise * t - 9.81f / 2f * t * t - Mathf.Lerp(n.flyFrom.y, n.flyTo.y, u));
                n.head.rotation = Quaternion.AngleAxis(-n.face * 360f * (1f - Smooth(u)), Vector3.forward) * Quaternion.Slerp(n.turn, Trophy, Smooth(u));
            }
            else n.head.SetPositionAndRotation(Palm(n), Trophy);
            if (Fx.Reduced) { Spots(n, 1f); return; }
            // A fountain from the neck that dies down with the pulse, a trail behind the head, a drip from the trophy.
            float age = (ms - off) / 1000f, beat = age < 1.3f ? (1f - age / 1.3f) * (0.5f + 0.5f * Mathf.Max(0f, Mathf.Sin(age * 15f))) : 0f;
            n.bleed += dt * (110f * beat);
            for (; n.bleed >= 1f; n.bleed--) Fx.Drops(n.headBone.position + Vector3.up * 0.03f, n.fluid, 1);
            if (u < 1f ? Random.value < dt * 30f : age < 1.8f && Random.value < dt * 8f) Fx.Drops(n.head.position + Vector3.down * 0.1f, n.fluid, 1);
            Spots(n, Mathf.Clamp01((age - 0.35f) / 1.1f));
        }

        /// <summary>The head shown to the camera, chin a little down.</summary>
        static readonly Quaternion Trophy = Quaternion.Euler(6f, 180f, 0f);
        /// <summary>A bone this small draws its skin together to a point; nothing has to be cut out of a mesh.</summary>
        const float Tiny = 0.0005f;

        void Sever(NailScene n)
        {
            n.flyFrom = n.headBone.position + n.headBone.up * 0.1f; n.turn = n.headBone.rotation;
            n.head = new GameObject("Kopf").transform;
            var copy = Instantiate(n.on.figure.gameObject, n.head, false);
            foreach (var part in copy.GetComponentsInChildren<Behaviour>(true)) { part.enabled = false; Destroy(part); }
            var bones = copy.GetComponentsInChildren<Transform>(true);
            Transform head = FindBone(bones, HeadNames), hips = FindBone(bones, HipsNames);
            if (hips) hips.localScale *= Tiny;
            head.localScale = n.headScale / Tiny;
            copy.transform.rotation = Quaternion.Inverse(head.rotation) * copy.transform.rotation;
            copy.transform.position -= head.position + Vector3.up * 0.1f;
            foreach (var skin in copy.GetComponentsInChildren<SkinnedMeshRenderer>()) skin.updateWhenOffscreen = true;
            // Both cuts close with a dark disc and a pale core.
            Cap(n.head, new Vector3(0f, -0.075f, 0f), -1f);
            var neck = FindBone(n.on.figure.GetComponentsInChildren<Transform>(true), NeckNames);
            if (neck) { var stump = new GameObject("Schnitt").transform; stump.SetParent(neck, true); stump.SetPositionAndRotation(Vector3.Lerp(neck.position, n.headBone.position, 0.75f), Quaternion.FromToRotation(Vector3.up, n.headBone.position - neck.position)); n.caps.Add(stump.gameObject); Cap(stump, Vector3.zero, 1f); }
            for (int i = 0; i < 9; i++)
            {
                var spot = Cyl(null, n.fluid, Vector3.zero, 0.5f, 0.004f, 0f).transform;
                spot.GetComponent<Renderer>().sharedMaterial = Toon(n.fluid, 0f, 0.3f); spot.name = "Fleck";
                n.spots.Add(spot);
            }
            void Cap(Transform parent, Vector3 pos, float side)
            {
                // World metres whatever the bone's scale.
                var disc = Prim(PrimitiveType.Sphere, null, n.fluid, Vector3.zero, new Vector3(0.105f, 0.035f, 0.105f), 0f).transform;
                var core = Prim(PrimitiveType.Sphere, null, Palette.Stone, Vector3.zero, new Vector3(0.04f, 0.03f, 0.04f), 0f).transform;
                foreach (var (t, lift) in new[] { (disc, 0f), (core, 0.008f) })
                {
                    t.name = "Schnitt"; t.gameObject.layer = parent.gameObject.layer;
                    t.SetPositionAndRotation(parent.TransformPoint(pos) + parent.up * (side * lift), parent.rotation);
                    t.SetParent(parent, true);
                    n.caps.Add(t.gameObject);
                }
            }
        }

        /// <summary>What fell stays as spots around the hole.</summary>
        void Spots(NailScene n, float amount)
        {
            for (int i = 0; i < n.spots.Count; i++)
            {
                float k = Smooth(amount * n.spots.Count - i), a = Rnd(i, 31) * Mathf.PI * 2f, r = 0.45f + 0.75f * Rnd(i, 32), size = (0.05f + 0.11f * Rnd(i, 33)) * k;
                n.spots[i].gameObject.SetActive(k > 0.02f);
                n.spots[i].position = new Vector3(n.x + Mathf.Cos(a) * r, 0.012f + 0.0006f * i, Mathf.Sin(a) * r * 0.6f - 0.25f);
                n.spots[i].localScale = new Vector3(size * 1.4f, 0.002f, size);
            }
        }

        void EndNail()
        {
            var n = nail;
            nail = null;
            if (nailCraters != null) foreach (var c in nailCraters) c.Hide();
            if (n == null) return;
            if (n.headBone) n.headBone.localScale = n.headScale;
            if (n.head) Destroy(n.head.gameObject);
            foreach (var c in n.caps) if (c) Destroy(c);
            foreach (var s in n.spots) if (s) Destroy(s.gameObject);
        }

        // ---- Meteorhammer ---------------------------------------------------------------------------

        /// <summary>
        /// The fists come down half a metre ahead of the hips, more than the rules keep two bodies apart: right in front
        /// of the opponent the attacker lands this much shorter. Measured up to the impact, then held until it stands again.
        /// </summary>
        static float MeteorRoom(View v, Kombatant b, Kombatant foe, double t)
        {
            float gap = (float)(foe.x - b.x) * b.face;
            if (t < KombatSim.Moves["gMeteor"].hits[0].from) v.room = gap > 0f && foe.stun is not ("air" or "down" or "ko") ? Mathf.Clamp(1.06f - gap, 0f, 0.36f) : 0f;
            return v.room * Smooth((float)(t - 430) / 230f) * (1f - Smooth((float)(t - 900) / 350f));
        }

        /// <summary>Embers behind the falling fists, then the ground breaks where both feet and fists land.</summary>
        void Meteor(int index, Kombatant b, double now, double t)
        {
            var box = KombatSim.Moves["gMeteor"].hits[0];
            if (!b.ground)
            {
                if (t > 430 && !Fx.Reduced && !trainingPaused)
                    foreach (var hand in new[] { views[index].figure.Hand, views[index].figure.SpellHand }) if (hand && Random.value < 0.7f) Fx.Glow(hand.position, Palette.Hot, 1);
                return;
            }
            if (t < box.from - 80 || meteors[index].act == b.actAt) return;
            meteors[index] = (b.actAt, now, views[index].root.position.x + b.face * (float)box.x * 0.75f);
            if (t > box.to + 250) return;
            var at = new Vector3(meteors[index].x, 0.1f, -0.1f);
            Fx.Dust(at, Palette.StoneShadow, 22); Fx.Glow(at, Palette.Hot, 18); Fx.Sparks(at, Palette.LavaGlow, 16);
            Sfx.Play("rumble", 0.9f, 1f); Sfx.Play("break", 0.8f, 0.7f); Sfx.Play("thud", 1f, 0.8f);
            Shake(0.8f);
        }

        void DrawMeteors(double now)
        {
            for (int i = 0; i < meteors.Length; i++)
            {
                double age = (now - meteors[i].at) / 1000;
                if (meteors[i].act < 0 || age < 0 || age > 2.2 || sim.phase is "intro" or "select" or "vs") meteorCraters[i].Hide();
                else meteorCraters[i].Draw(new Vector3(meteors[i].x, 0f, 0f), 0.5f, (float)age, 1f - Smooth((float)(age - 1.6) / 0.6f));
            }
        }
    }
}
