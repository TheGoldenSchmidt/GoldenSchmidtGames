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
            public CombatPose blend;
            public bool linked, secondJump;
            public string reaction;
            public double blockedAt, reactAt, contactAt, takeOff, landing;
            public FightMotion swing;
            public float swingWeight, aim;
            public string propKind = "", lastAct = "";
            public double lastActAt = -1, lastHitUntil, prevX, prevY, curX, curY;
            public Vector2 offset;
            public float yaw, spin;
            public bool wasGround = true, shown = true;
            public int airJumps = 1;
            /// <summary>Faction looks: out of sight in a step, hit circles already flared of the move started at <c>flaredAt</c>, the Schattenkette.</summary>
            public bool vanished; public int flares; public double flaredAt = -1; public Transform chain;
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

        static Dictionary<string, FightMotion> motions;
        static Dictionary<string, FightMotion> Motions => motions ??= JsonUtility.FromJson<FightMotion.Catalog>(
            Resources.Load<TextAsset>("GSG/FightMotion").text).Bind(CombatClips.All);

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
                v.blend = new CombatPose(v.figure, seat.figureId);
                v.figure.Changed += () => v.blend = new CombatPose(v.figure, seat.figureId);
                v.hand = v.figure.Hand;
                var color = Palette.Player(seat.slot);
                string faction = sim.players[views.Count].faction;
                var glow = faction == "garde" ? Palette.Door : Light(faction);
                v.shieldRing = Part(v.root, "Schild", ring, Toon(Palette.Seesaw, 0f, 0f, Palette.Seesaw * 1.3f), Vector3.zero, Vector3.one, false).transform;
                v.chargeRing = Part(v.root, "Aufladen", ring, Toon(glow, 0f, 0f, glow * 1.6f), Vector3.zero, Vector3.one, false).transform;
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
                ResetPose(v, b);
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

        // ---- frame ------------------------------------------------------------------------------

        void Draw(float dt, float alpha)
        {
            double now = sim.time;
            double poseTime = now + (trainingPaused || phase != Phase.Play ? 0 : alpha * FightSim.StepMs);
            for (int i = 0; i < views.Count; i++)
            {
                var v = views[i]; var b = sim.players[i];
                v.curX = b.x; v.curY = b.y;
                bool inPlay = b.outAt < 0 && b.respawnAt < 0 && !sim.gone[i];
                if (!inPlay)
                {
                    if (v.shown) { v.figure.gameObject.SetActive(false); v.marker.gameObject.SetActive(false); v.shieldRing.gameObject.SetActive(false); v.chargeRing.gameObject.SetActive(false); v.shown = false; }
                    if (v.chain) v.chain.gameObject.SetActive(false);
                    v.prevX = v.curX; v.prevY = v.curY;
                    continue;
                }
                if (!v.shown)
                {
                    v.figure.gameObject.SetActive(true); v.marker.gameObject.SetActive(true); v.shown = true;
                    v.prevX = v.curX; v.prevY = v.curY; v.offset = Vector2.zero;
                    ResetPose(v, b);
                    Fx.Dust(W(b.x, b.y), Palette.Paper, 14);
                }
                // Between two rules steps; online plus the fading correction of the last snapshot.
                double x = CombatKit.TrainingPosition(v.prevX, v.curX, alpha, trainingPaused);
                double y = CombatKit.TrainingPosition(v.prevY, v.curY, alpha, trainingPaused);
                if (training) hitView?.Follow(ids[i], (float)(x - b.x), (float)(y - b.y));
                v.offset *= Mathf.Exp(-14f * dt);
                var pos = W(x, y + Half) + (Vector3)v.offset;
                if (b.ledge != 0) pos = ClimbPosition(b, poseTime);
                else if (v.lastAct == "climb" && b.ground >= 0)
                {
                    v.prevX = b.x; v.prevY = b.y; v.offset = Vector2.zero;
                    pos = W(b.x, b.y + Half);
                }
                // Hit stop: the figure holds while the rules run on, then catches up over CatchUp seconds.
                float since = trainingPaused ? CatchUp : Time.unscaledTime - v.stopUntil;
                if (since < 0f) { v.root.position = v.holdPos; v.figure.Pause(); }
                else
                {
                    v.figure.Resume();
                    v.root.position = since < CatchUp ? Vector3.Lerp(v.holdPos, pos, since / CatchUp) : pos;
                    Animate(v, b, poseTime, dt);
                    if (trainingPaused) v.figure.Pause();
                }
                v.blend.Restore();
                bool pickingUp = b.act == "pickup" && poseTime - b.actAt < Motions["pickup"].ContactMs;
                SetProp(v, pickingUp ? "" : b.weapon, b.act, b.ledge != 0);
                if (since >= 0f && b.weapon == "blaster") Aim(v, b, sim.inputs[i]);
                // Shield ring shrinks with the shield; charge ring grows while charging.
                bool block = FightSim.IsGuard(b.act) || (b.act == "parry" && now - b.actAt < 160);
                v.shieldRing.localPosition = Vector3.up * (b.act == "blockLow" ? -.32f : .32f);
                v.shieldRing.gameObject.SetActive(block);
                if (block) v.shieldRing.localScale = Vector3.one * (0.35f + 0.4f * (float)(b.shield / FightSim.ShieldMax));
                bool charging = b.act == "charge";
                var box = Burst(b, now, out float wave);
                bool burst = box != null, flat = burst && FightSim.Moves[b.act].guard == "low";
                v.chargeRing.gameObject.SetActive(charging || burst);
                if (charging || burst)
                {
                    v.chargeRing.localPosition = burst ? new Vector3((float)(b.face * box.x), (float)box.y - Half, 0f) : Vector3.zero;
                    v.chargeRing.localRotation = flat ? Quaternion.identity : Quaternion.Euler(90f, 0f, 0f);
                    if (burst) v.chargeRing.localScale = Vector3.one * (float)box.r * (Fx.Reduced ? 1f : .45f + .55f * wave);
                }
                if (charging)
                {
                    float k = Mathf.Clamp01((float)((now - b.actAt) / FightSim.ChargeMax));
                    v.chargeRing.localScale = Vector3.one * (0.4f + 0.7f * k) * (1f + (Fx.Reduced ? 0f : Mathf.Sin(Time.time * 30f) * 0.04f));
                    if (Random.value < dt * 12f) Fx.Glow(v.root.position, b.faction == "garde" ? Palette.Door : Light(b.faction), 1);
                }
                DrawFaction(v, b, now);
                // Invulnerable (return, ledge, rolls): blinking, or a steady gold marker with reduced motion.
                bool inv = FightSim.Invulnerable(b, now);
                v.figure.SetVisible(!v.vanished && (!inv || trainingPaused || Fx.Reduced || Mathf.Repeat(Time.time * 10f, 1f) > 0.35f));
                v.marker.localScale = new Vector3(0.18f, 0.24f, 0.18f) * (inv && Fx.Reduced ? 1.4f : 1f);
            }
            DrawItems(dt);
            DrawShots(dt);
            DrawCamera(dt);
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
                        case "glut":
                        case "walze":
                            float wide = 2f * (float)FightSim.Shots[shot.kind].r;
                            Prim(PrimitiveType.Sphere, root, Palette.Hot, Vector3.zero, Vector3.one * wide, 0f).GetComponent<Renderer>().sharedMaterial = Toon(Palette.KombatFire, 0f, 0f, Palette.KombatEmber * 1.6f);
                            Prim(PrimitiveType.Sphere, root, Palette.Accent, new Vector3(0f, 0f, -.12f * wide), Vector3.one * wide * .78f, 0f).GetComponent<Renderer>().sharedMaterial = Toon(Palette.LavaGlow, 0f, 0f, Palette.LavaGlow * 2f);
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
                else if (shot.kind is "glut" or "walze")
                {
                    bool big = shot.kind == "walze";
                    if (!Fx.Reduced) t.t.localScale = Vector3.one * (1f + .08f * Mathf.Sin(Time.time * 34f + shot.id));
                    if (Random.value < dt * (big ? 60f : 34f)) Fx.Glow(t.t.position - Vector3.right * System.Math.Sign(shot.vx) * (big ? .7f : .3f), Palette.KombatEmber, big ? 3 : 1);
                    if (big && Random.value < dt * 20f) Fx.Dust(t.t.position, Palette.KombatFireGlow, 1);
                }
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
                    Sfx.Play("burst"); Sfx.Play("rumble", 0.5f, 1.2f); Shake(0.45f);
                }
                else if (t.kind is "glut" or "walze")
                {
                    bool big = t.kind == "walze";
                    Fx.Sparks(at, Palette.KombatEmber, big ? 30 : 14); Fx.Glow(at, Palette.LavaGlow, big ? 20 : 8);
                    Sfx.Play("burst", big ? .8f : .5f, big ? .9f : 1.3f); if (big) Shake(.2f);
                }
                else if (t.kind == "fireball") { Fx.Sparks(at, Palette.LavaGlow, 14); Sfx.Play("burst", 0.5f, 1.3f); }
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
        const float CamTop = 0.19f, CamBottom = 0.26f;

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
            // Follow knockback promptly. Ease back in more slowly once the fighter returns.
            bool opening = height > camHeight;
            float k = 1f - Mathf.Exp(-(opening ? 6f : 3.5f) * Time.unscaledDeltaTime);
            camPos = Vector3.Lerp(camPos, target, k);
            camHeight = Mathf.Lerp(camHeight, height, 1f - Mathf.Exp(-(opening ? 7f : 2.5f) * Time.unscaledDeltaTime));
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

        VisualElement cardRow, readout, gauge, fill;
        Label moveLabel, special;

        void BuildReadout()
        {
            special = hud.Root.Q("btn-b")?.Q<Label>();
            readout = new VisualElement { pickingMode = PickingMode.Ignore };
            readout.style.position = Position.Absolute;
            readout.style.left = 10; readout.style.top = 52;
            readout.style.backgroundColor = Palette.Glass;
            readout.style.borderTopLeftRadius = readout.style.borderTopRightRadius =
                readout.style.borderBottomLeftRadius = readout.style.borderBottomRightRadius = 10;
            readout.style.paddingLeft = readout.style.paddingRight = 10;
            readout.style.paddingTop = readout.style.paddingBottom = 5;
            moveLabel = new Label { pickingMode = PickingMode.Ignore };
            Tight(moveLabel);
            moveLabel.style.color = Palette.Paper;
            moveLabel.style.fontSize = 13;
            moveLabel.style.unityFontStyleAndWeight = FontStyle.Bold;
            moveLabel.style.unityTextAlign = TextAnchor.MiddleCenter;
            gauge = new VisualElement { pickingMode = PickingMode.Ignore };
            gauge.style.height = 5; gauge.style.marginTop = 3; gauge.style.minWidth = 100;
            gauge.style.backgroundColor = Palette.Ink;
            fill = new VisualElement { pickingMode = PickingMode.Ignore };
            fill.style.height = Length.Percent(100);
            var half = new VisualElement { pickingMode = PickingMode.Ignore };
            half.style.position = Position.Absolute; half.style.left = Length.Percent(50);
            half.style.width = 2; half.style.top = -1; half.style.bottom = -1;
            half.style.backgroundColor = Palette.Paper;
            gauge.Add(fill); gauge.Add(half);
            readout.Add(moveLabel); readout.Add(gauge);
            readout.style.display = DisplayStyle.None;
            hud.Root.Add(readout);
        }

        void UpdateReadout(Brawler own)
        {
            bool visible = own != null && ControlsVisible && !hud.HasOverlay && own.respawnAt < 0 && !sim.done;
            bool charging = visible && own.act == "charge";
            int hits = visible ? combo.Visible(sim.time) : 0;
            readout.style.display = charging || hits > 0 ? DisplayStyle.Flex : DisplayStyle.None;
            gauge.style.display = charging ? DisplayStyle.Flex : DisplayStyle.None;
            string button = own != null && own.act == FightSim.Acts[own.faction]["full"] ? Short[own.act] : "Spezial";
            if (charging)
            {
                var input = StickInput();
                int dir = FightSim.StickDir(input.x, input.y);
                double power = System.Math.Clamp((sim.time - own.actAt) / FightSim.ChargeMax, 0, 1);
                string act = FightSim.ChargedMove(own, dir, power);
                bool left = dir == 1 ? input.x < 0 : own.face < 0;
                moveLabel.text = SpecialName(act, left);
                if (act != "" && Short.TryGetValue(act, out var brief)) button = brief;
                fill.style.width = Length.Percent((float)power * 100);
                fill.style.backgroundColor = power >= .5 ? Palette.Accent : Palette.Seesaw;
            }
            else if (hits > 0) moveLabel.text = $"{hits}er-Kombo";
            if (special != null) special.text = button;
        }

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
                edge.style.backgroundColor = Palette.Ink; edge.style.borderTopWidth = edge.style.borderBottomWidth = edge.style.borderLeftWidth = edge.style.borderRightWidth = 3;
                edge.style.borderTopColor = edge.style.borderBottomColor = edge.style.borderLeftColor = edge.style.borderRightColor = color;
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

        readonly Vector2[] edgePoints = new Vector2[6];

        // Keep the cards, timer and thumb controls clear, including simultaneous ring-outs.
        Vector2 EdgePoint(Vector2 point, int count)
        {
            float w = hud.Root.layout.width, h = hud.Root.layout.height;
            if (!(w > 0 && h > 0)) return point;
            bool side = point.x < 0 || point.x > w;
            float x = Mathf.Clamp(point.x, 23, w - 23);
            float y = Mathf.Clamp(point.y, 82, h * (side ? .48f : .69f));
            var pos = new Vector2(x, y);
            for (int i = 0; i < count; i++)
            {
                if ((edgePoints[i] - pos).sqrMagnitude >= 40 * 40) continue;
                pos.x += x < w * .5f ? 41 : -41;
                i = -1;
            }
            return pos;
        }

        void UpdateCards()
        {
            if (views.Count == 0 || views[0].card == null) return;
            // Dialogs (title, pause, result) lie under the HUD layer: the cards step aside.
            cardRow.style.display = hud.HasOverlay ? DisplayStyle.None : DisplayStyle.Flex;
            var panel = hud.Root.panel;
            int edges = 0;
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
                bool outside = inPlay && !hud.HasOverlay && (sp.x < 0f || sp.x > 1f || sp.y < 0f || sp.y > 1f);
                v.edge.style.display = outside ? DisplayStyle.Flex : DisplayStyle.None;
                if (outside && panel != null)
                {
                    var screen = new Vector2(sp.x * Screen.width, (1f - sp.y) * Screen.height);
                    var p = EdgePoint(RuntimePanelUtils.ScreenToPanel(panel, screen), edges);
                    edgePoints[edges++] = p;
                    v.edge.style.left = p.x - 20; v.edge.style.top = p.y - 20;
                    v.edgePct.text = $"{pct}%";
                }
            }
        }
    }
}
