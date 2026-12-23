using System;
using System.Linq;
using GSG.ConsoleEdition;
using GSG.Kombat;
using static GSG.ConsoleEdition.Key;

static void Check(bool value, string what)
{
    if (!value) throw new Exception(what);
    Console.WriteLine("OK " + what);
}
// Up to the figure choice. P1 stands on Max, the other seat on the Sonnenschmied.
static ConsoleFlow Choice(bool duo = true, bool admin = false)
{
    var f = new ConsoleFlow(admin);
    f.Press(31, Cross); f.Press(31, Cross);
    if (duo) f.Press(31, Down);
    f.Press(31, Cross);
    if (duo)
    {
        f.Press(31, Cross);
        if (f.Screen != Page.Join || f.Device(1) >= 0) throw new Exception("Doppelbeitritt");
        f.Press(8, Cross);
    }
    if (f.Screen != Page.Figures || f.FigureId(0) != ConsoleFlow.Max || f.FigureId(1) != ConsoleFlow.Sun) throw new Exception("Figurenwahl");
    return f;
}
static ConsoleFlow Start(bool duo = true, bool swap = false)
{
    var f = Choice(duo);
    int second = duo ? 8 : 31;
    if (swap) f.Press(31, Right);
    f.Press(31, Cross);
    if (swap) while (f.FigureId(1) != ConsoleFlow.Max) f.Press(second, Right);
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

Check(ConsoleFlow.Games.Length == 5 && ConsoleFlow.Games.Single(g => g.target != null) ==
    ("Golden Kombat", "Jetzt spielbar · 1–2 Spieler", "goldenkombat"), "A11 Katalog");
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
        f.Device(1) == 8 && f.FigureId(0) == ConsoleFlow.Sun && f.FigureId(1) == ConsoleFlow.Max, "A6/A9 Neustart mit denselben Plätzen, Figuren und Fraktionen");
    f.Disconnect(31); f.Press(8, Circle); f.Press(8, Circle);
    Check(f.Screen == Page.Missing && f.Frozen, "A7 Abbruch bei fehlendem P1");
    f.Press(7, Cross); f.Press(7, Cross);
    Check(f.Screen == Page.Duel && f.Device(0) == 7 && f.Device(1) == 8 && f.FigureId(0) == ConsoleFlow.Sun, "A7/A9 freier Ersatz für P1");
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
        && f.FigureId(0) == ConsoleFlow.Sun && f.Device(1) == 8, "A6/A9 Revanche");
    f.Result(); f.Press(31, Down); f.Press(31, Cross); f.TakeRequest();
    f.Attach(new KombatSim(new[] { "p0", "p1" }, 15));
    Check(f.Match.players.All(p => p.faction == "") && f.FigureId(0) == ConsoleFlow.Sun, "A6 Fraktionen ändern");
    f.Result(); f.Press(31, Down); f.Press(31, Down); f.Press(31, Cross);
    Check(f.TakeRequest() == Request.Figures && f.Match == null && !f.Frozen, "A12 Figuren ändern verlässt das Duell");
    f.AtMenu();
    Check(f.Screen == Page.Figures && f.Device(1) == 8 && !f.Chosen(0) && !f.Chosen(1) && f.FigureId(0) == ConsoleFlow.Sun, "A12 Figuren ändern behält Plätze und letzte Wahl");
}
{
    // Two players: both cursors move at once, only a confirmed figure is taken.
    var f = Choice();
    f.Press(31, Right);
    Check(f.FigureId(0) == f.FigureId(1) && f.FigureId(0) == ConsoleFlow.Sun, "A12 Zeiger dürfen sich treffen");
    f.Press(31, Cross);
    Check(f.Chosen(0) && f.FigureId(1) != ConsoleFlow.Sun && f.Screen == Page.Figures, "A12 bestätigte Figur ist vergeben");
    f.Press(31, Left); f.Press(31, Cross);
    Check(f.FigureId(0) == ConsoleFlow.Sun && f.Pending == Request.None, "A12 nach der Bestätigung fest");
    var seen = Enumerable.Range(0, 12).Select(_ => { f.Press(8, Left); return f.FigureId(1); }).Distinct().ToArray();
    Check(seen.Length == 4 && !seen.Contains(ConsoleFlow.Sun) && !seen.Contains(ConsoleFlow.Mili)
        && new[] { "lab_schmidt_forge", "lab_max_forge", "lab_kroesus" }.All(seen.Contains), "A12 übrige Figuren im Kreis, ohne Admin-Figur");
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
    Check(f.FigureId(0) == "lab_kroesus", "A12 Zeile tiefer");
    f.Press(31, Down); f.Press(31, Right);
    Check(f.FigureId(0) == ConsoleFlow.Max, "A12 letzte Zeile hält, danach von vorn");
    f.Press(31, Cross);
    Check(f.Chosen(0) && f.Choosing(0) == 1, "A12 allein: danach den Gegner wählen");
    f.Press(31, Circle);
    Check(!f.Chosen(0) && f.Choosing(0) == 0, "A12 allein: zurück zur eigenen Figur");
    f.Press(31, Cross); f.Press(31, Left); f.Press(31, Cross); // Max is taken: one step left of the Sonnenschmied is Krösus
    Check(f.TakeRequest() == Request.Start && f.FigureId(1) == "lab_kroesus" && f.Name(1) == "Krösus", "A12 Bot als Krösus");
}
{
    var f = Choice(true, true);
    f.Press(8, Left); f.Press(8, Left);
    Check(f.FigureId(1) == ConsoleFlow.Mili, "A13 Admin-Paket: The Hot Mili für Menschen");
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
    Check(KeyMap.Join(f) == "Kreuz am Controller oder Leertaste", "A14 Startbild nennt beide Wege");
    Type(f, "enter");
    Check(f.Screen == Page.Games && f.Device(0) == KeyMap.Left && KeyMap.Label(f, 0, Cross) == "Leertaste", "A14 Tastatur wird P1, gleich mit welcher Hälfte");
    Type(f, "space"); Type(f, "enter");
    Check(f.Screen == Page.Figures && !f.Two && f.Device(1) < 0, "A14 allein ohne Controller bis zur Figurenwahl");
    Type(f, "rightArrow"); Type(f, "a"); Type(f, "s", "upArrow");
    Check(f.FigureId(0) == ConsoleFlow.Max, "A14 WASD und Pfeile steuern dieselbe Wahl");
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
    Check(KeyMap.Label(f, 0, Square, true) == "F / J" && KeyMap.Label(f, 1, Square) == "F" && KeyMap.Label(f, 0, Options) == "Esc", "A14 Tasten in der Hilfe, auch auf der Seite des Bots");
    Type(f, "escape");
    Check(f.Screen == Page.Pause && f.Owner == 0, "A14 Esc pausiert");
    Type(f, "escape");
    Check(f.Screen == Page.Duel, "A14 Esc setzt fort");
    f.Press(8, Cross); f.Disconnect(8);
    Check(f.Screen == Page.Duel, "A14 fremder Controller ohne Wirkung");

    // Two players on one keyboard.
    f = new ConsoleFlow();
    Type(f, "space", "space", "s", "space");
    Check(f.Screen == Page.Join && KeyMap.Join(f) == "Kreuz am Controller oder Enter", "A14 zweiter Platz: Enter");
    Type(f, "space");
    Check(f.Screen == Page.Join, "A14 linke Hälfte tritt nicht doppelt bei");
    Type(f, "enter");
    Check(f.Screen == Page.Figures && f.Device(0) == KeyMap.Left && f.Device(1) == KeyMap.Right && KeyMap.Label(f, 1, Square, true) == "J"
        && KeyMap.Steering(f, 0) == "WASD" && KeyMap.Name(f, 1) == "Tastatur rechts", "A14 zwei Plätze auf einer Tastatur");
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
    Check(f.Device(0) == 31 && f.Device(1) == KeyMap.Left && KeyMap.Label(f, 0, Square) == "Quadrat" && KeyMap.Label(f, 1, Square) == "F"
        && KeyMap.Steering(f, 1) == "WASD / Pfeile", "A14 Controller gegen Tastatur");
    f.Press(31, Cross); Type(f, "enter"); Go(f);
    f.Press(31, Cross); Type(f, "enter");
    Until(f, () => f.Match.phase == "fight");
    Type(f, "escape");
    Check(f.Screen == Page.Pause && f.Owner == 1, "A14 Esc pausiert auch für P2");
    Type(f, "escape"); f.Disconnect(31);
    Check(f.Screen == Page.Missing && KeyMap.Join(f) == "Kreuz am Controller oder Enter", "A14 Controller getrennt");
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
        ConsoleFlow.Validate(problem == "unknown" ? "rig_lena" : ConsoleFlow.Max,
            problem == "duplicate" ? ConsoleFlow.Max : ConsoleFlow.Sun, id => {
                if (problem is "prefab" or "animator" && id == ConsoleFlow.Sun) throw new InvalidOperationException(problem);
            });
    }
    catch (InvalidOperationException) { rejected = true; }
    Check(rejected, "A10 " + problem);
}
