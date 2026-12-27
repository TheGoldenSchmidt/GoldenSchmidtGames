using System.Collections.Generic;
using System.Linq;
using UnityEngine;
using static GSG.Kit;

namespace GSG.Kombat
{
    /// <summary>
    /// What the ultis consist of besides the two bodies: the anvil and the sun hammer of the Goldene Garde, the shadows,
    /// blades and the great sickle of the Schattenklan, the lava claws of the Flammenteufel. Staging: KombatGame.Ulti.cs.
    /// </summary>
    public partial class KombatGame
    {
        static List<Puff> All(params IEnumerable<Puff>[] lists) => lists.SelectMany(l => l).ToList();

        /// <summary>
        /// Something long that is held in both hands and strikes `goal` at the given moments, whatever the arms of the figure
        /// are like. Sets it down (its length along +y, the striking face along +z) and gives its length and its tip.
        /// </summary>
        static (float far, Vector3 tip) Wield(Transform thing, Joints j, Vector3 ahead, Vector3 goal, float length, float t, float reach, params float[] hits)
        {
            Vector3 a = (j.Palm(0) + j.Palm(1)) / 2f, c = j.chest ? j.chest.position : j.root.position, d = (a - c).normalized; float near = 0f;
            foreach (float h in hits) near = Mathf.Max(near, 1f - Mathf.Abs(t - h) / reach);
            if (near > 0f) { float k = near * near * (3f - 2f * near); var way = goal - a; length = Mathf.Lerp(length, way.magnitude, k); d = Vector3.Lerp(d, way.normalized, k).normalized; }
            // The striking face: forwards while it is held up, downwards once it lies ahead.
            var face = Vector3.down * (1f - Mathf.Max(0f, d.y)) + ahead * Mathf.Max(0f, d.y); face -= d * Vector3.Dot(face, d);
            if (face.sqrMagnitude < 1e-6f) face = ahead;
            thing.SetPositionAndRotation(a, Quaternion.LookRotation(face.normalized, d));
            return (length, a + d * length);
        }

        // ---- Goldene Garde: Amboss der Sonne ---------------------------------------------------------------

        sealed class SunAnvil : UltiSet
        {
            const float Top = .60f, End = 3.2f;
            static readonly float[] Blows = { 1.5f, 2.06f };
            struct Chunk { public Transform box; public Vector3 home, v, axis; public float spin; }
            readonly Transform anvil, sign, hammer, head, shaft; readonly Material iron; readonly List<Chunk> chunks = new();
            readonly Crater first, last; readonly Trail band = new(); Xray xray;

            public SunAnvil(KombatGame game) : base(game, "Ulti Garde")
            {
                // The anvil, cut into the pieces it bursts into; the joints glow brighter with every blow.
                iron = Glowing(Palette.Hex("#4a3a2c"), Palette.Hex("#ff9a1e"), 3.4f, .2f, .15f, true);
                var bright = Toon(Palette.Hex("#ffa832"), 0f, .5f, Palette.Hex("#a84a06") * .5f);
                var shape = Plates.Outline(-.27f, 0f, .27f, 0f, .25f, .10f, .14f, .17f, .11f, .30f, .18f, .40f, .34f, .43f, .52f, .50f, .36f, .57f, -.30f, .57f, -.32f, .42f, -.16f, .39f, -.11f, .30f, -.14f, .17f, -.25f, .10f);
                anvil = new GameObject("Amboss").transform; anvil.SetParent(frame, false); anvil.localPosition = V(0f, 0f, Gap); var dice = Plates.Dice(71);
                foreach (var p in Plates.Shatter(shape, Plates.SeedsIn(shape, 13, 5), .010f))
                {
                    var m = Plates.Middle(p); var box = new GameObject("Stück").transform; box.SetParent(anvil, false); box.localPosition = V(0f, m.y, m.x);
                    Part(box, "Eisen", Plates.Slab(Plates.Moved(p, -m), .34f, .008f, true), iron, Vector3.zero).transform.localRotation = Rot(0f, -Mathf.PI / 2f, 0f);
                    float a = dice() * 6.283f;
                    chunks.Add(new Chunk { box = box, home = box.localPosition, v = V(Mathf.Cos(a) * (1.5f + 2f * dice()), 2.5f + 3.5f * dice(), Mathf.Sin(a) * (1.6f + 2.2f * dice())), axis = V(dice() - .5f, dice() - .5f, dice() - .5f).normalized, spin = 6f + 10f * dice() });
                }
                // On the side the camera sees: a golden sun, and a golden edge along the face of the anvil.
                sign = new GameObject("Zeichen").transform; sign.SetParent(anvil, false);
                var star = Enumerable.Range(0, 24).Select(i => { float a = i / 24f * Mathf.PI * 2f, r = i % 2 == 1 ? .062f : .105f; return new Vector2(Mathf.Cos(a) * r, Mathf.Sin(a) * r); }).ToArray();
                Part(sign, "Sonne", Plates.Slab(star, .02f, .004f), bright, V(-.18f, .47f, .04f), null, false).transform.localRotation = Rot(0f, -Mathf.PI / 2f, 0f);
                Prim(PrimitiveType.Cube, sign, Color.white, V(0f, .578f, .02f), V(.37f, .022f, .67f), 0f).GetComponent<Renderer>().sharedMaterial = bright;

                // The hammer: forged of light, larger for the last blow.
                hammer = new GameObject("Sonnenhammer").transform; head = new GameObject("Kopf").transform; head.SetParent(hammer, false);
                var light = Toon(Palette.Hex("#ff9226"), 0f, .4f, Palette.Hex("#d04a04") * .7f); var white = Toon(Palette.Hex("#fff0d0"), 0f, 0f, Palette.Hex("#ffd8a0") * 1.3f);
                Vector2[] Square(float w) => Plates.Outline(-w, -w, w, -w, w, w, -w, w);
                Part(head, "Block", Plates.Slab(Square(.125f), .38f, .035f, true), light, Vector3.zero, null, false);
                foreach (float z in new[] { -.21f, .21f }) Part(head, "Kappe", Plates.Slab(Square(.145f), .03f, .012f, true), white, V(0f, 0f, z), null, false);
                shaft = Part(hammer, "Stiel", Plates.Tube(.032f, .026f, 1f, default, 10, 1), light, Vector3.zero, null, false).transform; hammer.gameObject.SetActive(false);
                first = new Crater(null, 61); last = new Crater(null, 62);

                Vector3 top = V(0f, Top + .16f, Gap), chest = V(-.06f, 1.2f, Gap - .16f), foot = V(0f, .06f, Gap); Color sun = Lit("#ffd23e"), pale = Lit("#ffe39a"); var up = Vector3.up; var ahead = Vector3.forward;
                // Light runs together where the hammer forms.
                var gather = new List<Puff>();
                for (int i = 0; i < 70; i++)
                {
                    float a = dice() * 6.283f, h = dice() * 2f - .6f; bool late = i % 3 == 0; float r = late ? 1.1f : .7f; const float life = .34f; Vector3 around = V(Mathf.Cos(a) * r, h * r, Mathf.Sin(a) * r), middle = V(0f, late ? 1.5f : 1.95f, late ? -.1f : .1f);
                    gather.Add(Puffs.Of((late ? 2.3f : .98f) + .3f * dice(), life, middle + around, around * (-2f / life), .05f, 0f, 1f, 2.6f, .6f, dice()));
                }
                Fire(All(Puffs.Burst(0f, chest, 30, 3.6f, .15f, .28f, .8f, 401, ahead), Puffs.Burst(.4f, V(0f, 1.5f, Gap - .1f), 26, 3.4f, .15f, .3f, .7f, 402, up), gather, Puffs.Ring(.46f, foot, 26, 1.9f, .13f, .45f, 403),
                    Puffs.Burst(End, top, 130, 6.4f, .34f, .6f, 1f, 431, default, .06f, .35f), Puffs.Ring(End, foot, 80, 5.6f, .26f, .6f, 432, .3f, .5f), Puffs.Column(End, V(0f, .1f, Gap), 70, 8f, .3f, 433)), PuffLook.Sun);
                Fire(Puffs.Burst(End + .4f, V(0f, .9f, Gap), 26, 1.6f, .42f, 1.1f, 1f, 434, default, .25f, .8f, .95f, 2f), PuffLook.Smoke.Pushed(-.6f));
                Flash(0f, chest, sun, 1.9f, .2f); Flash(.86f, V(-.1f, Top, Gap), Lit("#ffc24a"), 1.7f); Shock(.86f, 1.2f, pale);
                for (int i = 0; i < Blows.Length; i++)
                {
                    float t = Blows[i];
                    Flash(t, top, Lit("#ffdf7a"), 2f + i * .4f, .09f); Fire(Puffs.Burst(t, top, 46 + 14 * i, 6f, .17f, .34f, 1f, 410 + i, default, .03f, .1f, .95f, 1.6f, 1.35f, .25f), PuffLook.Sun.Pushed(-.6f)); Sparks(t, top, 70, 3.6f, 1.9f, .7f); Shock(t, 1.7f, sun);
                }
                Flash(End, V(-.1f, .8f, Gap), pale, 4.4f, .22f); Sparks(End, top, 130, 5f, 3.4f, 1.1f, .018f); Shock(End, 3.4f, pale, .5f); Shock(End + .08f, 2.4f, Color.white, .4f);
                Spray(0f, V(0f, 1.4f, Gap - .1f), 8, V(0f, .5f, .8f), 1.6f); Spray(.86f, V(0f, Top + .1f, Gap), 10, V(0f, .6f, 0f), 1.7f); Spray(1.5f, top, 24, V(0f, .9f, .1f), 2.6f); Spray(2.06f, top, 34, V(0f, 1f, .1f), 3f, .9f, .024f); Spray(End, top, 54, V(0f, 1.1f, .3f), 4.2f, 1f, .028f);
                Cue(.02f, () => g.Shake(.35f)); Cue(.44f, () => { Sfx.Play("rumble", .9f, .8f); Sfx.Play("break", .8f, .7f); g.Shake(.5f); }); Cue(.86f, () => { Sfx.Play("smash", .9f, .85f); g.Shake(.5f); }); Cue(1.05f, () => Sfx.Play("gold", .9f, .7f));
                for (int i = 0; i < 2; i++) { int n = i; Cue(Blows[i], () => { Sfx.Play("anvil", 1f, 1f - .1f * n); Sfx.Play("smash", .9f, .8f); g.Shake(.8f); }); }
                Cue(2.5f, () => Sfx.Play("heave", 1f, .55f)); Cue(End, () => { Sfx.Play("ko", 1f, .9f); Sfx.Play("anvil", 1f, .75f); Sfx.Play("gold", .8f, .6f); g.Shake(1.2f); });
            }
            /// <summary>Light of the sun; the grading of the arena would turn it to lemon.</summary>
            static Color Lit(string hex) => Palette.Hex(hex).linear * new Color(1.6f, .84f, .42f);

            protected override (float k, float z, float y) Trunk(float t)
            {
                float hop = 0f; foreach (float h in new[] { Blows[0], Blows[1], .86f }) hop += Mathf.Max(0f, Mathf.Sin(Mathf.Clamp01((t - h) / .2f) * Mathf.PI));
                return (Span(t, .70f, .86f, End - .01f, End), Gap, Top + .13f + .07f * hop);
            }

            public override void Limbs(bool attacker, float t)
            {
                float k = attacker ? 0f : Span(t, .82f, .98f, End - .02f, End), kick = 0f;
                if (k <= 0f) return;
                foreach (float h in Blows) kick = Mathf.Max(kick, 1f - Mathf.Abs(t - h - .05f) / .11f);
                // Over the edges of the anvil the limbs hang down; every blow throws them up.
                for (int s = -1; s <= 1; s += 2)
                {
                    Arm(on, Side(false, s), Way(s * .75f, Mathf.Lerp(-.75f, .7f, kick), .55f), Way(s * .25f, Mathf.Lerp(-1f, .9f, kick), .2f), k * .92f);
                    Leg(on, Side(false, s), Way(s * .22f, Mathf.Lerp(-.25f, .5f, kick), -1f), Way(s * .1f, Mathf.Lerp(-1f, -.1f, kick), -.35f), k * .9f);
                }
            }

            protected override void Live(float t)
            {
                bool calm = Fx.Reduced; float up = calm ? 1f : Mathf.Clamp01((t - .44f) / .30f), k = up < 1f ? 1f - Mathf.Pow(1f - up, 3f) * (1f - up * 1.6f) : 1f, gone = t - End;
                anvil.gameObject.SetActive(t >= .44f && gone < 1.35f);
                anvil.localPosition = V(0f, -.68f * (1f - Mathf.Min(1.04f, k)) - (gone > 1f ? .4f * (gone - 1f) : 0f), Gap); sign.gameObject.SetActive(gone < 0f);
                float heat = .18f + .5f * Over(t, 1.5f, 1.52f) + .7f * Over(t, 2.06f, 2.08f) + 1.4f * Over(t, 2.4f, 3.2f) - (gone > 0f ? 2.2f * Over(gone, .1f, 1f) : 0f);
                foreach (float h in Blows) heat += 2f * Mathf.Max(0f, 1f - Mathf.Abs(t - h - .02f) / .16f);
                iron.SetFloat("_Heat", Mathf.Max(0f, heat));
                foreach (var c in chunks)
                {
                    if (gone <= 0f) { c.box.SetLocalPositionAndRotation(c.home, Quaternion.identity); continue; }
                    float f = Mathf.Min(gone, (c.v.y + Mathf.Sqrt(c.v.y * c.v.y + 19.6f * c.home.y)) / 9.8f); var p = c.home + c.v * f; p.y = Mathf.Max(.05f, c.home.y + c.v.y * f - 4.9f * f * f);
                    c.box.SetLocalPositionAndRotation(p, Quaternion.AngleAxis(c.spin * f * Mathf.Rad2Deg, c.axis));
                }
                g.Smoke(404, t - .46f, World(V(0f, .08f, Gap)), Palette.Hex("#b79a72").linear, 16, .42f, .8f, .35f, .9f, 0f, .7f); g.Smoke(405, t - .87f, World(V(0f, Top, Gap)), Palette.Hex("#d8b98a").linear, 10, .3f, .7f, .2f, .5f, 0f, .6f);
                var middle = World(V(0f, 0f, Gap)); first.Draw(middle, .62f, t - .45f, 1f - Over(t, 4.2f, 4.7f)); last.Draw(middle, 1.05f, t - End, 1f - Over(t, 4.2f, 4.7f)); if (gone >= 0f) first.Hide();
                Scorch(middle, 1.1f, gone, 4.7f - t); if (gone > 0f) g.brush.Flat(middle + Vector3.up * .03f, 1.7f, 1.5f, Lit("#ff8a1a") * 1.4f, .85f * Mathf.Clamp01(1f - gone / 1.3f), EffectBrush.Form.Light);

                // The bones light up under the blows.
                bool seen = false; foreach (float h in Blows) seen |= t >= h + .02f && t < h + (calm ? .14f : .30f);
                if (seen) (xray ??= new Xray(g)).Show(g.views[run.on]); else xray?.Hide();

                float size = Course(new[] { 1.02f, 0f, 1.3f, 1f, 2.24f, 1f, 2.75f, 2.1f, 4f, 2.1f }, t); bool held = size > .02f && t < End + .05f;
                hammer.gameObject.SetActive(held);
                if (held)
                {
                    var (far, tip) = Wield(hammer, by, Vector3.right * face, World(V(0f, Top + .16f, Gap)), .72f * size, t, .16f, Blows[0], Blows[1], End);
                    head.localPosition = V(0f, far, 0f); head.localScale = Vector3.one * Mathf.Max(.01f, size); shaft.localPosition = V(0f, -.12f, 0f); shaft.localScale = V(.8f + .5f * size, far + .12f, .8f + .5f * size);
                    g.brush.Spot(tip, 1.1f * size, 1.1f * size, Lit("#ffb52e"), .42f + .08f * Mathf.Sin(t * 31f), EffectBrush.Form.Light); band.Add(g.ultiNow, tip);
                }
                if (t > 1.2f && t < End + .1f) g.Comet(band, g.ultiNow, run.start + 1200, run.start + (End + .02f) * 1000, .16f + .1f * Mathf.Max(0f, size - 1f), .13f, Lit("#ffa52a"), Lit("#ffe9a0"));
            }
            void Scorch(Vector3 at, float size, float age, float rest) { if (age > 0f) g.brush.Flat(at + Vector3.up * .016f, size * 2.2f, size * 2f, new Color(.012f, .008f, .006f), .85f * Mathf.Min(1f, age / .12f) * Mathf.Clamp01(rest / .5f), EffectBrush.Form.Cloud, 3f); }
            public override void Rest() { base.Rest(); xray?.Hide(); hammer.gameObject.SetActive(false); first.Hide(); last.Hide(); }
        }

        // ---- Schattenklan: Nacht der tausend Klingen -------------------------------------------------------

        sealed class BladeNight : UltiSet
        {
            const float Lift = 2.06f, End = 3.04f;
            /// <summary>The five shadows: when, from which side, how, at what height, and the line they leave.</summary>
            static readonly (float t, int dir, string clip, float peak, float y, float at, float angle)[] Cuts = { (.62f, 1, "cross", .29f, 0f, 1.30f, .42f), (.86f, -1, "hook", .35f, 0f, 1.05f, -.55f), (1.06f, 1, "kickHigh", .43f, .12f, 1.45f, -.12f), (1.22f, -1, "airPunch", .53f, .55f, 1.25f, 1.05f), (1.36f, 1, "roundhouseKick", .39f, 0f, .95f, .22f) };
            sealed class Ghost { public GameObject body; public Figure figure; public Joints joints; public Transform arm; public readonly Trail band = new(); }
            readonly Ghost[] ghosts = new Ghost[3]; Transform copied;
            readonly List<(Transform holder, float delay, float tall)> spikes = new(); readonly Material steel, edge, dark; readonly Transform great, crown, shaft; readonly Trail band = new();
            readonly SolidBrush.Part shard = new(Cone(3));
            static readonly Color Lilac = Palette.Hex("#b06bff").linear * 1.5f, Pale = Palette.Hex("#c9a4ff").linear * 1.4f, Core = new(1.6f, 1.45f, 2f), Deep = Palette.Hex("#7c3df0").linear * 1.6f;

            public BladeNight(KombatGame game) : base(game, "Ulti Schattenklan")
            {
                spark = VioletLight;
                steel = Toon(Palette.Hex("#3b2f55"), 0f, .5f, Palette.Hex("#1c0f38") * .7f); edge = Toon(Palette.Hex("#d9bdff"), 0f, .2f, Palette.Hex("#9b45ff") * 1.5f);
                // Shadows of the attacker: black, only the outline catches the moon.
                dark = new Material(Toon(Palette.Hex("#07040e"), 0f)) { name = "Schatten" }; dark.SetColor("_RimColor", Palette.Hex("#8a3dff").linear * 7f); dark.SetFloat("_RimPower", 1f); dark.SetColor("_ShadowTint", new Color(.4f, .3f, .7f));
                // Blades out of the ground.
                for (int i = 0; i < 8; i++)
                {
                    float a = i / 8f * 6.283f + .3f; bool through = i % 3 == 0; float r = through ? .13f : i % 2 == 1 ? .30f : .42f, tall = through ? 1.02f : i % 2 == 1 ? .70f : .52f;
                    var holder = new GameObject("Dorn").transform; holder.SetParent(frame, false); holder.localPosition = V(Mathf.Cos(a) * r, 0f, Gap + Mathf.Sin(a) * r); holder.localRotation = Rot(0f, -a + (through ? Mathf.PI : 0f), 0f);
                    var blade = Blade(tall, holder); blade.localPosition = V(0f, tall * .9f, 0f); blade.localRotation = Rot(0f, 0f, through ? .10f : -.30f - .1f * (i % 3)); spikes.Add((holder, .012f * i, tall));
                }
                great = new GameObject("Mondsichel").transform; crown = new GameObject("Blatt").transform; crown.SetParent(great, false);
                shaft = Part(great, "Schaft", Plates.Tube(.028f, .022f, 1f, default, 8, 1), steel, Vector3.zero).transform;
                var arc = Blade(.78f, crown); arc.localRotation = Rot(0f, Mathf.PI / 2f, 0f) * Rot(0f, 0f, -Mathf.PI / 2f - .25f); arc.localPosition = V(0f, -.12f, .42f); great.gameObject.SetActive(false);

                Vector3 heart = V(-.1f, 1.25f, Gap), foot = V(0f, .06f, Gap), breast = V(0f, 1.3f, Gap - .16f), middle = V(0f, 1.34f, Gap);
                Flash(0f, V(-.1f, 1.3f, Gap - .16f), Lilac, 1.8f, .2f); Fire(Puffs.Burst(0f, breast, 26, 3.4f, .15f, .3f, .8f, 501, Vector3.forward), PuffLook.Night);
                // The attacker melts away, and comes back out of the dark.
                Fire(All(Puffs.Burst(.14f, V(0f, .75f, 0f), 44, 1f, .34f, .7f, 1f, 502, default, .2f, .3f, .95f, 1.8f, 1.35f, .4f), Puffs.Burst(2.42f, V(0f, 2.9f, -.1f), 26, 1.1f, .34f, .6f, 1f, 503, default, .1f, .1f, .95f, 1.6f, 1.35f, .3f),
                    Puffs.Ring(Lift, foot, 34, 2.4f, .22f, .6f, 521, .2f), Puffs.Burst(Lift, foot, 26, 2.2f, .3f, .7f, .8f, 522, Vector3.up, 0f, .4f), Puffs.Burst(End + .05f, V(0f, .6f, Gap), 40, 2.4f, .42f, .9f, 1f, 532, default, .15f, .4f, .95f, 2f)), PuffLook.Shade);
                var night = new List<Puff>(); int n = 0;
                foreach (var c in Cuts) { night.AddRange(Puffs.Burst(c.t, V(-.1f, c.at, Gap), 12, 2.6f, .12f, .26f, .7f, 510 + n, V(0f, 0f, c.dir))); Flash(c.t, V(-.3f, c.at, Gap), Pale, 1.1f, .12f); Spray(c.t, V(-.05f, c.at, Gap), 11 + n++, V(-.15f, .35f, c.dir * 1.1f), 2.6f, .5f); }
                night.AddRange(Puffs.Burst(End, heart, 70, 5.6f, .24f, .45f, .8f, 531, V(0f, .2f, 1f))); Fire(night, PuffLook.Night);
                Flash(Lift, heart, Lilac, 2.4f, .18f); Shock(Lift, 1.6f, Pale); Flash(End, heart, Pale, 3.4f, .2f); Shock(End, 3f, Pale, .45f); Sparks(End, heart, 60, 4.4f, 1.6f, .7f, .016f);
                Spray(Lift, V(0f, 1.2f, Gap), 34, Vector3.up, 2.8f, .8f, .024f); Spray(2.35f, V(0f, 1.35f, Gap), 16, V(0f, -.2f, 0f), .5f, .6f); Spray(2.7f, V(0f, 1.35f, Gap), 16, V(0f, -.2f, 0f), .5f, .6f); Spray(End, middle, 60, V(0f, .5f, 1.1f), 4.4f, .8f, .028f);
                Cue(.02f, () => g.Shake(.3f)); Cue(.2f, () => Sfx.Play("vanish", 1f, .7f));
                foreach (var c in Cuts) Cue(c.t, () => { Sfx.Play("blade", .8f); Sfx.Play("cut"); g.Shake(.3f); });
                Cue(Lift, () => { Sfx.Play("smash", 1f, .9f); Sfx.Play("ink", .9f, .8f); Sfx.Play("gore", .7f); g.Shake(.7f); }); Cue(2.55f, () => Sfx.Play("heave", 1f, .5f));
                Cue(End, () => { Sfx.Play("ko"); Sfx.Play("cut", 1f, .75f); Sfx.Play("gore", 1f, .8f); g.Shake(1.1f); });
            }

            /// <summary>A curved blade: dark steel with a glowing edge, tips along y.</summary>
            Transform Blade(float half, Transform parent)
            {
                var b = new GameObject("Klinge").transform; b.SetParent(parent, false);
                Part(b, "Stahl", Plates.Slab(Plates.Sickle(half, half * .62f, half * .34f), half * .04f, half * .010f), steel, Vector3.zero); Part(b, "Schneide", Plates.Slab(Plates.Sickle(half, half * .63f, half * .56f), half * .055f, half * .008f), edge, V(0f, 0f, -half * .008f), null, false);
                return b;
            }

            /// <summary>Three black copies of the attacker, made anew when its model has changed.</summary>
            void Copy(View v)
            {
                if (copied && copied == by.hips) return;
                copied = by.hips;
                for (int i = 0; i < ghosts.Length; i++)
                {
                    if (ghosts[i] != null) { Destroy(ghosts[i].body); Destroy(ghosts[i].arm.gameObject); }
                    var body = Instantiate(v.figure.gameObject); body.name = "Schatten"; body.transform.localScale = v.figure.transform.lossyScale; var figure = body.GetComponent<Figure>();
                    foreach (var part in body.GetComponentsInChildren<MonoBehaviour>(true)) if (part != figure) { part.enabled = false; Destroy(part); }
                    figure.enabled = false;
                    foreach (var r in body.GetComponentsInChildren<Renderer>(true)) { r.enabled = true; r.sharedMaterials = Enumerable.Repeat(dark, r.sharedMaterials.Length).ToArray(); r.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off; }
                    ghosts[i] = new Ghost { body = body, figure = figure, arm = Blade(.34f, null) };
                    ghosts[i].joints = new Joints(new View { figure = figure, root = body.transform }); body.SetActive(false); ghosts[i].arm.gameObject.SetActive(false);
                }
            }

            protected override (float k, float z, float y) Trunk(float t) => (Span(t, Lift - .02f, Lift + .07f, End - .01f, End), Gap, Course(new[] { Lift, 1.05f, Lift + .08f, 1.52f, Lift + .2f, 1.40f, Lift + .5f, 1.32f, End, 1.26f }, t));
            public override void Limbs(bool attacker, float t)
            {
                float k = attacker ? 0f : Span(t, Lift + .02f, Lift + .2f, End - .02f, End), sway = Mathf.Sin(t * 7f) * .06f;
                if (k <= 0f) return;
                for (int s = -1; s <= 1; s += 2)
                {
                    Arm(on, Side(false, s), Way(s * .5f, -.8f, .35f + sway), Way(s * .1f, -1f, .1f), k * .9f); Leg(on, Side(false, s), Way(s * .16f, -1f, -.42f + sway), Way(s * .1f, -1f, .3f), k * .85f);
                }
            }

            protected override void Live(float t)
            {
                bool calm = Fx.Reduced; Copy(g.views[run.by]);
                foreach (var s in spikes)
                {
                    float k = calm ? 1f : Out((t - Lift + .03f - s.delay) / .09f); bool shown = t >= Lift - .03f + s.delay && t < End + .02f; s.holder.gameObject.SetActive(shown);
                    var p = s.holder.localPosition; p.y = -2f * s.tall * (1f - k); s.holder.localPosition = p;
                }
                foreach (var c in Cuts) Slash(t, V(-.36f, c.at, Gap), c.angle, 1.25f, .085f, c.t, 2.02f - c.t);
                Slash(t, V(-.5f, 1.35f, Gap), -.62f, 5.2f, .20f, End, 0f);
                for (int i = 0; i < ghosts.Length; i++)
                {
                    int at = -1; for (int j = i; j < Cuts.Length; j += 3) if (Mathf.Abs(t - Cuts[j].t) < .17f) at = j;
                    var ghost = ghosts[i]; ghost.body.SetActive(at >= 0); ghost.arm.gameObject.SetActive(at >= 0);
                    if (at < 0) continue;
                    var c = Cuts[at]; float u = (t - c.t) / .17f; var state = CombatClips.All[c.clip].State;
                    ghost.body.transform.SetPositionAndRotation(World(V(-.10f, c.y * (1f - u * u * .4f), Gap + c.dir * (u * 1.75f - .35f))), Quaternion.LookRotation(Vector3.right * (face * c.dir)) * Quaternion.Euler(12f, 0f, 0f));
                    ghost.figure.Sample(state, Mathf.Clamp(c.peak + u * .16f, 0f, .999f)); if (ghost.figure.animator) ghost.figure.animator.Update(0f);
                    var hand = ghost.joints.Palm(1); ghost.arm.SetPositionAndRotation(hand, Quaternion.Euler(0f, 0f, face * c.dir * (1.2f - u * 1.6f) * Mathf.Rad2Deg));
                    ghost.band.Add(g.ultiNow, hand); g.Comet(ghost.band, g.ultiNow, run.start + (c.t - .17f) * 1000, run.start + (c.t + .15f) * 1000, .13f, .1f, Deep, Pale);
                }
                // The great sickle.
                bool held = t > 2.46f && t < End + .42f; great.gameObject.SetActive(held);
                if (held)
                {
                    var (far, tip) = Wield(great, by, Vector3.right * face, World(V(0f, 1.34f, Gap)), 1.15f, t, .13f, End);
                    crown.localPosition = V(0f, far, 0f); shaft.localPosition = V(0f, -.45f, 0f); shaft.localScale = V(1f, far + .5f, 1f); band.Add(g.ultiNow, tip);
                    g.Comet(band, g.ultiNow, run.start + 2500, run.start + (End + .1f) * 1000, .24f, .16f, Lilac, Pale);
                }
                // The spikes burst into splinters.
                float age = t - End;
                if (!calm && age >= 0f && age < 1.3f)
                    for (int i = 0; i < 90; i++)
                    {
                        float a = Rnd(83, i, 1) * 6.283f, r = .4f * Rnd(83, i, 2); Vector3 from = V(Mathf.Cos(a) * r, .1f + 1.2f * Rnd(83, i, 3), Gap + Mathf.Sin(a) * r), v = V(Mathf.Cos(a) * (1f + 2.4f * Rnd(83, i, 4)), 1f + 3f * Rnd(83, i, 5), Mathf.Sin(a) * 2f + 2.6f * Rnd(83, i, 6));
                        float f = Mathf.Min(age, (v.y + Mathf.Sqrt(v.y * v.y + 19.6f * from.y)) / 9.8f), size = (.03f + .05f * Rnd(83, i, 7)) * (1f - Over(age, .9f, 1.3f)); var p = from + v * f; p.y = Mathf.Max(.01f, from.y + v.y * f - 4.9f * f * f);
                        g.steelParts.Add(shard, to * Matrix4x4.TRS(p, Quaternion.AngleAxis((8f + 14f * Rnd(83, i, 8)) * f * Mathf.Rad2Deg, V(Rnd(83, i, 9) - .5f, Rnd(83, i, 10) - .5f, Rnd(83, i, 11) - .5f).normalized), V(size * .5f, size * 1.9f, size * .4f)));
                    }
            }

            /// <summary>A cut through the air: a long thin lens, violet around a white core, whose line stays for `stay` s.</summary>
            void Slash(float now, Vector3 at, float angle, float length, float wide, float t, float stay)
            {
                float u = (now - t) / .17f, open = Out((now - t) / .045f), rest = stay > 0f ? Span(now, t, t + .05f, t + stay - .06f, t + stay) : 0f;
                if (u < 0f || (u >= 1f && rest <= .01f)) return;
                float k = Mathf.Max(0f, 1f - u), half = length * (u < 1f ? .25f + .75f * open : .34f); var along = Way(0f, Mathf.Sin(angle), Mathf.Cos(angle)); var p = World(at);
                float thick = u < 1f ? Mathf.Pow(k, .8f) : .16f, shine = Mathf.Max(Mathf.Min(1f, k * 1.6f), rest * .75f);
                g.brush.Lens(p, along, half, Mathf.Max(.005f, wide * thick), Deep, .8f * shine); g.brush.Lens(p + Vector3.back * .01f, along, half, Mathf.Max(.004f, wide * .38f * thick), Core, shine);
            }
            public override void Rest() { base.Rest(); foreach (var x in ghosts) if (x != null && x.body) { x.body.SetActive(false); x.arm.gameObject.SetActive(false); } great.gameObject.SetActive(false); }
        }

        // ---- Flammenteufel: Umarmung der Hölle -------------------------------------------------------------

        sealed class HellEmbrace : UltiSet
        {
            const float Clap = 1.04f, Squeeze = 1.48f, Slam = 2.12f, End = 3.32f;
            readonly Material melt, rock, hot; readonly Transform pool; readonly Claw[] claws = new Claw[2]; readonly List<(SolidBrush.Part part, Vector2 at, float tilt, float turn)> slabs = new(); readonly SolidBrush crust;
            readonly List<Puff> torch = new(); readonly Coat coat;

            public HellEmbrace(KombatGame game) : base(game, "Ulti Flammenteufel")
            {
                coat = new Coat();
                // The ground opens: a pool of lava with a crust of broken plates around it.
                melt = Glowing(Palette.Hex("#c23a08"), Palette.Hex("#ff7a14"), 1.5f, 1f, 1f, true); pool = Part(frame, "Lava", Plates.Tube(1f, 1f, .004f, default, 40, 1), melt, V(0f, .010f, Gap), Vector3.one, false).transform;
                crust = new SolidBrush("Kruste", Toon(Palette.Hex("#2a1a16"), 0f, .15f)); crust.Begin(); var dice = Plates.Dice(97);
                var ring = Enumerable.Range(0, 24).Select(i => { float a = i / 24f * 6.283f; return new Vector2(Mathf.Cos(a), Mathf.Sin(a)); }).ToArray();
                foreach (var p in Plates.Shatter(ring, Plates.SeedsIn(ring, 26, 7), .05f)) { var m = Plates.Middle(p); slabs.Add((new SolidBrush.Part(Plates.Slab(Plates.Moved(p, -m), .05f, .02f)), m, .25f + .4f * dice(), dice() * 6f)); }
                rock = Glowing(Palette.Hex("#4a2a20"), Palette.Hex("#ff5a0e"), 2.1f, .42f, 1f, true); hot = Toon(Palette.Hex("#ff7a1c"), 0f, 0f, Palette.Hex("#e04a08") * .9f);
                for (int i = 0; i < 2; i++) claws[i] = new Claw(frame, rock, hot, i == 0 ? -1 : 1);

                Vector3 foot = V(0f, .05f, Gap), heart = V(-.05f, 1.2f, Gap); Color ember = FireInk, pale = FireLight; var up = Vector3.up; var flame = PuffLook.Flame;
                var rim = new List<Puff>();
                for (int i = 0; i < 230; i++) { float t = .4f + 3f * i / 230f, a = dice() * 6.283f, r = Mathf.Max(.1f, Open(t)) * (.55f + .45f * dice()); rim.Add(Puffs.Of(t, .34f + .3f * dice(), V(Mathf.Cos(a) * r, .02f, Gap + Mathf.Sin(a) * r), V(0f, .9f + 1.1f * dice(), 0f), .11f + .10f * dice(), .22f, .85f, 1.7f, 1.2f, dice())); }
                for (int i = 0; i < 150; i++) torch.Add(Puffs.Of(Slam + .05f + 1.12f * i / 150f, .3f + .2f * dice(), V((dice() - .5f) * .36f, (dice() - .35f) * .62f, (dice() - .5f) * .34f), V(0f, 1.1f + dice(), 0f), .13f + .11f * dice(), .25f, .92f, 1.6f, 1.5f, dice()));
                Fire(rim, flame.Pushed(-.3f)); Flash(0f, V(-.1f, 1.3f, Gap - .16f), ember, 1.8f, .2f); Fire(Puffs.Burst(0f, V(0f, 1.3f, Gap - .16f), 28, 3.6f, .15f, .3f, .8f, 601, Vector3.forward), flame);
                Fire(All(Puffs.Ring(.44f, foot, 30, 1.8f, .18f, .5f, 602), Puffs.Column(.44f, V(0f, .05f, Gap - .7f), 16, 2.2f, .2f, 603, .1f), Puffs.Column(.44f, V(0f, .05f, Gap + .7f), 16, 2.2f, .2f, 604, .1f)), flame.Pushed(-.6f)); Sparks(.46f, foot, 50, 2f, 3f, .9f);
                foreach (var (t, i) in new[] { (Clap, 0), (Squeeze, 1) }) { Flash(t, heart, ember, 2f + i * .6f, .12f); Fire(Puffs.Burst(t, heart, 40 + 20 * i, 5f, .17f, .34f, 1f, 610 + i, default, .04f, .1f, .95f, 1.6f, 1.35f, .3f), flame.Pushed(-.6f)); Sparks(t, heart, 60, 3.4f, 1.4f, .7f); }
                Flash(Slam, V(-.1f, .4f, Gap), pale, 3.8f, .24f); Shock(Slam, 2.6f, ember, .4f); Fire(All(Puffs.Ring(Slam, foot, 60, 4.2f, .24f, .6f, 631, .3f, .8f), Puffs.Column(Slam, foot, 34, 4.4f, .8f, 632, .12f)), flame.Pushed(-.4f)); Sparks(Slam, V(0f, .2f, Gap), 100, 3.8f, 3.4f, 1f, .02f);
                Fire(Puffs.Burst(Slam + .1f, V(0f, .4f, Gap), 22, 1.4f, .4f, 1.1f, 1f, 634, default, .4f, .9f, .95f, 2f), PuffLook.Smoke.Pushed(-.5f));
                Flash(End, V(-.1f, .9f, Gap), pale, 4.4f, .22f); Fire(All(Puffs.Column(End - .06f, foot, 170, 11f, .5f, 641, .4f), Puffs.Ring(End, foot, 70, 5f, .3f, .65f, 642, .4f, .6f), Puffs.Burst(End, V(0f, .7f, Gap), 60, 5f, .32f, .6f, 1f, 643, default, .06f, .5f)), flame);
                Sparks(End, foot, 160, 3.6f, 7.5f, 1.4f, .022f); Shock(End, 3.4f, pale, .5f); Fire(Puffs.Burst(End + .45f, V(0f, 1.4f, Gap), 30, 1.7f, .5f, 1.1f, 1f, 645, default, .3f, 1.2f, .95f, 2f), PuffLook.Smoke.Pushed(-.6f));
                Spray(Clap, heart, 16, V(-.3f, .6f, 0f), 2f, .9f); Spray(Squeeze, V(-.05f, 1.45f, Gap), 46, V(-.25f, 1.2f, 0f), 2.8f, .7f, .024f); Spray(Slam, V(0f, .5f, Gap), 24, up, 2.8f);
                Cue(.02f, () => g.Shake(.3f)); Cue(.44f, () => { Sfx.Play("rumble", 1f, .7f); Sfx.Play("break", .9f, .7f); Sfx.Play("fire", .7f, .8f); g.Shake(.6f); }); Cue(Clap, () => { Sfx.Play("smash", 1f, .8f); Sfx.Play("fire", .8f); g.Shake(.7f); });
                Cue(Squeeze, () => { Sfx.Play("crack", 1f, .7f); Sfx.Play("gore", 1f, .85f); g.Shake(.6f); }); Cue(Slam, () => { Sfx.Play("burst"); Sfx.Play("smash", 1f, .75f); Sfx.Play("gore", .7f, .7f); g.Shake(1f); });
                Cue(2.4f, () => Sfx.Play("fire", 1f, .6f)); Cue(End, () => { Sfx.Play("ko", 1f, .85f); Sfx.Play("burst", 1f, .8f); Sfx.Play("fire", 1f, .7f); g.Shake(1.2f); });
            }

            static float Open(float t) => Course(new[] { .22f, 0f, .55f, .55f, Clap, .62f, Slam - .02f, .62f, Slam + .05f, .92f, End - .1f, .95f, End, 1.15f, 4.1f, 1.05f, 4.7f, 0f }, t);
            static float Height(float t) => Course(new[] { .44f, -1.75f, .80f, .98f, .90f, .90f, Clap, .92f, 1.62f, .92f, 1.95f, 1.62f, 2.0f, 1.62f, Slam, .34f, 2.24f, .22f, 2.62f, -.35f, 3.0f, -1.9f }, t);
            static float Apart(float t) => Course(new[] { .44f, .72f, .86f, .98f, Clap - .02f, .33f, Clap + .05f, .37f, Squeeze - .08f, .37f, Squeeze, .27f, Squeeze + .1f, .32f, 2.24f, .33f, 2.7f, .42f }, t);
            protected override (float k, float z, float y) Trunk(float t) => (Span(t, .95f, Clap, End - .02f, End + .02f), Gap, Course(new[] { .95f, 1.02f, Clap, 1.02f, 1.62f, 1.04f, 1.95f, 1.74f, 2.0f, 1.74f, Slam, .55f, 2.24f, .34f, 2.7f, .22f, 3.2f, .12f, End, .5f }, t));

            public override void Limbs(bool attacker, float t)
            {
                if (attacker)
                {
                    // The hands lead the claws: up, together, closed.
                    float k = Span(t, .18f, .4f, 1.6f, 1.74f), shut = Over(t, .86f, Clap), grip = Over(t, Squeeze - .1f, Squeeze), up = 1f - Over(t, .3f, .82f);
                    if (k > 0f) for (int s = -1; s <= 1; s += 2) Arm(by, Side(true, s), Way(s * Mathf.Lerp(.95f, .30f, shut), Mathf.Lerp(.25f, -.45f, up), .55f), Way(s * Mathf.Lerp(.35f, -.42f - .12f * grip, shut), Mathf.Lerp(.75f, .2f, shut) - .9f * up, Mathf.Lerp(.45f, .9f, shut)), k);
                    return;
                }
                float pressed = Span(t, .95f, Clap, Slam - .1f, Slam), flail = Span(t, Slam + .02f, Slam + .22f, End - .05f, End);
                for (int s = -1; s <= 1; s += 2)
                {
                    int side = Side(false, s);
                    if (pressed > 0f) { Arm(on, side, Way(s * .32f, -.95f, .02f), Way(s * .12f, -.95f, -.25f), pressed); Leg(on, side, Way(s * .07f, -1f, .06f + .1f * Mathf.Sin(t * 13f + s)), Way(s * .05f, -1f, .12f), pressed * .9f); }
                    if (flail > 0f) { float w = Mathf.Sin(t * 15f + s * 1.3f); Arm(on, side, Way(s * .75f, .65f + .2f * w, .25f * w), Way(s * .25f + .2f * w, 1f, .3f * w), flail); }
                }
                Aim(on.neck, on.head, Way(0f, 1f, .62f), Mathf.Max(pressed * .5f, flail * .7f));
            }

            protected override void Live(float t)
            {
                float k = Open(t); pool.gameObject.SetActive(k > .01f); pool.localScale = V(Mathf.Max(.01f, k), 1f, Mathf.Max(.01f, k));
                melt.SetFloat("_Heat", 1f + .25f * Mathf.Sin(t * 9f) + 1.5f * Mathf.Max(0f, 1f - Mathf.Abs(t - End) / .3f));
                if (k > .01f) g.brush.Spot(World(V(.4f, .25f, Gap)), 3.4f * k, 1.9f * k, Palette.Hex("#ff6a14").linear * 1.2f, .35f, EffectBrush.Form.Light);
                float jump = Mathf.Max(0f, 1f - Mathf.Abs(t - Slam - .05f) / .14f) * .10f + Mathf.Max(0f, 1f - Mathf.Abs(t - End - .06f) / .2f) * .22f, low = .12f * Over(t, 4.2f, 4.7f);
                crust.Begin();
                foreach (var s in slabs)
                {
                    float far = s.at.magnitude; if (k <= .02f || far <= .3f) continue;
                    float r = far * .25f + k * (.42f + .72f * far), lean = Mathf.Min(1f, k * 1.6f); var d = s.at / far;
                    crust.Add(s.part, to * Matrix4x4.TRS(V(d.x * r, .005f + jump * far - low, Gap + d.y * r), Rot(-Mathf.PI / 2f + s.tilt * d.y * lean, -s.tilt * d.x * lean, s.turn * .1f), Vector3.one * (.34f + .2f * k)));
                }
                crust.End();
                rock.SetFloat("_Heat", 1f + 1.6f * Mathf.Max(0f, 1f - Mathf.Abs(t - Clap) / .15f) + 1.8f * Mathf.Max(0f, 1f - Mathf.Abs(t - Squeeze) / .2f) + .9f * Over(t, 1.95f, Slam));
                float shut = Over(t, .84f, Clap), curl = Course(new[] { .5f, -.15f, .84f, -.1f, Clap, .62f, Squeeze - .06f, .62f, Squeeze, .98f, Squeeze + .2f, .84f, 2.3f, .84f, 2.7f, .5f }, t);
                foreach (var c in claws)
                {
                    c.root.gameObject.SetActive(t > .44f && t < 3f); if (!c.root.gameObject.activeSelf) continue;
                    // Spread they show us their palms, closed the fingers come round to the front.
                    c.root.localPosition = V(.03f * c.side, Height(t), Gap + c.side * Apart(t)); c.root.localScale = Vector3.one * 1.12f;
                    c.root.localRotation = RotYXZ(-.34f * (1f - shut), (c.side < 0 ? 0f : Mathf.PI) + c.side * Mathf.Lerp(.95f, .22f, shut), -c.side * Mathf.Lerp(.12f, .72f, shut)); c.Curl(curl, t);
                }
                g.flames.Draw(torch, t, PuffLook.Flame, to, trunk);
                var middle = World(V(0f, 0f, Gap)); if (t > End) g.brush.Flat(middle + Vector3.up * .016f, 3f, 2.7f, new Color(.012f, .008f, .006f), .85f * Mathf.Min(1f, (t - End) / .12f) * Mathf.Clamp01((4.9f - t) / .4f), EffectBrush.Form.Cloud, 5f);
                // Charred, with embers under the skin.
                float burnt = Over(t, Slam + .1f, 2.95f) * (1f - Over(t, End + .5f, End + 1.2f));
                if (burnt > .01f) coat.Wear(g.views[run.on], burnt, 1.3f * burnt); else coat.Off();
            }
            public override void Rest() { base.Rest(); coat.Off(); crust.Begin(); crust.End(); }
        }

        /// <summary>A hand of rock and lava, its palm towards +z, the fingers up; <see cref="Curl"/> closes it.</summary>
        sealed class Claw
        {
            public readonly Transform root; public readonly int side; readonly Transform[][] fingers = new Transform[4][]; readonly Transform[] thumb; readonly float[] turns = new float[4]; readonly float thumbTurn;
            public Claw(Transform parent, Material rock, Material hot, int side)
            {
                this.side = side; root = new GameObject("Klaue").transform; root.SetParent(parent, false);
                Part(root, "Arm", Plates.Joined(Plates.Chipped(Plates.Tube(.25f, .15f, 1.5f, new Vector3(0f, -1.57f, 0f), 9, 6), .05f, 3), Plates.Chipped(Plates.Ball(new Vector3(.306f, .276f, .156f), new Vector3(0f, .12f, 0f), 12, 8), .05f, 5)), rock, Vector3.zero);
                Part(root, "Glut", Plates.Ball(new Vector3(.17f, .17f, .068f), new Vector3(0f, .12f, .10f), 14, 8), hot, Vector3.zero, null, false);
                Transform[] Finger(Vector3 at, float length, float thick, int seed)
                {
                    var joints = new Transform[3]; var on = root;
                    for (int i = 0; i < 3; i++)
                    {
                        float l = length * (i == 0 ? 1f : i == 1 ? .82f : .62f) * .42f, r = thick * (1f - .16f * i); var j = joints[i] = new GameObject("Glied").transform; j.SetParent(on, false); j.localPosition = at;
                        Part(j, "Fels", Plates.Joined(Plates.Chipped(Plates.Tube(r, r * .82f, l, default, 7, 2), r * .35f, seed + i), Plates.Chipped(Plates.Ball(Vector3.one * (r * 1.12f), default, 8, 5), r * .2f, seed + 7 + i)), rock, Vector3.zero);
                        if (i < 2) Part(j, "Naht", Torus(r * .92f, r * .18f, 10, 5), hot, new Vector3(0f, l * .06f, 0f), null, false); else Part(j, "Kralle", Cone(7), hot, new Vector3(0f, l * .75f, 0f), new Vector3(r * .86f, l * 1.5f, r * .86f), false);
                        on = j; at = new Vector3(0f, l, 0f);
                    }
                    return joints;
                }
                float[] x = { -.24f, -.08f, .08f, .24f }, longs = { .80f, .95f, .92f, .76f };
                for (int i = 0; i < 4; i++) { fingers[i] = Finger(new Vector3(x[i], .33f, 0f), longs[i], .092f, 11 + 9 * i); turns[i] = -x[i] * .8f; }
                thumb = Finger(new Vector3(side * .26f, 0f, .07f), .70f, .10f, 61); thumbTurn = -side * 1.05f; root.gameObject.SetActive(false);
            }
            public void Curl(float k, float time)
            {
                float[] bend = { .55f, .85f, .8f }, own = { .6f, .6f, .7f };
                static Quaternion Joint(float x, float z) => Quaternion.AngleAxis(z * Mathf.Rad2Deg, Vector3.forward) * Quaternion.AngleAxis(x * Mathf.Rad2Deg, Vector3.right);
                for (int i = 0; i < 4; i++) for (int n = 0; n < 3; n++) fingers[i][n].localRotation = Joint(k * bend[n] + .05f * Mathf.Sin(time * 9f + i * 1.7f), n == 0 ? turns[i] * (1f - .6f * k) : 0f);
                for (int n = 0; n < 3; n++) thumb[n].localRotation = Joint(k * own[n], n == 0 ? thumbTurn : 0f);
            }
        }

        /// <summary>A body that chars and burns: its own materials turned into GSG/Ember for as long as it is worn.</summary>
        sealed class Coat
        {
            readonly Dictionary<Renderer, Material[]> before = new(); readonly List<Material> skins = new(); Transform of;
            public void Wear(View v, float charred, float heat, float burn = 0f)
            {
                Dress(v, false);
                foreach (var s in skins) { s.SetFloat("_Char", charred); s.SetFloat("_Heat", heat); s.SetFloat("_Burn", burn); }
            }
            /// <summary>Molten gold down to a height of the marked body (m, <see cref="Dismember.Mark"/>); `crack` opens and bleeds it.</summary>
            public void Pour(View v, float front, float heat, float crack, Color blood)
            {
                Dress(v, true);
                foreach (var s in skins) { s.SetFloat("_Char", 0f); s.SetFloat("_Pour", front); s.SetFloat("_PourHeat", heat); s.SetFloat("_PourCrack", crack); s.SetColor("_PourBlood", blood == Palette.Molten ? blood.linear * 1.4f : Palette.Hex("#6e0408")); }
            }
            /// <summary>Copies of the figure's own materials that can turn; the comic outline stays if it is wanted.</summary>
            void Dress(View v, bool outline)
            {
                var root = v.figure.transform;
                if (of != root || skins.Count == 0)
                {
                    Off(); of = root; var ember = Resources.Load<Material>("GSG/Materials/Ember");
                    foreach (var r in root.GetComponentsInChildren<Renderer>())
                    {
                        if (r.sharedMaterials.Length == 0) continue;
                        before[r] = r.sharedMaterials;
                        r.sharedMaterials = r.sharedMaterials.Select(m =>
                        {
                            if (outline && m && m.shader.name == "GSG/Outline") return m;
                            var skin = new Material(ember) { name = "Verkohlt" };
                            if (m)
                            {
                                foreach (var id in new[] { "_BaseColor", "_ShadowTint", "_OutfitColor" }) if (m.HasProperty(id)) skin.SetColor(id, m.GetColor(id));
                                foreach (var id in new[] { "_OutfitOn", "_Cutoff", "_Cull", "_VertexColor" }) if (m.HasProperty(id)) skin.SetFloat(id, m.GetFloat(id));
                                foreach (var id in new[] { "_BaseMap", "_OutfitMap" }) if (m.HasProperty(id) && m.GetTexture(id)) { skin.SetTexture(id, m.GetTexture(id)); skin.SetTextureScale(id, m.GetTextureScale(id)); skin.SetTextureOffset(id, m.GetTextureOffset(id)); }
                            }
                            skin.SetFloat("_Skin", 1f); skin.SetFloat("_Scale", 3f); skin.SetFloat("_Wide", .5f); skin.SetColor("_RockColor", Palette.Hex("#120b08")); skin.SetColor("_CrackColor", Palette.Hex("#ff5a10").linear * 2.4f); skins.Add(skin); return skin;
                        }).ToArray();
                    }
                }
            }
            /// <summary>Lets the light through: only a dark shade of the body is left (the bones shine through it).</summary>
            public void Veil(float cover)
            {
                foreach (var s in skins) { s.SetFloat("_Cover", cover); s.SetFloat("_SrcBlend", 5f); s.SetFloat("_DstBlend", 10f); s.SetFloat("_ZWrite", 0f); s.renderQueue = 3000; }
            }
            public void Off()
            {
                foreach (var (r, m) in before) if (r) r.sharedMaterials = m;
                before.Clear(); foreach (var s in skins) Destroy(s); skins.Clear(); of = null;
            }
        }

        /// <summary>The bones of a body light up through its dark skin.</summary>
        sealed class Xray
        {
            readonly KombatGame g; readonly Coat coat = new(); Skeleton bones; View shown;
            public Xray(KombatGame game) => g = game;
            public void Show(View v)
            {
                if (shown == null) { coat.Wear(v, 1f, 0f); coat.Veil(.55f); shown = v; }
                bones = Skeleton.For(v.figure, bones); bones?.Follow(true);
            }
            public void Hide() { if (shown == null) return; shown = null; coat.Off(); }
        }
    }
}
