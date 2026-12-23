// Prüft Rennkern, Fahrphysik, Items und Bots ohne Unity-Editor.
//   dotnet run --project scripts/unity-race-sim-test --artifacts-path .artifacts/unity-race-sim-test
//   … -- trace   schreibt die Fahrt des Testfahrers mit (Abstimmung)
//   … -- svg     legt beide Strecken als SVG in das aktuelle Verzeichnis
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Numerics;
using System.Text;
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

if (args.Contains("svg")) { Svg(canyon, "tricky.svg"); Svg(island, "kart.svg"); return 0; }
if (args.Contains("trace")) { Trace(); return 0; }

// ---- Strecken ---------------------------------------------------------------------------------
foreach (var t in new[] { canyon, island })
{
    Check($"{t.name}: Länge", t.Length > 900f && t.Length < 3000f, $"{t.Length:0} m");
    Check($"{t.name}: keine Überschneidung", t.Collisions().Count == 0, string.Join(" ", t.Collisions().Select(c => $"{c.a:0}/{c.b:0}")));
    Check($"{t.name}: Achsen rechtwinklig", t.samples.All(o => MathF.Abs(Vector3.Dot(o.fwd, o.up)) < 0.01f && MathF.Abs(o.up.Length() - 1f) < 0.01f && MathF.Abs(Vector3.Dot(o.right, o.up)) < 0.01f));
    Check($"{t.name}: Kontrollpunkte auf Straße", t.checkpoints.Count >= 3 && t.checkpoints.All(c => t.At(c).ground != Ground.None));
    bool projected = true;
    for (float s = 5f; s < t.Length - 5f; s += 7f) { float near = s + 2f; var spot = t.Locate(t.Point(s, 2f, 1f), ref near); projected &= MathF.Abs(t.Ahead(near, s)) < 0.15f && MathF.Abs(spot.lat - 2f) < 0.1f && MathF.Abs(spot.height - 1f) < 0.1f; }
    Check($"{t.name}: Punkt findet zur Strecke zurück", projected);
}

// ---- Tricky Tracks ----------------------------------------------------------------------------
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

// ---- Kart Adventure ---------------------------------------------------------------------------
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
Run(solo, 4f, new RaceInput { gas = true });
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

var watch = System.Diagnostics.Stopwatch.StartNew();
Whole(3);
Console.WriteLine($"     ganzes Kart-Rennen gerechnet in {watch.ElapsedMilliseconds} ms");
Console.WriteLine(failed == 0 ? "Alle Prüfungen bestanden." : $"{failed} Prüfung(en) fehlgeschlagen.");
return failed == 0 ? 0 : 1;

void Trace()
{
    var run = new TrickyRun(canyon); var d = new TrickyDriver();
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
