using System;
using System.Linq;
using GSG.ConsoleEdition;
using GSG.Kombat;
using GSG.Racing;
using static GSG.ConsoleEdition.Key;

static void Check(bool value, string what)
{
    if (!value) throw new Exception(what);
    Console.WriteLine("OK " + what);
}
static ConsoleFlow Start(bool duo = true, bool swap = false)
{
    var f = new ConsoleFlow();
    f.Press(31, Cross); f.Press(31, Cross);
    if (swap) f.Press(31, Left);
    if (duo) f.Press(31, Down);
    f.Press(31, Cross);
    if (duo)
    {
        f.Press(31, Cross);
        if (f.Screen != Page.Join || f.Device(1) >= 0) throw new Exception("Doppelbeitritt");
        f.Press(8, Cross);
    }
    if (f.TakeRequest() != Request.Start) throw new Exception("Kein Start");
    f.Attach(new KombatSim(new[] { "p0", "p1" }, 45));
    return f;
}
static void Until(ConsoleFlow f, Func<bool> done)
{
    for (int i = 0; i < 7000 && !done() && !f.Match.done; i++)
    {
        f.StepBot(); f.Match.Advance();
    }
    if (!done()) throw new Exception("Phase " + f.Match.phase);
}

Check(ConsoleFlow.Games.Length == 5 && ConsoleFlow.Playable == 3 && ConsoleFlow.Games.Take(3).Select(g => g.target)
    .SequenceEqual(new[] { "goldenkombat", "kart", "trickytracks" }) && ConsoleFlow.Games.Skip(3).All(g => g.target == null), "A11 Katalog");
foreach (bool duo in new[] { false, true })
foreach (bool swap in new[] { false, true })
{
    var f = Start(duo, swap);
    f.Press(7, Cross);
    Check(f.Device(0) == 31 && f.Device(1) == (duo ? 8 : -1) && f.FigureId(0) == (swap ? ConsoleFlow.Sun : ConsoleFlow.Max)
        && f.FigureId(1) != f.FigureId(0), $"A1/A9 Belegung duo={duo}, Tausch={swap}");
    f.Press(31, Cross);
    if (duo) { f.Press(8, Left); f.Press(8, Cross); }
    Until(f, () => f.Match.phase == "fight");
    Check(f.Match.players.All(p => p.ground && p.queue.Count == 0 && (!duo || p.faction == "garde"))
        && (duo ? f.BotSteps == 0 : f.BotSteps > 0), "A4 Auswahl, kein Sprung, Bot nur im Solo");
    if (duo) continue;
    Until(f, () => f.Match.done);
    Check(f.Match.winner == "p1" && f.Match.players[1].rounds == 2, "Solo über zwei echte Runden");
}
{
    var f = Start();
    Until(f, () => f.Match.phase == "vs");
    Check(f.Match.players.All(p => p.faction != "") && f.Match.time == KombatSim.SelectMs, "A4 Timeout");
    Until(f, () => f.Match.phase == "fight");
    var left = PadMap.Read(1,1,-1,0,true);
    var right = PadMap.Read(1,0,0,0,false);
    var up = PadMap.Read(0,0,1,1,false);
    f.Hold(0, left); f.Press(8, Square, right); f.Press(8, Triangle, up); f.Hold(1, default);
    var s = f.Match;
    Check(s.inputs[0].x == -1 && s.inputs[0].ha && s.inputs[1].hb && s.players[0].queue.Count == 0 &&
        s.players[1].queue.Select(q => q.k).SequenceEqual(new[] { "attack","sp2" }) &&
        s.players[1].queue[0].x == 1 && s.players[1].queue[1].y == -1, "A2/A3 Richtung am Druck, kurzer Druck und Reihenfolge");
    f.Press(8, Options); f.Press(31, Cross);
    Check(f.Screen == Page.Pause && f.Owner == 1 && s.players[1].queue.Count == 0, "A6 Pausenbesitz");
    f.Press(8, Down); f.Press(8, Cross); f.Press(8, Circle); f.Press(8, Circle);
    f.Press(31, Square, left); f.Press(8, R1, left);
    Check(s.inputs[1].ha && s.players[0].queue.Single().x == -1 && s.players[1].queue.Single().k == "bl", "A2 Rollentausch");
    f.LostFocus(); f.Press(31, Cross);
    Check(f.Screen == Page.Duel && !f.Frozen && s.inputs.All(p => !p.ha) && s.players.All(p => p.queue.Count == 0), "A6 Fokuswechsel neutral");
    f.Disconnect(8); f.Press(31, Cross);
    Check(f.Missing == 1 && f.Frozen, "A7 P1 ersetzt P2 nicht");
    f.Press(9, Cross); f.Press(9, Cross); f.Disconnect(31);
    Check(f.Missing == 0 && f.Device(1) == 9 && f.Frozen, "A7 P1 getrennt");
    f.Disconnect(9); f.Press(9, Cross);
    Check(f.Missing == 0 && f.Device(1) == 9, "A7 bekannte Geräte bei umgekehrter Rückkehr");
    f.Disconnect(9); f.Press(31, Cross); f.Press(8, Cross);
    Check(f.Screen == Page.Pause && f.Device(0) == 31 && f.Device(1) == 8 && f.Frozen, "A7 beide getrennt, bewusst fortsetzen");
    f.Disconnect(31); f.Press(8, Circle); f.Press(8, Down); f.Press(8, Cross);
    Check(f.TakeRequest() == Request.Games && !f.Frozen, "A7 P2 darf zurück");
    f.AtMenu(); f.Press(8, Cross);
    Check(f.Device(0) == 8 && f.Screen == Page.Games, "A7 bewusster Beitritt als P1 nach Rückkehr");
}
{
    var edges = new PadEdges();
    Check(new[] { .1f,.61f,.9f,.42f,.75f,.2f,.8f }.Count(x => edges.Pressed(R2,x)) == 2 &&
        PadMap.Read(.08f,.1f,0,0,false).x == 0, "A3 Triggerhysterese und Drift");
    var f = Start(); f.Press(31, Cross); f.Press(8, Cross);
    Until(f, () => f.Match.phase == "fight");
    f.Press(31, Square); f.Press(31, Square); f.Press(31, R2); f.Press(31, Triangle);
    Check(f.Match.players[0].queue.Select(q => q.k).SequenceEqual(new[] { "attack", "attack", "su" }), "A3 drei Plätze im Befehlspuffer");
    for (int i = 0; i < 6; i++) f.Match.Advance();
    Check(f.Match.players[0].queue.Count == 0, "A3 kein Wiederholen bei sechs Schritten");
}
{
    // Two quick taps to one side are a step; a button in between or a tap in the menu is not.
    KombatInput right = new() { x = 1 }, none = default;
    var f = Start(); f.Press(31, Cross); f.Press(8, Cross);
    Until(f, () => f.Match.phase == "fight");
    foreach (var (input, at) in new[] { (right, 0.0), (none, 60), (right, 150), (none, 210) }) f.Hold(0, input, at);
    Check(f.Match.players[0].queue.Select(q => q.k).SequenceEqual(new[] { "dash" }), "A3 Doppeltipp ist ein Vorstoß");
    f.Match.players[0].queue.Clear();
    foreach (var (input, at) in new[] { (right, 1000.0), (none, 1060) }) f.Hold(0, input, at);
    f.Press(31, Square); f.Hold(0, right, 1150);
    Check(f.Match.players[0].queue.Select(q => q.k).SequenceEqual(new[] { "attack" }), "A3 Taste trennt zwei Tipps");
    f.Hold(0, none, 1500); f.Match.players[0].queue.Clear(); f.LostFocus();
    foreach (var (input, at) in new[] { (right, 2000.0), (none, 2060), (right, 2150) }) f.Hold(0, input, at);
    Check(f.Match.players[0].queue.Count == 0, "A3 kein Schritt in der Pause");
}
{
    var f = Start(true, true);
    f.LostFocus();
    Check(f.Frozen && f.Match.time == 0 && f.Screen == Page.Pause, "A6 Fokusverlust während der Wahl");
    f.Press(31, Circle);
    f.Press(31, Right); f.Press(31, Cross); f.Press(8, Cross);
    Until(f, () => f.Match.phase == "fight");
    f.Press(8, Options); f.Press(8, Down); f.Press(8, Down); f.Press(8, Cross);
    f.Press(8, Cross);
    Check(f.Screen == Page.Pause && f.Pending == Request.None && f.Focus == 2, "A6 Abbruch ist Standard");
    f.Press(8, Cross); f.Press(8, Down); f.Press(8, Cross);
    Check(f.TakeRequest() == Request.Start && f.Match == null && !f.Frozen, "A6 bestätigter Neustart");
    f.Attach(new KombatSim(new[] { "p0", "p1" }, 11));
    Until(f, () => f.Match.phase == "fight");
    Check(f.Match.players.All(p => p.faction == "schatten" && p.rounds == 0) && f.Device(0) == 31 &&
        f.Device(1) == 8 && f.Swap, "A6/A9 Neustart mit denselben Plätzen, Figuren und Fraktionen");
    f.Disconnect(31); f.Press(8, Circle); f.Press(8, Circle);
    Check(f.Screen == Page.Missing && f.Frozen, "A7 Abbruch bei fehlendem P1");
    f.Press(7, Cross); f.Press(7, Cross);
    Check(f.Screen == Page.Duel && f.Device(0) == 7 && f.Device(1) == 8 && f.Swap, "A7/A9 freier Ersatz für P1");
}
foreach (int seat in new[] { 0, 1 })
foreach (bool timeout in new[] { false, true })
{
    var f = Start(true, true);
    var s = f.Match;
    f.Press(31, Cross); f.Press(8, Cross);
    Until(f, () => s.phase == "fight");
    var a = s.players[seat]; var b = s.players[1-seat];
    a.rounds = 1; b.hp = 3; a.x = 0; b.x = .9;
    s.Advance();
    f.Press(f.Device(seat), Square);
    Until(f, () => s.phase == "finish" && s.phaseAt >= 0);
    f.Press(f.Device(1-seat), Square);
    Check(s.winner == a.id && b.queue.Count == 0 && a.face == 1, "A4/A5 Sieger nach Seitenwechsel, Verlierer gesperrt");
    if (!timeout)
    {
        a.x = -1; b.x = seat == 0 ? 0 : 3;
        foreach (var d in KombatSim.Fatalities[a.Faction][0].seq)
        {
            f.Hold(seat, d == 3 ? new KombatInput { y = 1 } : new KombatInput { x = d == 1 ? a.face : -a.face });
            s.Advance(); s.Advance(); f.Hold(seat, default); s.Advance(); s.Advance();
        }
        f.Press(f.Device(seat), seat == 0 ? Square : Triangle);
    }
    Until(f, () => s.done); f.Result();
    Check(s.finisher == (timeout ? "" : "fatality") && f.BotSteps == 0, $"A5 {a.id} {a.Faction}, Timeout={timeout}");
    f.Press(31, Cross);
    var next = new KombatSim(new[] { "p0", "p1" }, 14);
    f.TakeRequest(); f.Attach(next);
    Check(next.players.All(p => p.rounds == 0 && p.faction == s.players[p.slot].faction)
        && f.Swap && f.Device(1) == 8, "A6/A9 Revanche");
    f.Result(); f.Press(31, Down); f.Press(31, Cross); f.TakeRequest();
    f.Attach(new KombatSim(new[] { "p0", "p1" }, 15));
    Check(f.Match.players.All(p => p.faction == "") && f.Swap, "A6 Fraktionen ändern");
}
foreach (string problem in new[] { "unknown", "duplicate", "prefab", "animator" })
{
    bool rejected = false;
    try
    {
        ConsoleFlow.Validate(problem == "unknown" ? "rig_lena" : ConsoleFlow.Max,
            problem == "duplicate" ? ConsoleFlow.Max : ConsoleFlow.Sun, id => {
                if (problem is "prefab" or "animator" && id == ConsoleFlow.Sun) throw new InvalidOperationException(problem);
            });
    }
    catch (InvalidOperationException) { rejected = true; }
    Check(rejected, "A10 " + problem);
}

// Rennspiele: Auswahl, Fahrbefehle, Pause, Trennung und Ergebnis.
{
    static ConsoleFlow Pick(int index) { var f = new ConsoleFlow(); f.Press(31, Cross); for (int i = 0; i < index; i++) f.Press(31, Right); f.Press(31, Cross); return f; }
    var f = new ConsoleFlow(); f.Press(31, Cross);
    f.Press(31, Left); Check(f.Focus == 2, "R1 Auswahl läuft im Kreis");
    f.Press(31, Down); f.Press(31, Right); Check(f.Focus == 1, "R1 Steuerkreuz in beiden Richtungen");

    f = Pick(1);
    Check(f.Screen == Page.Track && f.Target == "kart" && f.Racing && f.Tracks == RaceChoice.Kart && f.Focus == 0, "R1 Kart fragt nach der Strecke");
    f.Press(31, Right); f.Press(31, Right); Check(f.Tracks.Index == 2 && !f.Tracks.Random, "R1 Strecke gewählt");
    f.Press(31, Cross); Check(f.Screen == Page.Mode, "R1 Kart fragt nach der Spielerzahl");
    f.Press(31, Circle); Check(f.Screen == Page.Track && f.Focus == 2, "R1 zurück zur gewählten Strecke"); f.Press(31, Cross);
    f.Press(31, Down); f.Press(31, Cross); f.Press(8, Cross);
    Check(f.TakeRequest() == Request.Start && f.Two && f.Match == null, "R1 Kart zu zweit");
    f.HoldRace(0, new RacePad { gas = true }); Check(!f.Race[0].gas, "R2 vor dem Laden zählt keine Eingabe");
    f.AttachRace();
    f.HoldRace(0, new RacePad { gas = true, steer = 1f }); f.HoldRace(1, new RacePad { item = true });
    Check(f.Screen == Page.Duel && !f.Frozen && f.Race[0].gas && f.Race[1].item && !f.Race[1].gas, "R2 zwei getrennte Fahrer");
    f.Press(8, Options);
    f.HoldRace(0, new RacePad { gas = true });
    Check(f.Screen == Page.Pause && f.Owner == 1 && f.Frozen && !f.Race[0].gas, "R3 Pause nimmt den Fuß vom Gas");
    f.Press(8, Down); f.Press(8, Cross); Check(f.Screen == Page.Help, "R3 Steuerung"); f.Press(8, Circle); f.Press(8, Circle);
    Check(f.Screen == Page.Duel && !f.Frozen, "R3 weiter");
    f.Disconnect(8); Check(f.Screen == Page.Missing && f.Frozen, "R4 Controller weg, Rennen steht");
    f.Press(9, Cross); f.Press(9, Cross); Check(f.Screen == Page.Duel && f.Device(1) == 9, "R4 ersetzt und weiter");
    f.RaceResult("Gewonnen!", "", new[] { (0u, "A", "1") }, "Revanche");
    Check(f.Screen == Page.Result && !f.Frozen, "R5 Ergebnis");
    f.Disconnect(31); f.Press(31, Cross); Check(f.Screen == Page.Result, "R5 Trennung im Ergebnis kehrt dorthin zurück");
    f.Press(31, Cross); Check(f.TakeRequest() == Request.Start && f.Two && f.Screen == Page.Loading, "R5 Revanche lädt neu");
    f.AttachRace(); f.RaceResult("", "", new (uint, string, string)[0], ""); f.Press(31, Down); f.Press(31, Cross);
    Check(f.TakeRequest() == Request.Tracks && f.Two && !f.Running, "R5 andere Strecke behält beide Plätze"); f.AtMenu();
    Check(f.Screen == Page.Track && f.Focus == 2 && f.Device(1) == 9, "R5 Auswahl steht auf der letzten Strecke");
    f.Press(31, Left); f.Press(31, Cross); Check(f.TakeRequest() == Request.Start && f.Two && f.Tracks.Index == 1, "R5 startet ohne neuen Beitritt");
    f.AttachRace(); f.RaceResult("", "", new (uint, string, string)[0], ""); f.Press(31, Up); f.Press(31, Cross);
    Check(f.TakeRequest() == Request.Games && !f.Two && !f.Running, "R5 zurück zur Auswahl"); f.AtMenu();
    Check(f.Screen == Page.Games && f.Focus == 1, "R5 Auswahl merkt sich das Spiel");

    f = Pick(2);
    Check(f.Screen == Page.Track && f.Tracks == RaceChoice.Tricky, "R6 Tricky Tracks hat eigene Strecken");
    f.Press(31, Triangle); Check(f.Tracks.Random && f.Digit == 3 && !f.Tracks.Built, "R8 Nummer eingeben");
    f.Tracks.Dial(0); f.Press(31, Up); f.Press(31, Up); f.Press(31, Left); f.Press(31, Down); Check(f.Tracks.Number == 92, "R8 Ziffern drehen sich einzeln");
    f.Press(31, Down); f.Press(31, Left); f.Press(31, Left); f.Press(31, Left); f.Press(31, Up); Check(f.Digit == 0 && f.Tracks.Number == 1082, "R8 erste Stelle ist die Grenze");
    f.Press(31, Cross); Check(f.Digit < 0 && f.Screen == Page.Track, "R8 Nummer fertig");
    f.Tracks.Dial(92); var one = f.Tracks.Current; f.Tracks.Dial(93); var other = f.Tracks.Current; f.Tracks.Dial(92);
    Check(one.id != other.id && one.Length == f.Tracks.Current.Length && f.Tracks.Built, "R8 gleiche Nummer, gleiche Strecke");
    f.Press(31, Left); int number = f.Tracks.Number; f.Press(31, Square); Check(f.Tracks.Random && f.Focus == f.Tracks.Fixed && f.Tracks.Number != number, "R8 Würfeln springt auf die Zufallskarte");
    f.Press(31, Circle); Check(f.Screen == Page.Games && f.Focus == 2, "R8 zurück zu den Spielen"); f.Press(31, Cross); f.Press(31, Cross);
    Check(f.TakeRequest() == Request.Start && f.Target == "trickytracks" && !f.Two, "R6 Tricky Tracks startet nach der Strecke");
    f.AttachRace(); f.Press(31, Triangle); f.Press(31, Circle); f.HoldRace(0, new RacePad { gas = true });
    Check(f.Race[0].restart && f.Race[0].respawn && f.Race[0].gas, "R6 kurzer Druck bleibt bis zum nächsten Schritt");
    f.Race[0] = default; f.RaceResult("Gold", "", new (uint, string, string)[0], "Noch eine Fahrt"); f.Press(31, Cross);
    Check(f.Screen == Page.Duel && f.Race[0].restart && f.Pending == Request.None, "R6 nächste Fahrt ohne Laden");
    f.LostFocus(); Check(f.Screen == Page.Pause && f.Frozen, "R6 Fokusverlust pausiert");
    f.Press(31, Down); f.Press(31, Down); f.Press(31, Cross); Check(f.Screen == Page.Confirm && f.Question.StartsWith("Rennen"), "R6 Nachfrage nennt das Rennen");
    f.Press(31, Down); f.Press(31, Cross); Check(f.Screen == Page.Duel && f.Race[0].restart, "R6 Neustart aus der Pause");
    f.Press(31, Options); f.Press(31, Up); f.Press(31, Up); f.Press(31, Cross); f.Press(31, Down); f.Press(31, Cross); Check(f.TakeRequest() == Request.Tracks && !f.Running, "R6 andere Strecke aus der Pause");

    var pad = PadMap.ReadRace(.1f, 0, 0, 0, .1f, 0, false, false, false, false, false);
    Check(pad.steer == 0f && !pad.gas, "R7 Totzone von Stick und Trigger");
    pad = PadMap.ReadRace(-1f, -.9f, 0, 0, .8f, .5f, false, true, false, true, false);
    Check(pad.steer == -1f && pad.gas && pad.brake && pad.drift && pad.item && pad.back, "R7 alle Befehle zugleich");
    float half = PadMap.ReadRace(.5f, 0, 0, 0, 0, 0, false, false, false, false, false).steer;
    Check(half > .2f && half < .5f && PadMap.ReadRace(0, 0, 1, 0, 0, 0, false, false, false, false, false).steer == 1f, "R7 feine Mitte, Kreuz lenkt voll");
}
