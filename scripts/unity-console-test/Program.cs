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
// Up to the figure choice. P1 stands on TheGoldenSchmidt, the other seat on Wikinger Max.
static ConsoleFlow Choice(bool duo = true)
{
    var f = new ConsoleFlow();
    f.Press(31, Cross); f.Press(31, Cross);
    if (duo) f.Press(31, Down);
    f.Press(31, Cross);
    if (duo)
    {
        f.Press(31, Cross);
        if (f.Screen != Page.Join || f.Device(1) >= 0) throw new Exception("Doppelbeitritt");
        f.Press(8, Cross);
    }
    if (f.Screen != Page.Figures || f.FigureId(0) != ConsoleFlow.Sun || f.FigureId(1) != ConsoleFlow.Max) throw new Exception("Figurenwahl");
    return f;
}
static ConsoleFlow Start(bool duo = true, bool max = false)
{
    var f = Choice(duo);
    int second = duo ? 8 : 31;
    if (max) { f.Press(31, Right); f.Press(31, Right); }
    f.Press(31, Cross);
    if (max) while (f.FigureId(1) != ConsoleFlow.Sun) f.Press(second, Right);
    f.Press(second, Cross);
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
foreach (bool max in new[] { false, true })
{
    var f = Start(duo, max);
    f.Press(7, Cross);
    Check(f.Device(0) == 31 && f.Device(1) == (duo ? 8 : -1) && f.FigureId(0) == (max ? ConsoleFlow.Max : ConsoleFlow.Sun)
        && f.FigureId(1) != f.FigureId(0), $"A1/A9 Belegung duo={duo}, Max={max}");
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
    var f = Start();
    f.LostFocus();
    Check(f.Frozen && f.Match.time == 0 && f.Screen == Page.Pause, "A6 Fokusverlust während der Wahl");
    f.Press(31, Circle);
    f.Press(31, Right); f.Press(31, Cross); f.Press(8, Cross);
    Until(f, () => f.Match.phase == "fight");
    f.Press(8, Options);
    Check(f.PauseMenu.SequenceEqual(new[] { Entry.Resume, Entry.Controls, Entry.Options, Entry.Again, Entry.Games }), "A6 Einträge der Pause");
    for (int i = 0; i < 3; i++) f.Press(8, Down);
    f.Press(8, Cross); f.Press(8, Cross);
    Check(f.Screen == Page.Pause && f.Pending == Request.None && f.Focus == 3, "A6 Abbruch ist Standard");
    f.Press(8, Cross); f.Press(8, Down); f.Press(8, Cross);
    Check(f.TakeRequest() == Request.Start && f.Match == null && !f.Frozen, "A6 bestätigter Neustart");
    f.Attach(new KombatSim(new[] { "p0", "p1" }, 11));
    Until(f, () => f.Match.phase == "fight");
    Check(f.Match.players.All(p => p.faction == "schatten" && p.rounds == 0) && f.Device(0) == 31 &&
        f.Device(1) == 8 && f.FigureId(0) == ConsoleFlow.Sun && f.FigureId(1) == ConsoleFlow.Max, "A6/A9 Neustart mit denselben Plätzen, Figuren und Fraktionen");
    f.Disconnect(31); f.Press(8, Circle); f.Press(8, Circle);
    Check(f.Screen == Page.Missing && f.Frozen, "A7 Abbruch bei fehlendem P1");
    f.Press(7, Cross); f.Press(7, Cross);
    Check(f.Screen == Page.Duel && f.Device(0) == 7 && f.Device(1) == 8 && f.FigureId(0) == ConsoleFlow.Sun, "A7/A9 freier Ersatz für P1");
}
foreach (int seat in new[] { 0, 1 })
foreach (bool timeout in new[] { false, true })
{
    var f = Start();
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
        && f.FigureId(0) == ConsoleFlow.Sun && f.Device(1) == 8, "A6/A9 Revanche");
    f.Result(); f.Press(31, Down); f.Press(31, Cross);
    Check(f.TakeRequest() == Request.Figures && f.Match == null && !f.Frozen, "A12 Figuren ändern verlässt das Duell");
    f.AtMenu();
    Check(f.Screen == Page.Figures && f.Device(1) == 8 && !f.Chosen(0) && !f.Chosen(1) && f.FigureId(0) == ConsoleFlow.Sun, "A12 Figuren ändern behält Plätze und letzte Wahl");
}
{
    // Two players: both cursors move at once, only a confirmed figure is taken.
    var f = Choice();
    f.Press(31, Right); f.Press(31, Right);
    Check(f.FigureId(0) == f.FigureId(1) && f.FigureId(0) == ConsoleFlow.Max, "A12 Zeiger dürfen sich treffen");
    f.Press(31, Cross);
    Check(f.Chosen(0) && f.FigureId(1) != ConsoleFlow.Max && f.Screen == Page.Figures, "A12 bestätigte Figur ist vergeben");
    f.Press(31, Left); f.Press(31, Cross);
    Check(f.FigureId(0) == ConsoleFlow.Max && f.Pending == Request.None, "A12 nach der Bestätigung fest");
    var seen = Enumerable.Range(0, 12).Select(_ => { f.Press(8, Left); return f.FigureId(1); }).Distinct().ToArray();
    Check(ConsoleFlow.Figures.Length == 8 && seen.Length == 7 && !seen.Contains(ConsoleFlow.Max), "A12 übrige Figuren im Kreis");
    f.Press(8, Circle); f.Press(7, Cross);
    Check(f.Screen == Page.Figures && f.Device(1) == 8, "A12 nur P1 geht zurück, fremdes Pad ohne Wirkung");
    f.Press(31, Circle);
    Check(!f.Chosen(0) && f.Screen == Page.Figures, "A12 Wahl zurücknehmen");
    f.Press(31, Circle);
    Check(f.Screen == Page.Mode && f.Device(1) < 0 && f.Two, "A12 Rückweg gibt P2 frei");
    f.Press(31, Up); f.Press(31, Cross); f.Press(8, Cross);
    Check(f.Screen == Page.Figures && !f.Two && !f.Chosen(0), "A12 früheres P2-Pad steuert allein nicht mit");
}
{
    var f = Choice(false);
    f.Press(31, Right); f.Press(31, Down);
    Check(f.FigureId(0) == "lab_lil_forge", "A12 Zeile tiefer");
    f.Press(31, Down); f.Press(31, Right); f.Press(31, Right);
    Check(f.FigureId(0) == ConsoleFlow.Mili, "A12 letzte Zeile hält, weiter bis zur letzten Figur");
    f.Press(31, Right);
    Check(f.FigureId(0) == ConsoleFlow.Sun, "A12 danach von vorn");
    f.Press(31, Cross);
    Check(f.Chosen(0) && f.Choosing(0) == 1, "A12 allein: danach den Gegner wählen");
    f.Press(31, Circle);
    Check(!f.Chosen(0) && f.Choosing(0) == 0, "A12 allein: zurück zur eigenen Figur");
    f.Press(31, Cross); f.Press(31, Left); f.Press(31, Left);
    Check(f.FigureId(1) == "lab_kroesus", "A12 TheGoldenSchmidt ist vergeben, The Hot Mili nie Bot: links davon steht Krösus");
    f.Press(31, Cross);
    Check(f.TakeRequest() == Request.Start && f.Name(1) == "Krösus", "A12 Bot als Krösus");
}
{
    var f = Choice();
    for (int i = 0; i < 3; i++) f.Press(8, Left);
    Check(f.FigureId(1) == ConsoleFlow.Mili, "A13 The Hot Mili für Menschen");
    f.Press(31, Circle); f.Press(31, Up); f.Press(31, Cross);
    Check(!f.Two && f.FigureId(1) != ConsoleFlow.Mili, "A13 The Hot Mili nie als Bot, auch nicht aus der letzten Wahl");
    f.Press(31, Cross);
    Check(Enumerable.Range(0, 12).All(_ => { f.Press(31, Right); return f.FigureId(1) != ConsoleFlow.Mili && f.FigureId(1) != f.FigureId(0); }), "A13 Gegnerwahl ohne The Hot Mili");
}
{
    var f = Choice();
    f.Press(31, Cross); f.Disconnect(8);
    Check(f.Screen == Page.Join && f.Device(1) < 0, "A7 P2 in der Figurenwahl getrennt");
    f.Press(9, Cross);
    Check(f.Screen == Page.Figures && f.Device(1) == 9 && !f.Chosen(0), "A7 neuer P2 in der Figurenwahl");
    f.Disconnect(31); f.Press(9, Cross);
    Check(f.Screen == Page.Games && f.Device(0) == 9 && f.Device(1) < 0, "A7 P1 getrennt: P2 beginnt als P1 von vorn");
}
{
    // Keyboard: as ConsoleStart passes the keys on.
    var held = new System.Collections.Generic.HashSet<string>();
    void Type(ConsoleFlow f, params string[] names)
    {
        foreach (string name in names)
        {
            held.Add(name);
            if (name == KeyMap.Escape) { var (id, back) = KeyMap.Back(f); f.Press(id, back, KeyMap.Read(f, id, held.Contains)); }
            else
            {
                var (half, key) = KeyMap.Controls[name];
                int id = KeyMap.Device(f, half);
                f.Press(id, key, KeyMap.Read(f, id, held.Contains));
            }
            held.Remove(name);
        }
    }
    void Go(ConsoleFlow f)
    {
        if (f.TakeRequest() != Request.Start) throw new Exception("Kein Start " + f.Screen);
        f.Attach(new KombatSim(new[] { "p0", "p1" }, 45));
    }
    Check(KeyMap.Controls.Count == 20 && !KeyMap.Controls.ContainsKey("y") && !KeyMap.Controls.ContainsKey("z")
        && PadMap.Buttons.Where(b => b.key != Options).All(b => KeyMap.Controls.Values.Count(c => c.key == b.key) == 2), "A14 jede Aktion auf beiden Tastaturhälften, ohne Y und Z");
    var f = new ConsoleFlow();
    Check(KeyMap.Join(f) == $"{Sign.Cross} am Controller oder {Sign.Cap("Leertaste")}", "A14 Startbild nennt beide Wege");
    Type(f, "enter");
    Check(f.Screen == Page.Games && f.Device(0) == KeyMap.Left && KeyMap.Label(f, 0, Cross) == Sign.Cap("Leertaste"), "A14 Tastatur wird P1, gleich mit welcher Hälfte");
    Type(f, "space"); Type(f, "enter");
    Check(f.Screen == Page.Figures && !f.Two && f.Device(1) < 0, "A14 allein ohne Controller bis zur Figurenwahl");
    Type(f, "rightArrow"); Type(f, "a"); Type(f, "s", "upArrow");
    Check(f.FigureId(0) == ConsoleFlow.Sun, "A14 WASD und Pfeile steuern dieselbe Wahl");
    Type(f, "space", "enter"); Go(f);
    Check(f.Screen == Page.Duel && !f.Two, "A14 Duell gegen den Bot");
    Type(f, "d", "space");
    Until(f, () => f.Match.phase == "fight");
    Check(f.Match.players[0].faction == "schatten", "A14 Fraktion mit der Tastatur");
    held.UnionWith(new[] { "w", "rightArrow", "u" });
    f.Hold(f.Slot(KeyMap.Left), KeyMap.Read(f, KeyMap.Left, held.Contains));
    var own = f.Match.inputs[0];
    Check(own.ha && Math.Abs(own.x - .7071) < .001 && Math.Abs(own.y + .7071) < .001, "A14 beide Hälften zusammen: Richtung und Block");
    held.Clear(); held.Add("a"); held.Add("d");
    Check(KeyMap.Read(f, KeyMap.Left, held.Contains).x == 0, "A14 links und rechts zugleich hebt sich auf");
    held.Clear(); held.Add("s");
    Type(f, "f", "k");
    Check(f.Match.players[0].queue.Select(q => q.k).SequenceEqual(new[] { "attack", "sp2" }) && f.Match.players[0].queue[0].y == 1, "A14 Angriff und Spezial mit gehaltener Richtung");
    held.Clear();
    Check(KeyMap.Label(f, 0, Square, true) == Sign.Cap("F") + " / " + Sign.Cap("J") && KeyMap.Label(f, 1, Square) == Sign.Cap("F") && KeyMap.Label(f, 0, Options) == Sign.Cap("Esc"), "A14 Tasten in der Hilfe, auch auf der Seite des Bots");
    Type(f, "escape");
    Check(f.Screen == Page.Pause && f.Owner == 0, "A14 Esc pausiert");
    Type(f, "escape");
    Check(f.Screen == Page.Duel, "A14 Esc setzt fort");
    f.Press(8, Cross); f.Disconnect(8);
    Check(f.Screen == Page.Duel, "A14 fremder Controller ohne Wirkung");

    // Two players on one keyboard.
    f = new ConsoleFlow();
    Type(f, "space", "space", "s", "space");
    Check(f.Screen == Page.Join && KeyMap.Join(f) == $"{Sign.Cross} am Controller oder {Sign.Cap("Enter")}", "A14 zweiter Platz: Enter");
    Type(f, "space");
    Check(f.Screen == Page.Join, "A14 linke Hälfte tritt nicht doppelt bei");
    Type(f, "enter");
    Check(f.Screen == Page.Figures && f.Device(0) == KeyMap.Left && f.Device(1) == KeyMap.Right && KeyMap.Label(f, 1, Square, true) == Sign.Cap("J")
        && KeyMap.Steering(f, 0) == Sign.Cap("WASD") && KeyMap.Name(f, 1) == "Tastatur rechts", "A14 zwei Plätze auf einer Tastatur");
    Type(f, "space", "enter"); Go(f);
    Type(f, "space", "enter");
    Until(f, () => f.Match.phase == "fight");
    held.UnionWith(new[] { "d", "leftArrow", "u" });
    foreach (int id in new[] { KeyMap.Left, KeyMap.Right }) f.Hold(f.Slot(id), KeyMap.Read(f, id, held.Contains));
    Check(f.Match.inputs[0].x == 1 && !f.Match.inputs[0].ha && f.Match.inputs[1].x == -1 && f.Match.inputs[1].ha, "A14 getrennte Hälften");
    held.Clear();
    Type(f, "f", "j", "k");
    Check(f.Match.players[0].queue.Count == 1 && f.Match.players[1].queue.Select(q => q.k).SequenceEqual(new[] { "attack", "sp2" }), "A14 getrennte Befehle");
    Type(f, "escape", "enter");
    Check(f.Screen == Page.Pause && f.Owner == 0, "A14 Pause gehört P1");

    // Controller and keyboard mixed.
    f = new ConsoleFlow();
    f.Press(31, Cross); f.Press(31, Cross); f.Press(31, Down); f.Press(31, Cross);
    Type(f, "enter");
    Check(f.Device(0) == 31 && f.Device(1) == KeyMap.Left && KeyMap.Label(f, 0, Square) == Sign.Square && KeyMap.Label(f, 1, Square) == Sign.Cap("F")
        && KeyMap.Steering(f, 1) == Sign.Cap("WASD") + " / " + Sign.Cap("Pfeile") && KeyMap.Steering(f, 0) == Sign.Pad, "A14 Controller gegen Tastatur");
    f.Press(31, Cross); Type(f, "enter"); Go(f);
    f.Press(31, Cross); Type(f, "enter");
    Until(f, () => f.Match.phase == "fight");
    Type(f, "escape");
    Check(f.Screen == Page.Pause && f.Owner == 1, "A14 Esc pausiert auch für P2");
    Type(f, "escape"); f.Disconnect(31);
    Check(f.Screen == Page.Missing && KeyMap.Join(f) == $"{Sign.Cross} am Controller oder {Sign.Cap("Enter")}", "A14 Controller getrennt");
    Type(f, "enter");
    Check(f.Screen == Page.Pause && f.Device(0) == KeyMap.Right && f.Device(1) == KeyMap.Left, "A14 freie Hälfte übernimmt den Platz");
    f = new ConsoleFlow();
    Type(f, "space"); f.Disconnect(KeyMap.Left);
    Check(f.Screen == Page.Home && f.Device(0) < 0, "A14 Tastatur getrennt");
}
foreach (string problem in new[] { "unknown", "duplicate", "prefab", "animator" })
{
    bool rejected = false;
    try
    {
        ConsoleFlow.Validate(problem == "unknown" ? "rig_malik" : ConsoleFlow.Max,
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
    Check(f.Screen == Page.Figures && f.Two && !f.Solo, "R1 Kart fragt beide nach der Figur");
    f.Press(31, Down); f.Press(31, Cross); f.Press(8, Cross);
    Check(f.TakeRequest() == Request.Start && f.Two && f.Match == null, "R1 Kart zu zweit");
    Check(f.FigureId(0) == "lab_goldie_forge" && f.FigureId(1) == ConsoleFlow.Max, "R1 gewählte Figuren fahren");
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
    Check(f.Screen == Page.Track && f.Tracks == RaceChoice.Tricky, "R6 GoldenSchmidts Tricky Tracks hat eigene Strecken");
    f.Press(31, Triangle); Check(f.Tracks.Random && f.Digit == 3 && !f.Tracks.Built, "R8 Nummer eingeben");
    f.Tracks.Dial(0); f.Press(31, Up); f.Press(31, Up); f.Press(31, Left); f.Press(31, Down); Check(f.Tracks.Number == 92, "R8 Ziffern drehen sich einzeln");
    f.Press(31, Down); f.Press(31, Left); f.Press(31, Left); f.Press(31, Left); f.Press(31, Up); Check(f.Digit == 0 && f.Tracks.Number == 1082, "R8 erste Stelle ist die Grenze");
    f.Press(31, Cross); Check(f.Digit < 0 && f.Screen == Page.Track, "R8 Nummer fertig");
    f.Tracks.Dial(92); var one = f.Tracks.Current; f.Tracks.Dial(93); var other = f.Tracks.Current; f.Tracks.Dial(92);
    Check(one.id != other.id && one.Length == f.Tracks.Current.Length && f.Tracks.Built, "R8 gleiche Nummer, gleiche Strecke");
    f.Press(31, Left); int number = f.Tracks.Number; f.Press(31, Square); Check(f.Tracks.Random && f.Focus == f.Tracks.Fixed && f.Tracks.Number != number, "R8 Würfeln springt auf die Zufallskarte");
    f.Press(31, Circle); Check(f.Screen == Page.Games && f.Focus == 2, "R8 zurück zu den Spielen"); f.Press(31, Cross); f.Press(31, Cross);
    Check(f.Screen == Page.Mode && f.Focus == 0, "R6 GoldenSchmidts Tricky Tracks fragt nach dem Modus"); f.Press(31, Circle);
    Check(f.Screen == Page.Track, "R6 zurück zur Strecke"); f.Press(31, Cross); f.Press(31, Cross);
    Check(f.Tracks.Versus == 0 && f.TakeRequest() == Request.Start && f.Target == "trickytracks" && !f.Two, "R6 GoldenSchmidts Tricky Tracks startet nach Strecke und Modus");
    f.AttachRace(); f.Press(31, Triangle); f.Press(31, Circle); f.HoldRace(0, new RacePad { gas = true });
    Check(f.Race[0].restart && f.Race[0].respawn && f.Race[0].gas, "R6 kurzer Druck bleibt bis zum nächsten Schritt");
    f.Race[0] = default; f.RaceResult("Gold", "", new (uint, string, string)[0], "Noch eine Fahrt"); f.Press(31, Cross);
    Check(f.Screen == Page.Duel && f.Race[0].restart && f.Pending == Request.None, "R6 nächste Fahrt ohne Laden");
    f.LostFocus(); Check(f.Screen == Page.Pause && f.Frozen, "R6 Fokusverlust pausiert");
    f.Press(31, Down); f.Press(31, Down); f.Press(31, Down); f.Press(31, Cross); Check(f.Screen == Page.Confirm && f.Question.StartsWith("Rennen"), "R6 Nachfrage nennt das Rennen");
    f.Press(31, Down); f.Press(31, Cross); Check(f.Screen == Page.Duel && f.Race[0].restart, "R6 Neustart aus der Pause");
    f.Press(31, Options); f.Press(31, Up); f.Press(31, Up); f.Press(31, Cross); f.Press(31, Down); f.Press(31, Cross); Check(f.TakeRequest() == Request.Tracks && !f.Running, "R6 andere Strecke aus der Pause");

    // Alone the figure page ends with the own figure, the opponent stays free for a bot.
    f = Pick(1); f.Press(31, Cross); f.Press(31, Cross);
    Check(f.Screen == Page.Figures && f.Solo && f.Choosing(0) == 0, "R9 allein nur die eigene Figur");
    f.Press(31, Circle); Check(f.Screen == Page.Mode, "R9 zurück zur Spielerzahl"); f.Press(31, Cross);
    f.Press(31, Right); f.Press(31, Right); f.Press(31, Cross);
    Check(f.TakeRequest() == Request.Start && f.FigureId(0) == ConsoleFlow.Max && f.FigureId(1) != ConsoleFlow.Max, "R9 startet ohne Gegnerwahl, keine doppelte Figur");
    f = new ConsoleFlow(); f.Press(31, Cross); f.Press(31, Right); f.Press(31, Cross); f.Press(31, Cross); f.Press(31, Down); f.Press(31, Cross); f.Press(8, Cross);
    while (f.FigureId(1) != ConsoleFlow.Mili) f.Press(8, Right);
    f.Press(31, Circle); f.Press(31, Up); f.Press(31, Cross); f.Press(31, Cross);
    Check(f.TakeRequest() == Request.Start && f.Solo && f.FigureId(1) != ConsoleFlow.Mili, "R9 The Hot Mili fährt nie als Bot");

    // Length filter and Grand Prix.
    f = Pick(1); f.Press(31, Down); Check(f.Tracks.Size == 0 && f.Tracks.Shows(f.Tracks.Index) && f.Focus == f.Tracks.Index, "R12 Steuerkreuz runter: kurze Strecken");
    f.Press(31, Up); f.Press(31, Up); Check(f.Tracks.Size == 2, "R12 hoch: lange Strecken, im Kreis");
    f.Press(31, Down); Check(f.Tracks.Size < 0, "R12 wieder alle Längen");
    f.Press(31, R1); Check(f.Tracks.Cup && !f.Cup && f.Tracks.Plan.stops.Count == 3, "R13 R1 schaltet auf Grand Prix");
    f.Press(31, Right); Check(f.Tracks.Plan.stops.Count == 5, "R13 fünf Rennen"); f.Press(31, Right);
    f.Press(31, Triangle); Check(f.Digit < 0, "R13 keine Nummer im Grand Prix"); f.Press(31, Square);
    var shown = f.Tracks.Plan.stops.ToArray(); int own = f.Tracks.Index;
    f.Press(31, Cross); f.Press(31, Down); f.Press(31, Cross); f.Press(8, Cross); f.Press(31, Cross); f.Press(8, Cross);
    Check(f.TakeRequest() == Request.Start && f.Cup && f.Tracks.Index == shown[0].index, "R13 die gezeigte erste Strecke lädt");
    for (int race = 1; race < 3; race++)
    {
        f.AttachRace(); f.RaceResult("", "", new (uint, string, string)[0], "Weiter"); f.Press(31, Cross);
        Check(f.TakeRequest() == Request.Start && f.Two && f.Tracks.Plan.race == race && f.Tracks.Index == shown[race].index, $"R13 Rennen {race + 1} folgt");
    }
    f.AttachRace(); f.RaceResult("", "", new (uint, string, string)[0], "Neuer Grand Prix"); f.Press(31, Cross);
    Check(f.TakeRequest() == Request.Start && f.Cup && f.Tracks.Plan.race == 0 && f.Tracks.Plan.total[0] == 0, "R13 danach ein neuer Grand Prix mit null Punkten");
    f.AttachRace(); f.Press(31, Options); f.Press(31, Up); f.Press(31, Up); f.Press(31, Cross);
    Check(f.Screen == Page.Confirm && f.Question.StartsWith("Grand Prix"), "R13 Pause fragt nach dem Grand Prix");
    f.Press(31, Down); f.Press(31, Cross); Check(f.TakeRequest() == Request.Tracks && !f.Tracks.Running && !f.Running, "R13 beendet, zurück zur Streckenwahl");
    f.AtMenu(); f.Press(31, R1); Check(f.Screen == Page.Track && !f.Tracks.Cup && f.Tracks.Index == own, "R13 eigene Strecke steht wieder da");

    // Losing a device outside of a race.
    f = Pick(1); f.Press(31, Cross); f.Press(31, Down); f.Press(31, Cross); f.Press(8, Cross); f.Press(31, Cross); f.Press(8, Cross); f.TakeRequest(); f.AttachRace();
    f.RaceResult("", "", new (uint, string, string)[0], ""); f.Press(31, Down); f.Press(31, Cross); f.TakeRequest();
    f.Disconnect(31); f.AtMenu();
    Check(f.Screen == Page.Games && f.Device(1) < 0, "R10 P1 beim Laden getrennt: Auswahl statt Sackgasse");
    f.Press(8, Cross); Check(f.Device(0) == 8 && f.Device(1) < 0, "R10 ein Pad belegt nur einen Platz");

    // Keyboard at the wheel.
    f = new ConsoleFlow(); f.Press(KeyMap.Left, Cross); f.Press(KeyMap.Left, Right); f.Press(KeyMap.Left, Cross);
    Check(f.Screen == Page.Track && KeyMap.Label(f, 0, Square) == Sign.Cap("F") && KeyMap.Back(f) == (KeyMap.Left, Circle), "R11 Streckenwahl mit der Tastatur");
    f.Press(KeyMap.Left, Cross); f.Press(KeyMap.Left, Cross); f.Press(KeyMap.Left, Cross); f.TakeRequest(); f.AttachRace();
    var keys = new System.Collections.Generic.HashSet<string> { "w", "rightArrow", "space" };
    var drive = KeyMap.ReadRace(f, KeyMap.Left, keys.Contains);
    Check(drive.gas && !drive.brake && drive.steer == 1f && drive.drift && !drive.item && !drive.back, "R11 allein lenken beide Hälften");
    keys = new() { "s", "a", "j" }; drive = KeyMap.ReadRace(f, KeyMap.Left, keys.Contains);
    Check(!drive.gas && drive.brake && drive.steer == -1f && drive.item && !drive.back, "R11 Bremse wirft nicht nach hinten");
    keys = new() { "g" }; drive = KeyMap.ReadRace(f, KeyMap.Left, keys.Contains);
    Check(drive.item && drive.back, "R11 eigene Taste nach hinten");
    Check(KeyMap.Race(f, 0)[2] == (Sign.Cap("F") + " / " + Sign.Cap("J"), "Item einsetzen") && KeyMap.Back(f) == (KeyMap.Left, Options), "R11 Hilfe und Pause");
    f = new ConsoleFlow(); f.Press(KeyMap.Left, Cross); f.Press(KeyMap.Left, Right); f.Press(KeyMap.Left, Cross); f.Press(KeyMap.Left, Cross);
    f.Press(KeyMap.Left, Down); f.Press(KeyMap.Left, Cross); f.Press(KeyMap.Right, Cross); f.Press(KeyMap.Left, Cross); f.Press(KeyMap.Right, Cross); f.TakeRequest(); f.AttachRace();
    keys = new() { "w", "leftArrow" };
    var one2 = KeyMap.ReadRace(f, KeyMap.Left, keys.Contains); var two2 = KeyMap.ReadRace(f, KeyMap.Right, keys.Contains);
    Check(one2.gas && one2.steer == 0f && !two2.gas && two2.steer == -1f, "R11 zu zweit getrennte Hälften");
    f = new ConsoleFlow(); f.Press(KeyMap.Left, Cross); f.Press(KeyMap.Left, Left); f.Press(KeyMap.Left, Cross); f.Press(KeyMap.Left, Cross); f.Press(KeyMap.Left, Cross); f.TakeRequest(); f.AttachRace();
    f.Press(KeyMap.Left, Triangle); f.Press(KeyMap.Left, Circle);
    Check(f.Race[0].restart && f.Race[0].respawn && KeyMap.Reminder(f).Contains($"{Sign.Cap("G")} Neustart   {Sign.Cap("H")} Kontrollpunkt"), "R11 GoldenSchmidts Tricky Tracks mit der Tastatur");
    f = Pick(2); f.Press(31, Cross); f.Press(31, Cross); Check(KeyMap.Reminder(f).StartsWith($"{Sign.R2} Gas   {Sign.L2} Bremse   {Sign.Square} Drift"), "R11 Controller behält seine Hinweise");

    var pad = PadMap.ReadRace(.1f, 0, 0, 0, .1f, 0, false, false, false, false, false);
    Check(pad.steer == 0f && !pad.gas, "R7 Totzone von Stick und Trigger");
    pad = PadMap.ReadRace(-1f, -.9f, 0, 0, .8f, .5f, false, true, false, true, false);
    Check(pad.steer == -1f && pad.gas && pad.brake && pad.drift && pad.item && pad.back, "R7 alle Befehle zugleich");
    float half = PadMap.ReadRace(.5f, 0, 0, 0, 0, 0, false, false, false, false, false).steer;
    Check(half > .2f && half < .5f && PadMap.ReadRace(0, 0, 1, 0, 0, 0, false, false, false, false, false).steer == 1f, "R7 feine Mitte, Kreuz lenkt voll");
}

// Optionen: vom Titel und aus der Pause, Geräte tauschen, Schalter, Items.
{
    static ConsoleFlow Title(params int[] pads) => new ConsoleFlow { Pads = pads };
    static void To(ConsoleFlow f, int device, Setting line) { for (int i = 0; i < 9 && f.Settings[f.Focus] != line; i++) f.Press(device, Down); }
    var f = Title(31, 8);
    f.Press(31, Cross); f.Press(31, Circle);
    Check(f.Screen == Page.Home, "O1 Titel");
    f.Press(31, Down); f.Press(31, Cross);
    Check(f.Screen == Page.Options && !f.Settings.Contains(Setting.Second) && f.Settings[0] == Setting.First, "O1 Optionen vom Titel, ohne zweiten Platz");
    f.Press(31, Right); Check(f.Device(0) == 8, "O2 nächster Controller");
    f.Press(31, Circle); Check(f.Screen == Page.Options, "O2 nur wer einen Platz hat, geht zurück");
    f.Press(31, Right); Check(f.Device(0) == KeyMap.Left, "O2 jedes Gerät darf weiter umstellen, dann folgt die Tastatur");
    f.Press(KeyMap.Left, Right); Check(f.Device(0) == 31, "O2 im Kreis zurück zum ersten Controller");
    To(f, 31, Setting.Sound); f.Press(31, Cross); f.Press(31, Down); f.Press(31, Left);
    Check(!f.Sound && !f.Music && f.IsOn(Setting.Picture) && !f.IsOn(Setting.Calm), "O3 Geräusche und Musik getrennt aus");
    To(f, 31, Setting.Items); f.Press(31, Cross); Check(f.Screen == Page.Items, "O4 Items ansehen");
    f.Press(31, Circle); Check(f.Screen == Page.Options && f.Settings[f.Focus] == Setting.Items, "O4 zurück auf dieselbe Zeile");
    f.Press(31, Circle); Check(f.Screen == Page.Home && f.Focus == 1, "O4 zurück zum Titel");
    f.Press(8, Cross); Check(f.Device(0) == 8 && f.Screen == Page.Home, "O5 am Titel übernimmt, wer drückt");

    f = Title(31, 8); f.Press(31, Cross); f.Press(31, Right); f.Press(31, Cross); f.Press(31, Cross); f.Press(31, Down); f.Press(31, Cross); f.Press(8, Cross); f.Press(31, Cross); f.Press(8, Cross);
    f.TakeRequest(); f.AttachRace(); f.Press(8, Options); f.Press(8, Down); f.Press(8, Down); f.Press(8, Cross);
    Check(f.Screen == Page.Options && f.Settings.Contains(Setting.Second) && f.Frozen && f.Lead == 1, "O6 Optionen in der Pause, das Rennen steht");
    f.Press(8, Right); Check(f.Device(0) == 8 && f.Device(1) == 31, "O6 beide Controller tauschen die Plätze");
    f.Press(8, Right); Check(f.Device(0) == KeyMap.Left && f.Device(1) == 31, "O6 P1 an der Tastatur");
    f.Press(8, Down); f.Press(8, Left); Check(f.Device(0) == KeyMap.Left && f.Device(1) == KeyMap.Right, "O6 zwei an einer Tastatur bekommen je eine Hälfte");
    f.Press(8, Right); Check(f.Device(1) == 31 && f.Device(0) == KeyMap.Left, "O6 P2 wieder am Controller");
    f.Press(31, Options); Check(f.Screen == Page.Pause && f.PauseMenu[f.Focus] == Entry.Options, "O6 zurück zur Pause");
    f.Press(31, Circle); Check(f.Screen == Page.Duel && !f.Frozen, "O6 weiter im Rennen");

    f = new ConsoleFlow(); f.Press(KeyMap.Left, Cross); f.Press(KeyMap.Left, Circle); f.Press(KeyMap.Left, Down); f.Press(KeyMap.Left, Cross); f.Press(KeyMap.Left, Right);
    Check(f.Device(0) == KeyMap.Left, "O7 ohne Controller bleibt die Tastatur");

    var parts = Sign.Split($"{Sign.R2} Gas {Sign.Cap("Esc")}!");
    Check(parts.Count == 4 && parts[0].sign == Sign.R2[0] && parts[1].text == " Gas " && Sign.IsCap(parts[2].sign) && parts[2].text == "Esc" && parts[3].text == "!", "O8 Zeichen und Tasten im Text");
    Check(PadMap.Buttons.Select(b => b.label).Concat(PadMap.Kart.Concat(PadMap.Tricky).Select(b => b.label))
        .All(label => !new[] { "Kreuz", "Kreis", "Quadrat", "Dreieck", "R1", "R2", "L1", "L2", "Options", "Stick" }.Any(label.Contains)), "O8 kein Knopf ist ausgeschrieben");
}

// GoldenSchmidts Tricky Tracks im Versus an einem Bildschirm: wechseln, pausieren, trennen.
{
    var f = new ConsoleFlow { Pads = new[] { 31, 8 } }; f.Press(31, Cross); f.Press(31, Left); f.Press(31, Cross); f.Press(31, Cross);
    f.Press(31, Down); f.Press(31, Down); f.Press(31, Cross);
    Check(f.TakeRequest() == Request.Start && f.Tracks.Versus == 3 && !f.Two, "V1 Versus zu dritt");
    f.AttachRace(); f.HandOver("P1 beginnt", "", new (uint, string, string)[0]);
    Check(f.Screen == Page.Turn && !f.Frozen, "V2 Übergabe");
    f.Press(31, Options); Check(f.Screen == Page.Pause, "V2 Pause in der Übergabe");
    f.Press(31, Circle); Check(f.Screen == Page.Turn, "V2 danach wieder die Übergabe");
    f.Press(8, Cross); Check(f.Screen == Page.Duel && f.Device(0) == 8, "V3 jedes Gerät darf übernehmen");
    f.HoldRace(f.Slot(31), new RacePad { gas = true }); f.HoldRace(0, new RacePad { steer = 1f });
    Check(!f.Race[0].gas && f.Race[0].steer == 1f, "V3 nur wer übernommen hat, fährt");
    f.Press(8, Options); f.Press(8, Circle); Check(f.Screen == Page.Duel, "V3 Pause während der Fahrt kehrt zur Fahrt zurück");
    f.HandOver("P2 ist dran", "", new (uint, string, string)[0]); Check(!f.Race[0].gas && f.Race[0].steer == 0f, "V4 Eingaben sind leer");
    f.Disconnect(8); Check(f.Screen == Page.Turn, "V4 Trennung in der Übergabe stört nicht");
    f.Press(31, Cross); Check(f.Screen == Page.Duel && f.Device(0) == 31, "V4 der andere Controller fährt weiter");
    f.RaceResult("P2 gewinnt!", "", new (uint, string, string)[0], "Revanche"); f.Press(31, Cross);
    Check(f.TakeRequest() == Request.Start && f.Tracks.Versus == 3, "V5 Revanche baut das Duell neu auf");
    f.Tracks.SetVersus(0);
}
