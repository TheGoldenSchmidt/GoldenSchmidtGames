using System.Collections.Generic;
using System.Linq;
using UnityEngine;
using static GSG.Kit;

namespace GSG.Kombat
{
    /// <summary>
    /// Drawing: the two fighters (approved figures in faction armour, clips of the fight set plus
    /// procedural kicks on the leg bones), hit reactions, guard and parry shields, dizzy stars,
    /// projectiles and the side camera that keeps both fighters between the health bars and the thumbs.
    /// </summary>
    public partial class KombatGame
    {
        /// <summary>Half the fighter's height: the view root sits at the body's middle so launches tilt around it.</summary>
        const float Half = 0.9f, FigureScale = 1.02f;

        class View
        {
            public Seat seat;
            public Transform root, body, ring, marker, guard, parry, stars;
            public Figure figure;
            public Transform thigh, spine, handR, head;
            public bool bound;
            public readonly List<GameObject> armour = new();
            public string faction = "-", lastAct = "", lastStun = "";
            public double lastActAt = -1, lastHurt = -1e9, prevX, prevY, curX, curY;
            public int superStep = -1;
            public Vector2 offset;
            public float yaw, tilt, spin, kick, sink;
            public bool wasGround = true, lying, frozen, hidden, statueBurst;
        }

        class ShotView { public Transform t; public string kind; }

        readonly List<View> views = new();
        readonly Dictionary<int, ShotView> shotViews = new();
        Camera cam;
        Vector3 camPos;
        float camHeight = 7f, shake;

        /// <summary>How a move looks: clip of the fight set (null = stance) with its speed, and a kick of the leg ("" none).</summary>
        static readonly Dictionary<string, (string clip, float speed, string kick)> Looks = new()
        {
            ["gS1"] = ("k_jab", 1.6f, ""), ["gS2"] = ("k_cross", 1.5f, ""), ["gK3"] = (null, 1f, "mid"), ["gT1"] = (null, 1f, "mid"), ["gT2"] = (null, 1f, "high"),
            ["gS3"] = ("k_aimUp", 1.2f, ""), ["gFS"] = ("k_hammer", 1.3f, ""), ["gFS2"] = ("k_cross", 1.6f, ""), ["gFT"] = (null, 1f, "mid"),
            ["gBS"] = ("k_hook", 1.3f, ""), ["gBT"] = (null, 1f, "high"), ["gDS"] = ("k_aimUp", 1.1f, ""), ["gDT"] = ("k_crouch", 1f, "low"),
            ["gJS"] = ("k_cross", 1.3f, ""), ["gJT"] = (null, 1f, "air"), ["gThrow"] = ("k_throw", 1.3f, ""), ["gTaler"] = ("k_spellShoot", 1.3f, ""),
            ["gSturz"] = ("k_aimUp", 0.9f, ""), ["gSchild"] = ("k_shield", 1f, ""), ["gKonter"] = ("k_hook", 1.5f, ""), ["gSuper"] = ("k_dash", 1.4f, ""),
            ["sS1"] = ("k_jab", 1.8f, ""), ["sS2"] = ("k_cross", 1.7f, ""), ["sS3"] = ("k_cross", 1.2f, ""), ["sK2"] = (null, 1f, "mid"), ["sS4"] = ("k_jab", 1.7f, ""),
            ["sK5"] = (null, 1f, "spin"), ["sT1"] = (null, 1f, "mid"), ["sFS"] = ("k_cross", 1.4f, ""), ["sFT"] = (null, 1f, "high"), ["sBS"] = ("k_hook", 1.4f, ""),
            ["sBT"] = (null, 1f, "mid"), ["sBT2"] = (null, 1f, "high"), ["sDS"] = ("k_aimUp", 1.1f, ""), ["sDT"] = ("k_crouch", 1f, "low"),
            ["sJS"] = ("k_cross", 1.3f, ""), ["sJT"] = (null, 1f, "air"), ["sThrow"] = (null, 1f, "high"), ["sKlinge"] = ("k_throw", 1.9f, ""),
            ["sSchritt"] = ("k_crouch", 1f, ""), ["sRutsch"] = ("k_slide", 1.2f, ""), ["sSuper"] = ("k_dash", 1.4f, ""),
            ["land"] = ("land", 1.6f, ""), ["breaker"] = ("k_break", 1.6f, "")
        };

        /// <summary>The supers as a sequence of blows (ms into the move → clip, speed, kick).</summary>
        static readonly Dictionary<string, (double at, string clip, float speed, string kick)[]> SuperSteps = new()
        {
            ["gSuper"] = new[] { (0.0, "k_dash", 1.4f, ""), (130.0, "k_jab", 1.6f, ""), (440.0, "k_cross", 1.6f, ""), (760.0, "k_aimUp", 1.3f, "") },
            ["sSuper"] = new[] { (0.0, "k_dash", 1.4f, ""), (130.0, "k_jab", 1.8f, ""), (420.0, "k_cross", 1.8f, ""), (620.0, "k_hook", 1.6f, ""), (820.0, (string)null, 1f, "high") },
            ["sSchritt"] = new[] { (0.0, "k_crouch", 1f, ""), (280.0, "k_cross", 1.3f, "") }
        };

        /// <summary>Kick heights: leg angle forward (degrees) at full extension.</summary>
        static float KickAngle(string kick) => kick switch { "high" => 105f, "spin" => 100f, "mid" => 78f, "air" => 70f, "low" => 38f, _ => 0f };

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
                Bind(v);
                // Player colour on the floor; the own fighter gets the gold arrow above the head.
                var color = seat.Color;
                v.ring = Part(v.root, "Spielerring", ring, Toon(color, 0f, 0f, color * 0.6f), Vector3.zero, Vector3.one, false).transform;
                v.ring.SetParent(null, true);
                if (seat.isPlayer)
                {
                    var arrow = Part(v.root, "Marke", Cone(3), Toon(Palette.Own, 0.8f, 0.2f, Palette.Own * 0.5f), new Vector3(0f, Half + 0.45f, 0f), new Vector3(0.16f, 0.22f, 0.16f), false);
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
                v.yaw = b.face * 100f; v.lastAct = ""; v.lastActAt = -1; v.lastHurt = b.hurtAt; v.lastStun = "";
                v.tilt = v.spin = v.kick = v.sink = 0f; v.lying = v.frozen = v.hidden = v.statueBurst = false; v.superStep = -1;
                v.figure.gameObject.SetActive(true);
                v.figure.SetVisible(true);
                v.root.position = W(b.x, b.y + Half);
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
        static readonly string[] ThighNames = { "thigh_r", "UpperLegR", "Thigh.R", "UpperLeg.R", "thigh.R" };
        static readonly string[] SpineNames = { "spine_03", "Spine", "Chest", "spine.003" };
        static readonly string[] HandNames = { "hand_r", "HandR", "Hand.R", "hand.R" };
        static readonly string[] HeadNames = { "Head", "head" };
        static readonly string[] ArmLNames = { "upperarm_l", "UpperArmL", "UpperArm.L", "upper_arm.L" };
        static readonly string[] ArmRNames = { "upperarm_r", "UpperArmR", "UpperArm.R", "upper_arm.R" };

        static Transform FindBone(Transform[] bones, string[] names) => bones.FirstOrDefault(t => names.Contains(t.name));

        /// <summary>Bones the kick, the stars and the armour hang on.</summary>
        static void Bind(View v)
        {
            var bones = v.figure.GetComponentsInChildren<Transform>(true);
            v.thigh = FindBone(bones, ThighNames);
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
            double now = sim.time;
            for (int i = 0; i < views.Count; i++)
            {
                var v = views[i]; var b = sim.players[i];
                v.curX = b.x; v.curY = b.y;
                Rebind(v);
                Dress(v, b.faction);
                if (sim.gone[i]) { v.root.gameObject.SetActive(false); v.ring.gameObject.SetActive(false); continue; }
                // Between two rules steps; online plus the fading correction of the last snapshot.
                double x = v.prevX + (v.curX - v.prevX) * alpha, y = v.prevY + (v.curY - v.prevY) * alpha;
                v.offset *= Mathf.Exp(-14f * dt);
                v.root.position = W(x, y + Half) + (Vector3)v.offset + Vector3.down * v.sink;
                v.ring.position = new Vector3(v.root.position.x, 0.02f, 0f);
                float k = Mathf.Clamp01(1f - (float)y / 3f);
                v.ring.localScale = new Vector3(k, 1f, k);
                v.ring.gameObject.SetActive(!v.hidden && v.sink < 0.3f);
                Animate(v, b, now, dt);
            }
            DrawFatality(dt);
            DrawShots(dt);
            DrawCamera(dt);
        }

        void Animate(View v, Kombatant b, double now, float dt)
        {
            bool ground = b.ground;
            double t = now - b.actAt;
            Looks.TryGetValue(b.act, out var look);
            // A new move: its clip (or the stance for kicks); swings whoosh at once.
            if (b.act != "" && (b.act != v.lastAct || b.actAt != v.lastActAt))
            {
                v.superStep = -1;
                if (b.act == "getup") v.figure.Shot("k_getUp", 0.45f, 0.04f, 3f);
                else if (b.act == "fatality") v.figure.Shot(b.Faction == "garde" ? "k_aimUp" : "k_spellShoot", 4f, 0.1f, 0.8f);
                else if (look.clip != null && !SuperSteps.ContainsKey(b.act)) v.figure.Shot(look.clip, (float)((KombatSim.MoveOf(b.act)?.ms ?? 400) / 1000.0) + 0.06f, 0.05f, look.speed);
                // Kicks play over the stance: no punch clip of the move before keeps running.
                else if (look.clip == null) v.figure.EndShot();
                if (KombatSim.MoveOf(b.act)?.hits != null || b.act.EndsWith("Throw")) Sfx.Play("shove", views.IndexOf(v) == me ? 0.45f : 0.25f, Random.Range(1.15f, 1.45f));
                if (b.act == "land") { v.figure.Squash(); Fx.Dust(W(b.x, 0.05), Palette.StoneShadow, 6); }
                if (b.act == "sRutsch") Fx.Dust(W(b.x, 0.05), Palette.StoneShadow, 10);
                v.lying = false;
            }
            else if (b.act == "" && v.lastAct != "" && v.lastAct != "getup") v.figure.EndShot();
            // The supers and the teleport: one clip per blow.
            if (SuperSteps.TryGetValue(b.act, out var steps))
            {
                int step = 0;
                for (int s = 0; s < steps.Length; s++) if (t >= steps[s].at) step = s;
                if (step != v.superStep)
                {
                    v.superStep = step;
                    var st = steps[step];
                    if (st.clip != null) v.figure.Shot(st.clip, 0.45f, 0.05f, st.speed);
                    if (b.act != "sSchritt" && !Fx.Reduced) Fx.Glow(v.root.position, b.Faction == "garde" ? Palette.Gold : Palette.Hold, 10);
                }
                look.kick = steps[step].kick;
            }
            v.lastAct = b.act; v.lastActAt = b.actAt;
            // Taken a hit: a flinch (big ones when launched or knocked down).
            if (b.hurtAt > v.lastHurt + 1)
            {
                v.lastHurt = b.hurtAt;
                bool big = b.stun == "air" || b.stun == "down";
                if (!v.lying && b.stun != "ko" && b.stun != "fatal") v.figure.Shot(big ? "k_hit" : (Random.value < 0.5f ? "k_hitLight" : "k_hitHead"), big ? 0.5f : 0.3f, 0.04f, big ? 1.2f : 1.4f);
            }
            // Lying (knocked down, knocked out): the first frame of the get-up clip, held.
            bool lie = b.stun == "down" || b.stun == "ko";
            if (lie && !v.lying) { v.lying = true; v.figure.Shot("k_getUp", 999f, 0f, 0.0001f); }
            else if (!lie && v.lying && b.act != "getup") { v.lying = false; v.figure.EndShot(); }
            if (!ground && v.wasGround && b.stun == "" && b.act == "") v.figure.Shot("jumpStart", 0.22f, 0.05f, 1.6f);
            if (ground && !v.wasGround && !lie) { v.figure.Squash(); Fx.Dust(W(b.x, 0.05), Palette.StoneShadow, 5); }
            v.wasGround = ground;

            // Stance loop (the one-shot clips above play over it).
            string loop; float speed = 1f;
            bool winnerPose = (sim.phase == "end" || sim.phase == "fatality") && sim.winner == b.id && b.act == "";
            if (b.stun == "dizzy" || (b.stun == "fatal" && b.Faction != "garde")) loop = "k_dizzy";
            else if (winnerPose) loop = "cheer";
            else if (b.stun == "block" || b.guard) loop = b.crouch ? "k_crouch" : "k_shield";
            else if (!ground) loop = b.stun == "air" ? "k_hit" : "air";
            else if (b.crouch) loop = "k_crouch";
            else if (System.Math.Abs(b.vx) > 0.6 && b.stun == "" && b.act == "") { loop = "jog"; speed = 0.6f; }
            else loop = "idle";
            if (!v.lying && !v.frozen) v.figure.Loop(loop, 0.12f, speed);

            // Facing: turned a little towards the camera; launched fighters tilt back, the spin kick spins.
            float yaw = b.face * 100f;
            v.yaw = Mathf.MoveTowardsAngle(v.yaw, yaw, 900f * dt);
            float tilt = b.stun == "air" && !ground ? -55f : 0f;
            v.tilt = Mathf.MoveTowards(v.tilt, tilt, 300f * dt);
            float spin = look.kick == "spin" && !Fx.Reduced ? 360f * Smooth((float)(t / 260.0)) : 0f;
            v.spin = spin;
            v.root.rotation = Quaternion.AngleAxis(v.tilt * b.face, Vector3.forward) * Quaternion.Euler(0f, v.yaw + spin, 0f);
            v.figure.Tick(new Vector3((float)b.vx, 0f, 0f), dt);

            // The kick: leg angle over the move (up to the first hit, held while it is active, then back).
            v.kick = KickFor(b, look.kick, t);
            // Teleport: gone between leaving and arriving.
            bool vanished = b.act == "sSchritt" && t >= 200 && t < 300;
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

        /// <summary>Leg angle of a kick: rises to the first hit, holds while it is active, returns by the end.</summary>
        static float KickFor(Kombatant b, string kick, double t)
        {
            float full = KickAngle(kick);
            if (full <= 0f) return 0f;
            var def = KombatSim.MoveOf(b.act);
            double from = 110, to = 220, end = 600;
            if (def != null)
            {
                end = def.ms;
                var hit = def.hits?.FirstOrDefault(h => t < h.to + 60) ?? def.hits?.LastOrDefault();
                if (hit != null) { from = hit.from; to = hit.to; }
            }
            if (b.act == "sSuper") { from = 850; to = 930; }
            float k = t < from ? Smooth((float)(t / System.Math.Max(1, from))) : t < to ? 1f : 1f - Smooth((float)((t - to) / System.Math.Max(1, end - to)));
            return full * k;
        }

        void SetHidden(View v, bool hidden)
        {
            if (v.hidden == hidden) return;
            v.hidden = hidden;
            v.figure.SetVisible(!hidden);
            foreach (var g in v.armour) if (g) g.SetActive(!hidden);
        }

        /// <summary>After the animator: the kick lifts the right leg forward and leans the chest back.</summary>
        void LateUpdate()
        {
            foreach (var v in views)
            {
                if (v.kick <= 0.01f || !v.thigh) continue;
                var right = v.root.rotation * Vector3.right;
                v.thigh.rotation = Quaternion.AngleAxis(-v.kick, right) * v.thigh.rotation;
                if (v.spine) v.spine.rotation = Quaternion.AngleAxis(v.kick * 0.2f, right) * v.spine.rotation;
            }
        }

        // ---- projectiles --------------------------------------------------------------------------

        void DrawShots(float dt)
        {
            var live = new HashSet<int>();
            foreach (var shot in sim.shots)
            {
                live.Add(shot.id);
                if (!shotViews.TryGetValue(shot.id, out var s))
                {
                    var root = new GameObject(shot.kind == "taler" ? "Goldtaler" : "Schattenklinge").transform;
                    if (shot.kind == "taler")
                    {
                        var coin = Cyl(root, Palette.Gold, Vector3.zero, 0.24f, 0.07f, 0.8f);
                        coin.GetComponent<Renderer>().sharedMaterial = Toon(Palette.Gold, 0.8f, 0.5f, Palette.GoldDeep * 0.8f);
                        coin.transform.localRotation = Quaternion.Euler(90f, 0f, 0f);
                        Part(root, "Prägung", Ico(), Toon(Palette.GoldDeep, 0.6f), new Vector3(0f, 0f, -0.04f), new Vector3(0.12f, 0.12f, 0.02f), false);
                    }
                    else
                    {
                        // A dark crescent with a violet edge.
                        Part(root, "Klinge", Torus(0.24f, 0.06f, 20, 5), Toon(Palette.Hold, 0f, 0f, Palette.Hold * 1.6f), Vector3.zero, Vector3.one, false).transform.localRotation = Quaternion.Euler(90f, 0f, 0f);
                        Part(root, "Kern", Ico(), Toon(Palette.KombatShadowDeep, 0.8f), Vector3.zero, new Vector3(0.18f, 0.18f, 0.06f), false);
                    }
                    s = shotViews[shot.id] = new ShotView { t = root, kind = shot.kind };
                    root.position = W(shot.x, shot.y);
                }
                s.t.position = Vector3.Lerp(s.t.position, W(shot.x, shot.y), 1f - Mathf.Exp(-30f * dt));
                if (!Fx.Reduced) s.t.Rotate(0f, 0f, -(float)System.Math.Sign(shot.vx) * (shot.kind == "taler" ? 720f : 900f) * dt, Space.World);
                if (Random.value < dt * 25f) Fx.Glow(s.t.position, shot.kind == "taler" ? Palette.Gold : Palette.Hold, 1);
            }
            foreach (var id in shotViews.Keys.Where(id => !live.Contains(id)).ToList())
            {
                var s = shotViews[id];
                Fx.Sparks(s.t.position, s.kind == "taler" ? Palette.Gold : Palette.Hold, 10);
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
            float width = close ? Mathf.Clamp(maxX - minX + 4.4f, 6.4f, 19f) : Mathf.Clamp((maxX - minX + 3.4f) / 0.66f, 8.5f, 19f);
            height = Mathf.Max(width / aspect, (maxY + 2.3f) / (1f - CamTop - CamFloor), close ? 3.2f : 3.9f);
            float centerY = height * (0.5f - CamFloor);
            // Both fighters sit a little left of the middle (the right thumb arc is the bigger one).
            float centerX = (minX + maxX) / 2f + (close ? 0f : width * 0.04f);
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
