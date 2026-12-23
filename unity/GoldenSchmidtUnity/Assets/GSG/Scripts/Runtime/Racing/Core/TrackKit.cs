using System.Collections.Generic;

namespace GSG.Racing
{
    /// <summary>The parts of both games with the names and hints players see (menu and documentation use the same words).</summary>
    public static class TrackKit
    {
        public static readonly (Part part, string name, string hint)[] Tricky =
        {
            (Part.Boost, "Schub", "Harter Tritt nach vorn, kurz und direkt"),
            (Part.SuperBoost, "Superschub", "Doppelt so stark, trägt durch Looping und Sprung"),
            (Part.EngineOff, "Motor aus", "Kein Gas bis zum Schild „Motor an“, es geht bergab"),
            (Part.Cockpit, "Cockpitsicht", "Kamera springt hinter das Lenkrad"),
            (Part.SlowMotion, "Zeitlupe", "Sprung in halber Geschwindigkeit"),
            (Part.Loop, "Looping", "Mit Tempo einmal über Kopf"),
            (Part.Roll, "Korkenzieher", "Die Straße dreht sich um ihre Achse"),
            (Part.Magnet, "Magnetbahn", "Hält dich an der Decke"),
            (Part.SteepWall, "Steilwand", "Volles Tempo durch die schräge Kurve"),
            (Part.Jump, "Schanze", "Rampe, Loch, Landung"),
            (Part.Waves, "Bodenwellen", "Kuppen heben die Räder ab"),
            (Part.Ice, "Eis", "Kaum Grip, viel Platz zum Rutschen"),
            (Part.Dirt, "Schotter", "Weniger Grip, driftet von selbst")
        };

        public static readonly (Part part, string name, string hint)[] Kart =
        {
            (Part.TurboPad, "Turboplatte", "Weicher, langer Schub, auch durchs Gras"),
            (Part.LuckField, "Glücksfeld", "Turbo, Münzen, Item oder Niete: Es zählt, was gerade zu sehen ist"),
            (Part.Jump, "Sprungschanze", "Tippe in der Luft „Drift“ für einen Trick"),
            (Part.Trampoline, "Trommeln", "Schleudern dich über das Loch, Trick inklusive"),
            (Part.Cannon, "Fasskanone", "Schießt dich im hohen Bogen weiter"),
            (Part.Glider, "Gleitschirm", "Segeln und Münzen aus der Luft holen"),
            (Part.Magnet, "Magnetbahn", "Rempeln lädt hier beide auf"),
            (Part.Loop, "Looping", "Auf der Magnetbahn über Kopf"),
            (Part.Roll, "Korkenzieher", "Einmal um die eigene Achse"),
            (Part.Belt, "Förderbänder", "Eines schiebt, eines bremst und trägt Münzen"),
            (Part.Hammer, "Schmiedehämmer", "Schlagen im Takt auf die Straße"),
            (Part.Barrels, "Rollfässer", "Rollen quer über die Bahn"),
            (Part.Fork, "Weggabelung", "Links Münzen, rechts Turbo – oder umgekehrt")
        };

        /// <summary>Names of the parts on a track, in the order of the kit; <paramref name="most"/> cuts the list for small cards.</summary>
        public static List<string> Names(RaceTrack track, int most = 99)
        {
            var has = track.Parts(); var names = new List<string>();
            foreach (var p in track.closed ? Kart : Tricky) if (has.Contains(p.part) && names.Count < most) names.Add(p.name);
            return names;
        }
    }
}
