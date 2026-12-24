using System.Collections.Generic;
using System.Linq;
using UnityEngine;
using static GSG.Kit;

namespace GSG.Kombat
{
    /// <summary>
    /// The shield behind which a fighter blocks (the web view's kombatShield.ts): a golden round-shouldered shield with the
    /// crown, two crossed sickles around a watching eye, or a plate of broken lava rock with horns. It unfolds in a tenth of
    /// a second, gives way under a blow and grows for the Goldschild. The rules alone decide what is blocked.
    /// </summary>
    public partial class KombatGame
    {
        sealed class Shield
        {
            const float Opens = .10f, Folds = .13f, Jolt = 220f;
            readonly KombatGame g; readonly string faction; readonly Transform root, body; readonly Transform[] blades = new Transform[2]; readonly Material glow; readonly List<Puff> licks = new(); readonly Renderer[] parts;
            float open, y = 1.04f, low = 1f; public float Lean { get; private set; }
            bool Shown => root.gameObject.activeSelf;

            public Shield(KombatGame game, string faction)
            {
                g = game; this.faction = faction; root = new GameObject("Schild " + faction).transform; body = new GameObject("Körper").transform; body.SetParent(root, false);
                GameObject Add(string name, Mesh mesh, Material look, Vector3 at = default) => Part(body, name, mesh, look, at);
                if (faction == "garde")
                {
                    // Seen from the front its face lies at -z: plates grow from there.
                    var shape = Plates.Outline(-.30f, .40f, -.33f, .30f, -.32f, .02f, -.25f, -.22f, -.12f, -.40f, 0f, -.48f, .12f, -.40f, .25f, -.22f, .32f, .02f, .33f, .30f, .30f, .40f, .14f, .42f, 0f, .47f, -.14f, .42f);
                    var gold = Toon(Palette.Hex("#f0b43a"), 0f, .5f, Palette.Hex("#6b3f05") * .4f); var field = Toon(Palette.KombatCrimson, 0f, .35f); var pale = Toon(Palette.Hex("#ffd978"), 0f, .5f, Palette.Hex("#a86a10") * .5f);
                    Add("Feld", Plates.Bend(Plates.Plate(shape, .02f, .008f), .55f), field); Add("Rand", Plates.Bend(Plates.Frame(shape, Plates.Grown(shape, .85f), .055f, .012f), .55f), gold);
                    for (int i = 0; i < 12; i++)
                    {
                        float a = i / 12f * Mathf.PI * 2f, inner = .17f, outer = i % 2 == 0 ? .275f : .235f, w = .022f; Vector2 d = new(Mathf.Cos(a), Mathf.Sin(a)), n = new(-d.y, d.x);
                        Add("Strahl", Plates.Bend(Plates.Plate(new[] { d * inner - n * w, d * outer, d * inner + n * w }, .030f), .55f), pale);
                    }
                    var crown = Plates.Outline(-.135f, -.075f, .135f, -.075f, .165f, .105f, .075f, .02f, 0f, .145f, -.075f, .02f, -.165f, .105f);
                    Add("Krone", Plates.Bend(Plates.Plate(crown, .058f, .012f), .55f), pale); Add("Reif", Plates.Bend(Plates.Plate(Plates.Outline(-.135f, -.115f, .135f, -.115f, .135f, -.088f, -.135f, -.088f), .05f, .006f), .55f), gold);
                    foreach (var (x, h) in new[] { (-.27f, .34f), (.27f, .34f), (-.285f, .04f), (.285f, .04f), (-.17f, -.27f), (.17f, -.27f) }) Add("Niete", Plates.Ball(new Vector3(.020f, .020f, .014f), default, 8, 5), pale, new Vector3(x, h, .55f * x * x - .055f));
                }
                else if (faction == "schatten")
                {
                    var dark = Toon(Palette.Hex("#1c1430"), 0f, .5f, Palette.Hex("#1a0b38") * .8f); var steel = Toon(Palette.Hex("#4a3b6b"), 0f, .5f, Palette.Hex("#1c0f38") * .7f); var edge = Toon(Palette.Hex("#d9bdff"), 0f, .2f, Palette.Hex("#9b45ff") * 1.5f);
                    Add("Platte", Plates.Bend(Plates.Plate(Plates.Outline(0f, .44f, .20f, .24f, .30f, 0f, .20f, -.24f, 0f, -.44f, -.20f, -.24f, -.30f, 0f, -.20f, .24f), .022f, .010f), .5f), dark);
                    for (int i = 0; i < 2; i++)
                    {
                        var b = blades[i] = new GameObject("Sichel").transform; b.SetParent(body, false); b.localPosition = new Vector3(0f, 0f, -.03f - .035f * i); if (i == 1) b.localScale = new Vector3(-1f, 1f, 1f);
                        Part(b, "Stahl", Plates.Plate(Plates.Sickle(.50f, .30f, .16f), .022f, .006f), steel, Vector3.zero); Part(b, "Schneide", Plates.Plate(Plates.Sickle(.50f, .305f, .268f), .030f, .005f), edge, new Vector3(0f, 0f, .004f), null, false);
                    }
                    Add("Auge", Plates.Plate(Plates.Outline(0f, .07f, .12f, 0f, 0f, -.07f, -.12f, 0f), .10f, .012f), edge); Add("Pupille", Plates.Plate(Plates.Outline(0f, .055f, .018f, 0f, 0f, -.055f, -.018f, 0f), .112f), dark);
                }
                else
                {
                    var shape = Plates.Outline(-.36f, .56f, -.33f, .18f, -.33f, -.08f, -.22f, -.32f, -.02f, -.47f, .18f, -.34f, .32f, -.10f, .33f, .18f, .36f, .56f, .20f, .34f, 0f, .27f, -.20f, .34f);
                    var rock = Glowing(Palette.Hex("#3a221b"), Palette.Hex("#ff5a0e"), 3f, .35f, .7f); glow = Glowing(Palette.Hex("#c23a08"), Palette.Hex("#ff7a14"), 2.2f, 1f, 1f, true); var dice = Plates.Dice(29);
                    Add("Glut", Plates.Bend(Plates.Plate(Plates.Grown(shape, .95f), .014f), .5f), glow); foreach (var p in Plates.Shatter(shape, Plates.SeedsIn(shape, 11, 23), .017f)) { float deep = .045f + .025f * dice(); Add("Fels", Plates.Bend(Plates.Plate(p, deep, .012f), .5f), rock); }
                    for (int i = 0; i < 26; i++) { float x = (dice() - .5f) * .64f; licks.Add(Puffs.Of(dice() * .6f, .34f + .16f * dice(), new Vector3(x, .20f + .9f * x * x + .12f * dice(), -.03f), new Vector3(0f, .55f + .35f * dice(), 0f), .055f + .035f * dice(), .14f, .85f, 1.8f, 1f, dice())); }
                }
                parts = root.GetComponentsInChildren<Renderer>(); root.gameObject.SetActive(false);
            }

            public void Hide() { open = 0f; Lean = 0f; if (Shown) root.gameObject.SetActive(false); }
            public void Drop() { if (root) Destroy(root.gameObject); }

            /// <summary>`at`: middle of the body; `hurt`: ms since the last blocked blow; `strong`: the Goldschild.</summary>
            public void Show(bool held, bool strong, bool crouch, int face, Vector3 at, float hurt, float now, float dt)
            {
                open = Fx.Reduced ? held ? 1f : 0f : Mathf.Clamp01(open + (held ? dt / Opens : -dt / Folds)); Lean = 0f;
                if (open <= 0f) { if (Shown) root.gameObject.SetActive(false); return; }
                float goal = crouch ? .56f : 1.04f, size = crouch ? .88f : 1f, quick = Shown ? 1f - Mathf.Exp(-18f * dt) : 1f, jolt = Fx.Reduced || hurt < 0f || hurt > Jolt ? 0f : Mathf.Pow(1f - hurt / Jolt, 2f);
                y = Mathf.Lerp(y, goal, quick); low = Mathf.Lerp(low, size, quick); float u = 1f - Mathf.Pow(1f - open, 3f), pop = 1f + .10f * Mathf.Sin(u * Mathf.PI) + .04f * jolt;
                root.gameObject.SetActive(true); root.position = new Vector3(at.x + face * (.46f - .10f * jolt), at.y - Half + y, -.16f);
                // Its face looks past the camera towards the opponent.
                root.rotation = Quaternion.Euler(0f, -face * (90f - 41f), 0f) * Quaternion.Euler(0f, 0f, face * -14f * jolt); root.localScale = Vector3.one * (Mathf.Max(.02f, u) * pop * low * (strong ? 1.22f : 1f));
                for (int i = 0; i < 2; i++) if (blades[i]) blades[i].localRotation = Quaternion.Euler(0f, 0f, (i == 0 ? -1f : 1f) * (.34f + 1.5f * (1f - u) - .12f * jolt) * Mathf.Rad2Deg);
                if (glow) { glow.SetFloat("_Heat", 1f + .2f * Mathf.Sin(now * 9f) + 1.8f * jolt); g.shieldFires.Add((licks, root.localToWorldMatrix, u)); }
                Lean = held ? .05f + .16f * jolt : 0f;
            }
        }
        /// <summary>Flames on shields, drawn with those of the specials.</summary>
        readonly List<(List<Puff> list, Matrix4x4 at, float k)> shieldFires = new();
        void DrawShieldFires()
        {
            foreach (var (list, at, k) in shieldFires) flames.Draw(list, Time.time, PuffLook.Flame.Fading(k), at, default, .6f);
            shieldFires.Clear();
        }

        /// <summary>Shows the shield of a fighter who blocks or holds the Goldschild.</summary>
        void Guard(View v, Kombatant b, double now, float dt)
        {
            bool strong = b.act == "gSchild" && now - b.actAt >= KombatSim.ParryFrom - 60 && now - b.actAt < KombatSim.ParryTo + 80;
            if (v.shield == null || v.shieldOf != v.faction) { v.shield?.Drop(); v.shieldOf = v.faction; v.shield = v.faction == "" ? null : new Shield(this, v.faction); }
            if (v.shield == null) return;
            bool held = !v.hidden && (strong || b.act == "" && (b.guard && b.stun == "" || b.stun == "block"));
            v.shield.Show(held, strong, b.crouch, b.face, v.root.position, b.stun == "block" ? (float)(now - v.stunAt) : -1f, Time.time, dt);
            // Behind the shield the body braces itself.
            if (v.shield.Lean > 0f) v.root.rotation = Quaternion.AngleAxis(b.face * v.shield.Lean * Mathf.Rad2Deg, Vector3.forward) * v.root.rotation;
        }
    }
}
