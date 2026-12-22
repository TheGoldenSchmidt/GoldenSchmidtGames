using System;
using System.IO;
using System.Linq;
using System.Text.Json;
using GSG;
using GSG.Fight;

static class MotionTests
{
    static void Check(bool ok, string id)
    {
        if (!ok) throw new InvalidOperationException("Schulterkampf-Animation: " + id);
    }

    public static void Run()
    {
        var fighter = new Brawler { ground = 0, weapon = "" };
        Check(FightSim.ChargedMove(fighter, 0, .49) == "superPunch" && FightSim.ChargedMove(fighter, 0, .5) == "sunPulse"
            && FightSim.ChargedMove(fighter, 0, 1) == "sunQuake", "Ladeschwellen");
        fighter.weapon = "sword";
        Check(FightSim.ChargedMove(fighter, 0, 1) == "rempler" && FightSim.ChargedMove(fighter, 2, 0) == "rakete"
            && FightSim.ChargedMove(fighter, 3, 1) == "stampfer", "Richtung mit Waffe");
        fighter.ground = -1; fighter.upUsed = fighter.sideUsed = true;
        Check(FightSim.ChargedMove(fighter, 0, 1) == "" && FightSim.ChargedMove(fighter, 2, 1) == "", "Luftrettung verbraucht");

        var combo = new FightCombo(3, "a");
        combo.Observe("hit", 1, false, "a", 100);
        combo.Observe("hit", 2, false, "a", 100);
        combo.Observe("hit", 2, false, "a", 100);
        Check(combo.Visible(150) == 0, "Flächentreffer");
        combo.Observe("bighit", 1, false, "a", 650);
        Check(combo.Visible(650) == 2 && combo.Visible(1401) == 0, "Trefferfolge und Anzeigeende");
        combo.Observe("block", 1, false, "a", 700);
        combo.Observe("hit", 1, false, "a", 800);
        Check(combo.Visible(800) == 0, "geblockt");
        combo.Observe("hit", 1, false, "a", 1351);
        Check(combo.Visible(1351) == 0, "zu spät");
        combo.Observe("hit", 0, true, "b", 1400);
        combo.Observe("hit", 1, false, "a", 1450);
        Check(combo.Visible(1450) == 0, "unterbrochen");

        var options = new JsonSerializerOptions { IncludeFields = true };
        string Resource(string name) => File.ReadAllText(Path.Combine(AppContext.BaseDirectory, name + ".json"));
        var clips = JsonDocument.Parse(Resource("CombatClips")).RootElement.GetProperty("clips")
            .Deserialize<CombatClip[]>(options).ToDictionary(c => c.id);
        var all = JsonSerializer.Deserialize<FightMotion.Catalog>(Resource("FightMotion"), options).Bind(clips);
        var special = new[] { "landLag", "getup", "charge", "roll", "block", "blockLow", "broken" };
        Check(FightSim.Moves.Keys.Except(all.Keys).OrderBy(a => a).SequenceEqual(special.OrderBy(a => a)), "Zugliste");
        int hits = 0, chains = 0;
        foreach (var (act, m) in all)
        {
            var def = FightSim.Moves[act];
            if (def.hits != null)
            {
                var h = def.hits.Single();
                Check(h.from <= m.ContactMs && m.ContactMs <= h.to, act + " Trefferfenster");
                Check(def.chain == null || m.ContactMs <= def.chainFrom, act + " frühester Wechsel");
                hits++;
            }
            foreach (bool linked in new[] { false, true })
            {
                float last = -1;
                for (int t = 0; t <= def.ms; t += 10)
                {
                    float pose = m.Phase(t, linked);
                    Check(float.IsFinite(pose) && pose >= last && pose >= 0 && pose <= 1, $"{act} bei {t} ms");
                    if (m.ContactMs >= 0) Check(m.BlendAt(t) <= Math.Max(0, m.ContactMs - t), act + " Überblendung");
                    last = pose;
                }
                if (m.ContactMs >= 0)
                    Check(Math.Abs(m.Phase(m.ContactMs, linked) - m.Peak) < .00001, act + " Kontakt");
                Check(Math.Abs(m.Phase(def.ms, linked) - (m.hold ? m.Peak : m.End)) < .00001, act + " Ende");
            }
            foreach (var next in new[] { def.chain, def.finishSide, def.finishUp, def.finishDown }.Where(n => n != null))
            {
                Check(!all[next].Follows(act, def.chainFrom - 1) && all[next].Follows(act, def.chainFrom) &&
                    !all[next].Follows(act, def.ms), act + " → " + next);
                chains++;
            }
        }
        foreach (var (act, shot) in new[] { ("throw", "thrown"), ("throw", "bomb"), ("shoot", "bullet"), ("spell", "fireball") })
            Check(all[act].ContactMs == FightSim.Shots[shot].at, act + " Abwurf");
        var punch = all["superPunch"];
        Check(punch.Follows("charge", 100) && !punch.Follows("block", 100) && punch.Phase(0, false) == 0 &&
            punch.Phase(0, true) == clips["superPunch"].start && punch.Entry > 0, "Ladehaltung");
        Check(all["climb"].Phase(0, false) == .5f && all["climb"].Phase(400, false) == 1, "Hängen → Hochziehen");
        Check(all["airUp"].State == clips["airUp"].State && all["airUp"].Start == 0 && all["airUp"].Peak == clips["airUp"].peak, "Luftangriff");
        Check(all["jabRun"].State == clips["jabRun"].State && all["jabRun"].Peak == clips["jabRun"].peak, "Laufschlag");
        Check(all["stampfer"].Phase(2000, false) == all["stampfer"].Peak && all["stampfLand"].ContactMs == 0, "Stampfer");
        Check(clips["knockdown"].ground > 0 && clips["knockdown"].ground < clips["knockdown"].linkOut, "Bodenkontakt");
        Console.WriteLine($"ok  {all.Count + special.Length} Züge, {hits} Nahkampfkontakte, vier Geschosse und {chains} Übergänge");
    }
}
