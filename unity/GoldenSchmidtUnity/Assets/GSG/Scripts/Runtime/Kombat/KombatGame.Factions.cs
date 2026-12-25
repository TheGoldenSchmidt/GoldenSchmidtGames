using System.Collections.Generic;
using System.Linq;
using UnityEngine;
using UnityEngine.UIElements;
using static GSG.Kit;

namespace GSG.Kombat
{
    /// <summary>How the three factions look wherever they are named: colours, mark, banner, and who may pick which.</summary>
    public partial class KombatGame
    {
        sealed class FactionLook
        {
            /// <summary>Short name for the result table, and what the faction is good at.</summary>
            public string brief, text, line;
            /// <summary>Light of the faction; card with its border, writing and mark; cloth of the banner with its edge.</summary>
            public Color glow, card, border, ink, mark, soft, cloth, edge;
        }

        // Colours straight from the palette: the order in which static fields of other files are filled is open.
        static readonly Dictionary<string, FactionLook> Looks = new()
        {
            ["garde"] = new FactionLook { brief = "Garde", text = "Schwere Rüstung, harte Treffer, Goldmünzen, Goldstatue und Konter mit dem Goldschild.", line = "Harte Treffer und Konter",
                glow = Palette.Gold, card = Palette.Gold, border = Palette.KombatBronze, ink = Palette.Ink, mark = Palette.KombatBronze, soft = Palette.KombatBronzeDeep, cloth = Palette.GoldDeep, edge = Palette.Gold },
            ["schatten"] = new FactionLook { brief = "Schatten", text = "Schnell, lange Kombos, Wurfklinge, Sichelkette, Teleport und Rutschtritt.", line = "Tempo und lange Kombos",
                glow = Palette.Hold, card = Palette.KombatShadowMid, border = Palette.Hold, ink = Palette.Paper, mark = Palette.Hold, soft = Palette.Hold, cloth = Palette.KombatShadow, edge = Palette.Hold },
            ["flammen"] = new FactionLook { brief = "Flammen", text = "Feuerbälle, Giftwolke, Sprung durch die Glut und Flammenhaken.", line = "Feuer, Gift und Druck",
                glow = Palette.KombatEmber, card = Palette.KombatFire, border = Palette.KombatEmber, ink = Palette.Paper, mark = Palette.KombatFireGlow, soft = Palette.KombatFireGlow, cloth = Palette.KombatFire, edge = Palette.KombatEmber }
        };
        static FactionLook LookOf(string faction) => Looks.TryGetValue(faction ?? "", out var look) ? look : Looks["garde"];
        /// <summary>One line about a faction, for the console's choice.</summary>
        public static string FactionLine(string faction) => LookOf(faction).line;
        public static Color FactionColor(string faction) => LookOf(faction).glow;
        /// <summary>The faction a figure is tied to, "" if it may pick.</summary>
        public static string FixedFaction(string figure) => figure != null && KombatSim.FigureFaction.TryGetValue(figure, out var own) ? own : "";

        /// <summary>The faction marks of the web view on a 48 × 48 grid: the Garde's crown, the Schattenklan's crescent, the Flammenteufel's flame with two horns.</summary>
        static void DrawEmblem(MeshGenerationContext ctx, string faction, Rect r, Color color)
        {
            if (!Looks.ContainsKey(faction ?? "")) return;
            var p = ctx.painter2D;
            float s = Mathf.Min(r.width, r.height) / 48f;
            Vector2 P(float x, float y) => new Vector2(r.x + x * s, r.y + y * s);
            p.fillColor = color;
            p.BeginPath();
            if (faction == "garde")
            {
                p.MoveTo(P(6, 36)); p.LineTo(P(6, 14)); p.LineTo(P(16, 24)); p.LineTo(P(24, 10)); p.LineTo(P(32, 24)); p.LineTo(P(42, 14)); p.LineTo(P(42, 36));
            }
            else if (faction == "schatten")
            {
                p.Arc(P(24f, 24f), 18f * s, 55.4f, 304.6f, ArcDirection.Clockwise);
                p.Arc(P(31.76f, 24f), 15f * s, 279.4f, 80.6f, ArcDirection.CounterClockwise);
            }
            else
            {
                p.MoveTo(P(24, 44)); p.BezierCurveTo(P(7, 43), P(5, 22), P(11, 6)); p.BezierCurveTo(P(13, 15), P(17, 19), P(20, 18)); p.BezierCurveTo(P(21, 12), P(22, 8), P(24, 4));
                p.BezierCurveTo(P(26, 8), P(27, 12), P(28, 18)); p.BezierCurveTo(P(31, 19), P(35, 15), P(37, 6)); p.BezierCurveTo(P(43, 22), P(41, 43), P(24, 44));
            }
            p.ClosePath(); p.Fill();
        }

        /// <summary>The mark of the Flammenteufel as an outline around its middle (1 = half its height), clockwise as the camera sees it.</summary>
        static Vector2[] FlameMark()
        {
            var at = new[] { new Vector2(24, 44), new Vector2(7, 43), new Vector2(5, 22), new Vector2(11, 6), new Vector2(13, 15), new Vector2(17, 19), new Vector2(20, 18), new Vector2(21, 12), new Vector2(22, 8), new Vector2(24, 4),
                new Vector2(26, 8), new Vector2(27, 12), new Vector2(28, 18), new Vector2(31, 19), new Vector2(35, 15), new Vector2(37, 6), new Vector2(43, 22), new Vector2(41, 43), new Vector2(24, 44) };
            var points = new List<Vector2>();
            for (int c = 0; c + 3 < at.Length; c += 3)
                for (int i = 0; i < 7; i++)
                {
                    float u = i / 7f, w = 1f - u;
                    var q = w * w * w * at[c] + 3f * w * w * u * at[c + 1] + 3f * w * u * u * at[c + 2] + u * u * u * at[c + 3];
                    points.Add(new Vector2(q.x - 24f, 24f - q.y) / 20f);
                }
            return points.ToArray();
        }

        readonly GameObject[,] banners = new GameObject[2, KombatSim.Factions.Length];
        /// <summary>Over either side the banner of the faction that fights there; before the pick the two free ones.</summary>
        void ShowBanners()
        {
            for (int side = 0; side < 2; side++)
            {
                string own = sim != null && side < sim.players.Count ? sim.players[side].faction : "", shown = own != "" ? own : side == 0 ? "garde" : "schatten";
                for (int i = 0; i < KombatSim.Factions.Length; i++) if (banners[side, i]) banners[side, i].SetActive(KombatSim.Factions[i] == shown);
            }
        }

        GameObject Banner(Vector3 at, string faction)
        {
            var look = LookOf(faction);
            var t = new GameObject("Banner " + look.brief).transform;
            t.SetParent(world, false);
            t.localPosition = at;
            Cyl(t, Palette.GoldDeep, new Vector3(0f, 1.7f, 0f), 0.05f, 2f, 0.6f).transform.localRotation = Quaternion.Euler(0f, 0f, 90f);
            var cloth = faction == "schatten" ? Shadow : look.cloth;
            Box(t, cloth, new Vector3(0f, 0f, 0f), new Vector3(1.7f, 3.3f, 0.05f), 1f);
            Box(t, look.edge, new Vector3(0f, -1.75f, 0f), new Vector3(1.7f, 0.18f, 0.06f), 0.6f);
            if (faction == "garde")
            {
                // Crown: a band with three spikes.
                var mark = Toon(Palette.Ink, 0.6f, 0.2f);
                Box(t, Palette.Ink, new Vector3(0f, 0.05f, -0.05f), new Vector3(0.9f, 0.26f, 0.03f), 0f).GetComponent<Renderer>().sharedMaterial = mark;
                for (int k = -1; k <= 1; k++)
                {
                    var spike = Part(t, "Zacke", Cone(3), mark, new Vector3(k * 0.36f, 0.18f, -0.05f), new Vector3(0.16f, k == 0 ? 0.55f : 0.42f, 0.03f), false);
                    spike.transform.localRotation = Quaternion.Euler(0f, 180f, 0f);
                }
            }
            else if (faction == "schatten")
            {
                // Crescent: a bright disc cut by one in the banner's colour.
                Cyl(t, Palette.Hold, new Vector3(0f, 0.2f, -0.05f), 0.48f, 0.02f, 0f).transform.localRotation = Quaternion.Euler(90f, 0f, 0f);
                var cut = Cyl(t, Palette.KombatShadowDeep, new Vector3(0.2f, 0.28f, -0.07f), 0.42f, 0.02f, 0f);
                cut.transform.localRotation = Quaternion.Euler(90f, 0f, 0f);
                cut.GetComponent<Renderer>().sharedMaterial = Toon(Shadow, 0f);
            }
            else Part(t, "Flamme", Plates.Plate(FlameMark(), 0.03f, 0f), Toon(look.edge, 0f, 0.2f, look.edge * 0.7f), new Vector3(0f, 0.15f, -0.05f), new Vector3(0.62f, 0.62f, 1f), false);
            return t.gameObject;
        }
    }
}
