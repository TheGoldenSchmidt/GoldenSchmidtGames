using UnityEngine;

namespace GSG
{
    /// <summary>
    /// Art bible – the single colour source of both Unity games.
    /// Style: bunte Gameshow-Hindernisbahn im Comic-Look – zwei harte Lichtstufen, dunkle
    /// Tintenkonturen, satte Bonbonfarben vor einem tiefen Abendhimmel.
    /// Mood: warme tiefe Abendsonne von der Seite, kühles violettes Himmelslicht in den Schatten.
    /// The course colours are the existing three.js/canvas parcours colours (LOOK_FILL), the
    /// temple colours those of the lava world, players use PLAYER_HEX of the app.
    /// </summary>
    public static class Palette
    {
        public static Color Hex(string hex)
        {
            ColorUtility.TryParseHtmlString(hex, out var c);
            return c;
        }

        // Course (parcoursCourses Look → colour, as in src/matches/games/parcours.tsx).
        public static readonly Color Floor = Hex("#ffd166");
        public static readonly Color Wall = Hex("#6544e8");
        public static readonly Color Door = Hex("#ff86c8");
        public static readonly Color DoorSolid = Hex("#4a2a5c");
        public static readonly Color Pusher = Hex("#e3263b");
        public static readonly Color Belt = Hex("#3a3f66");
        public static readonly Color Step = Hex("#ffe3a3");
        public static readonly Color Seesaw = Hex("#57e4cb");
        public static readonly Color Tile = Hex("#bfe6ff");
        public static readonly Color TileSafe = Hex("#7be38f");
        public static readonly Color Roller = Hex("#b23a48");
        public static readonly Color Ledge = Hex("#ffb347");
        public static readonly Color Finish = Hex("#fff9ed");
        public static readonly Color Trap = Hex("#ffe3a3");
        public static readonly Color Hold = Hex("#c98bff");
        public static readonly Color BarLow = Hex("#ff5f8f");
        public static readonly Color BarHigh = Hex("#ffe44e");
        public static readonly Color Goo = Hex("#8dff5a");

        // Shared frame.
        public static readonly Color Night = Hex("#1d2466");
        public static readonly Color Ink = Hex("#24133f");
        public static readonly Color Accent = Hex("#ffe44e");
        public static readonly Color Warn = Hex("#ff6a1f");
        public static readonly Color Paper = Hex("#fff9ed");
        public static readonly Color ShadowCool = Hex("#5a4a9e");
        public static readonly Color SkyTop = Hex("#1f2470");
        public static readonly Color SkyHorizon = Hex("#ff9fb0");
        public static readonly Color SkyBottom = Hex("#1a1450");
        public static readonly Color Sun = Hex("#fff2dc");

        // Temple and lava (src/three/lavaWorld.ts COLOR).
        public static readonly Color TempleNight = Hex("#2a0f0a");
        public static readonly Color Stone = Hex("#fff3dc");
        public static readonly Color StoneShadow = Hex("#8a5a4a");
        public static readonly Color Hot = Hex("#ff6a1f");
        public static readonly Color Rune = Hex("#57e4cb");
        public static readonly Color Lava = Hex("#ff5a14");
        public static readonly Color LavaGlow = Hex("#ffb347");
        public static readonly Color Crust = Hex("#1a0a06");
        public static readonly Color Own = Hex("#ffe44e");

        // Tank Trouble (src/three/tankWorld.ts): sandstone deck and two visibly distinct wall types.
        public static readonly Color TankSand = Hex("#d3c597");
        public static readonly Color TankSandDark = Hex("#c9b98a");
        public static readonly Color TankBase = Hex("#3b3524");
        public static readonly Color TankWall = Hex("#3b3550");
        public static readonly Color TankBrick = Hex("#b4553a");
        public static readonly Color TankCracked = Hex("#7d3b2a");
        public static readonly Color TankLaser = Hex("#e3263b");
        public static readonly Color TankTrace = Hex("#ffb52e");
        public static readonly Color TankNight = Hex("#2c2a1e");
        public static readonly Color TankScorch = Hex("#3a3330");

        // UI materials of the island world (designregeln.md).
        // Super Schulterkampf: the floating fighting island over the sea (island-world materials).
        public static readonly Color IsleGrass = Hex("#6fd16b");
        public static readonly Color IsleGrassDeep = Hex("#3f9a57");
        public static readonly Color IsleCliff = Hex("#c99a72");
        public static readonly Color IsleCliffDeep = Hex("#8a5a4a");
        public static readonly Color IsleSand = Hex("#ffe3a3");
        public static readonly Color IsleSea = Hex("#2f8fd8");
        public static readonly Color IsleSeaDeep = Hex("#1d4f9a");
        public static readonly Color IslePlank = Hex("#c98a4b");
        public static readonly Color IslePlankDeep = Hex("#8a5a3c");
        public static readonly Color IslePalm = Hex("#2f9a55");
        public static readonly Color IsleSteel = Hex("#cfe3ff");

        public static readonly Color Gold = Hex("#ffd777");
        public static readonly Color GoldDeep = Hex("#f1aa4c");
        public static readonly Color Stone2 = Hex("#7c7092");

        // Golden Kombat: the Garde in crimson cloth under gold and bronze, the Schattenklan in night violet.
        public static readonly Color KombatCrimson = Hex("#8c1f33");
        public static readonly Color KombatBronze = Hex("#b16e28");
        public static readonly Color KombatBronzeDeep = Hex("#7a4a12");
        public static readonly Color KombatShadow = Hex("#3a2458");
        public static readonly Color KombatShadowMid = Hex("#2b1c45");
        public static readonly Color KombatShadowDeep = Hex("#241638");
        public static readonly Color KombatVoid = Hex("#0b0614");
        public static readonly Color KombatPlum = Hex("#110b1d");
        public static readonly Color KombatEmber = Hex("#ff8a4c");
        // The Flammenteufel in dark, fired red.
        public static readonly Color KombatFire = Hex("#7a2413");
        public static readonly Color KombatFireDeep = Hex("#3a0f0c");
        public static readonly Color KombatFireGlow = Hex("#ffb27a");
        // Light and shadow of the special attacks (src/three/specialEffects.ts).
        public static readonly Color SpellGold = Hex("#ffb52e");
        public static readonly Color SpellGoldWarm = Hex("#ffd65a");
        public static readonly Color SpellGoldLight = Hex("#fff0ae");
        public static readonly Color SpellShadow = Hex("#150b26");
        public static readonly Color SpellShadowMid = Hex("#33204f");
        public static readonly Color SpellViolet = Hex("#9b45ff");
        public static readonly Color SpellVioletDeep = Hex("#5a21a8");
        public static readonly Color SpellVioletLight = Hex("#dcb0ff");
        // What a fatality spills: blood, molten gold from Krösus.
        public static readonly Color Blood = Hex("#a30d14");
        public static readonly Color Molten = Hex("#ff7a10");
        public static readonly Color Glass = new Color(0.12f, 0.11f, 0.33f, 0.74f);

        // Racing: the golden canyon at dusk (GoldenSchmidts Tricky Tracks) and the road of both games.
        public static readonly Color CanyonRed = Hex("#c4523f");
        public static readonly Color CanyonOrange = Hex("#e8834a");
        public static readonly Color CanyonCream = Hex("#f6c98c");
        public static readonly Color CanyonPlum = Hex("#8a3f72");
        public static readonly Color CanyonSand = Hex("#efac63");
        public static readonly Color CanyonFloor = Hex("#dd9153");
        public static readonly Color RaceRoad = Hex("#554c84");
        public static readonly Color RaceRoadAlt = Hex("#5d548e");
        public static readonly Color KartRoad = Hex("#756ea4");
        public static readonly Color KartRoadAlt = Hex("#7e77ae");
        public static readonly Color RaceTimber = Hex("#8f5a4a");
        // Racing worlds: city in the night sky, frozen ridge, airship yard above the clouds, gold diggers' pit.
        public static readonly Color NeonRoad = Hex("#3a3470");
        public static readonly Color NeonRoadAlt = Hex("#433c80");
        public static readonly Color NeonTower = Hex("#2a2460");
        public static readonly Color NeonTowerTop = Hex("#4a3f94");
        public static readonly Color NeonBlue = Hex("#4fb4ff");
        public static readonly Color FrostSnow = Hex("#eef6ff");
        public static readonly Color FrostShade = Hex("#b9d0f2");
        public static readonly Color FrostRock = Hex("#6f7fb5");
        public static readonly Color FrostRockDeep = Hex("#4d5a92");
        public static readonly Color FrostPine = Hex("#2f7a6d");
        public static readonly Color Ice = Hex("#a9e6f7");
        public static readonly Color IceAlt = Hex("#93d8f0");
        public static readonly Color Cloud = Hex("#ffffff");
        public static readonly Color CloudShade = Hex("#d7e2fb");
        public static readonly Color MineRock = Hex("#7a5674");
        public static readonly Color MineRockDeep = Hex("#54406a");
        public static readonly Color MineFloor = Hex("#b98663");
        public static readonly Color MineOre = Hex("#ffc94a");
        // Parts of the track that change the driving.
        public static readonly Color PartEngine = Hex("#ff6a1f");
        public static readonly Color PartCockpit = Hex("#c98bff");
        public static readonly Color PartSlow = Hex("#4fb4ff");
        public static readonly Color PartMagnet = Hex("#7a6cff");
        // Drift charge of the karts, level 1 to 3.
        public static readonly Color[] DriftSparks = { Hex("#57e4cb"), Hex("#ffb347"), Hex("#ff5fd0") };

        /// <summary>Player colours of the app (src/matches/client.ts PLAYER_HEX).</summary>
        public static readonly Color[] Players =
        {
            Hex("#e65c65"), Hex("#398fe2"), Hex("#67b94b"), Hex("#a16bd0"), Hex("#f4a53e"), Hex("#e8ca3b")
        };

        public static Color Player(int slot) => Players[((slot % Players.Length) + Players.Length) % Players.Length];

        public static Color WithAlpha(Color c, float a) { c.a = a; return c; }
    }
}
