using System.Collections.Generic;
using System.Linq;
using UnityEngine;
using static GSG.Kit;

namespace GSG.Kombat
{
    /// <summary>
    /// Drawing: the two fighters (approved figures in faction armour, full-body clips of the fight set), hit reactions, guard and parry shields, dizzy stars,
    /// projectiles and the side camera that keeps both fighters between the health bars and the thumbs.
    /// </summary>
    public partial class KombatGame
    {
        /// <summary>Half the fighter's height: the view root sits at the body's middle so launches tilt around it.</summary>
        const float Half = 0.9f, FigureScale = 1.02f;
        /// <summary>A thrown fighter is flat on its back after this long in the air, before it lands.</summary>
        const double FlightMs = 330;

        class View
        {
            public Seat seat;
            public Transform root, body, ring, marker, stars;
            /// <summary>What it blocks with; belongs to the faction <see cref="shieldOf"/>.</summary>
            public Shield shield; public string shieldOf = "";
            public Figure figure;
            public CombatPose blend;
            public float stopUntil = -1;
            public Vector3 contactPosition;
            // Throws: this fighter has its opponent in the grip. The other one flies out of it: the air reaction that
            // started at airSince plays this clip instead of the air hit, facing the thrower it left.
            public bool gripped;
            public double airSince = double.NaN;
            public CombatClip thrown;
            public int thrownFace;
            public bool linked;
            public Transform spine, handR, head;
            public bool bound;
            public readonly List<GameObject> armour = new();
            public string faction = "-", lastAct = "", lastStun = "";
            public double lastActAt = -1, stunAt, lastStunUntil, victoryAt = -1, takeOff, prevX, prevY, curX, curY;
            public int superStep = -1;
            public Vector2 offset;
            public float yaw, sink, room;
            /// <summary>Where an ulti had this fighter last, to lead it back into the fight.</summary>
            public Vector3 staged; public bool wasStaged;
            public bool wasGround = true, hidden;
        }


        readonly List<View> views = new();
        Camera cam;
        Vector3 camPos;
        float camHeight = 7f, shake;

        static Dictionary<string, KombatMotion[]> motions;
        static Dictionary<string, KombatMotion[]> Motions => motions ??= KombatMotion.Bind(CombatClips.All);

        // Sample the contact once. The simulation, projectiles and the other inputs keep running.
        void HoldContact(int index, float until, string cls, string move)
        {
            var v = views[index]; var b = sim.players[index];
            if (move != null && (b.stun != "" || b.act != move)) return;
            if (Time.unscaledTime >= v.stopUntil) v.contactPosition = v.root.position;
            v.stopUntil = Mathf.Max(v.stopUntil, until);
            v.blend.Cancel(); v.blend.ClearContact();
            if (move != null)
            {
                var steps = Motions[move];
                int n = steps.Length - 1;
                while (n > 0 && !steps[n].Connected(b.hitIds)) n--;
                var strike = steps[n];
                // What breaks out of the ground after a slam hits while the fighter is already getting up.
                var slam = KombatSim.MoveOf(move); bool late = slam.slam != null && b.hitIds.Any(h => !h.EndsWith(":0", System.StringComparison.Ordinal));
                if (KombatMotion.Own.TryGetValue(move, out var own) && v.figure.Has(own.state)) v.figure.Sample(own.state, own.peak);
                else v.figure.Sample(strike.State, IsThrow(move) ? ThrowOf(move).release : late ? strike.Phase(slam.hits[1].from, false, false) : strike.Peak);
                var box = KombatSim.MoveOf(move).hits?[n];
                if (box != null) v.blend.Contact(move, b.face, box.x, box.y, 0);
                v.lastAct = move; v.lastActAt = b.actAt; v.superStep = n;
            }
            else
            {
                if (cls == "parry") v.figure.Sample("k_goldCounter", CombatClips.All["goldCounter"].peak);
                else if (cls == "block") v.figure.Sample(b.crouch ? "k_blockLowHit" : "k_blockHit", .16f);
                else if (b.stun == "air" && Thrown(index, b) is { } thrown) v.figure.Sample(thrown.State, thrown.release);
                else v.figure.Sample(b.stun == "air" ? "k_airHit" : cls == "heavy" ? "k_hit" : "k_hitLight", .14f);
                v.lastStun = b.stun; v.lastStunUntil = b.stunUntil; v.stunAt = sim.time - 45;
            }
            v.figure.Pause();
        }

        // ---- throws: thrower and thrown share one motion (scripts/assets/combat-pilot5-poses.mjs) -----------------

        static bool IsThrow(string act) => KombatSim.IsThrow(act);
        /// <summary>The Garde throws over the shoulder, the Schattenklan pushes away.</summary>
        static CombatClip ThrowOf(string act) => CombatClips.All[act == "gThrow" ? "throwOver" : "throwPush"];
        static CombatClip ThrownBy(string act) => CombatClips.All[act == "gThrow" ? "thrown" : "thrownPush"];
        /// <summary>How much of the grip has passed (0…1); the rules hold both fighters for GrabMs.</summary>
        static double GripAt(Kombatant held, double now) => System.Math.Clamp(1 - (held.stunUntil - now) / KombatSim.GrabMs, 0, 1);

        // Decided once per air reaction: the thrower is still in its throw when the victim leaves the ground.
        CombatClip Thrown(int index, Kombatant b)
        {
            var v = views[index];
            if (b.hurtAt != v.airSince)
            {
                var thrower = sim.players[1 - index];
                v.airSince = b.hurtAt;
                v.thrown = IsThrow(thrower.act) ? ThrownBy(thrower.act) : null;
                v.thrownFace = -thrower.face;
            }
            return v.thrown;
        }

        // Reach, then the whole throw while the rules hold the grip, then the follow-through. A miss pulls back.
        void Throw(View v, Kombatant b, Kombatant foe, double now, double t)
        {
            var clip = ThrowOf(b.act);
            double rest = KombatSim.MoveOf(b.act).ms - KombatSim.ThrowAt;
            if (foe.stun == "held") v.gripped = true;
            v.figure.Sample(clip.State, foe.stun == "held" ? CombatClip.Between(clip.peak, clip.release, GripAt(foe, now))
                : v.gripped ? CombatClip.Between(clip.release, 1f, (t - KombatSim.ThrowAt) / rest)
                : t < KombatSim.ThrowAt ? CombatClip.Between(0f, clip.peak, t / KombatSim.ThrowAt)
                : CombatClip.Between(clip.peak, 0f, (t - KombatSim.ThrowAt) / (rest * .6)));
        }

        /// <summary>Where the gripped fighter is drawn: pulled to the thrower, then along the way of its clip.</summary>
        static Vector3 GripPosition(Kombatant b, Kombatant thrower, Vector3 from, double now)
        {
            var clip = ThrownBy(thrower.act);
            double k = GripAt(b, now);
            var (forward, up) = clip.Way((float)k * clip.release);
            var at = W(thrower.x + thrower.face * (clip.grip - forward), thrower.y + up + Half);
            return Vector3.Lerp(from, at, Smooth((float)(k * KombatSim.GrabMs / 80)));
        }

        void Strike(View v, Kombatant b, KombatMotion[] steps, double t)
        {
            if (t < steps[0].Start) { v.figure.Sample("k_crouch", (float)(t / 200)); return; }
            int i = 0;
            while (i + 1 < steps.Length && t >= steps[i].End) i++;
            var motion = steps[i];
            if (t >= motion.AirAt && !b.ground)
            {
                v.blend.Cancel();
                v.blend.Loop(trainingPaused ? sim.time : -1, "air", .08f);
                return;
            }
            bool landed = motion.Connected(b.hitIds);
            if (v.superStep != i)
            {
                v.superStep = i;
                if (steps.Length > 1 && !Fx.Reduced)
                    Fx.Glow(v.root.position, LookOf(v.faction).glow, 10);
                if (!trainingPaused) v.blend.Begin(t, motion.BlendAt(t));
            }
            if (landed || trainingPaused) v.blend.Cancel();
            v.blend.Sample(t);
            v.figure.Sample(motion.State, motion.Phase(t, i > 0 || v.linked, landed));
            var hit = KombatSim.MoveOf(b.act).hits?[i];
            if (hit != null) v.blend.Contact(b.act, b.face, hit.x, hit.y, landed ? System.Math.Max(t - motion.Contact, 0) : t - motion.Contact);
        }

        void LateUpdate()
        {
            foreach (var v in views) v.blend.Apply();
            LateNail(Time.deltaTime);
            LateSpecials();
        }

        static Vector3 W(double x, double y) => new Vector3((float)x, (float)y, 0f);

        void BuildViews()
        {
            var ring = Torus(0.5f, 0.045f, 36, 6);
            foreach (var seat in seats)
            {
                var v = new View { seat = seat, root = new GameObject(seat.name).transform };
                v.body = new GameObject("Körper").transform;
                v.body.SetParent(v.root, false);
                v.body.localPosition = Vector3.down * Half;
                v.figure = SpawnFigure(seat, v.body, FigureScale);
                v.blend = new CombatPose(v.figure, seat.figureId);
                v.figure.Changed += () => v.blend = new CombatPose(v.figure, seat.figureId);
                Bind(v);
                // Player colour on the floor; the own fighter gets the gold arrow above the head.
                var color = seat.Color;
                v.ring = Part(v.root, "Spielerring", ring, Toon(color, 0f, 0f, color * 0.6f), Vector3.zero, Vector3.one, false).transform;
                v.ring.SetParent(null, true);
                if (seat.isPlayer)
                {
                    var markerColor = OnTV ? color : Palette.Own;
                    var arrow = Part(v.root, "Marke", Cone(3), Toon(markerColor, 0.8f, 0.2f, markerColor * 0.5f), new Vector3(0f, Half + 0.45f, 0f), new Vector3(0.16f, 0.22f, 0.16f), false);
                    arrow.transform.localRotation = Quaternion.Euler(180f, 0f, 0f);
                    v.marker = arrow.transform;
                }
                v.stars = new GameObject("Sterne").transform;
                v.stars.SetParent(v.root, false);
                v.stars.localPosition = new Vector3(0f, Half + 0.35f, 0f);
                for (int k = 0; k < 3; k++) Part(v.stars, "Stern", DizzyStar, Toon(Palette.Gold, 0f, .3f, Palette.Hex("#a85a06") * .5f), Vector3.zero, Vector3.one, false);
                v.stars.gameObject.SetActive(false);
                views.Add(v);
            }
            BuildSpecials();
            ResetViews();
        }

        void ResetViews()
        {
            ClearSpecials();
            ResetFatality();
            for (int i = 0; i < views.Count; i++)
            {
                var v = views[i]; var b = sim.players[i];
                v.prevX = v.curX = b.x; v.prevY = v.curY = b.y; v.offset = Vector2.zero;
                meteors[i] = (-1, 0, 0);
                v.yaw = b.face * 100f; v.lastAct = ""; v.lastActAt = -1; v.victoryAt = -1; v.lastStun = "";
                v.stopUntil = -1; v.gripped = false;
                v.wasGround = b.ground; v.takeOff = -10000;
                v.sink = 0f; v.hidden = false; v.superStep = -1;
                v.figure.gameObject.SetActive(true);
                v.figure.SetVisible(true);
                v.root.position = W(b.x, b.y + Half);
                v.blend.Cancel(); v.blend.ClearContact(); v.figure.Resume();
                v.figure.EndShot();
                v.figure.Loop("idle", 0f);
                Dress(v, b.faction);
            }
            SnapCamera();
        }

        /// <summary>Before a rules step: where everyone was, for drawing between steps.</summary>
        void Remember()
        {
            for (int i = 0; i < views.Count; i++) { views[i].prevX = views[i].curX; views[i].prevY = views[i].curY; }
        }

        Vector3 Center(int seat) => seat >= 0 && seat < views.Count ? views[seat].root.position : Vector3.up;
        Vector3 Feet(int seat) => seat >= 0 && seat < views.Count ? new Vector3(views[seat].root.position.x, 0.05f, 0f) : Vector3.zero;
        /// <summary>Where a blow lands on a fighter: chest height, a little in front, towards the camera.</summary>
        Vector3 HitPoint(int seat)
        {
            if (seat < 0 || seat >= views.Count) return Vector3.up;
            var b = sim.players[seat];
            return W(b.x + b.face * 0.25, b.y + (KombatSim.Ducking(b) ? 0.8 : 1.3)) + new Vector3(0f, 0f, -0.35f);
        }

        // ---- faction armour ---------------------------------------------------------------------

        // Bone names of the base humans, the own figures and the admin figures loaded at runtime.
        static readonly string[] SpineNames = { "spine_03", "Spine", "Chest", "spine.003" };
        static readonly string[] HandNames = { "hand_r", "HandR", "Hand.R", "hand.R" };
        static readonly string[] HeadNames = { "Head", "head" };
        static readonly string[] ArmLNames = { "upperarm_l", "UpperArmL", "UpperArm.L", "upper_arm.L" };
        static readonly string[] ArmRNames = { "upperarm_r", "UpperArmR", "UpperArm.R", "upper_arm.R" };

        static Transform FindBone(Transform[] bones, string[] names) => bones.FirstOrDefault(t => names.Contains(t.name));

        /// <summary>Bones the stars and the armour hang on.</summary>
        static void Bind(View v)
        {
            var bones = v.figure.GetComponentsInChildren<Transform>(true);
            v.spine = FindBone(bones, SpineNames);
            v.handR = FindBone(bones, HandNames);
            v.head = FindBone(bones, HeadNames);
            v.bound = v.head;
        }

        /// <summary>An admin figure swaps its model in after loading (Figure.Become): bind its bones and dress it again.</summary>
        void Rebind(View v)
        {
            if (!v.bound || v.head) return;
            Bind(v);
            v.armour.Clear();
            var faction = v.faction;
            v.faction = "-";
            Dress(v, faction);
        }

        /// <summary>Outfit colour and armour of the faction (before the pick: the player colour, no armour).</summary>
        void Dress(View v, string faction)
        {
            if (v.faction == faction) return;
            v.faction = faction;
            if (faction == "garde") BuildGuardian(views.IndexOf(v));
            // Keep the original helmet, robe and arm silhouette on the two console rigs.
            if (OnTV) return;
            foreach (var g in v.armour) Destroy(g);
            v.armour.Clear();
            // Figures with fixed skills and the Flammenteufel wear their own clothes: no armour, no faction cloth.
            if (faction == "flammen" || FixedFaction(v.seat.figureId) != "") { v.figure.SetVisible(!v.hidden); return; }
            var outfit = faction == "garde" ? Palette.KombatCrimson : faction == "schatten" ? Palette.KombatShadow : v.seat.Color;
            foreach (var r in v.figure.GetComponentsInChildren<Renderer>())
                foreach (var m in r.materials)
                    if (m.HasProperty("_OutfitOn") && m.GetFloat("_OutfitOn") > 0.5f) m.SetColor("_OutfitColor", outfit);
            if (faction == "") return;
            var bones = v.figure.GetComponentsInChildren<Transform>(true);
            var head = v.head; var armL = FindBone(bones, ArmLNames); var armR = FindBone(bones, ArmRNames); var chest = v.spine;
            bool garde = faction == "garde";
            var metal = garde ? Toon(Palette.Gold, 1f, 0.45f, Palette.GoldDeep * 0.15f) : Toon(Palette.KombatShadowDeep, 1f, 0.3f);
            var trim = garde ? Toon(Palette.GoldDeep, 0.8f, 0.3f) : Toon(Palette.Hold, 0f, 0.2f, Palette.Hold * 0.9f);
            GameObject On(Transform bone, string name, Mesh mesh, Material mat, Vector3 pos, Vector3 scale, Vector3 euler)
            {
                if (!bone) return null;
                // Sizes in world metres whatever the bone's import scale.
                var go = Part(bone, name, mesh, mat, Vector3.zero, Vector3.one, false);
                float s = 1f / Mathf.Max(0.0001f, bone.lossyScale.x);
                go.transform.localPosition = pos * s;
                go.transform.localScale = scale * s;
                go.transform.localRotation = Quaternion.Euler(euler);
                v.armour.Add(go);
                return go;
            }
            // Smooth round pieces only; spheres need no bone axes (the head bone is y up, z forward).
            var round = new Vector2[9];
            for (int k = 0; k < 9; k++) { float a = -Mathf.PI / 2f + k * Mathf.PI / 8f; round[k] = new Vector2(Mathf.Cos(a), Mathf.Sin(a)); }
            round[0].x = round[8].x = 0f;
            var sphere = Lathe(round, 16);
            if (garde)
            {
                // Crown helm and gold pauldrons over the crimson cloth.
                On(head, "Kronhelm", Lathe(new[] { new Vector2(0f, 0f), new Vector2(1f, 0f), new Vector2(1f, 0.55f), new Vector2(0.92f, 0.6f), new Vector2(0f, 0.62f) }, 14), metal, new Vector3(0f, 0.12f, 0f), new Vector3(0.13f, 0.2f, 0.13f), Vector3.zero);
                for (int k = 0; k < 5; k++)
                {
                    float a = k * Mathf.PI * 2f / 5f;
                    On(head, "Zacke", Cone(4), trim, new Vector3(Mathf.Sin(a) * 0.12f, 0.24f, Mathf.Cos(a) * 0.12f), new Vector3(0.035f, 0.09f, 0.035f), Vector3.zero);
                }
                On(armL, "Schulter", sphere, metal, new Vector3(0f, 0.03f, 0f), new Vector3(0.11f, 0.075f, 0.11f), Vector3.zero);
                On(armR, "Schulter", sphere, metal, new Vector3(0f, 0.03f, 0f), new Vector3(0.11f, 0.075f, 0.11f), Vector3.zero);
            }
            else
            {
                // A cowl sitting back on the head (the face stays readable), a glowing mask band, dark shoulder wraps.
                On(head, "Kapuze", sphere, metal, new Vector3(0f, 0.1f, -0.028f), new Vector3(0.118f, 0.125f, 0.125f), Vector3.zero);
                On(head, "Maske", Torus(1f, 0.3f, 24, 6), trim, new Vector3(0f, 0.045f, 0.012f), new Vector3(0.095f, 0.095f, 0.085f), Vector3.zero);
                On(armL, "Schulter", sphere, metal, new Vector3(0f, 0.025f, 0f), new Vector3(0.09f, 0.065f, 0.09f), Vector3.zero);
                On(armR, "Schulter", sphere, metal, new Vector3(0f, 0.025f, 0f), new Vector3(0.09f, 0.065f, 0.09f), Vector3.zero);
            }
            v.figure.SetVisible(!v.hidden);
        }

        // ---- frame ------------------------------------------------------------------------------

        void Draw(float dt, float alpha)
        {
            double now = sim.time + (trainingPaused || phase != Phase.Play ? 0 : alpha * KombatSim.StepMs);
            for (int i = 0; i < views.Count; i++) { Rebind(views[i]); Dress(views[i], sim.players[i].faction); }
            TrackSpecials(now);
            var scene = Nailing();
            var kissing = Kissing();
            var big = Finishing();
            var run = UltiAt(now); ultiNow = now;
            WarmUltis(); PrepareFinish();
            for (int i = 0; i < views.Count; i++)
            {
                var v = views[i]; var b = sim.players[i];
                v.curX = b.x; v.curY = b.y;
                if (sim.gone[i]) { v.root.gameObject.SetActive(false); v.ring.gameObject.SetActive(false); continue; }
                if (scene != null) { v.blend.Restore(); DrawNail(scene, v, now, dt); continue; }
                if (kissing != null) { DrawKiss(kissing, v, now, dt); continue; }
                if (big != null) { big.Draw(v, now, dt); continue; }
                if (Staged(run, i)) { DrawStaged(run, v, i, now, dt); v.prevX = v.curX; v.prevY = v.curY; continue; }
                Unstage(v, b);
                // Out of a teleport nobody slides from the old place to the new one.
                if (b.fired && (KombatSim.IsWarp(b.act) || KombatSim.MoveOf(b.act) is { port: >= 0 }) && System.Math.Abs(v.curX - v.prevX) + System.Math.Abs(v.curY - v.prevY) > .9) { v.prevX = v.curX; v.prevY = v.curY; }
                // Between two rules steps; online plus the fading correction of the last snapshot.
                double x = CombatKit.TrainingPosition(v.prevX, v.curX, alpha, trainingPaused);
                double y = CombatKit.TrainingPosition(v.prevY, v.curY, alpha, trainingPaused);
                v.offset *= Mathf.Exp(-14f * dt);
                var pos = W(x, y + Half) + (Vector3)v.offset + Vector3.down * v.sink;
                if (trainingPaused || sim.phase is "intro" or "fatality" or "end") v.stopUntil = -1;
                float since = Time.unscaledTime - v.stopUntil;
                var foe = sim.players[1 - i];
                if (b.stun == "held" && IsThrow(foe.act)) pos = GripPosition(b, foe, pos, now);
                pos.x = Hauled(i, pos.x, now);
                // The Garde changes sides in one rules step: the thrown fighter leaves the shoulder and joins its flight.
                bool leaves = b.stun == "air" && Thrown(i, b) != null;
                float blend = Mathf.Clamp01(since / (leaves ? .2f : .08f));
                if (KombatSim.MoveOf(b.act)?.slam is { } slam) pos.x -= b.face * SlamRoom(v, b, foe, now - b.actAt, slam[1]);
                v.root.position = Vector3.Lerp(v.contactPosition, pos, leaves ? Smooth(blend) : blend);
                if (training) hitView?.Follow(ids[i], v.root.position.x - (float)b.x, v.root.position.y - Half - (float)b.y);
                v.root.position += Vector3.down * Sunk(b, now - b.actAt);
                v.ring.position = new Vector3(v.root.position.x, 0.02f, 0f);
                float k = Mathf.Clamp01(1f - (float)y / 3f);
                v.ring.localScale = new Vector3(k, 1f, k);
                v.ring.gameObject.SetActive(!v.hidden && v.sink < 0.3f);
                v.blend.Restore();
                if (since < 0f) continue;
                v.figure.Resume();
                Animate(v, b, now, dt);
                if (trainingPaused) v.figure.Pause();
            }
            DrawMeteors(now);
            DrawCamera(dt);
            specialsDue = true;
        }

        void Animate(View v, Kombatant b, double now, float dt)
        {
            bool ground = b.ground;
            int index = views.IndexOf(v);
            var foe = sim.players[1 - index];
            double t = now - b.actAt;
            v.blend.ClearContact();
            if (b.stun != "" || b.act == "") v.blend.Cancel();
            // Start the non-sampled actions and effects once per move. The rules stop a throw's clock while the grip lasts.
            bool holds = v.gripped && b.act == v.lastAct && IsThrow(b.act) && b.actAt - v.lastActAt is >= 0 and <= KombatSim.GrabMs;
            if (b.act != "" && !holds && (b.act != v.lastAct || b.actAt != v.lastActAt))
            {
                v.gripped = false;
                v.linked = KombatMotion.Follows(v.lastAct, b.actAt - v.lastActAt, b.act);
                v.superStep = -1; v.blend.Cancel();
                if (b.act == "fatality") v.figure.Shot(b.Faction == "garde" ? "k_aimUp" : "k_spellShoot", 4f, 0.1f, 0.8f);
                else v.figure.EndShot();
                if (b.act.EndsWith("Throw")) Sfx.Play("shove", OnTV || index == me ? 1f : 0.6f);
                else if (KombatSim.MoveOf(b.act)?.hits is { } blows)
                {
                    float loud = OnTV || index == me ? 1f : 0.6f;
                    Sfx.Play(blows.Any(h => h.launch != null) ? "heave" : "swing", loud);
                    if (b.Faction == "flammen") Sfx.Play("fire", 0.25f * loud, 1.3f);
                }
                if (KombatSim.IsStep(b.act))
                {
                    Sfx.Play("dive", OnTV || index == me ? 0.8f : 0.45f, 1.1f);
                }
                if (b.act == "land") { v.figure.Squash(); Fx.Dust(W(b.x, 0.05), Palette.StoneShadow, 6); }
            }
            else if (b.act == "" && v.lastAct != "") v.figure.EndShot();
            v.lastAct = b.act; v.lastActAt = b.actAt;
            if (v.lastStun != b.stun || (b.stun == "block" && b.stunUntil > v.lastStunUntil))
                v.stunAt = now;
            v.lastStun = b.stun;
            v.lastStunUntil = b.stunUntil;
            bool lie = b.stun == "down" || b.stun == "ko";
            if (ground || b.stun != "" || b.act != "") v.takeOff = -10000;
            else if (v.wasGround) v.takeOff = now;
            if (ground && !v.wasGround && !lie) { v.figure.Squash(); Fx.Dust(W(b.x, 0.05), Palette.StoneShadow, 5); }
            v.wasGround = ground;

            bool winnerPose = (sim.phase == "end" || sim.phase == "fatality") && sim.winner == b.id && b.act == "";
            if (!winnerPose) v.victoryAt = -1;
            else if (v.victoryAt < 0) v.victoryAt = now;
            v.blend.Fist(!winnerPose && b.stun != "ko" && b.act != "fatality" && b.act is not ("gSchild" or "gKonter" or "sSchritt"));
            // A throw ends flat on the back: the fall continues where the back hits the ground.
            bool flat = v.thrown != null && b.hurtAt == v.airSince;
            if (b.gassed > 0 && (b.stun == "down" || b.stun == "air")) Tip(v, b, now);
            else if (b.stun == "down") v.figure.Sample("k_knockdown", CombatClip.Between(flat ? CombatClips.All["knockdown"].ground : 0f, 1f, 1 - (b.stunUntil - now) / KombatSim.DownMs));
            else if (b.stun == "ko" && flat) v.figure.Sample("k_knockdown", CombatClip.Between(CombatClips.All["knockdown"].ground, 1f, (now - v.stunAt) / 470));
            else if (b.stun == "ko") v.figure.Sample("k_death", (float)((now - v.stunAt) / CombatClips.All["death"].ms));
            else if (b.stun == "air")
            {
                if (Thrown(index, b) is { } thrown) v.figure.Sample(thrown.State, CombatClip.Between(thrown.release, 1f, (now - b.hurtAt) / FlightMs));
                else v.figure.Sample("k_airHit", (float)((now - b.hurtAt) / CombatClips.All["airHit"].ms));
            }
            else if (b.stun == "held" && IsThrow(foe.act))
            {
                var thrown = ThrownBy(foe.act);
                v.figure.Sample(thrown.State, (float)GripAt(b, now) * thrown.release);
            }
            else if (b.stun == "block" || b.stun == "hit")
            {
                bool block = b.stun == "block";
                double since = block || b.hurtAt < v.stunAt - 100 ? v.stunAt : b.hurtAt;
                var state = block ? (b.crouch ? "k_blockLowHit" : "k_blockHit") : (b.stunUntil - since > 350 ? "k_hit" : "k_hitLight");
                // The Goldbann holds the fighter in the flinch.
                if (Bound(index)) v.figure.Sample("k_hitLight", .14f);
                else v.figure.Sample(state, (float)((now - since) / System.Math.Max(1, b.stunUntil - since)));
            }
            else if (b.stun == "dizzy" || (b.stun == "fatal" && b.Faction != "garde") || (Dazed(b, now) && b.stun == "" && b.act == "" && !b.guard)) v.blend.Loop(trainingPaused ? now : -1, "k_dizzy");
            else if (winnerPose) v.figure.Sample("k_victory", (float)((now - v.victoryAt) / CombatClips.All["cheer"].ms));
            else if (IsThrow(b.act)) Throw(v, b, foe, now, t);
            else if (KombatMotion.Own.TryGetValue(b.act, out var own) && v.figure.Has(own.state)) v.figure.Sample(own.state, KombatMotion.OwnPhase(own, t, KombatSim.MoveOf(b.act).ms));
            else if (Motions.TryGetValue(b.act, out var steps)) Strike(v, b, steps, t);
            else if (b.guard) v.blend.Loop(trainingPaused ? now : -1, b.crouch ? "k_blockLow" : "k_blockHigh", .045f);
            else if (!ground) v.blend.Air(now - v.takeOff, false, trainingPaused ? now : -1);
            else if (b.crouch && b.act == "") v.figure.Sample("k_crouch", 1);
            else if (System.Math.Abs(b.vx) > .6 && b.act == "") v.blend.Loop(trainingPaused ? now : -1, b.face * b.vx > 0 ? "k_advance" : "k_retreat", .1f);
            else v.blend.Loop(trainingPaused ? now : -1, "k_fightIdle", .1f);

            // In a grip and on the way out of it the thrown fighter keeps facing the thrower it was gripped by.
            int face = b.stun == "held" ? -foe.face : b.stun == "air" && Thrown(index, b) != null ? v.thrownFace : b.face;
            v.yaw = trainingPaused ? face * 100f : Mathf.MoveTowardsAngle(v.yaw, face * 100f, 900f * dt);
            v.root.rotation = Quaternion.Euler(0f, v.yaw, 0f);
            v.figure.Tick(new Vector3((float)b.vx, 0f, 0f), dt);

            if (b.act is "gMeteor" or "fMeteor") Meteor(index, b, now, t);

            // Teleport: gone between leaving and arriving.
            bool vanished = (b.act == "sSchritt" && t >= 200 && (t < 300 || !b.fired)) || (b.act == "sPort" && t >= 100 && t < 170) || (b.act == "fSprung" && t >= 235 && (t < 275 || !b.fired));
            SetHidden(v, vanished || v.sink > 2.1f);

            // Guard, dizzy stars, the sparkle of the supers.
            Guard(v, b, now, dt);
            bool stars = (b.stun == "dizzy" || Dazed(b, now)) && !v.hidden;
            v.stars.gameObject.SetActive(stars);
            if (stars)
            {
                // The stars circle just over the head, whatever pose the dizzy clip holds.
                if (v.head) v.stars.position = v.head.position + Vector3.up * 0.3f;
                float a0 = Fx.Reduced ? 0f : Time.time * 3.4f;
                for (int s = 0; s < v.stars.childCount; s++)
                {
                    float a = a0 + s * Mathf.PI * 2f / 3f;
                    var star = v.stars.GetChild(s); star.localPosition = new Vector3(Mathf.Cos(a) * 0.3f, Mathf.Sin(a * 2f) * 0.04f, Mathf.Sin(a) * 0.3f);
                    // Their face stays towards the camera while they rock.
                    star.rotation = Quaternion.Euler(0f, 0f, Mathf.Sin(a * 2f) * 24f);
                }
            }
            var def = KombatSim.MoveOf(b.act);
            if ((def != null && def.special && !OwnLook(b.act) || b.act == "breaker") && !Fx.Reduced && Random.value < dt * 14f)
                Fx.Glow(v.root.position + Vector3.up * 0.2f, LookOf(b.Faction).glow, 1);
            if (v.marker) v.marker.gameObject.SetActive(!v.hidden && !lie && b.stun != "fatal");
        }

        /// <summary>Turns a ring or disc (axis y) to face the opponent, opened a little towards the camera.</summary>
        static Quaternion Facing(int face) => Quaternion.LookRotation(new Vector3(face, 0f, -0.75f).normalized) * Quaternion.Euler(90f, 0f, 0f);

        static float Smooth(float k) { k = Mathf.Clamp01(k); return k * k * (3f - 2f * k); }

        static Mesh dizzyStar;
        static Mesh DizzyStar => dizzyStar ? dizzyStar : dizzyStar = Plates.Plate(Enumerable.Range(0, 10).Select(i => { float a = Mathf.PI * (.5f + i / 5f), r = i % 2 == 0 ? .105f : .046f; return new Vector2(Mathf.Cos(a) * r, Mathf.Sin(a) * r); }).ToArray(), .035f, .01f);

        /// <summary>Still foggy from the gas, once the knock itself is over.</summary>
        static bool Dazed(Kombatant b, double now) => b.dazedUntil > now && now - b.hurtAt > 260 && b.stun == "";

        /// <summary>Poisoned: stiff as a board over backwards, then up again. Figures without the clip fall like after any knock.</summary>
        void Tip(View v, Kombatant b, double now)
        {
            const float tips = 34f / 55, tipped = 46f / 55; bool down = b.stun == "down"; double u = down ? 1 - (b.stunUntil - now) / KombatSim.DownMs : (now - b.hurtAt) / 420;
            if (v.figure.Has("k_gassed")) { v.figure.Sample("k_gassed", down ? CombatClip.Between(tipped, 1f, u) : CombatClip.Between(tips, tipped, u)); return; }
            float ground = CombatClips.All["knockdown"].ground; v.figure.Sample("k_knockdown", down ? CombatClip.Between(ground, 1f, u) : CombatClip.Between(0f, ground, u));
        }

        void SetHidden(View v, bool hidden)
        {
            if (v.hidden == hidden) return;
            v.hidden = hidden;
            v.figure.SetVisible(!hidden);
            foreach (var g in v.armour) if (g) g.SetActive(!hidden);
        }

        // ---- camera -------------------------------------------------------------------------------

        void BuildCamera()
        {
            cam = Camera.main;
            cam.fieldOfView = 30f;
            cam.nearClipPlane = 0.5f; cam.farClipPlane = 200f;
            focus = new GameObject("Kamerafokus").transform;
        }

        void SnapCamera() { camPos = CameraTarget(out camHeight); PlaceCamera(); }

        /// <summary>Share of the picture height under the health bars (top) and above the floor line (bottom).</summary>
        const float CamTop = 0.22f, CamFloor = 0.16f;

        /// <summary>
        /// Centre and picture height: wide enough for both fighters with some room (closer as they meet,
        /// like the genre), the floor low in the picture, high jumps still under the health bars.
        /// </summary>
        Vector3 CameraTarget(out float height)
        {
            float minX = 99f, maxX = -99f, maxY = 0f;
            for (int i = 0; i < views.Count; i++)
            {
                if (sim.gone[i]) continue;
                var b = sim.players[i];
                minX = Mathf.Min(minX, (float)b.x); maxX = Mathf.Max(maxX, (float)b.x); maxY = Mathf.Max(maxY, (float)b.y);
            }
            if (minX > maxX) { minX = -2f; maxX = 2f; }
            // The Fatality runs without controls: closer and centred on both fighters.
            bool close = sim.phase == "fatality" || sim.phase == "end";
            float aspect = Mathf.Max(1f, cam.aspect);
            float width = close ? Mathf.Clamp(maxX - minX + 4.4f, 6.4f, 19f) : Mathf.Clamp((maxX - minX + 3.4f) / (OnTV ? 0.92f : 0.66f), 8.5f, 19f);
            height = Mathf.Max(width / aspect, (maxY + 2.3f) / (1f - CamTop - CamFloor), close ? 3.2f : 3.9f);
            float centerY = height * (0.5f - CamFloor);
            // Both fighters sit a little left of the middle (the right thumb arc is the bigger one).
            float centerX = (minX + maxX) / 2f + (close || OnTV ? 0f : width * 0.04f);
            // The gallows and the poured gold draw the camera in on their stage.
            if (Finishing() is FinishScene stage)
            {
                var (k, x, high, wide) = stage.Frame(sim.time);
                centerX = Mathf.Lerp(centerX, x, k); height = Mathf.Lerp(height, Mathf.Max(high, wide / aspect), k); centerY = height * (0.5f - CamFloor);
            }
            float edge = 10.5f - height * aspect / 2f;
            centerX = edge > 0f ? Mathf.Clamp(centerX, -edge, edge) : 0f;
            if (ulti == null) return new Vector3(centerX, centerY, 0f);
            // An ulti keeps the camera where it began and draws it in on the beats of its timeline.
            double t = ultiNow - ulti.start, last = ulti.plan.last; float zoom = Fx.Reduced ? 1f : (float)KombatUlti.At(ulti.plan.zoom, t);
            float stay = Mathf.Clamp01((float)t / 260f) * (1f - Smooth((float)(t - last - 60) / 460f)), middle = ulti.baseX + ulti.face * (float)KombatSim.UltiGap * .62f;
            height = Mathf.Lerp(height, Mathf.Max(8.5f / aspect, 3.9f), stay) / zoom;
            // Whoever leaps with hammer or sickle stays in the picture; the camera is there a moment before.
            for (double ahead = 0; ahead <= 240; ahead += 120)
            {
                float up = (float)ulti.plan.Place(true, t + ahead).y;
                if (stay > 0f && up > .5f && !ulti.plan.Pose(true, t + ahead).hidden) height = Mathf.Max(height, (up + 3.1f) / (1f - .04f - CamFloor));
            }
            centerX = Mathf.Lerp(centerX, middle, stay); centerY = Mathf.Lerp(centerY, height * (.5f - CamFloor), Mathf.Max(stay, zoom > 1f ? 1f : 0f));
            return new Vector3(centerX, centerY, 0f);
        }

        void DrawCamera(float dt)
        {
            var target = CameraTarget(out var height);
            // The beats of an ulti need a camera that keeps up.
            float quick = ulti != null ? 14f : 4f, k = 1f - Mathf.Exp(-quick * Time.unscaledDeltaTime);
            camPos = Vector3.Lerp(camPos, target, k);
            camHeight = Mathf.Lerp(camHeight, height, 1f - Mathf.Exp(-(ulti != null ? 14f : 3f) * Time.unscaledDeltaTime));
            shake = Mathf.Max(0f, shake - Time.unscaledDeltaTime * 2.4f);
            PlaceCamera();
            focus.position = camPos;
        }

        void PlaceCamera()
        {
            float dist = camHeight / 2f / Mathf.Tan(cam.fieldOfView * 0.5f * Mathf.Deg2Rad);
            ShadowReach.Fixed = (dist + 5.5f) * 1.2f; // the back wall ends the hall
            var jitter = shake > 0f && !Fx.Reduced ? new Vector3(Mathf.PerlinNoise(Time.time * 30f, 0f) - 0.5f, Mathf.PerlinNoise(0f, Time.time * 30f) - 0.5f, 0f) * shake * 0.5f : Vector3.zero;
            cam.transform.position = camPos + new Vector3(0f, dist * 0.08f, -dist) + jitter;
            cam.transform.rotation = Quaternion.LookRotation(camPos + jitter - cam.transform.position, Vector3.up);
        }

        void Shake(float force) { if (!Fx.Reduced) shake = Mathf.Max(shake, force); }
    }
}
