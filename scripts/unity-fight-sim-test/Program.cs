using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text.Json;
using GSG;
using GSG.Fight;

// Replays the TypeScript reference traces (scripts/unity-fight-trace.ts) on the C# port and
// compares the state after every step (bot matches and the fight scenarios with their start set-up),
// replays the grid of the shared building blocks on CombatKit, then a few direct rule checks of the port itself.
static void Check(bool condition, string message)
{
    if (!condition) throw new InvalidOperationException(message);
    Console.WriteLine("ok  " + message);
}

// Start set-up of a scenario trace: field overrides by name, exactly as the TypeScript scenario set them.
static void Set(object target, string name, JsonElement value)
{
    var field = target.GetType().GetField(name) ?? throw new InvalidOperationException($"Szenario setzt {target.GetType().Name}.{name}, das der C#-Port nicht kennt");
    var type = field.FieldType;
    object converted = type == typeof(double) ? value.GetDouble() : type == typeof(int) ? value.GetInt32() : type == typeof(bool) ? value.GetBoolean()
        : type == typeof(string) ? value.GetString() : throw new InvalidOperationException($"{target.GetType().Name}.{name}: Typ {type.Name} ist nicht vorgesehen");
    field.SetValue(target, converted);
}

// The shared building blocks (Runtime/Common/CombatKit.cs) against TypeScript (shared/matches/combat) on the trace's grid.
static void CheckKit(JsonElement kit)
{
    if (CombatKit.PressMax != kit.GetProperty("pressMax").GetInt32()) throw new InvalidOperationException($"PressMax {CombatKit.PressMax}, erwartet {kit.GetProperty("pressMax")}");
    int cases = 0;
    foreach (var c in kit.GetProperty("platform").EnumerateArray())
    {
        double x = c[0].GetDouble(), y = c[1].GetDouble();
        if (CombatKit.PlatformDir(x, y) != c[2].GetInt32()) throw new InvalidOperationException($"PlatformDir({x}, {y}) = {CombatKit.PlatformDir(x, y)}, erwartet {c[2]}");
        if (CombatKit.PlatformHigh(x, y) != (c[3].GetInt32() == 1)) throw new InvalidOperationException($"PlatformHigh({x}, {y}) = {CombatKit.PlatformHigh(x, y)}, erwartet {c[3]}");
        cases++;
    }
    foreach (var c in kit.GetProperty("duel").EnumerateArray())
    {
        double x = c[0].GetDouble(), y = c[1].GetDouble(); int face = c[2].GetInt32();
        if (CombatKit.DuelDir(x, y, face) != c[3].GetInt32()) throw new InvalidOperationException($"DuelDir({x}, {y}, {face}) = {CombatKit.DuelDir(x, y, face)}, erwartet {c[3]}");
        cases++;
    }
    foreach (var c in kit.GetProperty("windows").EnumerateArray())
    {
        bool inside = CombatKit.InWindow(c[0].GetDouble(), c[1].GetDouble(), c[2].GetDouble());
        if (inside != (c[3].GetInt32() == 1)) throw new InvalidOperationException($"InWindow({c[0]}, {c[1]}, {c[2]}) = {inside}, erwartet {c[3]}");
        cases++;
    }
    foreach (var c in kit.GetProperty("orders").EnumerateArray())
    {
        var ids = c[0].EnumerateArray().Select(e => e.GetString()).ToList();
        string got = string.Join(",", CombatKit.IdOrder(ids).Select(i => ids[i])), want = string.Join(",", c[1].EnumerateArray().Select(e => e.GetString()));
        if (got != want) throw new InvalidOperationException($"IdOrder: {got}, erwartet {want}");
        cases++;
    }
    if (CombatKit.AimMemoryMs != kit.GetProperty("aimMemory").GetDouble()) throw new InvalidOperationException($"AimMemoryMs {CombatKit.AimMemoryMs}, erwartet {kit.GetProperty("aimMemory")}");
    if (CombatKit.TapHoldMs != kit.GetProperty("tapHold").GetDouble() || CombatKit.TapGapMs != kit.GetProperty("tapGap").GetDouble())
        throw new InvalidOperationException($"Doppeltipp {CombatKit.TapHoldMs}/{CombatKit.TapGapMs}, erwartet {kit.GetProperty("tapHold")}/{kit.GetProperty("tapGap")}");
    var taps = new CombatKit.SideTap();
    foreach (var c in kit.GetProperty("taps").EnumerateArray())
    {
        if (c[3].GetInt32() == 1) taps.Clear();
        int side = taps.Track(c[0].GetDouble(), c[1].GetDouble(), c[2].GetDouble());
        if (side != c[4].GetInt32()) throw new InvalidOperationException($"SideTap bei {c[2]} ms: {side}, erwartet {c[4]}");
    }
    var aim = new CombatKit.AimMemory();
    foreach (var c in kit.GetProperty("aims").EnumerateArray())
    {
        double x = c[0].GetDouble(), y = c[1].GetDouble(), t = c[2].GetDouble();
        aim.Track(x, y, t);
        if (c[3].GetInt32() != 1) continue;
        var (ax, ay) = aim.AtTap(x, y, t);
        if (ax != c[4].GetDouble() || ay != c[5].GetDouble()) throw new InvalidOperationException($"AimMemory bei {t} ms: ({ax}, {ay}), erwartet ({c[4]}, {c[5]})");
        cases++;
    }
    Check(cases > 700, $"CombatKit: {cases} Fälle wie shared/matches/combat");
}

string path = args.Length > 0 ? args[0] : ".artifacts/fight-traces.json";
using var doc = JsonDocument.Parse(File.ReadAllText(path));
const double Tolerance = 1e-6;
int scenarios = 0, scenarioSteps = 0;
bool kitChecked = false;
foreach (var trace in doc.RootElement.EnumerateArray())
{
    if (trace.TryGetProperty("kit", out var kit)) { CheckKit(kit); kitChecked = true; continue; }
    int count = trace.GetProperty("players").GetInt32();
    var ids = Enumerable.Range(0, count).Select(i => "p" + i).ToList();
    var sim = new FightSim(ids, trace.GetProperty("lives").GetInt32(), trace.GetProperty("minutes").GetDouble(), trace.GetProperty("seed").GetUInt32(),
        trace.TryGetProperty("factions", out var factions) ? factions.EnumerateArray().Select(f => f.GetString()).ToList() : null);
    string scenario = trace.TryGetProperty("scenario", out var name) ? name.GetString() : null;
    var puts = trace.TryGetProperty("puts", out var list) ? list.EnumerateArray().ToList() : new List<JsonElement>();
    int n = 0, hits = 0;
    foreach (var step in trace.GetProperty("steps").EnumerateArray())
    {
        foreach (var put in puts.Where(p => p.GetProperty("step").GetInt32() == n))
        {
            int slot = 0;
            foreach (var values in put.GetProperty("players").EnumerateArray())
            {
                var b = sim.players[slot++];
                foreach (var field in values.EnumerateObject()) Set(b, field.Name, field.Value);
            }
            foreach (var field in put.GetProperty("game").EnumerateObject()) Set(sim, field.Name, field.Value);
            foreach (var values in put.GetProperty("items").EnumerateArray())
            {
                var item = new FightItem();
                foreach (var field in values.EnumerateObject()) Set(item, field.Name, field.Value);
                sim.items.Add(item);
            }
        }
        n++;
        int i = 0;
        foreach (var input in step.GetProperty("inputs").EnumerateArray())
        {
            sim.inputs[i++] = new FightInput { x = input[0].GetDouble(), y = input[1].GetDouble(), hb = input[2].GetInt32() == 1 };
        }
        foreach (var press in step.GetProperty("presses").EnumerateArray())
            sim.Press(press[0].GetInt32(), press[1].GetString(), press[2].GetInt32());
        sim.Advance();
        hits += sim.events.Count(e => e.kind == "hit" || e.kind == "bighit");
        sim.events.Clear();
        string where = $"{scenario ?? count + " Spieler"}, Schritt {n} ({sim.time} ms)";
        int k = 0;
        foreach (var expected in step.GetProperty("players").EnumerateArray())
        {
            var b = sim.players[k++];
            double[] got = { b.x, b.y, b.vx, b.vy, b.dmg };
            for (int f = 0; f < got.Length; f++)
                if (Math.Abs(got[f] - expected[f].GetDouble()) > Tolerance)
                    throw new InvalidOperationException($"{where}: {b.id} Wert {f} ist {got[f]}, erwartet {expected[f].GetDouble()} (Aktion {b.act}, erwartet {expected[9].GetString()})");
            if (b.lives != expected[5].GetInt32() || b.kos != expected[6].GetInt32() || b.ground != expected[7].GetInt32() || b.ledge != expected[8].GetInt32()
                || b.act != expected[9].GetString() || b.weapon != expected[10].GetString() || b.ammo != expected[11].GetInt32() || b.face != expected[12].GetInt32())
                throw new InvalidOperationException($"{where}: {b.id} Zustand {b.lives}/{b.kos}/{b.ground}/{b.ledge}/{b.act}/{b.weapon}/{b.ammo}/{b.face}, erwartet {expected}");
        }
        var items = step.GetProperty("items");
        if (items.GetArrayLength() != sim.items.Count || items.EnumerateArray().Zip(sim.items).Any(p => p.First[0].GetInt32() != p.Second.id || p.First[1].GetString() != p.Second.kind || Math.Abs(p.First[3].GetDouble() - p.Second.y) > Tolerance))
            throw new InvalidOperationException($"{where}: Gegenstände {string.Join(",", sim.items.Select(x => x.kind + "@" + x.x))}, erwartet {items}");
        var shots = step.GetProperty("shots");
        if (shots.GetArrayLength() != sim.shots.Count || shots.EnumerateArray().Zip(sim.shots).Any(p => p.First[0].GetInt32() != p.Second.id || Math.Abs(p.First[2].GetDouble() - p.Second.x) > Tolerance))
            throw new InvalidOperationException($"{where}: Geschosse {sim.shots.Count}, erwartet {shots}");
        if (sim.done != step.GetProperty("done").GetBoolean() || (sim.winner ?? "") != step.GetProperty("winner").GetString())
            throw new InvalidOperationException($"{where}: Ende {sim.done}/{sim.winner}, erwartet {step.GetProperty("done")}/{step.GetProperty("winner")}");
    }
    if (scenario != null) { scenarios++; scenarioSteps += n; continue; }
    Check(hits > 20, $"{count} Spieler: {n} Schritte wie die TypeScript-Regeln, {hits} Treffer, {(sim.done ? "Sieger " + (sim.winner ?? "keiner") : "läuft noch")}");
}
Check(scenarios > 0, $"{scenarios} Kampfszenarien: {scenarioSteps} Schritte wie die TypeScript-Regeln");
Check(kitChecked, "Spur enthält das Bausteingitter");

// Own bots play whole matches without errors and end them.
foreach (int count in new[] { 2, 4, 6 })
{
    var sim = new FightSim(Enumerable.Range(0, count).Select(i => "b" + i).ToList(), 2, 2.5, (uint)(100 + count));
    while (!sim.done) { for (int i = 0; i < count; i++) sim.ApplyBot(i, sim.Bot(i)); sim.Advance(); sim.events.Clear(); }
    var order = sim.Standings();
    Check(order[0].outAt < 0 || sim.winner == null, $"C#-Bots, {count} Spieler: Partie endet nach {sim.time / 1000} s, vorn {order[0].id}");
}

// Direct checks: jump, platform landing, ledge and a charged shoulder charge.
{
    var sim = new FightSim(new[] { "a", "b" }, 2, 2.5, 1);
    sim.Press(0, "n", 1);
    double top = 0;
    for (int i = 0; i < 20; i++) { sim.Advance(); top = Math.Max(top, sim.players[0].y); }
    Check(top > 2 && top < 3, $"Sprung erreicht {top:0.00} m");
    var a = sim.players[0];
    a.x = -4.4; a.y = 4; a.vy = 0; a.ground = -1;
    for (int i = 0; i < 20; i++) sim.Advance();
    Check(a.ground == 1 && Math.Abs(a.y - 2.9) < 1e-9, "Landung auf der linken Plattform");
    a.x = -8.2; a.y = -1.5; a.vy = -1; a.ground = -1;
    sim.Advance();
    Check(a.ledge == -1, "Kante links gegriffen");
    sim.inputs[0] = new FightInput { x = 1 };
    for (int i = 0; i < 12; i++) sim.Advance();
    Check(a.ledge == 0 && a.ground == 0, "Hochgeklettert");
    var b = sim.players[1];
    a.x = 0; b.x = 1.2; b.dmg = 120; sim.inputs[0] = new FightInput { x = 1, hb = true };
    sim.Press(0, "b");
    for (int i = 0; i < 18; i++) sim.Advance();
    sim.inputs[0] = new FightInput { x = 1, hb = false };
    for (int i = 0; i < 80 && b.lives == 2; i++) sim.Advance();
    Check(b.lives == 1 && a.kos == 1, "Voll geladener Rempler wirft bei 120 % hinaus, K.o. zählt");
}
// Directional inputs as delivered by the touch HUD. Check damage, not just state names.
foreach (var (y, guard, damage) in new[] { (1, 1, 0), (1, 0, 7), (-1, 1, 7), (-1, 0, 0) })
{
    var sim = new FightSim(new[] { "a", "b" }, 2, 2.5, 1);
    sim.players[0].x = 0; sim.players[1].x = .9;
    sim.inputs[0] = new FightInput { y = y }; sim.inputs[1] = new FightInput { y = guard };
    sim.Press(0, "a"); sim.Press(1, "n", 2);
    for (int i = 0; i < 6; i++) sim.Advance();
    Check(sim.players[1].dmg == damage, $"Angriff y={y}, Block y={guard} → {damage} %");
}
foreach (var (steps, act) in new[] { (2, "superPunch"), (10, "sunPulse"), (17, "sunQuake") })
{
    var sim = new FightSim(new[] { "a", "b" }, 2, 2.5, 1);
    sim.inputs[0] = new FightInput { hb = true }; sim.Press(0, "b");
    for (int i = 0; i < steps; i++) sim.Advance();
    sim.inputs[0] = default; sim.Advance();
    Check(sim.players[0].act == act, $"Spezial nach {steps * 50} ms → {act}");
}
MotionTests.Run();
Console.WriteLine("Alle C#-Prüfungen bestanden.");
