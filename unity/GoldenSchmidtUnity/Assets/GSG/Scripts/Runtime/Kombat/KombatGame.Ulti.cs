using System.Collections.Generic;
using System.Linq;
using UnityEngine;
using static GSG.Kit;

namespace GSG.Kombat
{
    /// <summary>
    /// The ultis on stage: both fighters follow the timeline of <see cref="KombatUlti"/> from the first blow on, the camera
    /// closes in, and each faction brings its own set (KombatGame.UltiSets.cs). Everything the sets draw sits in a frame
    /// with the attacker at the origin looking along +z and the camera on the -x side, whichever way the attacker faces, so
    /// the numbers are those of the web view (src/three/ultiEffects.ts). A function of the time of the rules throughout.
    /// </summary>
    public partial class KombatGame
    {
        /// <summary>A running ulti, read from the rules; the view keeps it until its effects have died down.</summary>
        sealed class UltiRun
        {
            public KombatUlti plan; public double start; public int by, on, face, seed;
            public float baseX; public UltiSet set;
            public readonly int[] cut = { -1, -1 }; public readonly Vector3[] last = new Vector3[2]; public readonly bool[] held = new bool[2];
            public int cues;
        }

        UltiRun ulti;
        double ultiNow;
        PuffBrush flames;
        readonly Dictionary<string, UltiSet> ultiSets = new();

        /// <summary>The ulti on screen at this time, null without one.</summary>
        UltiRun UltiAt(double now)
        {
            for (int i = 0; i < sim.players.Count; i++)
            {
                var me = sim.players[i];
                if (!KombatSim.IsUlti(me.act) || sim.gone[i] || sim.gone[1 - i]) continue;
                if (ulti == null || ulti.by != i || System.Math.Abs(ulti.start - me.actAt) > 200) { EndUlti(); ulti = new UltiRun { plan = KombatUlti.All[me.act], by = i, on = 1 - i, seed = ++specialSeed }; }
                ulti.start = me.actAt; ulti.baseX = (float)me.x; ulti.face = me.face;
            }
            if (ulti == null) return null;
            double t = now - ulti.start;
            if (t < -100 || t >= ulti.plan.length || sim.phase is "fatality" or "vs" or "intro" or "select") { EndUlti(); return null; }
            return ulti;
        }

        void EndUlti()
        {
            if (ulti?.set != null) ulti.set.Rest();
            ulti = null;
        }

        /// <summary>Whether the timeline moves this fighter right now; afterwards the rules take over again.</summary>
        bool Staged(UltiRun run, int index)
        {
            if (run == null) return false;
            var b = sim.players[index];
            return index == run.by ? b.act == run.plan.act : b.stun == "ulti";
        }

        Vector3 UltiPlace(UltiRun run, int index, double t)
        {
            var (z, y) = run.plan.Place(index == run.by, t);
            return W(run.baseX + run.face * z, y + Half);
        }

        /// <summary>One of the two in the scene, in place of the usual drawing.</summary>
        void DrawStaged(UltiRun run, View v, int index, double now, float dt)
        {
            int role = index == run.by ? 0 : 1; double t = now - run.start;
            v.stopUntil = -1; v.offset = Vector2.zero; v.sink = 0f; v.takeOff = -10000; v.wasGround = true; v.gripped = false;
            var at = UltiPlace(run, index, t);
            // From where the first blow caught it, the opponent glides to its mark.
            if (!run.held[role]) { run.held[role] = true; run.last[role] = v.root.position - at; }
            v.root.position = at + run.last[role] * (1f - Smooth((float)t / 160f));
            var (clip, phase, cut, blend, hidden) = run.plan.Pose(role == 0, t);
            v.blend.Restore(); v.figure.Resume(); v.blend.ClearContact(); v.blend.Fist(true);
            if (run.cut[role] != cut) { run.cut[role] = cut; v.superStep = -1; if (!trainingPaused) v.blend.Begin(t, blend); }
            v.blend.Sample(t);
            v.figure.Sample(CombatClips.All[clip].State, phase);
            float yaw = (role == 0 ? run.face : -run.face) * 90f;
            v.yaw = trainingPaused ? yaw : Mathf.MoveTowardsAngle(v.yaw, yaw, 900f * dt);
            v.root.rotation = Quaternion.Euler(0f, v.yaw, 0f);
            v.figure.Tick(Vector3.zero, dt);
            SetHidden(v, hidden);
            v.shield?.Hide(); v.stars.gameObject.SetActive(false);
            if (v.marker) v.marker.gameObject.SetActive(!hidden);
            var b = sim.players[index]; v.lastAct = b.act; v.lastActAt = b.actAt; v.lastStun = b.stun; v.lastStunUntil = b.stunUntil; v.stunAt = now;
            v.ring.position = new Vector3(v.root.position.x, .02f, 0f); v.ring.gameObject.SetActive(!hidden);
            v.staged = v.root.position; v.wasStaged = true;
        }

        /// <summary>Out of the scene: the way from the last mark to the place in the rules is closed within a few frames.</summary>
        void Unstage(View v, Kombatant b)
        {
            if (!v.wasStaged) return;
            v.wasStaged = false;
            var off = v.staged - W(b.x, b.y + Half); if (off.magnitude < 2.5f) v.offset += (Vector2)off;
            if (v.figure) v.blend.Begin(sim.time - b.actAt, 60);
        }

        /// <summary>After the poses of this frame: limbs the clips do not know, the opponent held where the scene has it, then the set.</summary>
        void LateUlti()
        {
            var run = ulti;
            if (run == null) return;
            run.set ??= SetFor(run.plan.faction);
            run.set.run = run;
            run.set.Place(run.baseX, run.face);
            float t = Sec(ultiNow - run.start);
            bool by = Staged(run, run.by), on = Staged(run, run.on);
            run.set.Actors(views[run.by], views[run.on]);
            if (by) run.set.Limbs(true, t);
            if (on) { run.set.Limbs(false, t); run.set.Hold(t); }
            run.set.Draw(t);
        }

        UltiSet SetFor(string faction)
        {
            if (!ultiSets.TryGetValue(faction, out var set)) ultiSets[faction] = set = faction switch { "garde" => new SunAnvil(this), "schatten" => new BladeNight(this), _ => new HellEmbrace(this) };
            return set;
        }

        /// <summary>Everything a set may bring is drawn once, tiny and out of sight, before the fight: some phones build a shader only then.</summary>
        void WarmUltis()
        {
            if (sim.phase != "vs" || warmed) return;
            warmed = true;
            for (int i = 0; i < sim.players.Count; i++) SetFor(sim.players[i].Faction);
            var spot = Part(null, "Vorwärmen", Ico(), Glowing(Palette.Night, Palette.Hot), camPos + Vector3.forward, Vector3.one * .002f, false); Destroy(spot, .5f);
        }
        bool warmed;

        // ---- what the sets share ------------------------------------------------------------------------

        static readonly Dictionary<string, Material> embers = new();
        /// <summary>Dark rock with glowing cracks; every caller that changes its heat asks for its own copy.</summary>
        static Material Glowing(Color rock, Color glow, float scale = 2.4f, float wide = .5f, float heat = 1f, bool own = false)
        {
            string key = $"{ColorUtility.ToHtmlStringRGB(rock)}/{ColorUtility.ToHtmlStringRGB(glow)}/{scale}/{wide}";
            if (!own && embers.TryGetValue(key, out var m) && m) return m;
            m = new Material(Resources.Load<Material>("GSG/Materials/Ember")) { name = "Glut " + key };
            m.SetColor("_RockColor", rock); m.SetColor("_CrackColor", glow.linear * 2.2f); m.SetFloat("_Scale", scale); m.SetFloat("_Wide", wide); m.SetFloat("_Heat", heat); m.SetFloat("_Char", 1f);
            m.SetColor("_ShadowTint", new Color(.5f, .5f, .82f));
            if (!own) embers[key] = m;
            return m;
        }

        static float Span(float t, float a, float b, float c, float d) => Over(t, a, b) * (1f - Over(t, c, d));
        /// <summary>A course of [time, value] pairs, straight between them.</summary>
        static float Course(float[] keys, float t)
        {
            if (t <= keys[0]) return keys[1];
            for (int i = 2; i < keys.Length; i += 2) if (t < keys[i]) return Mathf.Lerp(keys[i - 1], keys[i + 1], (t - keys[i - 2]) / (keys[i] - keys[i - 2]));
            return keys[^1];
        }

        static readonly string[] UpperArmL = { "upperarm_l", "UpperArmL" }, UpperArmR = { "upperarm_r", "UpperArmR" }, LowerArmL = { "lowerarm_l", "LowerArmL" }, LowerArmR = { "lowerarm_r", "LowerArmR" }, HandLNames = { "hand_l", "HandL" },
            ThighL = { "thigh_l", "UpperLegL" }, ThighR = { "thigh_r", "UpperLegR" }, CalfL = { "calf_l", "LowerLegL" }, CalfR = { "calf_r", "LowerLegR" }, ChestNames = { "UpperChest", "spine_03", "Chest" }, FingersLNames = { "middle_01_l", "FingersL" };

        /// <summary>The joints of one body the scenes work with, looked up again after a model swap.</summary>
        sealed class Joints
        {
            public Figure of; public Transform root, hips, chest, neck, head, fingersL, fingersR;
            public readonly Transform[] upperArm = new Transform[2], lowerArm = new Transform[2], hand = new Transform[2], thigh = new Transform[2], calf = new Transform[2], foot = new Transform[2];
            public Joints(View v)
            {
                of = v.figure; root = v.root; var all = v.figure.GetComponentsInChildren<Transform>(true);
                Transform F(params string[] names) => names.Select(n => all.FirstOrDefault(t => t.name == n)).FirstOrDefault(t => t);
                hips = F(HipsNames); chest = F(ChestNames); neck = F(NeckNames); head = F(HeadNames); fingersL = F(FingersLNames); fingersR = F(FingerNames);
                upperArm[0] = F(UpperArmL); upperArm[1] = F(UpperArmR); lowerArm[0] = F(LowerArmL); lowerArm[1] = F(LowerArmR); hand[0] = F(HandLNames); hand[1] = F(HandNames);
                thigh[0] = F(ThighL); thigh[1] = F(ThighR); calf[0] = F(CalfL); calf[1] = F(CalfR); foot[0] = F(FootLNames); foot[1] = F(FootRNames);
            }
            public bool Whole => hips && chest;
            /// <summary>The middle of the open hand (0 left, 1 right).</summary>
            public Vector3 Palm(int side) { var h = hand[side]; if (!h) return root.position; var f = side == 0 ? fingersL : fingersR; return f ? Vector3.Lerp(h.position, f.position, .8f) : h.position; }
            public Vector3 Trunk => hips && chest ? (hips.position + chest.position) / 2f : root.position;
        }
        readonly Dictionary<View, Joints> joints = new();
        Joints JointsOf(View v) { if (!joints.TryGetValue(v, out var j) || !j.hips) joints[v] = j = new Joints(v); return j; }

        /// <summary>Turns a bone so that its child lies in this direction, as far as `k` says.</summary>
        static void Aim(Transform bone, Transform child, Vector3 way, float k)
        {
            if (!bone || !child || k <= 0f) return;
            var turn = Quaternion.FromToRotation(child.position - bone.position, way);
            bone.rotation = (k < 1f ? Quaternion.Slerp(Quaternion.identity, turn, k) : turn) * bone.rotation;
        }

        /// <summary>The set of one ulti. Times in seconds since the first blow, places in the frame of the scene.</summary>
        abstract class UltiSet
        {
            protected readonly KombatGame g; public UltiRun run;
            /// <summary>What stands or moves as a solid thing.</summary>
            protected readonly Transform frame;
            protected Matrix4x4 to; protected Joints by, on; protected Vector3 trunk;
            protected int face = 1; protected const float Gap = (float)KombatSim.UltiGap;
            readonly List<(IReadOnlyList<Puff> list, PuffLook look)> fires = new();
            readonly List<(float t, Vector3 at, Color color, float size, float life)> flashes = new();
            readonly List<(float t, Color color, float size, float life)> shocks = new();
            readonly List<(float t, Vector3 at, int n, float speed, float up, float life, float size, int seed)> sparks = new();
            readonly List<(float t, Vector3 at, int n, Vector3 along, float speed, float wide, float size, int seed)> sprays = new();
            readonly List<(float t, System.Action act)> cues = new();
            protected Color spark = new Color(1.6f, .75f, .2f);

            protected UltiSet(KombatGame game, string name) { g = game; frame = new GameObject(name).transform; frame.gameObject.SetActive(false); }
            protected static Vector3 V(float x, float y, float z) => new(x, y, z);
            /// <summary>Turned around x, then y, then z of the turned thing (radians), as the web view states it.</summary>
            protected static Quaternion Rot(float x, float y, float z) => Quaternion.AngleAxis(x * Mathf.Rad2Deg, Vector3.right) * Quaternion.AngleAxis(y * Mathf.Rad2Deg, Vector3.up) * Quaternion.AngleAxis(z * Mathf.Rad2Deg, Vector3.forward);
            protected static Quaternion RotYXZ(float x, float y, float z) => Quaternion.AngleAxis(y * Mathf.Rad2Deg, Vector3.up) * Quaternion.AngleAxis(x * Mathf.Rad2Deg, Vector3.right) * Quaternion.AngleAxis(z * Mathf.Rad2Deg, Vector3.forward);

            protected void Fire(IReadOnlyList<Puff> list, PuffLook look) => fires.Add((list, look));
            protected void Flash(float t, Vector3 at, Color color, float size, float life = .16f) => flashes.Add((t, at, color, size, life));
            protected void Shock(float t, float size, Color color, float life = .32f) => shocks.Add((t, color, size, life));
            protected void Sparks(float t, Vector3 at, int n, float speed, float up, float life, float size = .014f) => sparks.Add((t, at, n, speed, up, life, size, 700 + sparks.Count));
            protected void Spray(float t, Vector3 at, int n, Vector3 along, float speed, float wide = .8f, float size = .02f) => sprays.Add((t, at, n, along, speed, wide, size, 800 + sprays.Count));
            protected void Cue(float t, System.Action act) => cues.Add((t, act));

            public void Place(float x, int face)
            {
                this.face = face;
                frame.SetPositionAndRotation(new Vector3(x, 0f, 0f), Quaternion.Euler(0f, face * 90f, 0f)); frame.localScale = new Vector3(-face, 1f, 1f);
                to = frame.localToWorldMatrix;
            }
            public void Actors(View a, View b) { by = g.JointsOf(a); on = g.JointsOf(b); trunk = to.inverse.MultiplyPoint3x4(on.Trunk); }
            protected Vector3 World(Vector3 p) => to.MultiplyPoint3x4(p);
            protected Vector3 Way(float x, float y, float z) => to.MultiplyVector(new Vector3(x, y, z)).normalized;
            /// <summary>Which arm or leg is on this side of the frame (-1: the camera's): 0 left, 1 right.</summary>
            protected int Side(bool attacker, int s) => s * face * (attacker ? 1 : -1) < 0 ? 1 : 0;
            protected void Arm(Joints j, int side, Vector3 upper, Vector3 lower, float k) { Aim(j.upperArm[side], j.lowerArm[side], upper, k); Aim(j.lowerArm[side], j.hand[side], lower, k); }
            protected void Leg(Joints j, int side, Vector3 upper, Vector3 lower, float k) { Aim(j.thigh[side], j.calf[side], upper, k); Aim(j.calf[side], j.foot[side], lower, k); }

            public virtual void Limbs(bool attacker, float t) { }
            /// <summary>Where the opponent's trunk is: strength, forward, up.</summary>
            protected abstract (float k, float z, float y) Trunk(float t);
            public void Hold(float t)
            {
                if (!on.Whole) return;
                var (k, z, y) = Trunk(t);
                if (k > 0f) on.root.position += (World(V(0f, y, z)) - on.Trunk) * k;
                trunk = to.inverse.MultiplyPoint3x4(on.Trunk);
            }
            protected abstract void Live(float t);
            public virtual void Rest() { frame.gameObject.SetActive(false); }

            public void Draw(float t)
            {
                frame.gameObject.SetActive(true);
                for (int i = 0; i < cues.Count; i++)
                {
                    if (t < cues[i].t || (run.cues & 1 << i) != 0) continue;
                    run.cues |= 1 << i;
                    // A late first picture (rejoining) starts without the noise of the past.
                    if (t < cues[i].t + .25f) cues[i].act();
                }
                foreach (var (list, look) in fires) g.flames.Draw(list, t, look, to);
                foreach (var f in flashes) g.Flash(t - f.t, World(f.at), f.color, f.size, f.life);
                foreach (var s in shocks) g.Shock(t - s.t, World(V(0f, 0f, Gap)).x, s.size, s.color, s.life);
                foreach (var s in sparks) g.Splinters(s.seed, t - s.t, World(s.at), spark, s.n, s.speed, s.up, s.life, s.size * 1.5f);
                foreach (var s in sprays) g.Drops(s.seed, t - s.t, World(s.at), to.MultiplyVector(s.along), s.n, s.speed, s.wide, s.size, run.on, run.plan.length / 1000 - s.t);
                Live(t);
            }
        }

        // ---- drops ------------------------------------------------------------------------------------

        readonly Dictionary<Color, SolidBrush> fluids = new();
        SolidBrush.Part dropPart;
        /// <summary>What runs in a figure: molten gold in Krösus.</summary>
        static Color FluidOf(View v) => v.seat.figureId == "lab_kroesus" ? Palette.Molten : Palette.Blood;
        /// <summary>Drops thrown from one place; they fall, stay on the ground and dry up at the end (`stay` s).</summary>
        void Drops(int seed, float age, Vector3 at, Vector3 along, int count, float speed, float wide, float size, int victim, double stay)
        {
            if (age < 0f || age > stay) return;
            var color = FluidOf(views[victim]);
            if (!fluids.TryGetValue(color, out var fluid)) fluids[color] = fluid = NewFluid(color);
            if (Fx.Reduced) count /= 2;
            for (int i = 0; i < count; i++)
            {
                float t = age - .05f * Rnd(seed, i, 1); if (t < 0f) continue;
                float a = Rnd(seed, i, 2) * 6.283f, h = Rnd(seed, i, 3) * 2f - 1f, r = Mathf.Sqrt(1f - h * h);
                var from = at + new Vector3(Rnd(seed, i, 4) - .5f, Rnd(seed, i, 5) - .5f, Rnd(seed, i, 6) - .5f) * .16f; var v = (new Vector3(Mathf.Cos(a) * r, h, Mathf.Sin(a) * r) * wide + along) * (speed * (.35f + .8f * Rnd(seed, i, 7)));
                float land = (v.y + Mathf.Sqrt(v.y * v.y + 19.6f * Mathf.Max(.01f, from.y))) / 9.8f, s = size * (.5f + 1.1f * Rnd(seed, i, 8)) * Smooth((float)(stay - age) / .4f);
                if (t < land)
                {
                    var p = from + v * t + Vector3.down * (4.9f * t * t); var way = v + Vector3.down * (9.8f * t);
                    fluid.Add(dropPart, Matrix4x4.TRS(p, Quaternion.FromToRotation(Vector3.up, way), new Vector3(s * .7f, s * (1f + .12f * way.magnitude), s * .7f)));
                }
                else { var p = from + v * land; float spread = s * (1.4f + 1.2f * Rnd(seed, i, 9)) * Mathf.Min(1f, .5f + (t - land) * 6f); fluid.Add(dropPart, Matrix4x4.TRS(new Vector3(p.x, .006f, p.z), Quaternion.identity, new Vector3(spread * 1.3f, .004f, spread))); }
            }
        }
        SolidBrush NewFluid(Color color) { dropPart ??= new SolidBrush.Part(Ico()); var b = new SolidBrush("Tropfen", Toon(color, 0f, .5f), false); b.Begin(); return b; }
    }
}
