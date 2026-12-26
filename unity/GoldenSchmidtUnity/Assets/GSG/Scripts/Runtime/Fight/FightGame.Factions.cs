using System.Collections.Generic;
using UnityEngine;
using static GSG.Kit;

namespace GSG.Fight
{
    /// <summary>
    /// What the factions look like in the platform fight: light and smoke in the colours of Golden Kombat, the steps
    /// through shadow and flame, the bursts of the big specials and the Schattenkette. The moves themselves come from
    /// the rules (<see cref="FightSim.Acts"/>); everything here follows their clock and works from any moment on.
    /// </summary>
    public partial class FightGame
    {
        static Color Light(string faction) => Kombat.KombatGame.FactionColor(faction);
        static Color Smoke(string faction) => faction == "schatten" ? Palette.KombatShadowMid : faction == "flammen" ? Palette.KombatFireGlow : Palette.IsleSand;

        /// <summary>Out of sight between two puffs: the invulnerable part of a step or leap.</summary>
        static bool Vanished(Brawler b, double now)
        {
            var def = b.act != "" ? FightSim.Moves[b.act] : null;
            return def?.inv != null && (def.dash != null || def.rise != null) && CombatKit.InWindow(now - b.actAt, def.inv[0], def.inv[1]);
        }

        const double BurstMs = 240;

        /// <summary>The wave of a charged special in place: its latest hit circle and how far the wave is (0…1).</summary>
        static HitBox Burst(Brawler b, double now, out float wave)
        {
            wave = -1f;
            var acts = FightSim.Acts[b.faction];
            if (b.act == "" || b.act != acts["half"] && b.act != acts["full"]) return null;
            HitBox last = null;
            foreach (var box in FightSim.Moves[b.act].hits ?? System.Array.Empty<HitBox>())
                if (now - b.actAt >= box.from) last = box;
            if (last == null || now - b.actAt >= last.from + BurstMs) return null;
            wave = (float)((now - b.actAt - last.from) / BurstMs);
            return last;
        }

        /// <summary>Puffs, bursts and light of a fighter's move; each hit circle flares once when it opens.</summary>
        void DrawFaction(View v, Brawler b, double now)
        {
            bool gone = Vanished(b, now);
            if (gone != v.vanished)
            {
                v.vanished = gone;
                Fx.Dust(v.root.position, Smoke(b.faction), 22);
                Fx.Glow(v.root.position, Light(b.faction), 14);
                if (gone) Sfx.Play(b.faction == "schatten" ? "vanish" : "fire", v.seat.isPlayer ? 1f : .55f);
            }
            DrawChain(v, b, now);
            var hits = b.act != "" ? FightSim.Moves[b.act].hits : null;
            if (v.flaredAt != b.actAt) { v.flaredAt = b.actAt; v.flares = 0; }
            if (hits == null || trainingPaused) return;
            double t = now - b.actAt;
            for (; v.flares < hits.Length && t >= hits[v.flares].from; v.flares++)
            {
                var box = hits[v.flares];
                if (t >= box.to || b.faction == "garde" || b.act == "sKette" || b.weapon != "") continue;
                var at = W(b.x + b.face * box.x, b.y + box.y);
                if (box.r < .9f) { Fx.Glow(at, Light(b.faction), 5); continue; }
                // Out of the ground, all around or through the air: the big ones.
                Fx.Splash(at, Light(b.faction), 26); Fx.Glow(at, Light(b.faction), 16);
                Fx.Dust(W(b.x + b.face * box.x, b.y + .1), Smoke(b.faction), 16);
                if (FightSim.Moves[b.act].guard == "low") { Shake(.22f); Sfx.Play(b.faction == "flammen" ? "burst" : "ink", v.seat.isPlayer ? .8f : .5f); }
            }
        }

        const int Links = 12;

        /// <summary>Chain and sickle: thrown out to the reach of the rules, then hauled back.</summary>
        void DrawChain(View v, Brawler b, double now)
        {
            double t = now - b.actAt;
            bool on = b.act == "sKette" && t >= 90 && t < 420;
            if (!on) { if (v.chain) v.chain.gameObject.SetActive(false); return; }
            if (!v.chain)
            {
                v.chain = new GameObject("Schattenkette").transform;
                v.chain.SetParent(transform, false);
                var link = Torus(.07f, .022f, 12, 5);
                var steel = Toon(Palette.Stone2, .7f, .3f, Palette.Hold * .35f);
                for (int i = 0; i < Links; i++)
                    Part(v.chain, "Glied", link, steel, Vector3.zero, new Vector3(1.5f, 1f, 1f), false).transform.localRotation = Quaternion.Euler(i % 2 * 90f, 0f, 0f);
                Part(v.chain, "Sichel", Torus(.2f, .04f, 18, 5), Toon(Palette.Hold, .6f, .2f, Palette.Hold * .8f), Vector3.zero, new Vector3(1f, .5f, .7f), false);
            }
            v.chain.gameObject.SetActive(true);
            var box = FightSim.Moves["sKette"].hits[^1];
            float reach = (float)(box.x + box.r) * (t < 200 ? Mathf.SmoothStep(0f, 1f, (float)(t - 90) / 110f) : Mathf.SmoothStep(1f, 0f, (float)(t - 200) / 220f));
            Vector3 hand = v.figure.Hand ? v.figure.Hand.position : v.root.position + Vector3.up * .3f, tip = W(b.x + b.face * reach, b.y + box.y);
            hand.z = tip.z = -.1f;
            for (int i = 0; i < v.chain.childCount; i++) v.chain.GetChild(i).position = Vector3.Lerp(hand, tip, (i + 1f) / v.chain.childCount);
        }

        /// <summary>What the button says while a special charges.</summary>
        static readonly Dictionary<string, string> Short = new()
        {
            ["superPunch"] = "Schlag", ["sunPulse"] = "Puls", ["sunQuake"] = "Beben", ["sKette"] = "Kette", ["sFontaene"] = "Fontäne", ["sWelle"] = "Welle",
            ["fBall"] = "Ball", ["fWalze"] = "Walze", ["fMeteor"] = "Meteor"
        };

        /// <summary>Name of a charged special with its direction, as in the web view.</summary>
        static string SpecialName(string act, bool left)
        {
            if (act == "") return "In der Luft schon verbraucht";
            var def = FightSim.Moves[act];
            return (def.dash != null ? left ? "Links · " : "Rechts · " : def.rise != null ? "Oben · " : def.fall != null ? "Unten · " : "") + FightSim.MoveNames[act];
        }
    }
}
