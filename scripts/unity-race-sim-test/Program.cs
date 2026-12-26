// Prüft Rennkern, Fahrphysik, Items und Bots ohne Unity-Editor.
//   dotnet run --project scripts/unity-race-sim-test --artifacts-path .artifacts/unity-race-sim-test
//   … -- trace   schreibt die Fahrt des Testfahrers mit (Abstimmung)
//   … -- svg     legt beide Strecken als SVG in das aktuelle Verzeichnis
//   … -- mass 200  Trefferquote und Ablehnungsgründe des Zufallsgenerators
//   … -c Release -- table <TrackTable.g.cs>  fährt alle Nummern Probe und schreibt die Tabelle neu (rund 20 Minuten);
//                nötig nach Änderungen an Generator, Bauteilen, Fahrphysik oder Bots
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Numerics;
using System.Text;
using System.Text.Json;
using System.Threading.Tasks;
using GSG.Racing;

int failed = 0;
void Check(string name, bool ok, string detail = "")
{
    if (!ok) failed++;
    Console.WriteLine($"{(ok ? "ok  " : "FAIL")} {name}{(detail == "" ? "" : " – " + detail)}");
}

var canyon = RaceTracks.GoldenCanyon();
var island = RaceTracks.ForgeIsland();

var trickys = RaceTracks.Tricky.Select(make => make()).ToArray();
var karts = RaceTracks.Kart.Select(make => make()).ToArray();

if (args.Contains("svg")) { foreach (var t in trickys.Concat(karts)) Svg(t, t.id + ".svg"); return 0; }
if (args.Contains("mass")) { Mass(args.Select(a => int.TryParse(a, out int k) ? k : 0).Max()); return 0; }
if (args.Contains("table")) { Table(args.Last()); return 0; }
if (args.Contains("bots")) { foreach (var t in karts) Bots(t); return 0; }
if (args.Contains("trace")) { Trace(trickys.FirstOrDefault(t => args.Contains(t.id)) ?? canyon); return 0; }

// ---- Strecken ---------------------------------------------------------------------------------
foreach (var t in trickys.Concat(karts))
{
    Check($"{t.name}: Länge", t.Length > 900f && t.Length < 4000f, $"{t.Length:0} m");
    Check($"{t.name}: keine Überschneidung", t.Collisions().Count == 0, string.Join(" ", t.Collisions().Select(c => $"{c.a:0}/{c.b:0}")));
    Check($"{t.name}: Achsen rechtwinklig", t.samples.All(o => MathF.Abs(Vector3.Dot(o.fwd, o.up)) < 0.01f && MathF.Abs(o.up.Length() - 1f) < 0.01f && MathF.Abs(Vector3.Dot(o.right, o.up)) < 0.01f));
    Check($"{t.name}: Kontrollpunkte auf Straße", t.checkpoints.Count >= 3 && t.checkpoints.All(c => t.At(c).ground != Ground.None));
    bool projected = true;
    for (float s = 5f; s < t.Length - 5f; s += 7f) { float near = s + 2f; var spot = t.Locate(t.Point(s, 2f, 1f), ref near); projected &= MathF.Abs(t.Ahead(near, s)) < 0.15f && MathF.Abs(spot.lat - 2f) < 0.1f && MathF.Abs(spot.height - 1f) < 0.1f; }
    Check($"{t.name}: Punkt findet zur Strecke zurück", projected);
}
foreach (var t in trickys)
{
    string wrong = TrackCheck.Tricky(t, out var pace);
    Check($"{t.name}: Prüfregeln", wrong == null, wrong ?? $"{pace.result:0.0} s, {string.Join(", ", t.Parts())}");
}
foreach (var t in karts)
{
    string wrong = TrackCheck.Kart(t);
    Check($"{t.name}: Prüfregeln", wrong == null, wrong ?? $"{t.laps} Runden, ohne Lenken {TrackCheck.Lazy(t):0} s, {string.Join(", ", t.Parts())}");
}

// ---- Auswahl, Grand Prix und die Fassung für den Online-Raum -----------------------------------
foreach (bool kart in new[] { true, false })
{
    string game = kart ? "Kart" : "Tricky"; bool drawn = true, doubled = false; int made = RaceCup.FixedOf(kart);
    foreach (int count in RaceCup.Sizes) for (int size = -1; size < 3; size++) for (uint seed = 1; seed < 200; seed++)
    {
        var plan = RaceCup.Draw(kart, count, size, seed);
        drawn &= plan.stops.Count == count && (size < 0 || Enumerable.Range(0, count).All(i => (int)plan.Size(i) == size)) && Enumerable.Range(0, count).Any(i => !plan.Random(i));
        doubled |= plan.stops.Distinct().Count() < count;
    }
    Check($"{game}: Grand Prix hat die gewünschte Anzahl und Länge, keine Strecke doppelt", drawn && !doubled);

    var c = kart ? RaceChoice.Kart : RaceChoice.Tricky;
    c.Select(1); c.Dial(5123); c.Want(2, 77);
    Check($"{game}: Längenfilter zeigt nur lange Strecken", Enumerable.Range(0, c.Fixed).All(i => c.Shows(i) == (c.SizeOf(i) == RaceLength.Long)) && c.Shows(c.Index) && TrackGenerator.SizeOf(c.Number) == RaceLength.Long);
    bool only = true; for (int i = 0; i < 9; i++) { c.Leaf(i % 2 == 0 ? 1 : -1); c.Roll(i * 7919); only &= c.Shows(c.Index) && TrackGenerator.SizeOf(c.Number) == RaceLength.Long; }
    Check($"{game}: Blättern und Würfeln bleiben in der Länge", only);
    c.Dial(12); Check($"{game}: eine getippte Nummer stellt den Filter um", c.Size == 0 && c.Number == 12);
    c.Want(-1, 5); c.Select(1); c.SetCup(true, 3, 99); var shown = c.Plan.stops.ToArray(); c.Begin();
    Check($"{game}: der gezeigte Grand Prix startet", c.Running && c.Plan.stops.SequenceEqual(shown) && c.Index == shown[0].index);
    c.Next(); c.Next();
    Check($"{game}: letztes Rennen", c.Plan.Last && c.Index == shown[2].index && (shown[2].index < made || c.Number == shown[2].number));
    c.End(3); Check($"{game}: danach steht wieder die eigene Strecke da", !c.Running && c.Index == 1 && c.Number == 12);
    c.SetCup(false, 3, 1); c.Select(0); c.Dial(1); c.Want(-1, 1);
}
{
    var plan = RaceCup.Draw(true, 3, -1, 1); plan.Score(new[] { 2, 0, 1, 3, 4, 5 }); plan.Score(new[] { 0, 1, 2, 3, 4, 5 });
    Check("Grand Prix: Punkte zählen je Rennen einmal", plan.total.SequenceEqual(new[] { 7, 5, 10, 3, 2, 1 }));
    plan.Next(); plan.Score(new[] { 0, 1, 2, 3, 4, 5 });
    Check("Grand Prix: Zwischenstand", plan.total.SequenceEqual(new[] { 17, 12, 15, 6, 4, 2 }) && plan.Order(6).SequenceEqual(new[] { 0, 2, 1, 3, 4, 5 }));

    string root = AppContext.BaseDirectory; while (!File.Exists(Path.Combine(root, "shared", "raceTracks.ts"))) root = Path.GetDirectoryName(root);
    string ts = File.ReadAllText(Path.Combine(root, "shared", "raceTracks.ts")), rules = File.ReadAllText(Path.Combine(root, "shared", "race.ts")); string[] words = { "kurz", "mittel", "lang" };
    string List(string[] names, RaceLength[] sizes) => string.Join(",\n", names.Select((n, i) => $"    {{ name: \"{n}\", size: \"{words[(int)sizes[i]]}\" }}"));
    Check("shared/raceTracks.ts nennt dieselben Strecken", ts.Contains($"  kart: [\n{List(RaceTracks.KartNames, RaceTracks.KartSizes)}\n  ],\n  tricky: [\n{List(RaceTracks.TrickyNames, RaceTracks.TrickySizes)}\n  ]"));
    Check("shared/raceTracks.ts nennt dieselben Nummern", ts.Contains("{ " + string.Join(", ", words.Select((w, i) => { var (from, to) = TrackGenerator.Range(i); return $"{w}: [{from}, {to}]"; })) + " }"));
    Check("shared/race.ts: Punkte und Meldungsgrößen", rules.Contains($"RACE_POINTS = [{string.Join(", ", RaceCup.Points)}]") && rules.Contains($"RACE_ROW = {RaceGuest.Fields}, RACE_EVENT = {KartSim.EventFields}"));
    Check("shared/race.ts: Tank im Versus", rules.Contains($"RACE_FUEL_LAPS = {TrickyDuel.FuelLaps};"));
}

// ---- Versus: dieselben Fälle wie in scripts/race-rules-test.ts, dann ein ganzes Duell auf der Strecke ---
foreach (var c in JsonDocument.Parse(File.ReadAllText("scripts/race-versus-cases.json")).RootElement.GetProperty("cases").EnumerateArray())
{
    var duel = new TrickyDuel(c.GetProperty("players").GetInt32(), 50f, c.GetProperty("first").GetInt32());
    var turns = new List<int>();
    foreach (var drive in c.GetProperty("laps").EnumerateArray()) { duel.Burn(duel.fuel[duel.turn] - drive[1].GetSingle()); duel.Finish(drive[0].GetSingle()); turns.Add(duel.turn); }
    int[] Numbers(string key) => c.GetProperty(key).EnumerateArray().Select(n => n.GetInt32()).ToArray();
    Check($"Versus · {c.GetProperty("name").GetString()}", turns.SequenceEqual(Numbers("turns")) && duel.rank.SequenceEqual(Numbers("rank")), string.Join(" ", turns));
}
{
    // Drei Testfahrer trödeln am Start, jeder Versuch gelingt etwas besser. Jeder dritte wird nach zehn Sekunden abgebrochen.
    var t = canyon; float decent = new Medals(TrickyDriver.Lap(t).result).silver; const int People = 3;
    var duel = new TrickyDuel(People, decent); var used = new float[People]; var tries = new int[People]; bool order = true, ended = false; int laps = 0, given = 0;
    for (int guard = 0; guard < 400 && !(ended = duel.turn < 0); guard++)
    {
        int seat = duel.turn, dawdle = Math.Max(0, 900 - 130 * tries[seat] + 90 * seat); tries[seat]++;
        order &= duel.rank.Skip(duel.rank.IndexOf(seat) + 1).All(s => duel.fuel[s] <= 0f);
        var run = new TrickyRun(t); var driver = new TrickyDriver(); bool stop = tries[seat] % 3 == 0;
        while (!run.finished)
        {
            run.Step(run.steps < dawdle ? default : driver.Drive(run)); run.events.Clear();
            if (!run.finished) { if (duel.fuel[seat] > 0f) used[seat] += TrickyRun.Dt; duel.Burn(TrickyRun.Dt); }
            if (!run.finished && duel.Hopeless(run.Time)) { run.Retire(); given++; }
            if (!run.finished && stop && !duel.Empty && run.Time > 10f) { run.Restart(); stop = false; }
        }
        duel.Finish(run.result); laps++;
    }
    var final = duel.rank.Where(s => duel.best[s] > 0f).Select(s => duel.best[s]).ToArray();
    Check("Versus · ganzes Duell zu dritt", ended && order && final.Length == People && final.SequenceEqual(final.OrderBy(x => x)) && used.All(u => u <= duel.tank + 0.02f),
        $"{laps} Runden, davon {given} ohne Aussicht beendet, Zeiten {string.Join(" / ", final.Select(f => f.ToString("0.0")))}, Tank {duel.tank:0} s, verbraucht {string.Join(" / ", used.Select(u => u.ToString("0")))} s");
}

// ---- Online: drei Handys mit Verzögerung fahren dasselbe Kartrennen ------------------------------
foreach (var t in karts)
{
    const int Phones = 3, Late = 12;
    var sims = new KartSim[Phones]; var post = new List<(int due, int from, float clock, float[] rows, float[] events)>();
    for (int p = 0; p < Phones; p++)
    {
        var order = new List<int> { p }; for (int i = 0; i < 6; i++) if (i != p) order.Add(i);
        sims[p] = new KartSim(t, 6, 1, (uint)(500 + p)); sims[p].Join(order.ToArray(), Phones); sims[p].Lead(p == 0);
        sims[p].karts[0].controller = -1; sims[p].running = true; // Der Testfahrer sitzt am eigenen Kart.
    }
    int[][] at = Enumerable.Range(0, Phones).Select(p => Enumerable.Range(0, 6).Select(room => room == p ? 0 : room < p ? room + 1 : room).ToArray()).ToArray();
    int pilot = 0, taken = 0, hits = 0, far = 0, seen = 0; float worst = 0f; double sum = 0; bool fine = true;
    for (int step = 0; step < 40000 && sims.Any(s => s.karts.Any(k => !k.finished)); step++)
    {
        // Nach 30 Sekunden übernimmt das zweite Handy die Bots.
        if (step == 3000) { sims[0].Lead(false); sims[1].Lead(true); pilot = 1; }
        for (int i = post.Count - 1; i >= 0; i--) if (post[i].due == step) { var m = post[i]; post.RemoveAt(i); for (int p = 0; p < Phones; p++) if (p != m.from) sims[p].Hear(m.rows, m.events, sims[p].Clock - m.clock); }
        for (int p = 0; p < Phones; p++)
        {
            sims[p].Step(Array.Empty<RaceInput>());
            foreach (var n in sims[p].news) { if (n.kind == KartEvent.Use && n.kart != 0) taken++; if (n.kind == KartEvent.Hit && n.kart == 0 && n.other > 0) hits++; }
            sims[p].news.Clear();
            if ((step + p * 2) % 7 != 0) continue;
            var rows = new List<float>(); sims[p].Report(rows);
            post.Add((step + Late, p, sims[p].Clock, rows.ToArray(), sims[p].wire.ToArray())); sims[p].wire.Clear();
        }
        if (step % 10 != 0 || step < 100 || (step > 2990 && step < 3100)) continue;
        for (int room = 0; room < 6; room++)
        {
            int home = room < Phones ? room : pilot, away = (home + 1) % Phones; Kart here = sims[home].karts[at[home][room]], there = sims[away].karts[at[away][room]];
            if (here.respawn > 0f || here.finished || there.respawn > 0f) continue;
            float d = (here.body.pos - there.body.pos).Length(); fine &= float.IsFinite(d); worst = Math.Max(worst, d); sum += d; seen++; if (d > 4f) far++;
        }
    }
    string places = string.Join(" | ", sims.Select((s, p) => string.Join(" ", at[p].Select(i => s.karts[i].place))));
    Check($"{t.name} online: alle kommen auf allen Handys ins Ziel", fine && sims.All(s => s.karts.All(k => k.finished)));
    Check($"{t.name} online: gleiche Plätze auf allen Handys", places.Split(" | ").Distinct().Count() == 1, places);
    Check($"{t.name} online: Karts stehen überall fast gleich", sum / seen < 1.2 && far < seen * 0.03, $"im Mittel {sum / seen:0.00} m, über 4 m {far * 100f / seen:0.0} %, höchstens {worst:0} m");
    Check($"{t.name} online: Items wirken auf andere Handys", taken > 0 && hits > 0, $"{taken} gesehen, {hits} Treffer");
}

foreach (var (game, tracks, sizes, names) in new[] { ("Tricky", trickys, RaceTracks.TrickySizes, RaceTracks.TrickyNames), ("Kart", karts, RaceTracks.KartSizes, RaceTracks.KartNames) })
{
    Check($"{game}: Länge und Name stehen auch in den Listen", tracks.Select(t => t.size).SequenceEqual(sizes) && tracks.Select(t => t.name).SequenceEqual(names));
    Check($"{game}: kurze, mittlere und lange Strecke vorhanden", sizes.Distinct().Count() == 3, string.Join(", ", tracks.Select(t => $"{t.name} {t.size}")));
}

// ---- Bauteile ---------------------------------------------------------------------------------
foreach (var (game, tracks, kit) in new[] { ("Tricky", trickys, TrackKit.Tricky), ("Kart", karts, TrackKit.Kart) })
{
    var used = tracks.SelectMany(t => t.Parts()).ToHashSet(); var all = kit.Select(p => p.part).ToHashSet();
    Check($"{game}: jedes Bauteil der Liste steht auf einer Strecke", all.SetEquals(used), $"{all.Count} Bauteile" + string.Concat(all.Except(used).Select(p => $", fehlt {p}")) + string.Concat(used.Except(all).Select(p => $", nicht gelistet {p}")));
    Check($"{game}: keine Strecke hat alle Bauteile", tracks.All(t => t.Parts().Count < all.Count), string.Join(", ", tracks.Select(t => $"{t.name} {t.Parts().Count}")));
}
Part[] gates = { Part.EngineOff, Part.Cockpit, Part.SlowMotion };
foreach (var t in trickys)
{
    var run = TrickyDriver.Lap(t); int Seen(TrickyEvent e) => run.events.Count(x => x == e);
    bool pairs = Seen(TrickyEvent.EngineOff) == Seen(TrickyEvent.EngineOn) && Seen(TrickyEvent.CockpitOn) == Seen(TrickyEvent.CockpitOff) && Seen(TrickyEvent.SlowOn) == Seen(TrickyEvent.SlowOff);
    bool each = gates.Zip(new[] { TrickyEvent.EngineOff, TrickyEvent.CockpitOn, TrickyEvent.SlowOn }, (p, e) => t.Parts().Contains(p) == Seen(e) > 0).All(x => x);
    Check($"{t.name}: Motor, Cockpit und Zeitlupe gehen an und wieder aus", pairs && each);
}
{
    // Ohne Motor bringt Gas nichts, ein Schubfeld aber schon.
    var plain = new TrackBuilder(Vector3.Zero, 0f).Width(500f).Straight(40f).Effect(Effect.EngineOff).Straight(1500f).Build("aus");
    TrickyCar Coast(bool gas) { var car = new TrickyCar(); car.Place(plain, 100f, 0f, 45f); for (int i = 0; i < 300; i++) car.Step(plain, new RaceInput { gas = gas }, 0.01f, new List<TrickyEvent>()); return car; }
    float with = Coast(true).Speed, without = Coast(false).Speed;
    Check("Motor aus: Gas wirkt nicht, der Wagen rollt aus", MathF.Abs(with - without) < 0.01f && with < 45f && with > 38f, $"nach 3 s {with:0.0} m/s");
    var frozen = new TrackBuilder(Vector3.Zero, 0f).Width(500f).Surface(Ground.Ice).Straight(3000f).Build("Eis");
    float Turned(RaceTrack t) { var car = new TrickyCar(); car.Place(t, 100f, 0f, 50f); for (int i = 0; i < 100; i++) car.Step(t, new RaceInput { gas = true, steer = 0.7f }, 0.01f, new List<TrickyEvent>()); return MathF.Acos(Vector3.Dot(Vector3.Normalize(car.body.vel), Vector3.UnitZ)); }
    var asphalt = new TrackBuilder(Vector3.Zero, 0f).Width(500f).Straight(3000f).Build("Asphalt");
    Check("Eis: dreht deutlich träger als Asphalt", Turned(frozen) < Turned(asphalt) * 0.62f, $"{Turned(frozen) * 57.3f:0}° statt {Turned(asphalt) * 57.3f:0}°");
    var still = new TrickyRun(trickys[2]); still.Step(default); var off = trickys[2].stretches.First(x => x.part == Part.EngineOff);
    still.next = 2; still.car.Place(trickys[2], off.s + 60f, 0f, 0f);
    for (int i = 0; i < 1500; i++) still.Step(new RaceInput { gas = true });
    Check("Motor aus: selbst aus dem Stand geht es weiter", still.car.body.s > off.s + 100f || still.events.Contains(TrickyEvent.Respawn), $"nach 15 s bei {still.car.body.s:0} m");
}
{
    // Ein Kart, dessen Spieler nur Gas gibt, durch jedes Bauteil: ein Rundkurs je Bauteil.
    (KartSim sim, Kart k) Through(KartPiece piece, float limit = 100f, int count = 1)
    {
        var ring = new KartRing(); foreach (var c in new[] { (0f, 0f), (0f, 220f), (220f, 220f), (220f, 0f) }) ring.corners.Add(new KartRing.Corner(c.Item1, c.Item2, 10f, 36f));
        foreach (var p in new[] { KartPieces.Start(), piece, KartPieces.Link(), KartPieces.Gold(1f) }) ring.pieces.Add(p);
        var t = ring.Build("Probe", out _); var sim = new KartSim(t, count, count, 3, 1) { running = true }; var gas = Enumerable.Repeat(new RaceInput { gas = true }, count).ToArray();
        while (!sim.karts[0].finished && sim.Clock < limit) sim.Step(gas);
        return (sim, sim.karts[0]);
    }
    bool Has((KartSim sim, Kart k) r, KartEvent e) => r.sim.news.Any(n => n.kind == e);
    var gun = Through(KartPieces.Cannon(80f)); Check("Fasskanone: trägt jeden hinüber", gun.k.finished && Has(gun, KartEvent.CannonOut) && !Has(gun, KartEvent.Fall), $"{gun.k.time:0.0} s");
    var sail = Through(KartPieces.Glider(90f)); Check("Gleitschirm: trägt auch ohne Lenken", sail.k.finished && Has(sail, KartEvent.GlideEnd) && !Has(sail, KartEvent.Fall), $"{sail.k.time:0.0} s");
    var drum = Through(KartPieces.Drums(13f)); Check("Trommeln: schleudern über das Loch", drum.k.finished && Has(drum, KartEvent.Bounce) && !Has(drum, KartEvent.Fall));
    foreach (var (name, piece) in new[] { ("Looping", KartPieces.Loop(1f)), ("Korkenzieher", KartPieces.Roll(-1f)), ("Weggabelung", KartPieces.Fork(1f)), ("Schanze", KartPieces.Jump(13f)) })
    { var r = Through(piece); Check($"{name}: ohne Lenken zu schaffen", r.k.finished && !Has(r, KartEvent.Fall), $"{r.k.time:0.0} s"); }
    foreach (var (name, piece) in new[] { ("Förderbänder", KartPieces.Belts(1f)), ("Rollfässer", KartPieces.Barrels(2)), ("Hämmer", KartPieces.Hammers(1f)), ("Glücksfeld", KartPieces.LuckRow(0)) })
    { var r = Through(piece); Check($"{name}: Durchkommen gesichert", r.k.finished, $"{r.k.time:0.0} s"); }

    var road = new TrackBuilder(Vector3.Zero, 0f).Width(12f).Straight(900f).Build("Gerade");
    road.belts.Add(new Belt { s = 100f, length = 500f, lat = 4f, half = 3f, push = 8f }); road.belts.Add(new Belt { s = 100f, length = 500f, lat = -4f, half = 3f, push = -7f });
    var pair = new KartSim(road, 2, 2, 1, 1) { running = true }; pair.karts[0].Place(road, 110f, 4f); pair.karts[1].Place(road, 110f, -4f);
    for (int i = 0; i < 500; i++) pair.Step(new[] { new RaceInput { gas = true }, new RaceInput { gas = true } });
    Check("Förderbänder: eines schiebt, eines bremst", pair.karts[0].body.s > pair.karts[1].body.s + 60f, $"{pair.karts[0].body.s - pair.karts[1].body.s:0} m Unterschied nach 5 s");
    var faces = new HashSet<int>();
    for (int beat = 0; beat < 4; beat++)
    {
        var lucky = new TrackBuilder(Vector3.Zero, 0f).Width(12f).Straight(900f).Build("Glück"); lucky.lucks.Add(new LuckField { s = 120f, length = 4f, half = 2f, phase = beat });
        var one = new KartSim(lucky, 1, 1, 1, 1) { running = true }; one.karts[0].Place(lucky, 119f, 0f);
        for (int i = 0; i < 60; i++) one.Step(new[] { new RaceInput { gas = true } });
        foreach (var n in one.news) if (n.kind == KartEvent.LuckField && n.value == (int)new LuckField { phase = beat }.At(0f)) faces.Add(n.value);
    }
    Check("Glücksfeld: gibt, was es zeigt", faces.Count == 4);
    var barrel = new TrackBuilder(Vector3.Zero, 0f).Width(12f).Straight(900f).Build("Fass"); barrel.barrels.Add(new Barrel { s = 120f, from = 0f, to = 0f, radius = 1.15f, period = 3f });
    var bowled = new KartSim(barrel, 1, 1, 1, 1) { running = true }; bowled.karts[0].Place(barrel, 112f, 0f);
    for (int i = 0; i < 200; i++) bowled.Step(new[] { new RaceInput { gas = true } });
    Check("Rollfass: wirft aus der Bahn", bowled.news.Any(n => n.kind == KartEvent.BarrelHit) && bowled.news.Any(n => n.kind == KartEvent.Spin));
    var pull = new TrackBuilder(Vector3.Zero, 0f).Width(12f).Effect(Effect.Magnet).Straight(900f).Build("Magnet");
    var rub = new KartSim(pull, 2, 2, 1, 1) { running = true }; rub.karts[0].Place(pull, 120f, -1.2f); rub.karts[1].Place(pull, 120f, 1.2f);
    for (int i = 0; i < 200; i++) rub.Step(new[] { new RaceInput { gas = true, steer = 0.3f }, new RaceInput { gas = true, steer = -0.3f } });
    Check("Magnetbahn: Rempeln lädt beide auf", rub.news.Any(n => n.kind == KartEvent.MagnetHit));
}

// ---- Zufallsgenerator --------------------------------------------------------------------------
{
    const int count = 120;
    var tricky = new TrackGenerator.Result[count]; var kart = new TrackGenerator.Result[count]; var bad = new System.Collections.Concurrent.ConcurrentBag<string>();
    Parallel.For(0, count * 2, i =>
    {
        int number = (i / 2) * 83 + 7;
        if (i % 2 == 0)
        {
            var r = tricky[i / 2] = TrackGenerator.Tricky(number); string wrong = TrackCheck.Tricky(r.track, out _, 0.1f);
            if (wrong != null) bad.Add($"Tricky {number}: {wrong}");
            wrong = More(r.track, number);
            if (wrong != null) bad.Add($"Tricky {number}: {wrong}");
        }
        else
        {
            var r = kart[i / 2] = TrackGenerator.Kart(number); string wrong = TrackCheck.Kart(r.track, slack: 0.1f);
            if (wrong != null) bad.Add($"Kart {number}: {wrong}");
            wrong = More(r.track, number);
            if (wrong != null) bad.Add($"Kart {number}: {wrong}");
        }
    });
    Check($"Zufall: {count} Strecken je Spiel, alle spielbar", bad.IsEmpty, string.Join("; ", bad.Take(6)));
    Check("Zufall: Tabelle passt zum Generator (sonst „-- table“)", tricky.Concat(kart).All(r => r.known), $"{tricky.Concat(kart).Count(r => r.known)} von {count * 2} aus der Tabelle");
    int size = TrackGenerator.Numbers, gaps = Enumerable.Range(0, size * 2).Count(i => !TrackTable.Find(i % 2 == 1, i / 2, out _, out _));
    Check($"Zufall: alle {size} Nummern je Spiel sind Probe gefahren", gaps == 0, $"{gaps} fehlen");
    Check("Zufall: ohne Tabelle fährt der Generator selbst und kommt zum selben Ergebnis", Enumerable.Range(0, 6).All(i => Same(TrackGenerator.Make(i % 2 == 1, 7 + i * 83, true, t => More(t, 7 + i * 83)).track, (i % 2 == 1 ? kart : tricky)[i].track)));
    Check("Zufall: nie auf eine feste Strecke zurückgefallen", !tricky.Concat(kart).Any(r => r.fallback), $"Versuche höchstens {tricky.Max(r => r.tries)} und {kart.Max(r => r.tries)}");
    Check("Zufall: jedes Bauteil kommt vor", tricky.SelectMany(r => r.track.Parts()).ToHashSet().SetEquals(TrackKit.Tricky.Select(p => p.part)) && kart.SelectMany(r => r.track.Parts()).ToHashSet().SetEquals(TrackKit.Kart.Select(p => p.part)));
    Check("Zufall: jede Strecke mit mehreren Bauteilen", tricky.Concat(kart).All(r => r.track.Parts().Count >= (r.track.size == RaceLength.Short ? 3 : 4)));
    Check("Zufall: die Nummer legt die Länge fest", Enumerable.Range(0, count).All(i => tricky[i].track.size == TrackGenerator.SizeOf(i * 83 + 7) && kart[i].track.size == TrackGenerator.SizeOf(i * 83 + 7)) && Enumerable.Range(0, 3).All(s => { var (from, to) = TrackGenerator.Range(s); return (int)TrackGenerator.SizeOf(from) == s && (int)TrackGenerator.SizeOf(to - 1) == s; }));
    Check("Zufall: alle drei Welten", tricky.Select(r => r.track.theme).Distinct().Count() == 3 && kart.Select(r => r.track.theme).Distinct().Count() == 3);
    Check("Zufall: verschiedene Strecken", tricky.Select(r => r.track.Length).Distinct().Count() > count * 0.95f && kart.Select(r => r.track.Length).Distinct().Count() > count * 0.95f);
    static bool Same(RaceTrack a, RaceTrack b) => a.name == b.name && a.Count == b.Count && a.samples.Zip(b.samples, (x, y) => x.pos == y.pos && x.ground == y.ground).All(x => x);
    Check("Zufall: gleiche Nummer, gleiche Strecke", Same(TrackGenerator.Tricky(90).track, tricky[1].track) && Same(TrackGenerator.Kart(90).track, kart[1].track));
}

// Zusätzlicher Beweis neben TrackCheck: Tricky mit einem unsicheren Anfänger, Kart als ganzes Rennen mit anderem Glück.
static string More(RaceTrack t, int number)
{
    if (!t.closed) return Beginner(t, (uint)number, out int falls) ? null : $"Anfänger kommt nicht an ({falls} Stürze)";
    var sim = new KartSim(t, 6, 0, (uint)number + 1u) { running = true };
    while (sim.finishers < 6 && sim.Clock < 260f) sim.Step(Array.Empty<RaceInput>());
    return sim.finishers < 6 ? $"volles Rennen, nur {sim.finishers} im Ziel" : null;
}

// Fährt jede Nummer beider Spiele Probe und schreibt den gelungenen Versuch samt Formzeichen in die Tabelle.
static void Table(string file)
{
    int size = TrackGenerator.Numbers, done = 0; var rows = new[] { new char[size * 2], new char[size * 2] }; var tries = new int[size * 2];
    Parallel.For(0, size * 2, i =>
    {
        bool kart = i % 2 == 1; int number = i / 2; var r = TrackGenerator.Make(kart, number, true, t => More(t, number));
        rows[i % 2][number * 2] = r.fallback ? '-' : TrackTable.Letters[r.tries - 1]; rows[i % 2][number * 2 + 1] = TrackGenerator.Mark(r.track); tries[i] = r.fallback ? 99 : r.tries;
        int n = System.Threading.Interlocked.Increment(ref done); if (n % 1000 == 0) Console.WriteLine($"{n} von {size * 2}");
    });
    string Text(char[] all) => string.Join(" +\n", Enumerable.Range(0, (all.Length + 199) / 200).Select(k => $"            \"{new string(all, k * 200, Math.Min(200, all.Length - k * 200))}\""));
    File.WriteAllText(file, "// Erzeugt mit: dotnet run -c Release --project scripts/unity-race-sim-test --artifacts-path .artifacts/unity-race-sim-test -- table <diese Datei>\nnamespace GSG.Racing\n{\n    public static partial class TrackTable\n    {\n        const string Tricky =\n" + Text(rows[0]) + ";\n        const string Kart =\n" + Text(rows[1]) + ";\n    }\n}\n");
    Console.WriteLine($"Versuche Ø {tries.Average():0.00}, höchstens {tries.Max()}, Rückfälle {tries.Count(n => n == 99)}");
}

// Ein Anfänger: reagiert 0,15 s zu spät, verreißt das Lenkrad und bremst zaghaft. Er darf stürzen, muss aber ankommen.
static bool Beginner(RaceTrack t, uint seed, out int falls)
{
    var run = new TrickyRun(t); var driver = new TrickyDriver { nerve = 0.7f }; var random = new RaceRandom(seed + 1u); var late = new Queue<RaceInput>(); float shake = 0f; falls = 0;
    while (!run.finished && run.Time < 240f)
    {
        if (run.steps % 20 == 0) shake = random.Range(-0.3f, 0.3f);
        var want = driver.Drive(run); want.steer = Math.Clamp(want.steer + shake, -1f, 1f); late.Enqueue(want);
        run.Step(late.Count > 15 ? late.Dequeue() : new RaceInput { gas = true });
    }
    falls = run.falls;
    return run.finished;
}

// ---- GoldenSchmidts Tricky Tracks ----------------------------------------------------------------------------
var lap = TrickyDriver.Lap(canyon);
Check("Tricky: Testfahrer im Ziel ohne Sturz", lap.finished && lap.falls == 0, $"{lap.result:0.000} s, {lap.topSpeed * 3.6f:0} km/h, {lap.events.Count(e => e == TrickyEvent.Drift)} Drifts, {lap.events.Count(e => e == TrickyEvent.Takeoff)} Sprünge");
Check("Tricky: gleiche Fahrt, gleiche Zeit", TrickyDriver.Lap(RaceTracks.GoldenCanyon()).result == lap.result);
Check("Tricky: Zwischenzeiten aufsteigend", lap.splits.Count == canyon.checkpoints.Count + 1 && lap.splits.Zip(lap.splits.Skip(1), (a, b) => b > a).All(x => x));
Check("Tricky: Looping und Steilwand halten", lap.falls == 0 && canyon.samples.Any(o => o.up.Y < -0.95f));
var slow = TrickyDriver.Lap(canyon, 0.5f);
Check("Tricky: vorsichtig fahren reicht für Bronze", new Medals(lap.result).Of(slow.result) >= 1, $"{slow.result:0.00} s");
var medals = new Medals(lap.result);
Check("Tricky: Medaillen gestaffelt", medals.schmidt < medals.gold && medals.gold < medals.silver && medals.silver < medals.bronze, $"{medals.schmidt:0.0}/{medals.gold:0.0}/{medals.silver:0.0}/{medals.bronze:0.0}");

var flat = new TrackBuilder(Vector3.Zero, 0f).Width(500f).Straight(3000f).Build("Platz");
(float radius, float speed, float slip, float exit) Turn(bool drift, float v)
{
    var car = new TrickyCar(); var news = new List<TrickyEvent>();
    car.Place(flat, 100f, 0f, v);
    for (int i = 0; i < 25; i++) car.Step(flat, new RaceInput { gas = true, steer = 1f }, 0.01f, news);
    for (int i = 0; i < 8 && drift; i++) car.Step(flat, new RaceInput { gas = true, steer = 1f, brake = true }, 0.01f, news);
    for (int i = 0; i < 50; i++) car.Step(flat, new RaceInput { gas = true, steer = 1f }, 0.01f, news);
    var a = car.body.vel;
    for (int i = 0; i < 50; i++) car.Step(flat, new RaceInput { gas = true, steer = 1f }, 0.01f, news);
    var b = car.body.vel;
    float angle = MathF.Acos(Math.Clamp(Vector3.Dot(a, b) / (a.Length() * b.Length()), -1f, 1f)), slip = car.slip, speed = car.Speed;
    int steps = 0;
    while (car.drifting && steps < 300) { car.Step(flat, new RaceInput { gas = true, steer = -1f }, 0.01f, news); steps++; }
    return (speed * 0.5f / angle, speed, slip * 57.3f, steps * 0.01f);
}
var grip = Turn(false, 55f); var slide = Turn(true, 55f);
Check("Tricky: Drift dreht deutlich enger als Grip", slide.radius < grip.radius * 0.72f, $"{grip.radius:0} m → {slide.radius:0} m");
Check("Tricky: Driftwinkel sichtbar, aber fangbar", slide.slip > 22f && slide.slip < 48f && slide.exit < 0.5f, $"{slide.slip:0}°, gefangen in {slide.exit:0.00} s");
Check("Tricky: Drift kostet Tempo, bricht aber nicht ein", slide.speed < grip.speed - 2f && slide.speed > 40f, $"{grip.speed * 3.6f:0} / {slide.speed * 3.6f:0} km/h");
var fall = new TrickyRun(canyon);
while (fall.car.body.s < canyon.checkpoints[0] + 5f) fall.Step(new TrickyDriver().Drive(fall));
for (int i = 0; i < 3000 && fall.falls == 0; i++) fall.Step(new RaceInput { gas = fall.car.Speed < 24f, brake = fall.car.Speed > 26f });
Check("Tricky: zu langsamer Sprung stürzt ab", fall.falls == 1);
for (int i = 0; i < 60; i++) fall.Step(new RaceInput { gas = true });
Check("Tricky: Rückkehr rollend am Kontrollpunkt", fall.car.Speed > 25f && MathF.Abs(fall.car.body.s - canyon.checkpoints[0]) < 25f, $"s {fall.car.body.s:0}");
fall.Restart();
Check("Tricky: Neustart setzt alles zurück", fall.Time == 0f && fall.next == 0 && fall.splits.Count == 0 && fall.car.Speed == 0f);

// ---- GoldenSchmidts Kart Adventure ---------------------------------------------------------------------------
KartSim Race(uint seed, int count = 6, int humans = 0) => new(island, count, humans, seed) { running = true };
KartSim Whole(uint seed)
{
    var sim = Race(seed);
    var none = Array.Empty<RaceInput>();
    while (sim.finishers < 6 && sim.Clock < 220f) sim.Step(none);
    return sim;
}
var races = new KartSim[24];
Parallel.For(0, races.Length, i => races[i] = Whole((uint)i + 1));
Check("Kart: alle Bots kommen an", races.All(r => r.finishers == 6), $"{races.Average(r => r.karts.Min(k => k.time)):0.0} s im Mittel");
Check("Kart: Rennen bleiben eng", races.Average(r => r.karts.Max(k => k.time) - r.karts.Min(k => k.time)) < 16f, $"Ø {races.Average(r => r.karts.Max(k => k.time) - r.karts.Min(k => k.time)):0.0} s zwischen Erstem und Letztem");
Check("Kart: verschiedene Sieger", races.Select(r => r.karts.First(k => k.place == 1).index).Distinct().Count() >= 4);
Check("Kart: gleicher Startwert, gleiches Rennen", Whole(5).karts.Select(k => k.time).SequenceEqual(races[4].karts.Select(k => k.time)));
int Count(KartEvent e) => races.Sum(r => r.news.Count(n => n.kind == e));
Check("Kart: Chaos findet statt", Count(KartEvent.Spin) > 40 && Count(KartEvent.Squash) > 10 && Count(KartEvent.DriftBoost) > 100 && Count(KartEvent.Dice) > 10 && Count(KartEvent.Trick) > 50,
    $"Dreher {Count(KartEvent.Spin)}, platt {Count(KartEvent.Squash)}, Driftturbos {Count(KartEvent.DriftBoost)}, Würfel {Count(KartEvent.Dice)}, Tricks {Count(KartEvent.Trick)}, Stürze {Count(KartEvent.Fall)}");
Check("Kart: Führender erhält nie Amboss, Rüstung oder Schmelzblitz", KartItemsFor(1).All(i => i is not (KartItem.Anvil or KartItem.Armor or KartItem.Shrink)));
Check("Kart: Letzter erhält Aufholhilfe", KartItemsFor(6).Count(i => i is KartItem.TripleBellows or KartItem.Armor or KartItem.Shrink or KartItem.Anvil) > 150);
IEnumerable<KartItem> KartItemsFor(int place) => races.Length == 0 ? new KartItem[0] : Enumerable.Range(0, 300).Select(i => Probe(place, (uint)i)).ToArray();
KartItem Probe(int place, uint seed)
{
    var sim = Race(seed + 500);
    var k = sim.karts.First(o => o.place == place);
    return sim.PickFor(k);
}

// Ein Kart allein: Hop, Drift, Turbostufen, Items.
(KartSim sim, Kart k, RaceInput[] input) Solo(uint seed = 3, int count = 2)
{
    var sim = new KartSim(flat, count, count, seed) { running = true };
    for (int i = 0; i < count; i++) { sim.karts[i].Place(flat, 200f + i * 60f, i * 12f); sim.karts[i].way = i * 60f; }
    var input = new RaceInput[count];
    return (sim, sim.karts[0], input);
}
void Run((KartSim sim, Kart k, RaceInput[] input) t, float time, RaceInput input) { t.input[0] = input; for (int i = 0; i < time * 100; i++) t.sim.Step(t.input); }
var solo = Solo();
float Until(float share) { var t = Solo(); int n = 0; for (; n < 2000 && t.k.speed < Kart.TopSpeed * share; n++) Run(t, 0.01f, new RaceInput { gas = true }); return n * 0.01f; }
float half = Until(0.5f), nearly = Until(0.95f);
Check("Kart: zügig los, das Höchsttempo braucht Zeit", half < 1.4f && nearly > 5f && nearly < 7f, $"halbes Tempo nach {half:0.0} s, 95 % nach {nearly:0.0} s");
Run(solo, 7f, new RaceInput { gas = true });
Check("Kart: Höchsttempo", solo.k.speed > 22f && solo.k.speed < 27f, $"{solo.k.speed:0.0} m/s");
float before = solo.k.speed;
Run(solo, 0.6f, new RaceInput { gas = true, steer = 0.7f, drift = true });
Check("Kart: Hop und Einlenken starten den Drift", solo.k.Drifting && solo.k.drift == 1);
Run(solo, 1.8f, new RaceInput { gas = true, drift = true });
Check("Kart: Drift hält von selbst und lädt Stufe 2", solo.k.level == 2 && solo.k.speed > before * 0.93f, $"Ladung {solo.k.charge:0.0} s, Tempo {solo.k.speed:0.0}");
Run(solo, 0.05f, new RaceInput { gas = true });
Check("Kart: Loslassen zündet den Turbo", !solo.k.Drifting && solo.k.boost > 0.8f);
Run(solo, 0.4f, new RaceInput { gas = true });
Check("Kart: Turbo ist spürbar schneller", solo.k.speed > Kart.TopSpeed * 1.25f, $"{solo.k.speed:0.0} m/s");
// Schon ein kurzer Drift lohnt sich, und voll eingelenkt bleibt er ein Bogen statt einer Kehrtwende.
var brief = Solo(); Run(brief, 7f, new RaceInput { gas = true });
Run(brief, 0.95f, new RaceInput { gas = true, steer = 1f, drift = true }); int small = brief.k.level;
Run(brief, 0.35f, new RaceInput { gas = true });
Check("Kart: kurzer Drift gibt schon einen kleinen Turbo", small == 1 && brief.k.speed > Kart.TopSpeed * 1.2f, $"{brief.k.speed:0.0} m/s");
float Radius(bool drift)
{
    var bend = Solo(); Run(bend, 7f, new RaceInput { gas = true }); Run(bend, 0.8f, new RaceInput { gas = true, steer = 1f, drift = drift });
    var way = bend.k.fwd; Run(bend, 0.4f, new RaceInput { gas = true, steer = 1f, drift = drift });
    return bend.k.speed * 0.4f / MathF.Acos(Math.Clamp(Vector3.Dot(way, bend.k.fwd), -1f, 1f));
}
float swing = Radius(true), sweep = Radius(false);
Check("Kart: Drift zieht enger als Lenken, aber nicht zu stark", swing < sweep * 0.93f && swing > 22f, $"{sweep:0} m → {swing:0} m");
// Rucken: die Drehung ändert sich beim Einlenken, Halten, Gegenlenken und Loslassen nie sprunghaft.
var soft = Solo(); Run(soft, 7f, new RaceInput { gas = true }); float jerk = 0f, rate = 0f, tallest = 0f; var nose = soft.k.fwd;
foreach (var (time, input) in new[] { (0.9f, new RaceInput { gas = true, steer = 1f, drift = true }), (0.7f, new RaceInput { gas = true, drift = true }), (0.7f, new RaceInput { gas = true, steer = -1f, drift = true }), (0.8f, new RaceInput { gas = true }) })
    for (int i = 0; i < time * 100; i++)
    {
        Run(soft, 0.01f, input); float now = MathF.Asin(Math.Clamp(Vector3.Cross(nose, soft.k.fwd).Y, -1f, 1f)) * 100f; nose = soft.k.fwd;
        jerk = Math.Max(jerk, MathF.Abs(now - rate)); rate = now; tallest = Math.Max(tallest, soft.k.hop);
    }
Check("Kart: Drift setzt weich ein und aus", jerk < 0.12f && tallest < 0.2f, $"größter Sprung der Drehung {jerk:0.000} rad/s je Schritt, Hüpfer {tallest * 100f:0} cm");

var hit = Solo(); hit.sim.karts[1].Place(flat, 230f, 0f); hit.sim.karts[1].coins = 5; hit.k.item = KartItem.Nugget; hit.k.itemLeft = 1;
Run(hit, 0.02f, new RaceInput { gas = true, item = true }); Run(hit, 1.6f, new RaceInput { gas = true });
Check("Kart: Goldklumpen trifft und kostet Münzen", hit.sim.news.Any(n => n.kind == KartEvent.Spin && n.kart == 1) && hit.sim.karts[1].coins == 2);
var shield = Solo(); shield.sim.karts[1].Place(flat, 230f, 0f); shield.sim.karts[1].armor = 5f; shield.k.item = KartItem.Nugget; shield.k.itemLeft = 1;
Run(shield, 0.02f, new RaceInput { gas = true, item = true }); Run(shield, 1.6f, new RaceInput { gas = true });
Check("Kart: Goldrüstung schützt", !shield.sim.news.Any(n => n.kind == KartEvent.Spin) && shield.sim.news.Any(n => n.kind == KartEvent.Block));
var anvil = Solo(); anvil.k.item = KartItem.Anvil; anvil.k.itemLeft = 1;
Run(anvil, 0.02f, new RaceInput { item = true }); Run(anvil, 3f, new RaceInput());
Check("Kart: Amboss trifft den Führenden", anvil.sim.news.Any(n => n.kind == KartEvent.Squash && n.kart == 1) && !anvil.sim.news.Any(n => n.kind == KartEvent.Squash && n.kart == 0));
var shrink = Solo(); shrink.k.item = KartItem.Shrink; shrink.k.itemLeft = 1;
Run(shrink, 0.02f, new RaceInput { item = true });
Check("Kart: Schmelzblitz schrumpft die anderen", shrink.sim.karts[1].shrink > 3f && shrink.k.shrink == 0f);
var pips = new HashSet<int>();
for (uint seed = 1; seed < 60; seed++) { var d = Solo(seed); d.k.item = KartItem.Dice; d.k.itemLeft = 1; Run(d, 0.02f, new RaceInput { item = true }); Run(d, 1f, new RaceInput()); foreach (var n in d.sim.news) if (n.kind == KartEvent.Dice) pips.Add(n.value); }
Check("Kart: Glückswürfel zeigt alle sechs Seiten", pips.Count == 6);
var start = Solo(); start.sim.Launch(0, 0.2f); start.sim.Launch(1, 2f);
Check("Kart: Startturbo und Fehlstart", start.k.boost > 1f && start.sim.karts[1].spin > 0f);
var duo = new KartSim(island, 6, 2, 9) { running = true }; duo.Step(new RaceInput[2]); duo.Close();
Check("Kart: Zielliste vollständig", duo.karts.Select(k => k.place).OrderBy(p => p).SequenceEqual(Enumerable.Range(1, 6)) && duo.karts.All(k => k.time > 0f));

// Wer nie lenkt oder frontal in die Bande fährt, bleibt nicht hängen.
foreach (float side in new[] { -1f, 1f })
{
    var run = new TrickyRun(canyon); run.car.Place(canyon, canyon.start, 4f * side, 0f); run.car.fwd = run.car.body.spot.right * side;
    for (int i = 0; i < 300; i++) run.Step(new RaceInput { gas = true });
    var crash = new KartSim(island, 1, 1, 4) { running = true }; var c = crash.karts[0]; c.Place(island, island.start, 4f * side); c.fwd = c.body.spot.right * side;
    for (int i = 0; i < 300; i++) crash.Step(new[] { new RaceInput { gas = true } });
    Check($"Bande {(side < 0f ? "links" : "rechts")}: frontal hinein, von selbst wieder heraus", run.car.Speed > 15f && c.speed > 10f && c.respawn <= 0f, $"nach 3 s Tricky {run.car.Speed * 3.6f:0} km/h, Kart {c.speed * 3.6f:0} km/h");
}
var idle = new KartSim(island, 1, 1, 4) { running = true };
for (int i = 0; i < 9000; i++) idle.Step(new[] { new RaceInput { gas = true } });
Check("Kart: ohne Lenken geht es an der Bande entlang weiter", idle.karts[0].way > island.Length * 0.6f, $"{idle.karts[0].way:0} m in 90 s, Rettungen {idle.news.Count(n => n.kind == KartEvent.Fall)}");

var bank = new GSG.SoundBank(File.ReadAllBytes("unity/GoldenSchmidtUnity/Assets/GSG/Resources/GSG/Klaenge.bytes"));
var loud = bank.clips.Values.SelectMany(list => list).Select(clip => (clip.name, peak: bank.Decode(clip).Max(v => Math.Abs(v)))).ToList();
Check("Klangbank: jeder Klang lässt sich entpacken und übersteuert nicht", loud.Count > 100 && loud.All(c => c.peak > 0.1f && c.peak < 0.98f), $"{loud.Count} Klänge, am lautesten {loud.OrderBy(c => c.peak).Last()}");

var watch = System.Diagnostics.Stopwatch.StartNew();
Whole(3);
Console.WriteLine($"     ganzes Kart-Rennen gerechnet in {watch.ElapsedMilliseconds} ms");
Console.WriteLine(failed == 0 ? "Alle Prüfungen bestanden." : $"{failed} Prüfung(en) fehlgeschlagen.");
return failed == 0 ? 0 : 1;

void Trace(RaceTrack track)
{
    var run = new TrickyRun(track); var d = new TrickyDriver();
    while (!run.finished && run.Time < 80f)
    {
        var inp = d.Drive(run);
        run.Step(inp);
        var c = run.car;
        if (run.steps % 25 != 0) continue;
        Console.WriteLine($"{run.Time,6:0.00} s{c.body.s,6:0} v{c.Speed * 3.6f,4:0} lat{c.body.lat,6:0.0} h{c.body.height,5:0.0} st{c.steer,6:0.00} {(c.drifting ? "DRIFT" : "     ")} slip{c.slip * 57.3f,4:0} {(inp.brake ? "B" : " ")} {(c.body.grounded ? " " : "air")} R{1f / MathF.Max(MathF.Abs(c.body.spot.curve), 0.001f),5:0} {string.Join(",", run.events)}");
        run.events.Clear();
    }
    Console.WriteLine($"Ziel {run.result:0.000}");
}

// Zufallsgenerator über viele Nummern: Trefferquote, Ablehnungsgründe, Bauteile, Dauer.
static void Mass(int count)
{
    foreach (bool kart in new[] { false, true })
        for (int size = 0; size < 3; size++)
        {
            var all = new TrackGenerator.Result[count]; var time = new double[count]; int from = TrackGenerator.Range(size).from;
            Parallel.For(0, count, i => { var w = System.Diagnostics.Stopwatch.StartNew(); all[i] = TrackGenerator.Make(kart, from + i, true); time[i] = w.Elapsed.TotalMilliseconds; });
            Console.WriteLine($"{(kart ? "Kart" : "Tricky")} {(RaceLength)size}: {count} Nummern, Rückfall {all.Count(r => r.fallback)}, Versuche Ø {all.Average(r => r.tries):0.0} max {all.Max(r => r.tries)}, Dauer Ø {time.Average():0} ms max {time.Max():0} ms, Länge {all.Min(r => r.track.Length):0}–{all.Max(r => r.track.Length):0} m, Runden {string.Join("/", all.Select(r => r.track.laps).Distinct().OrderBy(n => n))}");
            Console.WriteLine("  verworfen: " + string.Join(", ", all.SelectMany(r => r.rejected).GroupBy(w => System.Text.RegularExpressions.Regex.Replace(w, "[0-9.,/()]+", "#")).OrderByDescending(g => g.Count()).Select(g => $"{g.Key} {g.Count()}").Take(8)));
            Console.WriteLine("  Bauteile: " + string.Join(", ", all.SelectMany(r => r.track.Parts()).GroupBy(p => p).OrderBy(g => g.Key).Select(g => $"{g.Key} {g.Count() * 100 / count}%")) + $"; je Strecke {all.Min(r => r.track.Parts().Count)}–{all.Max(r => r.track.Parts().Count)}");
        }
}

// Wie die Bots durch jede Strecke kommen: Stürze, Dreher und Ereignisse der Bauteile.
static void Bots(RaceTrack t)
{
    var all = new KartSim[12];
    Parallel.For(0, all.Length, i => { var sim = all[i] = new KartSim(t, 6, 0, (uint)i + 1) { running = true }; while (sim.finishers < 6 && sim.Clock < 400f) sim.Step(Array.Empty<RaceInput>()); });
    Console.WriteLine($"{t.name}: {t.Length:0} m, {t.laps} Runden, Sieger {all.Average(r => r.karts.Min(k => k.time)):0.0} s, Letzter {all.Average(r => r.karts.Max(k => k.time)):0.0} s, im Ziel {all.Sum(r => r.finishers)}/72");
    Console.WriteLine("  je Rennen: " + string.Join(", ", all.SelectMany(r => r.news).GroupBy(n => n.kind).OrderBy(g => g.Key).Select(g => $"{g.Key} {g.Count() / 12f:0.0}")));
}

static void Svg(RaceTrack t, string file)
{
    float x0 = t.samples.Min(o => o.pos.X) - 20, x1 = t.samples.Max(o => o.pos.X) + 20, z0 = t.samples.Min(o => o.pos.Z) - 20, z1 = t.samples.Max(o => o.pos.Z) + 20;
    var sb = new StringBuilder(FormattableString.Invariant($"<svg xmlns='http://www.w3.org/2000/svg' viewBox='{x0:0} {-z1:0} {x1 - x0:0} {z1 - z0:0}' width='1000'>"));
    for (int i = 0; i < t.samples.Length; i += 2)
    {
        var o = t.samples[i];
        var l = o.pos - o.right * (o.half + o.shoulderL); var r = o.pos + o.right * (o.half + o.shoulderR);
        string color = o.ground == Ground.None ? "#eee" : o.ground == Ground.Dirt ? "#a72" : $"hsl({(int)(o.pos.Y * 4)},70%,60%)";
        sb.Append(FormattableString.Invariant($"<line x1='{l.X:0.0}' y1='{-l.Z:0.0}' x2='{r.X:0.0}' y2='{-r.Z:0.0}' stroke='{color}' stroke-width='2'/>"));
        if (i % 50 == 0) sb.Append(FormattableString.Invariant($"<text x='{o.pos.X:0}' y='{-o.pos.Z:0}' font-size='9'>{i}|{o.pos.Y:0}</text>"));
    }
    File.WriteAllText(file, sb + "</svg>");
}
