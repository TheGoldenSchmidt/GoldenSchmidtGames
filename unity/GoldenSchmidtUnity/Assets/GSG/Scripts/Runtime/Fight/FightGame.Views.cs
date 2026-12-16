using System.Collections.Generic;
using System.Linq;
using UnityEngine;
using UnityEngine.UIElements;
using static GSG.Kit;

namespace GSG.Fight
{
    /// <summary>
    /// Drawing: fighters (approved figures with the "k_…" fight clips, held weapons, shield and
    /// charge rings), items, projectiles, the side camera that keeps everyone in play in view, and
    /// the damage cards with markers for fighters outside the picture.
    /// </summary>
    public partial class FightGame
    {
        const float FigureScale = 1.06f, Half = (float)FightSim.Height / 2f;

        class View
        {
            public Seat seat;
            public Transform root, body, hand, prop, shieldRing, chargeRing, marker;
            public Figure figure;
            public SkinnedMeshRenderer fist;
            public int fistIndex;
            public double blockedAt = -1000;
            public string propKind = "", lastAct = "";
            public double lastActAt = -1, lastHitUntil, prevX, prevY, curX, curY;
            public Vector2 offset;
            public float yaw, spin;
            public bool wasGround = true, shown = true;
            public int airJumps = 1;
            /// <summary>Hit stop (unscaled seconds): pose and place hold at <c>holdPos</c>, then catch up with the rules.</summary>
            public float stopUntil = -1f;
            public Vector3 holdPos;
            public VisualElement card, cardDots, edge;
            public Label cardPct, edgePct;
        }

        class ThingView { public Transform t; public string kind; public double x, y; }

        readonly List<View> views = new();
        readonly Dictionary<int, ThingView> itemViews = new(), shotViews = new();
        Camera cam;
        Vector3 camPos;
        float shake, camHeight = 11f;
        Font titleFont;

        // Shared with the Web renderer. The pose at 'peak' belongs in the centre of
        // the hit window. Use only the airborne section of the jump kick.
        [System.Serializable] class Motion
        {
            public string act, clip;
            public float start, peak, end;
            public bool hold;
            public float Phase(float ms)
            {
                var def = FightSim.Moves[act];
                float last = end > 0f ? end : 1f;
                if (peak == 0f) return Mathf.Lerp(start, last, ms / (float)def.ms);
                var hit = def.hits[0];
                float contact = hold ? (float)hit.from : (float)(hit.from + hit.to) / 2f;
                if (ms <= contact) return Mathf.Lerp(start, peak, ms / contact);
                return hold ? peak : Mathf.Lerp(peak, last, (ms - contact) / ((float)def.ms - contact));
            }
        }
        [System.Serializable] class MotionList { public Motion[] moves; }
        static Dictionary<string, Motion> motions;
        static Dictionary<string, Motion> Motions => motions ??= JsonUtility.FromJson<MotionList>(
            Resources.Load<TextAsset>("GSG/FightMotion").text).moves.ToDictionary(m => m.act);
        public static IEnumerable<string> MotionClips() => Motions.Values.Select(m => m.clip);
        public static string MotionState(string clip) => clip == "punch" ? "k_jab" : "k_" + clip;

        static readonly Dictionary<string, (string state, float speed)> ActAnim = new()
        {
            ["landLag"] = ("land", 1.6f), ["getup"] = ("k_getUp", 2.2f),
            ["roll"] = ("k_roll", 2.2f), ["broken"] = ("k_break", 1f),
            ["climb"] = ("k_climb", 1.3f), ["pickup"] = ("k_pickUp", 2f), ["throw"] = ("k_throw", 1.6f),
            ["sword1"] = ("k_sword1", 1.1f), ["sword2"] = ("k_sword2", 1.1f), ["sword3"] = ("k_sword3", 1.2f), ["swordUp"] = ("k_swordAttack", 1.4f),
            ["swordDash"] = ("k_swordDash", 1.3f), ["swordAir"] = ("k_sword1", 1.1f), ["swordAirDown"] = ("k_hammer", 1.4f),
            ["shoot"] = ("k_pistolShoot", 1.6f), ["reload"] = ("k_pistolReload", 1f), ["spell"] = ("k_spellShoot", 1.1f), ["drink"] = ("k_drink", 1.2f)
        };
        static readonly HashSet<string> Swings = new() { "sword1", "sword2", "sword3", "swordUp", "swordDash", "swordAir", "swordAirDown" };

        static Vector3 W(double x, double y) => new Vector3((float)x, (float)y, 0f);

        void BuildViews()
        {
            var ring = Torus(0.95f, 0.06f, 40, 6);
            foreach (var seat in seats)
            {
                var v = new View { seat = seat, root = new GameObject(seat.name).transform };
                v.body = new GameObject("Körper").transform;
                v.body.SetParent(v.root, false);
                v.body.localPosition = Vector3.down * Half;
                v.figure = SpawnFigure(seat, v.body, FigureScale);
                v.fist = v.figure.GetComponentsInChildren<SkinnedMeshRenderer>(true)
                    .FirstOrDefault(r => r.sharedMesh && r.sharedMesh.GetBlendShapeIndex("Fist_R") >= 0);
                if (v.fist) v.fistIndex = v.fist.sharedMesh.GetBlendShapeIndex("Fist_R");
                v.hand = v.figure.Hand;
                var color = Palette.Player(seat.slot);
                v.shieldRing = Part(v.root, "Schild", ring, Toon(Palette.Seesaw, 0f, 0f, Palette.Seesaw * 1.3f), Vector3.zero, Vector3.one, false).transform;
                v.chargeRing = Part(v.root, "Aufladen", ring, Toon(Palette.Door, 0f, 0f, Palette.Door * 1.6f), Vector3.zero, Vector3.one, false).transform;
                v.shieldRing.localRotation = v.chargeRing.localRotation = Quaternion.Euler(90f, 0f, 0f);
                v.shieldRing.gameObject.SetActive(false); v.chargeRing.gameObject.SetActive(false);
                // Player colour above the head; the own fighter gets the gold arrow.
                var arrow = Part(v.root, "Marke", Cone(3), Toon(seat.isPlayer ? Palette.Own : color, 0.8f, 0.2f, (seat.isPlayer ? Palette.Own : color) * 0.5f), new Vector3(0f, Half + 0.55f, 0f), new Vector3(0.18f, 0.24f, 0.18f), false);
                arrow.transform.localRotation = Quaternion.Euler(180f, 0f, 0f);
                v.marker = arrow.transform;
                views.Add(v);
            }
            ResetViews();
        }

        void ResetViews()
        {
            foreach (var t in itemViews.Values.Concat(shotViews.Values)) Destroy(t.t.gameObject);
            itemViews.Clear(); shotViews.Clear();
            for (int i = 0; i < views.Count; i++)
            {
                var v = views[i]; var b = sim.players[i];
                v.prevX = v.curX = b.x; v.prevY = v.curY = b.y; v.offset = Vector2.zero;
                v.yaw = b.face * 115f; v.lastAct = ""; v.lastActAt = -1; v.lastHitUntil = 0; v.spin = 0f; v.blockedAt = -1000;
                v.root.position = W(b.x, b.y + Half);
                SetProp(v, "");
            }
            SnapCamera();
        }

        /// <summary>Before a rules step: where everyone was, for drawing between steps.</summary>
        void Remember()
        {
            for (int i = 0; i < views.Count; i++) { views[i].prevX = views[i].curX; views[i].prevY = views[i].curY; }
        }

        Vector3 Center(int seat) => views[seat].root.position;

        /// <summary>After a hit stop the figure reaches the rules' place within this time (CATCH_UP_MS in the web view).</summary>
        const float CatchUp = 0.08f;

        /// <summary>Starts or extends the hit stop of a seat for a contact class (HitFeel in the generated data).</summary>
        void HoldPose(int seat, string cls)
        {
            if (seat < 0 || seat >= views.Count || !FightSim.HitFeel.TryGetValue(cls, out var feel)) return;
            var v = views[seat];
            float until = Time.unscaledTime + (float)feel.stop / 1000f;
            if (Time.unscaledTime >= v.stopUntil) v.holdPos = v.root.position;
            v.stopUntil = Mathf.Max(v.stopUntil, until);
        }

        void HitPose(int seat, bool big)
        {
            if (seat < 0) return;
            var b = sim.players[seat];
            views[seat].lastHitUntil = b.hitUntil;
            views[seat].figure.Shot(big ? "k_hit" : (Random.value < 0.5f ? "k_hitLight" : "k_hitHead"), big ? 0.5f : 0.3f, 0.04f, big ? 1.2f : 1.4f);
        }

        void SetProp(View v, string kind)
        {
            // An admin figure swapped in after loading takes its stand-in's prop with it: hand it out again.
            if (v.propKind == kind && (v.prop || kind == "")) return;
            if (v.prop) Destroy(v.prop.gameObject);
            v.prop = null; v.propKind = kind;
            v.hand = v.figure.Hand;
            if (kind == "" || !v.hand) return;
            v.prop = MakeItem(kind, v.hand);
            float s = 1f / Mathf.Max(0.01f, v.hand.lossyScale.x);
            v.prop.localScale = Vector3.one * s * (kind == "sword" ? 1f : kind == "blaster" ? 0.8f : kind == "wand" ? 0.9f : 0.5f);
            // The long axis along the fist (the hand bone's z): blade, barrel and wand point where the clips aim.
            v.prop.localRotation = Quaternion.Euler(kind == "blaster" ? 0f : 90f, 0f, kind == "blaster" ? 90f : 0f);
            v.prop.localPosition = new Vector3(0.06f, 0.02f, 0f) * s;
        }

        // ---- frame ------------------------------------------------------------------------------

        void Draw(float dt, float alpha)
        {
            double now = sim.time;
            for (int i = 0; i < views.Count; i++)
            {
                var v = views[i]; var b = sim.players[i];
                v.curX = b.x; v.curY = b.y;
                bool inPlay = b.outAt < 0 && b.respawnAt < 0 && !sim.gone[i];
                if (!inPlay)
                {
                    if (v.shown) { v.figure.gameObject.SetActive(false); v.marker.gameObject.SetActive(false); v.shieldRing.gameObject.SetActive(false); v.chargeRing.gameObject.SetActive(false); v.shown = false; }
                    v.prevX = v.curX; v.prevY = v.curY;
                    continue;
                }
                if (!v.shown)
                {
                    v.figure.gameObject.SetActive(true); v.marker.gameObject.SetActive(true); v.shown = true;
                    v.prevX = v.curX; v.prevY = v.curY; v.offset = Vector2.zero; v.lastAct = "";
                    Fx.Dust(W(b.x, b.y), Palette.Paper, 14);
                }
                // Between two rules steps; online plus the fading correction of the last snapshot.
                double x = v.prevX + (v.curX - v.prevX) * alpha, y = v.prevY + (v.curY - v.prevY) * alpha;
                v.offset *= Mathf.Exp(-14f * dt);
                var pos = W(x, y + Half) + (Vector3)v.offset;
                // Hit stop: the figure holds while the rules run on, then catches up over CatchUp seconds.
                float since = Time.unscaledTime - v.stopUntil;
                if (since < 0f) { v.root.position = v.holdPos; v.figure.Pause(); }
                else
                {
                    v.figure.Resume();
                    v.root.position = since < CatchUp ? Vector3.Lerp(v.holdPos, pos, since / CatchUp) : pos;
                    Animate(v, b, now, dt);
                }
                SetProp(v, b.weapon);
                // Shield ring shrinks with the shield; charge ring grows while charging.
                bool block = FightSim.IsGuard(b.act) || (b.act == "parry" && now - b.actAt < 160);
                v.shieldRing.localPosition = Vector3.up * (b.act == "blockLow" ? -.32f : .32f);
                v.shieldRing.gameObject.SetActive(block);
                if (block) v.shieldRing.localScale = Vector3.one * (0.35f + 0.4f * (float)(b.shield / FightSim.ShieldMax));
                bool charging = b.act == "charge";
                bool pulse = b.act == "sunPulse", quake = b.act == "sunQuake";
                float wave = pulse || quake ? (float)(now - b.actAt - FightSim.Moves[b.act].hits[0].from) / 240f : -1f;
                bool burst = wave >= 0f && wave < 1f;
                v.chargeRing.gameObject.SetActive(charging || burst);
                if (charging || burst)
                {
                    v.chargeRing.localPosition = pulse ? new Vector3(b.face * 1.5f, .25f, 0f) : quake ? Vector3.down * .45f : Vector3.zero;
                    v.chargeRing.localRotation = quake ? Quaternion.identity : Quaternion.Euler(90f, 0f, 0f);
                    if (burst) v.chargeRing.localScale = Vector3.one * (quake ? 2.7f : 1f) * (Fx.Reduced ? 1f : .45f + .55f * wave);
                }
                if (charging)
                {
                    float k = Mathf.Clamp01((float)((now - b.actAt) / FightSim.ChargeMax));
                    v.chargeRing.localScale = Vector3.one * (0.4f + 0.7f * k) * (1f + (Fx.Reduced ? 0f : Mathf.Sin(Time.time * 30f) * 0.04f));
                    if (Random.value < dt * 12f) Fx.Glow(v.root.position, Palette.Door, 1);
                }
                // Invulnerable (return, ledge, rolls): blinking, or a steady gold marker with reduced motion.
                bool inv = FightSim.Invulnerable(b, now);
                v.figure.SetVisible(!inv || Fx.Reduced || Mathf.Repeat(Time.time * 10f, 1f) > 0.35f);
                v.marker.localScale = new Vector3(0.18f, 0.24f, 0.18f) * (inv && Fx.Reduced ? 1.4f : 1f);
            }
            DrawItems(dt);
            DrawShots(dt);
            DrawCamera(dt);
        }

        void Animate(View v, Brawler b, double now, float dt)
        {
            bool ground = b.ground >= 0, stunned = now < b.hitUntil;
            // A new move: its one-shot clip; swings whoosh at once (no waiting for the hit).
            if (b.act != "" && (b.act != v.lastAct || b.actAt != v.lastActAt))
            {
                if (ActAnim.TryGetValue(b.act, out var anim))
                {
                    float seconds = (float)(FightSim.Moves[b.act].ms / 1000.0) + 0.05f;
                    if (b.act == "broken") seconds = 0.8f;
                    v.figure.Shot(anim.state, seconds, 0.05f, anim.speed);
                }
                if (Hud.DebugInput && v.seat.isPlayer)
                    Debug.Log($"[GSG] Kampf {b.act} → {(Motions.TryGetValue(b.act, out var motion) ? motion.clip : b.act)}");
                if (Swings.Contains(b.act) || (Motions.ContainsKey(b.act) && FightSim.Moves[b.act].hits != null)) Sfx.Play("shove", views.IndexOf(v) == me ? 0.5f : 0.2f, Random.Range(1.2f, 1.5f));
                if (b.act == "rakete" || b.act == "rempler") Fx.Dust(v.root.position, Palette.Door, 10);
                if (b.act == "stampfLand") { Fx.Dust(W(b.x, b.y), Palette.IsleSand, 22); Shake(0.25f); Sfx.Play("thud", 0.8f, 0.8f); }
                if (b.act == "roll" || b.act == "airDodge") Sfx.Play("dive", 0.3f, 1.4f);
                v.yaw = b.face * 115f;
            }
            else if (b.act == "" && v.lastAct != "" && !stunned) v.figure.EndShot();
            v.lastAct = b.act; v.lastActAt = b.actAt;
            if (b.hitUntil > v.lastHitUntil + 1) HitPose(views.IndexOf(v), b.tumble);
            // Landing and take-off.
            if (ground && !v.wasGround) { v.figure.Squash(); Fx.Dust(W(b.x, b.y), Palette.Paper, 6); if (b.act == "") v.figure.Shot("land", 0.18f, 0.05f, 1.8f); }
            else if (!ground && v.wasGround && b.vy > 5 && b.ledge == 0 && b.act == "") { v.figure.Shot("jumpStart", 0.22f, 0.05f, 1.6f); Sfx.Play("jump", views.IndexOf(v) == me ? 0.4f : 0.15f, 1f); }
            v.wasGround = ground;
            // Double jump: a flip from the ninja jump, a puff under the feet.
            if (!ground && b.airJumps < v.airJumps) { v.figure.Shot("k_ninjaStart", 0.3f, 0.05f, 2.2f); Fx.Dust(W(b.x, b.y), Palette.Paper, 8); Sfx.Play("jump", views.IndexOf(v) == me ? 0.6f : 0.25f, 1.25f); }
            v.airJumps = b.airJumps;

            string loop; float speed = 1f;
            if (b.ledge != 0) loop = "k_hang";
            else if (b.act == "charge") loop = "k_charge";
            else if (FightSim.IsGuard(b.act)) loop = b.act == "blockLow" ? "k_blockLow" : "k_blockHigh";
            else if (b.act == "broken") loop = "k_dizzy";
            else if (!ground) loop = stunned && b.tumble ? "k_ninjaAir" : "air";
            else if (b.weapon == "" && !stunned && System.Math.Abs(b.vx) > .6 && System.Math.Abs(b.vx) < 3)
                loop = b.face * b.vx > 0 ? "k_advance" : "k_retreat";
            else if (System.Math.Abs(b.vx) > 0.6 && !stunned) { loop = System.Math.Abs(b.vx) > 5 ? "sprint" : "jog"; speed = Mathf.Clamp((float)System.Math.Abs(b.vx) / 6f, 0.7f, 1.4f); }
            else loop = b.weapon == "sword" ? "k_swordIdle" : b.weapon == "blaster" ? "k_pistolIdle" : "k_fightIdle";
            v.body.localPosition = Vector3.down * (Half + (b.act == "air" ? .26f : 0f));
            if (!stunned && Motions.TryGetValue(b.act, out var move))
                v.figure.Sample(MotionState(move.clip), move.Phase((float)(now - b.actAt)));
            else if (b.act == "block" && now - v.blockedAt < 260 && v.blockedAt >= b.actAt)
                v.figure.Sample("k_blockHit", (float)(now - v.blockedAt) / 260f);
            else v.figure.Loop(loop, FightSim.IsGuard(b.act) ? .045f : .12f, speed);
            if (v.fist) v.fist.SetBlendShapeWeight(v.fistIndex, b.weapon == "" && b.act != "sunPulse" && b.act != "sunQuake" ? 100f : 0f);

            // Facing: turns quickly; tumbling spins in the picture plane.
            float yaw = b.ledge != 0 ? b.face * 75f : b.face * 115f;
            v.yaw = Mathf.MoveTowardsAngle(v.yaw, yaw, 900f * dt);
            bool tumbling = stunned && b.tumble && !ground && !Fx.Reduced;
            v.spin = tumbling ? v.spin - b.face * 620f * dt : Mathf.MoveTowardsAngle(v.spin, 0f, 900f * dt);
            v.root.rotation = Quaternion.Euler(0f, 0f, v.spin) * Quaternion.Euler(0f, v.yaw, 0f);
            v.figure.Tick(new Vector3((float)b.vx, 0f, 0f), dt);
            if (tumbling && Random.value < dt * 20f) Fx.Dust(v.root.position, Palette.Paper, 1);
        }

        void DrawItems(float dt)
        {
            var live = new HashSet<int>();
            foreach (var item in sim.items)
            {
                live.Add(item.id);
                if (!itemViews.TryGetValue(item.id, out var t))
                {
                    var root = new GameObject("Gegenstand").transform;
                    var model = MakeItem(item.kind, root);
                    model.localPosition = new Vector3(0f, 0.15f, 0f);
                    var halo = Part(root, "Schein", Torus(0.45f, 0.04f, 28, 5), Toon(ItemColor(item.kind), 0f, 0f, ItemColor(item.kind) * 1.5f), new Vector3(0f, 0.05f, 0f), Vector3.one, false);
                    t = itemViews[item.id] = new ThingView { t = root, kind = item.kind };
                    root.position = W(item.x, item.y);
                }
                float bob = item.ground && !Fx.Reduced ? Mathf.Sin(Time.time * 3f + item.id) * 0.06f : 0f;
                t.t.position = Vector3.Lerp(t.t.position, W(item.x, item.y + bob), 1f - Mathf.Exp(-20f * dt));
                if (!Fx.Reduced) t.t.rotation = Quaternion.Euler(0f, Time.time * 90f + item.id * 40f, 0f);
                // Blinks in its last three seconds.
                double left = item.until - sim.time;
                t.t.gameObject.SetActive(left > 3000 || Fx.Reduced || Mathf.Repeat(Time.time * 6f, 1f) > 0.3f);
            }
            foreach (var id in itemViews.Keys.Where(id => !live.Contains(id)).ToList()) { Destroy(itemViews[id].t.gameObject); itemViews.Remove(id); }
        }

        void DrawShots(float dt)
        {
            var live = new HashSet<int>();
            foreach (var shot in sim.shots)
            {
                live.Add(shot.id);
                if (!shotViews.TryGetValue(shot.id, out var t))
                {
                    var root = new GameObject("Geschoss").transform;
                    switch (shot.kind)
                    {
                        case "bullet":
                            var bolt = Prim(PrimitiveType.Capsule, root, Palette.Seesaw, Vector3.zero, new Vector3(0.12f, 0.22f, 0.12f), 0f);
                            bolt.GetComponent<Renderer>().sharedMaterial = Toon(Palette.Seesaw, 0f, 0f, Palette.Seesaw * 2f);
                            bolt.transform.localRotation = Quaternion.Euler(0f, 0f, 90f);
                            break;
                        case "fireball":
                            Prim(PrimitiveType.Sphere, root, Palette.Hot, Vector3.zero, Vector3.one * 0.6f, 0f).GetComponent<Renderer>().sharedMaterial = Toon(Palette.Hot, 0f, 0f, Palette.LavaGlow * 2f);
                            break;
                        case "bomb": MakeItem("bomb", root).localPosition = Vector3.down * 0.2f; break;
                        default: MakeItem(shot.item, root).localPosition = Vector3.down * 0.3f; break;
                    }
                    t = shotViews[shot.id] = new ThingView { t = root, kind = shot.kind };
                    root.position = W(shot.x, shot.y);
                }
                t.x = shot.x; t.y = shot.y;
                t.t.position = Vector3.Lerp(t.t.position, W(shot.x, shot.y), 1f - Mathf.Exp(-30f * dt));
                if (shot.kind == "bullet") t.t.rotation = Quaternion.Euler(0f, 0f, Mathf.Atan2((float)shot.vy, (float)shot.vx) * Mathf.Rad2Deg);
                else if (shot.kind == "fireball") { if (Random.value < dt * 30f) Fx.Glow(t.t.position, Palette.LavaGlow, 1); }
                else if (shot.landed < 0 && !Fx.Reduced) t.t.Rotate(0f, 0f, -(float)System.Math.Sign(shot.vx) * 540f * dt);
                if (shot.kind == "bomb" && shot.landed >= 0)
                {
                    // Fuse: blinking faster towards the bang.
                    float k = (float)((sim.time - shot.landed) / 1000.0);
                    t.t.localScale = Vector3.one * (1f + (Fx.Reduced ? 0.1f * k : Mathf.Abs(Mathf.Sin(Time.time * (8f + 20f * k))) * 0.18f));
                }
            }
            foreach (var id in shotViews.Keys.Where(id => !live.Contains(id)).ToList())
            {
                var t = shotViews[id];
                var at = t.t.position;
                if (t.kind == "bomb")
                {
                    Fx.Splash(at, Palette.Warn, 30); Fx.Sparks(at, Palette.Accent, 30); Fx.Dust(at, Palette.Ink, 16);
                    Sfx.Play("break", 1f, 0.6f); Sfx.Play("rumble", 0.6f, 1.6f); Shake(0.45f);
                }
                else if (t.kind == "fireball") { Fx.Sparks(at, Palette.LavaGlow, 14); Sfx.Play("sizzle", 0.4f, 1.4f); }
                else if (t.kind == "bullet") Fx.Sparks(at, Palette.Seesaw, 5);
                Destroy(t.t.gameObject);
                shotViews.Remove(id);
            }
        }

        // ---- camera -----------------------------------------------------------------------------

        void BuildCamera()
        {
            cam = Camera.main;
            cam.fieldOfView = 30f;
            cam.nearClipPlane = 0.5f; cam.farClipPlane = 400f;
            focus = new GameObject("Kamerafokus").transform;
        }

        void SnapCamera() { camPos = CameraTarget(out camHeight); PlaceCamera(); }

        /// <summary>Share of the picture height under the damage cards (top) and the thumbs (bottom).</summary>
        const float CamTop = 0.13f, CamBottom = 0.27f;

        /// <summary>
        /// Centre and picture height: the whole island up to the top platform, widened for everyone in
        /// play, and placed in the band between the damage cards and the thumbs.
        /// </summary>
        Vector3 CameraTarget(out float height)
        {
            float minX = -8f, maxX = 8f, minY = -0.4f, maxY = 6.2f;
            for (int i = 0; i < views.Count; i++)
            {
                var b = sim.players[i];
                if (b.outAt >= 0 || b.respawnAt >= 0 || sim.gone[i]) continue;
                float x = Mathf.Clamp((float)b.x, -16f, 16f), y = Mathf.Clamp((float)b.y, -8f, 13f);
                minX = Mathf.Min(minX, x - 1.2f); maxX = Mathf.Max(maxX, x + 1.2f);
                minY = Mathf.Min(minY, y - 0.4f); maxY = Mathf.Max(maxY, y + 2.3f);
            }
            float aspect = Mathf.Max(1f, cam.aspect), band = 1f - CamTop - CamBottom;
            height = Mathf.Clamp(Mathf.Max((maxY - minY) / band, (maxX - minX) / aspect), 10f, 24f);
            // The box's centre sits in the middle of the free band, not of the screen.
            float shift = (CamBottom - CamTop) / 2f * height;
            var center = new Vector3((minX + maxX) / 2f, (minY + maxY) / 2f - shift, 0f);
            center.x = Mathf.Clamp(center.x, -10f, 10f);
            return center;
        }

        void DrawCamera(float dt)
        {
            var target = CameraTarget(out var height);
            float k = 1f - Mathf.Exp(-3.5f * Time.unscaledDeltaTime);
            camPos = Vector3.Lerp(camPos, target, k);
            camHeight = Mathf.Lerp(camHeight, height, 1f - Mathf.Exp(-2.5f * Time.unscaledDeltaTime));
            shake = Mathf.Max(0f, shake - Time.unscaledDeltaTime * 2.2f);
            PlaceCamera();
            focus.position = camPos;
        }

        void PlaceCamera()
        {
            float dist = camHeight / 2f / Mathf.Tan(cam.fieldOfView * 0.5f * Mathf.Deg2Rad);
            var jitter = shake > 0f && !Fx.Reduced ? new Vector3(Mathf.PerlinNoise(Time.time * 30f, 0f) - 0.5f, Mathf.PerlinNoise(0f, Time.time * 30f) - 0.5f, 0f) * shake * 0.8f : Vector3.zero;
            cam.transform.position = camPos + new Vector3(0f, dist * 0.1f, -dist) + jitter;
            cam.transform.rotation = Quaternion.LookRotation(camPos + jitter - cam.transform.position, Vector3.up);
        }

        void Shake(float force) { if (!Fx.Reduced) shake = Mathf.Max(shake, force); }

        /// <summary>A world point moved inside the picture (K.o. bursts at the screen edge).</summary>
        Vector3 ClampToView(Vector3 at)
        {
            var sp = cam.WorldToViewportPoint(at);
            sp.x = Mathf.Clamp(sp.x, 0.06f, 0.94f); sp.y = Mathf.Clamp(sp.y, 0.1f, 0.9f);
            float depth = Mathf.Abs(cam.transform.position.z);
            return cam.ViewportToWorldPoint(new Vector3(sp.x, sp.y, depth));
        }

        // ---- damage cards and edge markers ------------------------------------------------------

        VisualElement cardRow;

        static void Tight(VisualElement e)
        {
            e.style.marginTop = e.style.marginBottom = e.style.marginLeft = e.style.marginRight = 0;
            e.style.paddingTop = e.style.paddingBottom = e.style.paddingLeft = e.style.paddingRight = 0;
        }

        void BuildCards()
        {
            titleFont = Resources.Load<Font>("GSG/Fonts/LilitaOne-Regular");
            var row = new VisualElement { name = "fight-cards", pickingMode = PickingMode.Ignore };
            // Top centre: the bottom belongs to the thumbs, the top right to the app's back button.
            row.style.position = Position.Absolute; row.style.left = 0; row.style.right = 0; row.style.top = 8;
            row.style.flexDirection = FlexDirection.Row; row.style.justifyContent = Justify.Center;
            hud.Root.Add(row);
            cardRow = row;
            var edges = new VisualElement { pickingMode = PickingMode.Ignore };
            edges.style.position = Position.Absolute; edges.style.left = 0; edges.style.right = 0; edges.style.top = 0; edges.style.bottom = 0;
            hud.Root.Insert(0, edges);
            foreach (var v in views)
            {
                var color = Palette.Player(v.seat.slot);
                var card = new VisualElement { pickingMode = PickingMode.Ignore };
                card.style.width = 62; card.style.marginLeft = card.style.marginRight = 3;
                card.style.paddingTop = 2; card.style.paddingBottom = 3;
                card.style.backgroundColor = Palette.Glass;
                card.style.borderTopLeftRadius = card.style.borderTopRightRadius = card.style.borderBottomLeftRadius = card.style.borderBottomRightRadius = 10;
                card.style.borderTopWidth = 4; card.style.borderTopColor = color;
                card.style.alignItems = Align.Center;
                var name = new Label(v.seat.isPlayer ? "Du" : v.seat.name) { pickingMode = PickingMode.Ignore };
                name.style.fontSize = 9; Tight(name); name.style.color = Palette.Paper; name.style.unityTextAlign = TextAnchor.MiddleCenter;
                name.style.overflow = Overflow.Hidden; name.style.maxWidth = 58; name.style.textOverflow = TextOverflow.Ellipsis;
                var pct = new Label("0 %") { pickingMode = PickingMode.Ignore };
                pct.style.fontSize = 17; Tight(pct); pct.style.height = 20; pct.style.color = Palette.Paper; pct.style.unityTextAlign = TextAnchor.MiddleCenter;
                if (titleFont) pct.style.unityFont = titleFont;
                var dots = new VisualElement { pickingMode = PickingMode.Ignore };
                dots.style.flexDirection = FlexDirection.Row;
                card.Add(name); card.Add(pct); card.Add(dots);
                if (v.seat.isPlayer) { card.style.borderBottomWidth = card.style.borderLeftWidth = card.style.borderRightWidth = 2; card.style.borderBottomColor = card.style.borderLeftColor = card.style.borderRightColor = Palette.Own; }
                row.Add(card);
                v.card = card; v.cardPct = pct; v.cardDots = dots;
                var edge = new VisualElement { pickingMode = PickingMode.Ignore };
                edge.style.position = Position.Absolute; edge.style.width = 40; edge.style.height = 40;
                edge.style.borderTopLeftRadius = edge.style.borderTopRightRadius = edge.style.borderBottomLeftRadius = edge.style.borderBottomRightRadius = 20;
                edge.style.backgroundColor = color; edge.style.borderTopWidth = edge.style.borderBottomWidth = edge.style.borderLeftWidth = edge.style.borderRightWidth = 3;
                edge.style.borderTopColor = edge.style.borderBottomColor = edge.style.borderLeftColor = edge.style.borderRightColor = Palette.Ink;
                edge.style.alignItems = Align.Center; edge.style.justifyContent = Justify.Center;
                var edgePct = new Label("") { pickingMode = PickingMode.Ignore };
                edgePct.style.fontSize = 12; edgePct.style.color = Palette.Paper;
                if (titleFont) edgePct.style.unityFont = titleFont;
                edge.Add(edgePct);
                edge.style.display = DisplayStyle.None;
                edges.Add(edge);
                v.edge = edge; v.edgePct = edgePct;
            }
        }

        /// <summary>Damage colour: paper → gold → orange → red as in the web view.</summary>
        static Color DamageColor(double dmg)
        {
            float k = Mathf.Clamp01((float)dmg / 150f);
            return k < 0.5f ? Color.Lerp(Palette.Paper, Palette.Accent, k * 2f) : Color.Lerp(Palette.Warn, Palette.Pusher, (k - 0.5f) * 2f);
        }

        void UpdateCards()
        {
            if (views.Count == 0 || views[0].card == null) return;
            // Dialogs (title, pause, result) lie under the HUD layer: the cards step aside.
            cardRow.style.display = hud.HasOverlay ? DisplayStyle.None : DisplayStyle.Flex;
            var panel = hud.Root.panel;
            for (int i = 0; i < views.Count; i++)
            {
                var v = views[i]; var b = sim.players[i];
                bool out_ = b.outAt >= 0 || sim.gone[i];
                int pct = Mathf.RoundToInt((float)b.dmg);
                v.cardPct.text = out_ ? "raus" : $"{pct} %";
                v.cardPct.style.color = out_ ? Palette.Stone2 : DamageColor(b.dmg);
                v.card.style.opacity = out_ ? 0.5f : 1f;
                if (v.cardDots.childCount != System.Math.Max(0, b.lives))
                {
                    v.cardDots.Clear();
                    for (int k = 0; k < b.lives; k++)
                    {
                        var dot = new VisualElement { pickingMode = PickingMode.Ignore };
                        dot.style.width = dot.style.height = 7; dot.style.marginLeft = dot.style.marginRight = 1.5f;
                        dot.style.borderTopLeftRadius = dot.style.borderTopRightRadius = dot.style.borderBottomLeftRadius = dot.style.borderBottomRightRadius = 3.5f;
                        dot.style.backgroundColor = Palette.Player(v.seat.slot);
                        v.cardDots.Add(dot);
                    }
                }
                // Outside the picture: a marker at the edge with the damage.
                bool inPlay = !out_ && b.respawnAt < 0;
                var sp = cam.WorldToViewportPoint(v.root.position);
                bool outside = inPlay && (sp.x < 0f || sp.x > 1f || sp.y < 0f || sp.y > 1f);
                v.edge.style.display = outside ? DisplayStyle.Flex : DisplayStyle.None;
                if (outside && panel != null)
                {
                    var p = RuntimePanelUtils.ScreenToPanel(panel, new Vector2(Mathf.Clamp(sp.x, 0.04f, 0.96f) * Screen.width, (1f - Mathf.Clamp(sp.y, 0.1f, 0.8f)) * Screen.height));
                    v.edge.style.left = p.x - 20; v.edge.style.top = p.y - 20;
                    v.edgePct.text = $"{pct}";
                }
            }
        }
    }
}
