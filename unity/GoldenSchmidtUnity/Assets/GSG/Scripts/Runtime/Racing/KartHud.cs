using UnityEngine;
using UnityEngine.UIElements;

namespace GSG.Racing
{
    /// <summary>
    /// HUD of one kart driver: place, lap, coins, item and short calls. On the phone the item sits on its button,
    /// on the console in a slot at the top left of each half of the screen.
    /// </summary>
    public sealed class KartHud
    {
        readonly Kart kart; readonly KartSim sim; readonly VisualElement root, item, die;
        readonly Label place, lap, coins, itemName;
        readonly RaceUi.Pop note, place2; readonly float k;
        readonly Hud touch;
        KartItem shown; int shownLeft = -1, lastPlace, face = 1; float dieFor, tick; bool rolled;
        static readonly Color[] PlaceColors = { Palette.Gold, Palette.Hex("#dfe6f5"), Palette.Hex("#e0a074"), Palette.Paper, Palette.Paper, Palette.Paper };

        public VisualElement Root => root;

        public KartHud(KartSim sim, Kart kart, VisualElement layer, Hud touch, bool split)
        {
            this.sim = sim; this.kart = kart; this.touch = touch;
            bool tv = touch == null; k = tv ? split ? 1.15f : 1.3f : 1f;
            root = layer;
            // Place: the big number everybody looks for.
            var corner = RaceUi.Box(root); corner.style.flexDirection = FlexDirection.Row; corner.style.alignItems = Align.FlexEnd;
            // The second player's number sits at the outer edge: the map lies between the two halves.
            bool right = tv && split && kart.index == 1;
            if (right) corner.At(null, null, 24f, 18f); else if (tv) corner.At(24f, null, null, 18f); else corner.At(74f, 6f);
            place = RaceUi.Label(corner, "6", 58f * k, Palette.Paper, true, TextAnchor.LowerLeft, 3f);
            var of = RaceUi.Label(corner, $"/{sim.karts.Length}", 22f * k, Palette.Paper, true, TextAnchor.LowerLeft, 2f); of.style.marginBottom = 9f * k;
            var status = RaceUi.Box(root); status.style.flexDirection = FlexDirection.Row;
            if (tv) status.At(null, 20f, 22f); else status.At(166f, 14f);
            lap = Chip(status); coins = Chip(status);
            var purse = RaceUi.Box(coins.parent, 15f * k, 15f * k).Edge(Palette.GoldDeep, 8f * k, 3f); purse.style.backgroundColor = Palette.Accent; purse.style.marginRight = 6f * k; purse.SendToBack();

            if (tv)
            {
                var slot = RaceUi.Box(root, 82f * k, 82f * k).Glass(41f * k, 4f).At(20f, 18f); slot.style.alignItems = Align.Center; slot.style.justifyContent = Justify.Center;
                item = RaceUi.Box(slot, 54f * k, 54f * k);
                itemName = RaceUi.Label(root, "", 20f, Palette.Paper, true, TextAnchor.MiddleLeft, 2f).At(28f + 82f * k, 18f + 28f * k);
            }
            else
            {
                // The item button shows the item itself.
                var button = touch.Root.Q("btn-item"); button.Q(className: "gsg-action__icon").style.display = DisplayStyle.None;
                item = RaceUi.Box(button, 50f, 44f); item.PlaceBehind(button.Q<Label>());
                itemName = button.Q<Label>();
            }
            item.generateVisualContent += ctx =>
            {
                if (kart.roulette > 0f) KartIcons.Draw(ctx, (KartItem)(1 + (int)(Time.time * 14f) % 10), item.contentRect, 3);
                else KartIcons.Draw(ctx, kart.item, item.contentRect, kart.itemLeft);
            };
            var middle = RaceUi.Box(root).At(0f, null, 0f); middle.style.top = Length.Percent(tv ? 15f : 14f); middle.style.alignItems = Align.Center;
            die = RaceUi.Box(middle, 58f * k, 58f * k); die.generateVisualContent += ctx => KartIcons.Die(ctx, die.contentRect, face, rolled ? face == 1 ? Palette.BarLow : Palette.Accent : Palette.Paper); die.Show(false);
            note = new RaceUi.Pop(middle, (tv ? 46f : 34f) * k, 3f);
            place2 = new RaceUi.Pop(root, 22f * k, 2f); place2.Element.At(null, null, null, tv ? 100f : null); if (right) { place2.Element.style.right = 28f; place2.Element.style.left = StyleKeyword.Auto; } else if (tv) place2.Element.style.left = 28f; else place2.Element.At(78f, 72f);
        }

        Label Chip(VisualElement parent)
        {
            var c = RaceUi.Box(parent).Glass(13f * k).Pad(10f * k, 4f * k); c.style.flexDirection = FlexDirection.Row; c.style.alignItems = Align.Center; c.style.marginRight = 6f;
            return RaceUi.Label(c, "", 15f * k, Palette.Paper);
        }

        public void Say(string text, Color color, float seconds) => note.Say(text, color, seconds);
        public void Rush() => note.Say("Goldrausch!", Palette.Gold, 1.6f);
        public void Rolled(int pips) { face = pips; rolled = true; dieFor = 1.5f; note.Say(KartIcons.Luck[pips], pips == 1 ? Palette.Warn : Palette.Accent, 1.4f); die.MarkDirtyRepaint(); }

        public void Tick(float dt)
        {
            note.Tick(dt); place2.Tick(dt);
            if (kart.place != lastPlace)
            {
                if (lastPlace > 0 && sim.running && !kart.finished) place2.Say(kart.place < lastPlace ? "Überholt!" : "Zurückgefallen", kart.place < lastPlace ? Palette.TileSafe : Palette.BarLow, 0.7f);
                lastPlace = kart.place; place.text = kart.place.ToString(); place.style.color = PlaceColors[Mathf.Clamp(kart.place - 1, 0, 5)];
            }
            lap.Set($"Runde {Mathf.Clamp(kart.lap + 1, 1, sim.laps)}/{sim.laps}"); coins.Set(kart.coins.ToString());
            if (kart.roulette > 0f) { if ((tick -= dt) <= 0f) { tick = 0.07f; item.MarkDirtyRepaint(); Sfx.Play("tick", 0.35f, 1f + kart.roulette * 0.4f); } shown = KartItem.None; shownLeft = -1; itemName.Set(touch == null ? "" : "…"); }
            else if (shown != kart.item || shownLeft != kart.itemLeft)
            {
                shown = kart.item; shownLeft = kart.itemLeft; item.MarkDirtyRepaint();
                itemName.Set(touch == null ? KartIcons.Names[(int)kart.item] : "Item");
                touch?.SetActionEnabled("item", kart.item != KartItem.None);
            }
            if (kart.dice > 0f) { rolled = false; dieFor = 0.3f; if ((tick -= dt) <= 0f) { tick = 0.06f; face = 1 + (face + 2) % 6; die.MarkDirtyRepaint(); Sfx.Play("tick", 0.5f, 0.8f); } }
            dieFor -= dt; die.Show(dieFor > 0f);
            if (dieFor > 0f && !Fx.Reduced) die.style.rotate = new Rotate(rolled ? 0f : Mathf.Sin(Time.time * 30f) * 16f);
        }
    }
}
