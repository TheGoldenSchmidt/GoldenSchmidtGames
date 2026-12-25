using UnityEngine;
using UnityEngine.UIElements;

namespace GSG.Racing
{
    /// <summary>Item pictures and the luck die, drawn as vectors (no image files).</summary>
    public static class KartIcons
    {
        public static readonly string[] Names = { "", "Blasebalg", "Drei Blasebälge", "Goldklumpen", "Drei Goldklumpen", "Spürhammer", "Ölkanne", "Amboss", "Goldrüstung", "Schmelzblitz", "Glückswürfel" };
        /// <summary>What each item does, for the overview in the menus.</summary>
        public static readonly string[] Effects = { "",
            "Ein kurzer Turbo.", "Drei Turbos nacheinander.", "Rollt geradeaus und prallt von Banden ab.", "Drei Würfe nacheinander.",
            "Verfolgt das Kart vor dir.", "Pfütze hinter dir: Wer hineinfährt, dreht sich.", "Fällt auf Platz 1. Führst du selbst, trifft er Platz 2.",
            "Sechs Sekunden schnell und unverwundbar.", "Alle anderen schrumpfen und werden langsamer.", "Bei einer Eins Pech, sonst Glück: Turbo, Gold, Platztausch …" };
        public const string Coins = "Goldmünzen machen dich schneller, bis zu zehn zählen. Ein Treffer kostet drei.";
        public static readonly string[] Luck = { "", "Pech: Dreher!", "Goldregen!", "Riesenturbo!", "Drei Goldklumpen!", "Platztausch!", "Jackpot!" };

        public static void Draw(MeshGenerationContext ctx, KartItem item, Rect r, int left = 1)
        {
            if (item == KartItem.None) return;
            var p = ctx.painter2D; float u = Mathf.Min(r.width, r.height) / 100f; var o = r.center - new Vector2(50f, 50f) * u;
            p.lineCap = LineCap.Round; p.lineJoin = LineJoin.Round; p.strokeColor = Palette.Ink; p.lineWidth = 6f * u;
            Vector2 P(float x, float y) => o + new Vector2(x, y) * u;
            void Shape(Color c, params float[] xy)
            {
                p.fillColor = c; p.BeginPath(); p.MoveTo(P(xy[0], xy[1]));
                for (int i = 2; i < xy.Length; i += 2) p.LineTo(P(xy[i], xy[i + 1]));
                p.ClosePath(); p.Fill(); p.Stroke();
            }
            void Disc(Color c, float x, float y, float rad) { p.fillColor = c; p.BeginPath(); p.Arc(P(x, y), rad * u, 0f, 360f); p.Fill(); p.Stroke(); }
            void Bellows(float x, float y, float s)
            {
                Shape(Palette.Pusher, x - 26 * s, y - 20 * s, x + 14 * s, y - 14 * s, x + 14 * s, y + 14 * s, x - 26 * s, y + 20 * s); Shape(Palette.Gold, x + 14 * s, y - 7 * s, x + 34 * s, y - 4 * s, x + 34 * s, y + 4 * s, x + 14 * s, y + 7 * s);
                p.BeginPath(); p.MoveTo(P(x - 12 * s, y - 17 * s)); p.LineTo(P(x - 12 * s, y + 17 * s)); p.MoveTo(P(x + 2 * s, y - 15 * s)); p.LineTo(P(x + 2 * s, y + 15 * s)); p.Stroke();
            }
            void Nugget(float x, float y, float s) => Shape(Palette.Accent, x - 22 * s, y - 6 * s, x - 8 * s, y - 22 * s, x + 14 * s, y - 18 * s, x + 24 * s, y + 2 * s, x + 12 * s, y + 20 * s, x - 14 * s, y + 18 * s);
            switch (item)
            {
                case KartItem.Bellows: Bellows(46f, 50f, 1.25f); break;
                case KartItem.TripleBellows:
                    if (left > 2) Bellows(48f, 22f, 0.72f); if (left > 1) Bellows(48f, 78f, 0.72f); Bellows(48f, 50f, 0.86f); break;
                case KartItem.Nugget: Nugget(50f, 50f, 1.5f); break;
                case KartItem.TripleNugget: if (left > 2) Nugget(50f, 26f, 0.95f); if (left > 1) Nugget(28f, 68f, 0.95f); Nugget(71f, 68f, 0.95f); break;
                case KartItem.Tracker: Shape(Palette.IslePlank, 44f, 42f, 56f, 42f, 56f, 92f, 44f, 92f); Shape(Palette.Pusher, 18f, 14f, 82f, 14f, 82f, 46f, 18f, 46f); Shape(Palette.Gold, 10f, 10f, 24f, 10f, 24f, 50f, 10f, 50f); Disc(Palette.Paper, 58f, 30f, 8f); break;
                case KartItem.Oil: Shape(Palette.Stone2, 26f, 40f, 74f, 40f, 82f, 88f, 18f, 88f); Shape(Palette.Stone2, 40f, 40f, 46f, 22f, 60f, 22f, 60f, 40f); p.BeginPath(); p.MoveTo(P(74f, 48f)); p.LineTo(P(94f, 26f)); p.Stroke(); Disc(Palette.Hold, 50f, 66f, 11f); break;
                case KartItem.Anvil: Shape(Palette.Stone2, 8f, 26f, 80f, 26f, 94f, 34f, 66f, 48f, 62f, 66f, 80f, 82f, 22f, 82f, 40f, 66f, 36f, 48f, 8f, 42f); break;
                case KartItem.Armor: Shape(Palette.Gold, 50f, 8f, 86f, 22f, 84f, 54f, 50f, 92f, 16f, 54f, 14f, 22f); Shape(Palette.Accent, 50f, 24f, 58f, 44f, 78f, 44f, 62f, 56f, 68f, 74f, 50f, 63f, 32f, 74f, 38f, 56f, 22f, 44f, 42f, 44f); break;
                case KartItem.Shrink: Shape(Palette.Door, 58f, 6f, 22f, 54f, 46f, 54f, 38f, 94f, 78f, 40f, 54f, 40f); break;
                case KartItem.Dice: Die(ctx, new Rect(o, Vector2.one * 100f * u), 6, Palette.Paper); break;
            }
        }

        public static void Die(MeshGenerationContext ctx, Rect r, int pips, Color paper)
        {
            var p = ctx.painter2D; float u = Mathf.Min(r.width, r.height) / 100f; var o = r.center - new Vector2(50f, 50f) * u;
            Vector2 P(float x, float y) => o + new Vector2(x, y) * u;
            p.lineJoin = LineJoin.Round; p.lineWidth = 7f * u; p.strokeColor = Palette.Ink; p.fillColor = paper;
            p.BeginPath(); p.MoveTo(P(24f, 10f)); p.ArcTo(P(90f, 10f), P(90f, 90f), 15f * u); p.ArcTo(P(90f, 90f), P(10f, 90f), 15f * u); p.ArcTo(P(10f, 90f), P(10f, 10f), 15f * u); p.ArcTo(P(10f, 10f), P(90f, 10f), 15f * u); p.ClosePath(); p.Fill(); p.Stroke();
            p.fillColor = pips == 1 ? Palette.Pusher : Palette.Ink;
            void Dot(float x, float y) { p.BeginPath(); p.Arc(P(x, y), (pips == 1 ? 13f : 8.5f) * u, 0f, 360f); p.Fill(); }
            if (pips % 2 == 1) Dot(50f, 50f);
            if (pips > 1) { Dot(30f, 30f); Dot(70f, 70f); }
            if (pips > 3) { Dot(70f, 30f); Dot(30f, 70f); }
            if (pips == 6) { Dot(30f, 50f); Dot(70f, 50f); }
        }
    }
}
