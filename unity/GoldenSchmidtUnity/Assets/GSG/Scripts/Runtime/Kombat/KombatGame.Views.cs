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
            public Transform root, body, ring, marker, guard, parry, stars;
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
            public bool wasGround = true, frozen, hidden, statueBurst;
        }

        class ShotView { public Transform t, spin, chain, pillar, mark; public string kind, owner; }

        readonly List<View> views = new();
        readonly Dictionary<int, ShotView> shotViews = new();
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
                v.figure.Sample(strike.State, IsThrow(move) ? ThrowOf(move).release : strike.Peak);
                var box = KombatSim.MoveOf(move).hits?[n];
                if (box != null) v.blend.Contact(move, b.face, box.x, box.y, 0);
                v.lastAct = move; v.lastActAt = b.actAt; v.superStep = n;
            }
            else
            {
                if (cls == "parry") v.figure.Sample("k_parry", CombatClips.All["parry"].peak);
                else if (cls == "block") v.figure.Sample(b.crouch ? "k_blockLowHit" : "k_blockHit", .16f);
                else if (b.stun == "air" && Thrown(index, b) is { } thrown) v.figure.Sample(thrown.State, thrown.release);
                else v.figure.Sample(b.stun == "air" ? "k_airHit" : cls == "heavy" ? "k_hit" : "k_hitLight", .14f);
                v.lastStun = b.stun; v.lastStunUntil = b.stunUntil; v.stunAt = sim.time - 45;
            }
            v.figure.Pause();
        }

        // ---- throws: thrower and thrown share one motion (scripts/assets/combat-pilot5-poses.mjs) -----------------

        static bool IsThrow(string act) => act is "gThrow" or "sThrow";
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
                    Fx.Glow(v.root.position, v.faction == "garde" ? Palette.Gold : Palette.Hold, 10);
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
            foreach (var v in views) if (!v.frozen) v.blend.Apply();
            LateNail(Time.deltaTime);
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
                // Guard: a ring of light in front of the body; Goldschild: a gold disc in the parry window.
                v.guard = Part(v.root, "Block", Torus(0.55f, 0.035f, 32, 5), Toon(Palette.Hold, 0f, 0f, Palette.Hold * 1.4f), Vector3.zero, Vector3.one, false).transform;
                v.guard.gameObject.SetActive(false);
                v.parry = Cyl(v.root, Palette.Gold, Vector3.zero, 0.42f, 0.06f, 0f).transform;
                v.parry.GetComponent<Renderer>().sharedMaterial = Toon(Palette.Gold, 0f, 0.4f, Palette.Gold * 1.2f);
                v.parry.gameObject.SetActive(false);
                v.stars = new GameObject("Sterne").transform;
                v.stars.SetParent(v.root, false);
                v.stars.localPosition = new Vector3(0f, Half + 0.35f, 0f);
                for (int k = 0; k < 3; k++) Part(v.stars, "Stern", Ico(), Toon(Palette.Gold, 0f, 0f, Palette.Gold * 1.5f), Vector3.zero, Vector3.one * 0.1f, false);
                v.stars.gameObject.SetActive(false);
                views.Add(v);
            }
            ResetViews();
        }

        void ResetViews()
        {
            foreach (var s in shotViews.Values) Destroy(s.t.gameObject);
            shotViews.Clear();
            ResetFatality();
            for (int i = 0; i < views.Count; i++)
            {
                var v = views[i]; var b = sim.players[i];
                v.prevX = v.curX = b.x; v.prevY = v.curY = b.y; v.offset = Vector2.zero;
                meteors[i] = (-1, 0, 0);
                v.yaw = b.face * 100f; v.lastAct = ""; v.lastActAt = -1; v.victoryAt = -1; v.lastStun = "";
                v.stopUntil = -1; v.gripped = false;
                v.wasGround = b.ground; v.takeOff = -10000;
                v.sink = 0f; v.frozen = v.hidden = v.statueBurst = false; v.superStep = -1;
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
            // Keep the original helmet, robe and arm silhouette on the two console rigs.
            if (OnTV) return;
            foreach (var g in v.armour) Destroy(g);
            v.armour.Clear();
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
            // The guard ring takes the faction's colour.
            v.guard.GetComponent<Renderer>().sharedMaterial = Toon(garde ? Palette.Gold : Palette.Hold, 0f, 0f, (garde ? Palette.Gold : Palette.Hold) * 1.4f);
            v.figure.SetVisible(!v.hidden);
        }

        // ---- frame ------------------------------------------------------------------------------

        void Draw(float dt, float alpha)
        {
            double now = sim.time + (trainingPaused || phase != Phase.Play ? 0 : alpha * KombatSim.StepMs);
            for (int i = 0; i < views.Count; i++) { Rebind(views[i]); Dress(views[i], sim.players[i].faction); }
            var scene = Nailing();
            for (int i = 0; i < views.Count; i++)
            {
                var v = views[i]; var b = sim.players[i];
                v.curX = b.x; v.curY = b.y;
                if (sim.gone[i]) { v.root.gameObject.SetActive(false); v.ring.gameObject.SetActive(false); continue; }
                if (scene != null) { v.blend.Restore(); DrawNail(scene, v, now, dt); continue; }
                // Between two rules steps; online plus the fading correction of the last snapshot.
                double x = CombatKit.TrainingPosition(v.prevX, v.curX, alpha, trainingPaused);
                double y = CombatKit.TrainingPosition(v.prevY, v.curY, alpha, trainingPaused);
                v.offset *= Mathf.Exp(-14f * dt);
                var pos = W(x, y + Half) + (Vector3)v.offset + Vector3.down * v.sink;
                if (trainingPaused || sim.phase is "intro" or "fatality" or "end") v.stopUntil = -1;
                float since = Time.unscaledTime - v.stopUntil;
                var foe = sim.players[1 - i];
                if (b.stun == "held" && IsThrow(foe.act)) pos = GripPosition(b, foe, pos, now);
                // The Garde changes sides in one rules step: the thrown fighter leaves the shoulder and joins its flight.
                bool leaves = b.stun == "air" && Thrown(i, b) != null;
                float blend = Mathf.Clamp01(since / (leaves ? .2f : .08f));
                if (b.act == "gMeteor") pos.x -= b.face * MeteorRoom(v, b, foe, now - b.actAt);
                v.root.position = Vector3.Lerp(v.contactPosition, pos, leaves ? Smooth(blend) : blend);
                if (training) hitView?.Follow(ids[i], v.root.position.x - (float)b.x, v.root.position.y - Half - (float)b.y);
                v.ring.position = new Vector3(v.root.position.x, 0.02f, 0f);
                float k = Mathf.Clamp01(1f - (float)y / 3f);
                v.ring.localScale = new Vector3(k, 1f, k);
                v.ring.gameObject.SetActive(!v.hidden && v.sink < 0.3f);
                v.blend.Restore();
                if (since < 0f) continue;
                if (!v.frozen) v.figure.Resume();
                Animate(v, b, now, dt);
                if (trainingPaused) v.figure.Pause();
            }
            DrawFatality(dt);
            DrawMeteors(now);
            DrawShots(dt);
            DrawCamera(dt);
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
                if (KombatSim.MoveOf(b.act)?.hits != null || b.act.EndsWith("Throw")) Sfx.Play("shove", OnTV || index == me ? 0.45f : 0.25f, Random.Range(1.15f, 1.45f));
                if (KombatSim.IsStep(b.act))
                {
                    Sfx.Play("shove", OnTV || index == me ? 0.4f : 0.22f, Random.Range(1.6f, 1.8f));
                    Fx.Dust(W(b.x - b.face * (b.act.EndsWith("Dash") ? .25 : -.25), 0.05), Palette.StoneShadow, 8);
                }
                if (b.act == "land") { v.figure.Squash(); Fx.Dust(W(b.x, 0.05), Palette.StoneShadow, 6); }
                if (b.act == "sRutsch") Fx.Dust(W(b.x, 0.05), Palette.StoneShadow, 10);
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
            if (!v.frozen)
            {
                v.blend.Fist(!winnerPose && b.stun != "ko" && b.act != "fatality" && b.act != "gSchild");
                // A throw ends flat on the back: the fall continues where the back hits the ground.
                bool flat = v.thrown != null && b.hurtAt == v.airSince;
                if (b.stun == "down") v.figure.Sample("k_knockdown", CombatClip.Between(flat ? CombatClips.All["knockdown"].ground : 0f, 1f, 1 - (b.stunUntil - now) / KombatSim.DownMs));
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
                    v.figure.Sample(state, (float)((now - since) / System.Math.Max(1, b.stunUntil - since)));
                }
                else if (b.stun == "dizzy" || (b.stun == "fatal" && b.Faction != "garde")) v.blend.Loop(trainingPaused ? now : -1, "k_dizzy");
                else if (winnerPose) v.figure.Sample("k_victory", (float)((now - v.victoryAt) / CombatClips.All["cheer"].ms));
                else if (IsThrow(b.act)) Throw(v, b, foe, now, t);
                else if (Motions.TryGetValue(b.act, out var steps)) Strike(v, b, steps, t);
                else if (b.guard) v.blend.Loop(trainingPaused ? now : -1, b.crouch ? "k_blockLow" : "k_blockHigh", .045f);
                else if (!ground) v.blend.Air(now - v.takeOff, false, trainingPaused ? now : -1);
                else if (b.crouch && b.act == "") v.figure.Sample("k_crouch", 1);
                else if (System.Math.Abs(b.vx) > .6 && b.act == "") v.blend.Loop(trainingPaused ? now : -1, b.face * b.vx > 0 ? "k_advance" : "k_retreat", .1f);
                else v.blend.Loop(trainingPaused ? now : -1, "k_fightIdle", .1f);
            }

            // In a grip and on the way out of it the thrown fighter keeps facing the thrower it was gripped by.
            int face = b.stun == "held" ? -foe.face : b.stun == "air" && Thrown(index, b) != null ? v.thrownFace : b.face;
            v.yaw = trainingPaused ? face * 100f : Mathf.MoveTowardsAngle(v.yaw, face * 100f, 900f * dt);
            v.root.rotation = Quaternion.Euler(0f, v.yaw, 0f);
            v.figure.Tick(new Vector3((float)b.vx, 0f, 0f), dt);

            if (b.act == "gMeteor") Meteor(index, b, now, t);

            // Teleport: gone between leaving and arriving.
            bool vanished = (b.act == "sSchritt" && t >= 200 && t < 300) || (b.act == "sPort" && t >= 100 && t < 170);
            SetHidden(v, vanished || v.sink > 2.1f || (v.frozen && v.statueBurst));

            // Guard, Goldschild, dizzy stars, specials.
            bool guard = b.guard || b.stun == "block";
            v.guard.gameObject.SetActive(guard && !v.hidden);
            if (guard)
            {
                v.guard.position = v.root.position + new Vector3(b.face * 0.45f, b.crouch ? -0.35f : 0.1f, -0.1f);
                v.guard.rotation = Facing(b.face);
                v.guard.localScale = Vector3.one * (b.crouch ? 0.75f : 1f) * (Fx.Reduced ? 1f : 1f + Mathf.Sin(Time.time * 18f) * 0.03f);
            }
            bool parry = b.act == "gSchild" && t >= KombatSim.ParryFrom && t < KombatSim.ParryTo;
            v.parry.gameObject.SetActive(parry);
            if (parry)
            {
                v.parry.position = v.root.position + new Vector3(b.face * 0.55f, 0.35f, -0.1f);
                v.parry.rotation = Facing(b.face);
            }
            v.stars.gameObject.SetActive(b.stun == "dizzy" && !v.hidden);
            if (b.stun == "dizzy")
            {
                // The stars circle just over the head, whatever pose the dizzy clip holds.
                if (v.head) v.stars.position = v.head.position + Vector3.up * 0.3f;
                float a0 = Fx.Reduced ? 0f : Time.time * 3.4f;
                for (int s = 0; s < v.stars.childCount; s++)
                {
                    float a = a0 + s * Mathf.PI * 2f / 3f;
                    v.stars.GetChild(s).localPosition = new Vector3(Mathf.Cos(a) * 0.3f, Mathf.Sin(a * 2f) * 0.04f, Mathf.Sin(a) * 0.3f);
                }
            }
            var def = KombatSim.MoveOf(b.act);
            if ((def != null && def.special || b.act == "breaker") && !Fx.Reduced && Random.value < dt * 14f)
                Fx.Glow(v.root.position + Vector3.up * 0.2f, b.Faction == "schatten" ? Palette.Hold : Palette.Gold, 1);
            if (v.marker) v.marker.gameObject.SetActive(!v.hidden && !lie && b.stun != "fatal");
        }

        /// <summary>Turns a ring or disc (axis y) to face the opponent, opened a little towards the camera.</summary>
        static Quaternion Facing(int face) => Quaternion.LookRotation(new Vector3(face, 0f, -0.75f).normalized) * Quaternion.Euler(90f, 0f, 0f);

        static float Smooth(float k) { k = Mathf.Clamp01(k); return k * k * (3f - 2f * k); }

        void SetHidden(View v, bool hidden)
        {
            if (v.hidden == hidden) return;
            v.hidden = hidden;
            v.figure.SetVisible(!hidden);
            foreach (var g in v.armour) if (g) g.SetActive(!hidden);
        }

        // ---- projectiles --------------------------------------------------------------------------

        static readonly Dictionary<string, string> ShotNames = new()
        {
            ["taler"] = "Goldtaler", ["bann"] = "Goldbann", ["statue"] = "Goldstatue",
            ["klinge"] = "Schattenklinge", ["kette"] = "Schattenkette", ["fontaene"] = "Schattenfontäne"
        };
        static bool GoldShot(string kind) => kind is "taler" or "bann" or "statue";

        ShotView MakeShot(KombatShot shot)
        {
            var root = new GameObject(ShotNames.TryGetValue(shot.kind, out var name) ? name : shot.kind).transform;
            var s = new ShotView { t = root, kind = shot.kind, owner = shot.owner };
            var spin = new GameObject("Drehung").transform; spin.SetParent(root, false); s.spin = spin;
            float ground = -(float)shot.y;
            switch (shot.kind)
            {
                case "taler":
                case "bann":
                {
                    float size = shot.kind == "bann" ? 1.15f : 1f;
                    var coin = Cyl(spin, Palette.Gold, Vector3.zero, 0.24f * size, 0.07f, 0.8f);
                    coin.GetComponent<Renderer>().sharedMaterial = Toon(Palette.Gold, 0.8f, 0.5f, Palette.GoldDeep * 0.8f);
                    coin.transform.localRotation = Quaternion.Euler(90f, 0f, 0f);
                    Part(spin, "Prägung", Ico(), Toon(Palette.GoldDeep, 0.6f), new Vector3(0f, 0f, -0.04f), new Vector3(0.12f, 0.12f, 0.02f) * size, false);
                    // Goldbann: a binding ring around the coin that does not spin with it.
                    if (shot.kind == "bann") Part(root, "Bannring", Torus(0.42f, 0.03f, 28, 5), Toon(Palette.Gold, 0f, 0f, Palette.Gold * 1.4f), Vector3.zero, Vector3.one, false);
                    break;
                }
                case "statue":
                {
                    // A small golden guardian on a plinth, standing on the floor.
                    Cyl(root, Palette.GoldDeep, new Vector3(0f, ground + 0.09f, 0f), 0.36f, 0.18f, 0.8f);
                    var body = Cyl(root, Palette.Gold, new Vector3(0f, ground + 0.8f, 0f), 0.26f, 1.25f, 0.8f);
                    body.GetComponent<Renderer>().sharedMaterial = Toon(Palette.Gold, 0.8f, 0.5f, Palette.GoldDeep * 0.6f);
                    Part(root, "Kopf", Ico(), Toon(Palette.Gold, 0.8f, 0.5f, Palette.GoldDeep * 0.6f), new Vector3(0f, ground + 1.6f, 0f), Vector3.one * 0.34f, true);
                    root.localScale = new Vector3(1f, 0.2f, 1f);
                    break;
                }
                case "fontaene":
                {
                    // A violet ring warns on the floor, then the pillar shoots up.
                    s.mark = Part(root, "Vorwarnung", Torus(0.5f, 0.04f, 28, 5), Toon(Palette.Hold, 0f, 0f, Palette.Hold * 1.6f), new Vector3(0f, ground + 0.03f, 0f), Vector3.one, false).transform;
                    s.mark.localRotation = Quaternion.Euler(90f, 0f, 0f);
                    s.pillar = Cyl(root, Palette.KombatShadowDeep, new Vector3(0f, ground, 0f), 0.4f, 1f, 0f).transform;
                    s.pillar.GetComponent<Renderer>().sharedMaterial = Toon(Palette.Hold, 0f, 0.4f, Palette.Hold * 1.2f);
                    s.pillar.gameObject.SetActive(false);
                    break;
                }
                default:
                {
                    // Schattenklinge and the sickle of the Schattenkette: a dark crescent with a violet edge.
                    Part(spin, "Klinge", Torus(0.24f, 0.06f, 20, 5), Toon(Palette.Hold, 0f, 0f, Palette.Hold * 1.6f), Vector3.zero, Vector3.one, false).transform.localRotation = Quaternion.Euler(90f, 0f, 0f);
                    Part(spin, "Kern", Ico(), Toon(Palette.KombatShadowDeep, 0.8f), Vector3.zero, new Vector3(0.18f, 0.18f, 0.06f), false);
                    if (shot.kind == "kette")
                    {
                        s.chain = Box(null, Palette.KombatShadowDeep, Vector3.zero, new Vector3(1f, 0.05f, 0.05f), 0f).transform;
                        s.chain.name = "Kette";
                        s.chain.SetParent(root, true);
                    }
                    break;
                }
            }
            return s;
        }

        void DrawShots(float dt)
        {
            var live = new HashSet<int>();
            foreach (var shot in sim.shots)
            {
                live.Add(shot.id);
                if (!shotViews.TryGetValue(shot.id, out var s))
                {
                    s = shotViews[shot.id] = MakeShot(shot);
                    s.t.position = W(shot.x, shot.y);
                }
                var def = KombatSim.Shots[shot.kind];
                double age = sim.time - shot.born;
                s.t.position = Vector3.Lerp(s.t.position, W(shot.x, shot.y), 1f - Mathf.Exp(-30f * dt));
                if (shot.kind == "statue")
                {
                    // Rises out of the floor, sinks back at the end of its life.
                    float rise = Mathf.Clamp01((float)age / 120f), sink = Mathf.Clamp01((float)(def.life - age) / 160f);
                    s.t.localScale = new Vector3(1f, Mathf.Max(0.05f, Fx.Reduced ? 1f : Mathf.Min(rise, sink)), 1f);
                }
                else if (shot.kind == "fontaene")
                {
                    bool armed = age >= def.arm;
                    s.mark.gameObject.SetActive(!armed);
                    s.pillar.gameObject.SetActive(armed);
                    if (armed)
                    {
                        float h = 2.4f * (Fx.Reduced ? 1f : Mathf.Clamp01((float)(age - def.arm) / 90f));
                        s.pillar.localScale = new Vector3(0.8f, Mathf.Max(0.01f, h / 2f), 0.8f);
                        s.pillar.localPosition = new Vector3(0f, -(float)shot.y + h / 2f, 0f);
                    }
                    else if (!Fx.Reduced) s.mark.localScale = Vector3.one * (0.85f + 0.15f * Mathf.Sin((float)age / 40f));
                }
                else if (!Fx.Reduced) s.spin.Rotate(0f, 0f, -(float)System.Math.Sign(shot.vx) * (GoldShot(shot.kind) ? 720f : 900f) * dt, Space.World);
                if (s.chain != null && sim.ById(shot.owner) is { } owner)
                {
                    // From the thrower's hand to the sickle.
                    Vector3 hand = W(owner.x + owner.face * 0.5, 1.25), tip = s.t.position;
                    s.chain.position = (hand + tip) / 2f;
                    s.chain.rotation = Quaternion.FromToRotation(Vector3.right, tip - hand);
                    s.chain.localScale = new Vector3(Mathf.Max(0.01f, Vector3.Distance(hand, tip)), 0.05f, 0.05f);
                }
                if (shot.kind != "statue" && Random.value < dt * 25f) Fx.Glow(s.t.position, GoldShot(shot.kind) ? Palette.Gold : Palette.Hold, 1);
            }
            foreach (var id in shotViews.Keys.Where(id => !live.Contains(id)).ToList())
            {
                var s = shotViews[id];
                Fx.Sparks(s.t.position, GoldShot(s.kind) ? Palette.Gold : Palette.Hold, 10);
                Destroy(s.t.gameObject);
                shotViews.Remove(id);
            }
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
            float edge = 10.5f - height * aspect / 2f;
            centerX = edge > 0f ? Mathf.Clamp(centerX, -edge, edge) : 0f;
            return new Vector3(centerX, centerY, 0f);
        }

        void DrawCamera(float dt)
        {
            var target = CameraTarget(out var height);
            float k = 1f - Mathf.Exp(-4f * Time.unscaledDeltaTime);
            camPos = Vector3.Lerp(camPos, target, k);
            camHeight = Mathf.Lerp(camHeight, height, 1f - Mathf.Exp(-3f * Time.unscaledDeltaTime));
            shake = Mathf.Max(0f, shake - Time.unscaledDeltaTime * 2.4f);
            PlaceCamera();
            focus.position = camPos;
        }

        void PlaceCamera()
        {
            float dist = camHeight / 2f / Mathf.Tan(cam.fieldOfView * 0.5f * Mathf.Deg2Rad);
            var jitter = shake > 0f && !Fx.Reduced ? new Vector3(Mathf.PerlinNoise(Time.time * 30f, 0f) - 0.5f, Mathf.PerlinNoise(0f, Time.time * 30f) - 0.5f, 0f) * shake * 0.5f : Vector3.zero;
            cam.transform.position = camPos + new Vector3(0f, dist * 0.08f, -dist) + jitter;
            cam.transform.rotation = Quaternion.LookRotation(camPos + jitter - cam.transform.position, Vector3.up);
        }

        void Shake(float force) { if (!Fx.Reduced) shake = Mathf.Max(shake, force); }
    }
}
