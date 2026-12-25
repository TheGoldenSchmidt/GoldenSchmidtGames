using System.Collections.Generic;
using System.Linq;
using UnityEngine;
using static GSG.Kit;

namespace GSG.Kombat
{
    /// <summary>
    /// "Brennender Luftkuss", the fatality of the Flammenteufel: a great cloud drifts over, a burning kiss flies after it,
    /// the cloud goes up, the loser burns down to the bones, which look at themselves and fall apart. The winner plays the
    /// clip kissStrike of the own fight file, the loser a chain of shared clips, so every figure can lose this way. A
    /// function of the time of the rules; reduced motion shows the end picture at once.
    /// </summary>
    public partial class KombatGame
    {
        const float KissApart = 2.05f, KissEnd = 8.1f, KissFrom = .533f, KissUntil = .933f, KissSent = 2.067f, KissLit = 2.533f, KissBones = 3.933f, KissFalls = 5.033f;
        const double KissMs = 6800;
        KissScene kiss;

        /// <summary>The running scene (from the input to the result), null outside it.</summary>
        KissScene Kissing()
        {
            if (sim.phase is not ("fatality" or "end") || sim.loser == null || sim.Finisher()?.id != "luftkuss") { EndKiss(); return null; }
            if (kiss != null && kiss.run != null) return kiss;
            int w = Seat(sim.winner), l = Seat(sim.loser);
            if (w < 0 || l < 0 || sim.gone[w] || sim.gone[l]) return null;
            kiss ??= new KissScene(this);
            kiss.Begin(views[w], views[l], w, l);
            return kiss;
        }
        void EndKiss() { if (kiss?.run != null) kiss.Rest(); }

        float KissTime(double now) => Fx.Reduced ? KissEnd : Mathf.Min(KissEnd, Sec(now - sim.phaseAt + (sim.phase == "end" ? KissMs : 0)));

        /// <summary>One of the two in the scene, in place of the usual drawing.</summary>
        void DrawKiss(KissScene s, View v, double now, float dt)
        {
            float t = KissTime(now); bool winner = v == s.winner;
            v.offset = Vector2.zero; v.sink = 0f; v.stopUntil = -1; v.wasGround = true; v.lastAct = sim.players[views.IndexOf(v)].act;
            v.root.position = W(Mathf.Lerp(winner ? s.fromBy : s.fromOn, winner ? s.x : s.x + s.face * KissApart, Fx.Reduced ? 1f : Smooth(t / .38f)), Half);
            float yaw = (winner ? s.face : -s.face) * 90f; v.yaw = Fx.Reduced ? yaw : Mathf.MoveTowardsAngle(v.yaw, yaw, 500f * dt);
            v.root.rotation = Quaternion.Euler(0f, v.yaw + (winner && s.face < 0 ? -2f * s.turned * Smooth((t - KissFalls - .3f) / .55f) : 0f), 0f);
            v.blend.Restore(); v.figure.Resume(); v.blend.ClearContact(); v.blend.Fist(false);
            if (winner) { if (!s.started && !Fx.Reduced) v.blend.Begin(0, 160); s.started = true; v.blend.Sample(t * 1000); v.figure.Sample(s.strike, Mathf.Min(.999f, t * 1000f / (float)KissMs)); }
            else
            {
                var (clip, phase, cut, blend) = s.Suffer(t);
                if (s.cut != cut) { s.cut = cut; if (!Fx.Reduced) v.blend.Begin(t * 1000, blend); }
                v.blend.Sample(t * 1000); v.figure.Sample(CombatClips.All[clip].State, phase);
                SetHidden(v, t >= KissBones);
            }
            v.figure.Tick(Vector3.zero, dt);
            v.shield?.Hide(); v.stars.gameObject.SetActive(false);
            if (v.marker) v.marker.gameObject.SetActive(winner);
            v.ring.gameObject.SetActive(winner); v.ring.position = new Vector3(v.root.position.x, .02f, 0f);
        }

        sealed class KissScene : UltiSet
        {
            struct Lick { public Puff puff; public int limb; public float share; public bool near; }
            public View winner, loser; public int face; public float x, fromBy, fromOn, turned; public string strike; public bool started; public int cut = -1;
            readonly List<Lick> licks = new(); readonly List<Puff> gas = new(), fire = new(), kissed = new(), soot = new(), embers = new(); readonly Transform heart; readonly Coat coat = new(); Skeleton bones; bool built, let;
            Vector3 tip, touch = new(0f, 1.34f, KissApart * .5f);

            public KissScene(KombatGame game) : base(game, "Fatality Luftkuss")
            {
                Vector2 Curve(Vector2 a, Vector2 b, Vector2 c, Vector2 d, float u) { float k = 1f - u; return a * (k * k * k) + b * (3f * k * k * u) + c * (3f * k * u * u) + d * (u * u * u); }
                Vector2 P(float px, float py) => new(px, py); var outline = new List<Vector2>();
                foreach (var (a, b, c, d) in new[] { (P(0f, -1f), P(.35f, -.62f), P(1.15f, -.18f), P(1.08f, .42f)), (P(1.08f, .42f), P(1.02f, .95f), P(.28f, 1.08f), P(0f, .52f)), (P(0f, .52f), P(-.28f, 1.08f), P(-1.02f, .95f), P(-1.08f, .42f)), (P(-1.08f, .42f), P(-1.15f, -.18f), P(-.35f, -.62f), P(0f, -1f)) })
                    for (int i = 0; i < 9; i++) outline.Add(Curve(a, b, c, d, i / 9f));
                var shape = outline.ToArray(); heart = new GameObject("Kuss").transform;
                Part(heart, "Herz", Plates.Slab(shape, .5f, .14f, true), Toon(Palette.Hex("#ff2d55"), 0f, .4f, Palette.Hex("#ff2038") * 1.5f), Vector3.zero, null, false); Part(heart, "Kern", Plates.Slab(shape, .62f, .1f, true), Toon(Palette.Hex("#ffe2a8"), 0f, 0f, Palette.Hex("#ffd890") * 1.4f), Vector3.zero, new Vector3(.55f, .55f, 1f), false);
                heart.gameObject.SetActive(false);

                Vector3 body = V(0f, 1.05f, KissApart), foot = V(0f, .06f, KissApart); Color hot = FireLight, ember = FireInk;
                Fire(gas, new PuffLook(Ramp.Gas, 0f, .72f)); Fire(soot, PuffLook.Smoke.Pushed(-.6f)); Fire(fire, PuffLook.Flame); Fire(kissed, PuffLook.Kiss.Pushed(-.12f));
                Flash(KissLit, touch, FireLight, 1.8f); Flash(KissLit + .07f, body, hot, 4.2f, .26f); Shock(KissLit + .06f, 2f, ember, .42f);
                Sparks(KissLit + .05f, body, 130, 3.2f, 2.6f, 1.1f, .017f); Sparks(KissBones, body, 40, 1f, 1.8f, .9f); Sparks(KissFalls + .3f, V(0f, .1f, KissApart), 36, 1.1f, 1.9f, .7f);
                Cue(KissFrom, () => { Sfx.Play("splash", .9f, .45f); g.Shake(.25f); }); Cue(KissFrom + .2f, () => Sfx.Play("whoosh", .7f, .5f)); Cue(KissSent - .4f, () => Sfx.Play("crack", .5f, 1.6f)); Cue(KissSent, () => Sfx.Play("chime", .8f, 1.3f));
                Cue(KissLit, () => { Sfx.Play("rumble", 1f, .5f); Sfx.Play("break", .8f, .5f); Sfx.Play("whoosh", 1f, .45f); g.Shake(1.2f); }); Cue(KissLit + .7f, () => Sfx.Play("rumble", .6f, .8f)); Cue(KissBones, () => Sfx.Play("crack", .8f, 1.2f)); Cue(KissBones + .56f, () => Sfx.Play("tick", .8f, .7f));
                Cue(KissFalls + .2f, () => { Sfx.Play("crack", 1f, 1.1f); Sfx.Play("thud", .7f, 1.3f); g.Shake(.35f); }); Cue(KissFalls + .5f, () => Sfx.Play("thud", .6f, 1.5f));
            }

            /// <summary>Stage for this pair: the winner a good two metres away, both within the arena; the clip is read once for the places the cloud and the kiss come from.</summary>
            public void Begin(View by, View on, int w, int l)
            {
                winner = by; loser = on; started = false; cut = -1; let = false; fromBy = by.root.position.x; fromOn = on.root.position.x; face = fromOn >= fromBy ? 1 : -1;
                run = new UltiRun { plan = new KombatUlti { act = "luftkuss", faction = "flammen", length = KissEnd * 1000 }, by = w, on = l, face = face, seed = ++g.specialSeed };
                float edge = (float)KombatSim.HalfW, low = (float)KombatSim.ArenaX0 + edge, high = (float)KombatSim.ArenaX1 - edge, middle = (fromBy + fromOn) / 2f; x = middle - face * KissApart / 2f; x = Mathf.Clamp(x, low + (face < 0 ? KissApart : 0f), high - (face > 0 ? KissApart : 0f));
                strike = by.figure.Has("k_kissStrike") ? "k_kissStrike" : "k_spellShoot"; run.baseX = x;
                by.blend.Cancel(); by.figure.Resume(); by.root.SetPositionAndRotation(W(x, Half), Quaternion.Euler(0f, face * 90f, 0f)); Place(x, face); var j = g.JointsOf(by); var back = to.inverse;
                Vector3 At(float t, bool palm) { by.figure.Sample(strike, Mathf.Min(.999f, t * 1000f / (float)KissMs)); if (by.figure.animator) by.figure.animator.Update(0f); return back.MultiplyPoint3x4(palm ? j.Palm(1) : j.hips ? j.hips.position : by.root.position); }
                Build(At);
                At(6.7f, false); if (j.upperArm[0] && j.upperArm[1]) { var ahead = Vector3.Cross(j.upperArm[1].position - j.upperArm[0].position, Vector3.up); ahead.y = 0f; turned = Vector3.SignedAngle(by.root.forward, ahead, Vector3.up); }
                At(0f, false); by.root.position = W(fromBy, Half); by.root.rotation = Quaternion.Euler(0f, by.yaw, 0f);
            }

            void Build(System.Func<float, bool, Vector3> her)
            {
                gas.Clear(); fire.Clear(); kissed.Clear(); soot.Clear(); licks.Clear();
                var dice = Plates.Dice(201); float Wob(float k) => (dice() - .5f) * 2f * k; float stand = KissApart;
                // The cloud: a burst with every shake, wide and thick around the loser when it has arrived. Every puff goes up in flames when the fire gets there.
                for (int i = 0; i < 104; i++)
                {
                    float t = KissFrom + (KissUntil - KissFrom) * i / 104f, far = Mathf.Pow(dice(), .6f), life = .95f + .75f * dice(); Vector3 seat = her(t, false) + V(Wob(.05f), .02f + Wob(.04f), .19f), rest = V(Wob(.30f + .18f * far), .55f + 1.05f * dice() + .1f * far, Mathf.Lerp(touch.z, stand + .42f, far));
                    float size = .25f + .13f * far * dice(), goes = KissLit + (rest - touch).magnitude / 6.5f; var p = Puffs.Of(t, life, seat, (rest - seat) * (2f / life), size, 0f, .8f, 1f, 1.75f, dice()); p.until = goes; gas.Add(p);
                    if (i % 5 < 4) fire.Add(Puffs.Of(goes, .36f + .24f * dice(), rest, (rest - touch).normalized * 1.7f + V(Wob(.8f), .9f + dice(), Wob(.8f)), size * 1.35f, .35f, 1.05f, 1.2f, 1.6f, dice()));
                }
                for (int i = 0; i < 40; i++) { float t = KissFrom + (KissUntil - KissFrom) * i / 40f; gas.Add(Puffs.Of(t, .5f, her(t, false) + V(Wob(.04f), .02f + Wob(.03f), .17f), V(Wob(.5f), .2f + Wob(.4f), 2.2f + 1.2f * dice()), .10f, 0f, .8f, 1f, 2f, dice())); }
                // The kiss: a flame on the fingertips, then a heart of fire that sails into the cloud.
                tip = her(KissSent, true) + V(0f, .05f, .08f);
                for (int i = 0; i < 30; i++) { float t = KissSent - .42f + .42f * i / 30f; kissed.Add(Puffs.Of(t, .24f, her(t, true) + V(Wob(.012f), .045f, Wob(.012f)), V(Wob(.1f), .25f, Wob(.1f)), .05f + .02f * i / 30f, .12f, 1.1f, 1.7f, 1f, dice())); }
                for (int i = 0; i < 64; i++) { float t = KissSent + (KissLit - KissSent) * (i + dice()) / 64f; kissed.Add(Puffs.Of(t, .26f + .12f * dice(), Flight(t) + V(Wob(.05f), Wob(.05f), Wob(.04f)), V(Wob(.3f), .35f + .3f * dice(), -.5f * dice()), .095f, .14f, 1.05f, 1.6f, 1f, dice())); }
                // The blast, then the body as a torch: flames shed from the limbs wherever they are; little ones live on on the bones and in the heap.
                fire.AddRange(Puffs.Burst(KissLit + .06f, V(0f, 1.05f, stand), 80, 4.6f, .32f, .46f, 1f, 202, default, .1f, .5f, .95f, 1.6f, 1.35f, .3f)); fire.AddRange(Puffs.Ring(KissLit + .06f, V(0f, .08f, stand), 54, 4.2f, .2f, .55f, 203, .2f, .5f));
                for (int i = 0; i < 380; i++)
                {
                    float u = i / 380f, t = KissLit + .08f + (KissBones + .12f - KissLit) * u, big = u < .75f ? 1f : 1f - (u - .75f) * 2.4f; bool near = i % 3 == 0;
                    licks.Add(new Lick { limb = (int)(dice() * 6.99f), share = dice(), near = near, puff = Puffs.Of(t, (near ? .26f : .42f) + .22f * dice(), V(Wob(.09f), Wob(.06f), Wob(.09f)), V(Wob(.35f), 1.1f + .8f * dice(), Wob(.35f)), (near ? .06f + .05f * dice() : .15f + .11f * dice()) * big, .42f, near ? .85f : .95f, near ? 1.9f : 1.5f, near ? 1f : 1.25f, dice()) });
                }
                for (int i = 0; i < 46; i++) licks.Add(new Lick { limb = (int)(dice() * 6.99f), share = dice(), near = true, puff = Puffs.Of(KissBones + .1f + (KissFalls - KissBones) * i / 46f, .3f, V(Wob(.03f), 0f, Wob(.03f)), V(0f, .5f, 0f), .055f + .03f * dice(), .15f, .85f, 1.7f, 1f, dice()) });
                for (int i = 0; i < 70; i++) { float a = dice() * 6.283f, r = .30f * Mathf.Sqrt(dice()); fire.Add(Puffs.Of(KissFalls + .35f + (KissEnd - KissFalls - .35f) * i / 70f, .42f, V(Mathf.Cos(a) * r, .03f, stand + Mathf.Sin(a) * r), V(0f, .5f, 0f), .06f + .05f * dice(), .16f, .82f, 1.7f, 1f, dice())); }
                for (int i = 0; i < 26; i++) soot.Add(Puffs.Of(KissLit + .22f + (KissBones - KissLit) * i / 26f, 1.1f + .5f * dice(), V(Wob(.25f), 1.5f + Wob(.2f), stand + Wob(.25f)), V(Wob(.4f), 1f, Wob(.4f)), .26f + .12f * dice(), .5f, .8f, 1f, 2f, dice()));
                for (int i = 0; i < 22; i++) { float t = KissBones + (KissEnd - KissBones) * i / 22f; soot.Add(Puffs.Of(t, 1.2f, V(Wob(.2f), t > KissFalls + .25f ? .15f : 1.55f, stand + Wob(.2f)), V(Wob(.15f), .5f, Wob(.15f)), .09f, .5f, .8f, 1f, 2.4f, dice())); }
            }

            Vector3 Flight(float t) { float u = Mathf.Clamp01((t - KissSent) / (KissLit - KissSent)); return Vector3.Lerp(tip, touch, u) + V(0f, .10f * Mathf.Sin(u * Mathf.PI) + (Fx.Reduced ? 0f : .03f * Mathf.Sin(u * 14f)), 0f); }

            /// <summary>What the loser shows: reels in the cloud, staggers in the fire, stands still as bones.</summary>
            public (string clip, float phase, int cut, double blend) Suffer(float t)
            {
                static float Round(float x, float span) => Mathf.Repeat(x, span) / span;
                if (t < KissLit) return ("dizzy", Round(t, 1.5f), 0, 160);
                if (t < KissLit + .34f) return ("hit", Mathf.Lerp(.05f, .34f, (t - KissLit) / .34f), 1, 40);
                if (t < KissBones - .15f) return ("dizzy", Round(t - KissLit, .8f), 2, 160);
                return ("fightIdle", Round(t, 2.4f), 3, 220);
            }

            protected override (float k, float z, float y) Trunk(float t) => (0f, KissApart, 1f);
            public override void Limbs(bool attacker, float t)
            {
                if (attacker || t >= KissFalls) return;
                float choke = Span(t, KissUntil + .3f, KissUntil + .7f, KissLit - .02f, KissLit + .04f), flail = Span(t, KissLit + .1f, KissLit + .3f, KissBones - .5f, KissBones - .1f), look = Span(t, KissBones, KissBones + .25f, KissBones + .62f, KissBones + .85f);
                for (int s = -1; s <= 1; s += 2)
                {
                    int side = Side(false, s); float w = Mathf.Sin(t * 16f + s * 1.3f);
                    // Hands before the mouth, arms in the air, then a long look at the own bones.
                    if (choke > 0f) Arm(on, side, Way(s * .35f, -.75f, -.6f), Way(-s * .30f, 1f, -.28f), choke * .85f);
                    if (flail > 0f) Arm(on, side, Way(s * .8f, .55f + .3f * w, .25f * w), Way(s * .25f + .25f * w, 1f, .35f * w), flail);
                    if (look > 0f) Arm(on, side, Way(s * .3f, -.7f, -.6f), Way(s * .05f, .25f + .05f * w, -1f), look);
                }
                if (look > 0f) Aim(on.neck, on.head, Way(0f, .8f, -.62f), look * .8f);
            }

            protected override void Live(float t)
            {
                bool flying = t >= KissSent && t < KissLit; heart.gameObject.SetActive(flying);
                if (flying) { float u = (t - KissSent) / (KissLit - KissSent); heart.SetPositionAndRotation(World(Flight(t)) + Vector3.back * .15f, Quaternion.Euler(0f, Fx.Reduced ? 0f : 28f * Mathf.Sin(u * 9f), 0f)); heart.localScale = Vector3.one * ((.06f + .075f * Mathf.Min(1f, u * 3f)) * (Fx.Reduced ? 1f : 1f + .14f * Mathf.Sin(t * 38f))); }
                Limb(t);
                // The light of the fire on everything around, and the black ground.
                float shine = Course(new[] { KissSent - .4f, 0f, KissSent, .25f, KissLit - .01f, .4f, KissLit + .06f, 2.4f, KissLit + .3f, 1.4f, KissBones - .1f, 1.1f, KissBones + .25f, .3f, KissEnd, .2f }, t);
                g.brush.Spot(World(t < KissLit ? Flight(t) : V(.4f, 1.1f, KissApart)), 2.6f + shine, 2.6f + shine, Palette.Hex("#ff7a1e").linear * 1.3f, .22f * Mathf.Min(2f, shine), EffectBrush.Form.Light);
                float burnt = Mathf.Clamp01((t - KissLit - .1f) / .3f); if (burnt > 0f) g.brush.Flat(World(V(0f, .016f, KissApart)), 2f, 1.7f, new Color(.012f, .008f, .006f), .85f * burnt, EffectBrush.Form.Cloud, 7f);

                // Flesh to bones: the skeleton is there from the blast on, the holes in the body show it.
                float gone = t < KissLit + .46f ? 0f : Mathf.Min(1f, (t - KissLit - .46f) / (KissBones - KissLit - .46f));
                if (t >= KissLit && t < KissBones) coat.Wear(loser, Over(t, KissLit + .03f, KissLit + .5f), .8f + .6f * gone, gone * 1.05f); else coat.Off();
                if (t < KissLit + .46f) return;
                bones = Skeleton.For(loser.figure, bones); if (bones == null) return;
                bones.Jaw(Course(new[] { KissLit, .55f, KissBones - .1f, .5f, KissBones + .1f, .04f, KissBones + .5f, .04f, KissBones + .56f, .32f, KissFalls - .08f, .12f, KissFalls, .4f }, t));
                if (t < KissFalls) { bones.Follow(false, t < KissBones ? .045f : 0f); return; }
                if (!let) { let = true; bones.Release(); }
                bones.Fall(t - KissFalls);
            }

            /// <summary>The flames on the body, each on its limb wherever that is now.</summary>
            void Limb(float t)
            {
                if (t < KissLit || t > KissFalls + .3f) return;
                Vector3 Of(Transform bone, float up = 0f) => bone ? bone.position + Vector3.up * up : on.root.position; Vector3 hips = Of(on.hips), neck = Of(on.neck);
                var ends = new[] { (neck, Of(on.head, .1f)), (hips, neck), (hips, neck), (Of(on.upperArm[0]), Of(on.hand[0])), (Of(on.upperArm[1]), Of(on.hand[1])), (hips, Of(on.foot[0])), (hips, Of(on.foot[1])) };
                for (int i = 0; i < licks.Count; i += Fx.Reduced ? 2 : 1)
                {
                    var f = licks[i].puff; float age = (t - f.t) / f.life; if (age < 0f || age >= 1f) continue;
                    var (a, b) = ends[licks[i].limb]; var p = Vector3.Lerp(a, b, licks[i].share) + to.MultiplyVector(f.at + f.v * (f.life * (age - age * age / 2f))) + Vector3.up * (f.rise * age * age); var way = to.MultiplyVector(f.v * (1f - age)) + Vector3.up * (f.rise * 2f * age / f.life + .02f);
                    g.flames.One(p, way, f.size * (.6f + (f.grow - .6f) * Ease.OutCubic(age)), age, f.seed, f.big, f.heat, t, licks[i].near ? PuffLook.Flame : PuffLook.Flame.Pushed(-.45f));
                }
            }

            public override void Rest() { base.Rest(); coat.Off(); heart.gameObject.SetActive(false); if (loser != null && loser.figure) g.SetHidden(loser, false); run = null; }
        }

        void LateKiss()
        {
            if (kiss?.run == null) return;
            var s = kiss; float t = KissTime(sim.time);
            s.Place(s.x, s.face); s.Actors(s.winner, s.loser); s.Limbs(false, t); s.Draw(t);
        }
    }
}
