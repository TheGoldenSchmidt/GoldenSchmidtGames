using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text.Json;
using GSG.Kombat;

// Replays the TypeScript reference traces (scripts/unity-kombat-trace.ts) on the C# port and
// compares the state after every step (bot matches and the fight scenarios with their start set-up);
// then a few direct rule checks of the port itself.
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

string path = args.Length > 0 ? args[0] : ".artifacts/kombat-traces.json";
using var doc = JsonDocument.Parse(File.ReadAllText(path));
const double Tolerance = 1e-6;
int scenarios = 0, scenarioSteps = 0;
foreach (var trace in doc.RootElement.EnumerateArray())
{
    var ids = trace.GetProperty("ids").EnumerateArray().Select(e => e.GetString()).ToList();
    var sim = new KombatSim(ids, trace.GetProperty("seed").GetUInt32(), trace.GetProperty("figures").EnumerateArray().Select(e => e.GetString()).ToList());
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
        }
        n++;
        int i = 0;
        var presses = step.GetProperty("presses").EnumerateArray().ToList();
        foreach (var input in step.GetProperty("inputs").EnumerateArray())
        {
            // As setMatchControl: the held input of a player first, then that player's taps.
            sim.inputs[i] = new KombatInput { x = input[0].GetDouble(), y = input[1].GetDouble(), ha = input[2].GetBoolean(), hb = input[3].GetBoolean() };
            foreach (var press in presses.Where(p => p[0].GetInt32() == i)) sim.Press(i, press[1].GetString(), press[2].GetInt32());
            i++;
        }
        sim.Advance();
        hits += sim.events.Count(e => e.kind == "hit" || e.kind == "bighit");
        var contacts = sim.events.Where(e => e.hit != null).Select(e => new object[] { e.kind }.Concat(e.ids)
            .Concat(new object[] { e.hit.by, e.hit.move, e.hit.cls, e.hit.x, e.hit.y })).ToArray();
        var expectedContacts = step.GetProperty("contacts").GetRawText();
        if (JsonSerializer.Serialize(contacts) != expectedContacts)
            throw new InvalidOperationException($"{scenario} Schritt {n}: {JsonSerializer.Serialize(contacts)} statt {expectedContacts}");
        var spent = JsonSerializer.Serialize(sim.events.Where(e => e.kind is "boost" or "super" or "clash").Select(e => new[] { e.kind, e.text }.Concat(e.ids)));
        if (spent != step.GetProperty("meter").GetRawText())
            throw new InvalidOperationException($"{scenario} Schritt {n}: {spent} statt {step.GetProperty("meter").GetRawText()}");
        sim.events.Clear();
        string where = $"{scenario ?? string.Join("/", ids)}, Schritt {n} ({sim.time} ms, {sim.phase})";
        int k = 0;
        foreach (var expected in step.GetProperty("players").EnumerateArray())
        {
            var b = sim.players[k++];
            double[] got = { b.x, b.y, b.vx, b.vy, b.hp, b.meter, b.dealt };
            for (int f = 0; f < got.Length; f++)
                if (Math.Abs(got[f] - expected[f].GetDouble()) > Tolerance)
                    throw new InvalidOperationException($"{where}: {b.id} Wert {f} ist {got[f]}, erwartet {expected[f].GetDouble()} (Aktion {b.act}/{b.stun}, erwartet {expected[8].GetString()}/{expected[10].GetString()})");
            string state = $"{b.rounds}/{b.act}/{b.stun}/{b.combo}/{b.juggle}/{b.face}/{b.ground}/{b.crouch}/{b.guard}/{b.faction}/{b.fatality}/{b.landed}/{b.blocked}/{b.queue.Count}/{b.hist.Count}/{b.boost}/{b.comeback}";
            string want = $"{expected[7].GetInt32()}/{expected[8].GetString()}/{expected[10].GetString()}/{expected[12].GetInt32()}/{expected[13].GetInt32()}/{expected[14].GetInt32()}/{expected[15].GetBoolean()}/{expected[16].GetBoolean()}/{expected[17].GetBoolean()}/{expected[18].GetString()}/{expected[19].GetBoolean()}/{expected[20].GetInt32()}/{expected[21].GetInt32()}/{expected[22].GetInt32()}/{expected[23].GetInt32()}/{expected[24].GetBoolean()}/{expected[25].GetBoolean()}";
            if (state != want || Math.Abs(b.actAt - expected[9].GetDouble()) > Tolerance || Math.Abs(b.stunUntil - expected[11].GetDouble()) > Tolerance)
                throw new InvalidOperationException($"{where}: {b.id} Zustand {state} ({b.actAt}, {b.stunUntil}), erwartet {want} ({expected[9]}, {expected[11]})");
        }
        var g = step.GetProperty("game");
        string game = $"{sim.phase}/{sim.round}/{sim.winner ?? ""}/{sim.loser ?? ""}/{sim.finisher ?? ""}/{sim.roundWinner ?? ""}/{sim.decided}/{sim.fatality}";
        string wantGame = $"{g[0].GetString()}/{g[2].GetInt32()}/{g[4].GetString()}/{g[5].GetString()}/{g[6].GetString()}/{g[7].GetString()}/{g[8].GetBoolean()}/{g[9].GetString()}";
        if (game != wantGame || Math.Abs(sim.phaseAt - g[1].GetDouble()) > Tolerance || Math.Abs(sim.roundStart - g[3].GetDouble()) > Tolerance)
            throw new InvalidOperationException($"{where}: Ablauf {game} ({sim.phaseAt}, {sim.roundStart}), erwartet {wantGame} ({g[1]}, {g[3]})");
        var shots = step.GetProperty("shots");
        if (shots.GetArrayLength() != sim.shots.Count || shots.EnumerateArray().Zip(sim.shots).Any(p => p.First[0].GetInt32() != p.Second.id || p.First[1].GetString() != p.Second.kind || p.First[3].GetBoolean() != p.Second.boost || Math.Abs(p.First[2].GetDouble() - p.Second.x) > Tolerance))
            throw new InvalidOperationException($"{where}: Geschosse {string.Join(",", sim.shots.Select(x => x.kind + "@" + x.x))}, erwartet {shots}");
        if (sim.done != step.GetProperty("done").GetBoolean())
            throw new InvalidOperationException($"{where}: Ende {sim.done}, erwartet {step.GetProperty("done")}");
    }
    if (scenario != null) { scenarios++; scenarioSteps += n; continue; }
    Check(sim.done && hits > 20, $"{string.Join("/", sim.players.Select(p => p.faction))}: {n} Schritte wie die TypeScript-Regeln, {hits} Treffer, Sieger {sim.winner}, Finisher {(sim.finisher == "" ? "keiner" : sim.finisher)}");
}
Check(scenarios > 0, $"{scenarios} Kampfszenarien: {scenarioSteps} Schritte wie die TypeScript-Regeln");

// Own bots play whole matches without errors and end them.
foreach (uint seed in new uint[] { 1, 2, 3, 4 })
{
    var sim = new KombatSim(new[] { "bot" + seed, "cpu" + seed }, seed);
    while (!sim.done) { for (int i = 0; i < 2; i++) sim.ApplyBot(i, sim.Bot(i)); sim.Advance(); sim.events.Clear(); }
    var order = sim.Standings();
    Check(sim.winner != null && order[0].id == sim.winner, $"C#-Bots, Startwert {seed}: {sim.players[0].faction}/{sim.players[1].faction} endet nach {sim.time / 1000} s, Sieger {sim.winner} ({sim.finisher})");
}

// Direct checks: faction pick, string, block, fatality input and giving up.
{
    var sim = new KombatSim(new[] { "a", "b" }, 1);
    sim.Press(0, "n", KombatSim.CmdGarde); sim.Press(1, "n", KombatSim.CmdSchatten);
    for (int i = 0; i < 2; i++) sim.Advance();
    Check(sim.phase == "vs" && sim.players[0].faction == "garde" && sim.players[1].faction == "schatten", "Fraktionen gewählt, Vergleichsbild");
    while (sim.phase != "fight") sim.Advance();
    var a = sim.players[0]; var b = sim.players[1];
    a.x = 0; b.x = .9;
    sim.Press(0, "a");
    for (int i = 0; i < 3; i++) sim.Advance();
    sim.Press(0, "a");
    for (int i = 0; i < 4; i++) sim.Advance();
    sim.Press(0, "b");
    for (int i = 0; i < 12; i++) sim.Advance();
    Check(b.hp == 100 - 4 - 5 - 8, $"Goldkette trifft dreimal mit Skalierung: {b.hp} Energie");
    while (a.act != "" || b.stun != "") sim.Advance();
    a.x = 0; b.x = .9; sim.inputs[1] = new KombatInput { ha = true };
    sim.Advance();
    sim.Press(0, "a");
    for (int i = 0; i < 4; i++) sim.Advance();
    Check(b.hp == 83 && b.stun == "block", "Block hält den Schlag ohne Schaden");
    sim.inputs[1] = default;
    sim.Remove(1);
    Check(sim.done && sim.winner == "a", "Aufgeben: das Gegenüber gewinnt sofort");
}
{
    var sim = new KombatSim(new[] { "a", "b" }, 2);
    sim.Press(0, "n", KombatSim.CmdSchatten); sim.Press(1, "n", KombatSim.CmdGarde);
    while (sim.phase != "fight") sim.Advance();
    var a = sim.players[0]; var b = sim.players[1];
    a.rounds = 1; b.hp = 3; a.x = 0; b.x = .9;
    sim.Press(0, "a");
    while (sim.phase == "fight") sim.Advance();
    Check(sim.phase == "finish" && sim.winner == "a", "Entscheidende Runde: FINISH IT!");
    while (sim.phaseAt < 0) sim.Advance();
    Check(b.stun == "dizzy", "Unterlegene stehen benommen");
    b.x = 2; a.x = -2;
    foreach (int d in new[] { 2, 3, 2 })
    {
        sim.inputs[0] = d == 3 ? new KombatInput { y = 1 } : new KombatInput { x = d == 1 ? a.face : -a.face };
        for (int i = 0; i < 2; i++) sim.Advance();
        sim.inputs[0] = default;
        for (int i = 0; i < 2; i++) sim.Advance();
    }
    sim.Press(0, "b");
    for (int i = 0; i < 3; i++) sim.Advance();
    Check(sim.phase == "fatality" && sim.finisher == "fatality" && a.fatality && sim.Finisher().id == "schlund", "Schattenschlund: zurück, runter, zurück + Tritt aus der Entfernung");
    while (!sim.done) sim.Advance();
    Check(sim.Standings()[0].id == "a", "Sieger vorn in der Wertung");
}
{
    var sim = new KombatSim(new[] { "a", "b" }, 3);
    sim.Press(0, "n", KombatSim.CmdGarde); sim.Press(1, "n", KombatSim.CmdSchatten);
    while (sim.phase != "fight") sim.Advance();
    var a = sim.players[0]; var b = sim.players[1];
    a.x = -2; b.x = 2; a.meter = 50; a.hp = 29;
    sim.inputs[0] = new KombatInput { ha = true };
    sim.Press(0, "n", KombatSim.CmdSpecialV2);
    sim.Advance();
    Check(a.boost && a.meter == 50 - KombatSim.BoostCost + KombatSim.ComebackMeter && KombatSim.DefOf(a) == KombatSim.MoveOf("gTaler"), "Block und Spezial: verstärkter Goldtaler für ein Drittel der Leiste");
    Check(a.comeback && !b.comeback && !KombatSim.SuperReady(a), "Unter 30 % Energie steigt die Leiste, die Ulti braucht sie weiterhin voll");
    Check(KombatSim.BoostNotes.Count == 21 && KombatSim.MeterUses.Length == 2, "Hilfe nennt die Verstärkung jedes Spezialangriffs");
}
MotionTests.Run();
Console.WriteLine("Alle C#-Prüfungen bestanden.");
