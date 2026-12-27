using System;
using System.IO;
using System.Linq;
using System.Text.Json;
using GSG;
using GSG.Kombat;

static class MotionTests
{
    static void Check(bool ok, string id)
    {
        if (!ok) throw new InvalidOperationException("Golden-Kombat-Animation: " + id);
    }

    public static void Run()
    {
        // Both training scenes receive one position every 50 ms. At 60 Hz a walking
        // fighter must also advance on the two frames between samples.
        Check(CombatKit.TrainingBlend(50, 50, .15, .55), "Schritt im Training");
        for (int i = 0; i <= 3; i++)
        {
            float alpha = i / 3f;
            Check(Math.Abs(CombatKit.TrainingPosition(-.15, 0, alpha, false) - (-.15 + .05 * i)) < .00001, "Zwischenbild " + i);
            Check(CombatKit.TrainingPosition(0, .55, alpha, true) == .55, "Pause und Einzelschritt");
        }
        foreach (int delta in new[] { -50, 0, 100 })
            Check(!CombatKit.TrainingBlend(delta, 50, .15, 0), "Zeitsprung " + delta);
        Check(!CombatKit.TrainingBlend(50, 50, -2, 0), "Teleport");
        var json = File.ReadAllText(Path.Combine(AppContext.BaseDirectory, "CombatClips.json"));
        var clips = JsonDocument.Parse(json).RootElement.GetProperty("clips")
            .Deserialize<CombatClip[]>(new JsonSerializerOptions { IncludeFields = true }).ToDictionary(c => c.id);
        var all = KombatMotion.Bind(clips);
        Check(KombatSim.Moves.Keys.Except(all.Keys).SequenceEqual(new[] { "fatality" }), "Zugliste");
        // The shared stand-in of the Flammenhaken: high point in frame 8, off to the flight loop in frame 10 of the uppercut.
        var rise = all["fHaken"][0];
        float frames = MathF.Round(clips["uppercut"].ms * .03f);
        Check(rise.State == "k_uppercut" && Math.Abs(rise.Peak - 8 / frames) < .00001 && rise.AirAt == KombatSim.Moves["fHaken"].hits[0].to
            && Math.Abs(rise.Phase(rise.AirAt, false, false) - 10 / frames) < .00001, "Aufwärtsschlag und Übergang in den Flug");
        var partial = new System.Collections.Generic.List<string> { "p:0", "p:2" };
        Check(all["gUlti"][0].Connected(partial) && !all["gUlti"][1].Connected(partial)
            && all["gUlti"][2].Connected(partial), "Jeder Schlag der Ulti zählt für sich");
        int contacts = 0, chains = 0;
        foreach (var (act, seq) in all)
        {
            var def = KombatSim.Moves[act];
            // A slam is one movement for all its blows.
            Check(seq.Length == (def.slam != null ? 1 : def.hits?.Length ?? 1) && seq.Last().End == def.ms, act);
            for (int i = 0; i < seq.Length; i++)
            {
                var m = seq[i];
                Check(!string.IsNullOrEmpty(m.State) && (i == 0 || seq[i - 1].End == m.Start), act + " Abschnitt");
                if (def.hits != null)
                {
                    var h = def.hits[i];
                    Check(m.Start <= h.from && h.to <= m.End && h.from <= m.Contact && m.Contact < h.to, act + " Fenster");
                    Check(def.nextFrom == 0 || m.Contact <= def.nextFrom, act + " frühester Wechsel");
                    Check(m.Peak > 0 && m.Peak < 1 && m.Phase(h.from, true, true) == m.Peak, act + " früher Treffer");
                    contacts++;
                }
                foreach (bool linked in new[] { false, true })
                {
                    float last = -1;
                    for (double t = m.Start; t <= m.End; t += 5)
                    {
                        float pose = m.Phase(t, linked, false);
                        Check(float.IsFinite(pose) && pose >= last && pose >= 0 && pose <= 1, $"{act}/{i} bei {t} ms");
                        if (m.Contact >= 0) Check(m.BlendAt(t) <= Math.Max(0, m.Contact - t), act + " Überblendung");
                        last = pose;
                    }
                    if (m.Contact >= 0) Check(Math.Abs(m.Phase(m.Contact, linked, false) - m.Peak) < .00001, act + " Kontakt");
                }
            }
            if (def.shotKind != null) Check(seq[0].Contact == def.shotAt, act + " Geschoss");
            if (act.EndsWith("Throw")) Check(seq[0].Contact == KombatSim.ThrowAt, act + " Wurf");
            foreach (var next in new[] { def.nextA, def.nextB }.Where(n => n != null))
            {
                Check(!KombatMotion.Follows(act, def.nextFrom - 1, next) && KombatMotion.Follows(act, def.nextFrom, next) &&
                    !KombatMotion.Follows(act, def.ms, next), act + " → " + next);
                chains++;
            }
        }
        // The slams start in the air and strike when the rules let them land.
        foreach (var act in new[] { "gMeteor", "sMond", "fMeteor" })
        {
            var slam = all[act].Single(); var blow = KombatSim.Moves[act].hits[0];
            // The Meteorhammer jumps itself, so it starts where its feet leave the ground; the Sichelmond is made for the air.
            var own = clips[act == "sMond" ? "shadowMoon" : "meteorHammer"];
            Check(slam.State == own.State && slam.Peak == own.peak && slam.Contact >= blow.from && slam.Contact < blow.to
                && (act == "sMond" ? slam.First == 0 : slam.First > .1f) && slam.First < slam.Peak && slam.Phase(0, false, false) == slam.First && Math.Abs(slam.Phase(slam.Contact, false, false) - slam.Peak) < 1e-5f, act + " schlägt mit der Landung ein");
        }
        // Both clips of the scene run on one clock and end before the result is shown.
        var (strike, victim) = (clips["nailStrike"], clips["nailVictim"]);
        Check(strike.ms == victim.ms && strike.blows.Length == 4 && strike.blows.SequenceEqual(strike.blows.OrderBy(t => t)) && strike.blows[3] < strike.caught && strike.caught < strike.ms
            && strike.ms <= KombatSim.FatalityMs + KombatSim.EndMs - 400, "Nägel mit Köpfen: Ablauf");
        Check(victim.grip > .5f && victim.Way(1).up < -.7f && Math.Abs(strike.Way(1).up) < .001f && strike.Way(0).forward < -.4f, "Nägel mit Köpfen: Wege");
        // The rules give both big scenes the time they take, and a moment to look at the end.
        foreach (var (id, by, on) in new[] { ("galgen", "gallowsStrike", "gallowsVictim"), ("statue", "pourStrike", "pourVictim") })
        {
            var scene = KombatSim.Fatalities.Values.SelectMany(f => f).Single(f => f.id == id); var (one, two) = (clips[by], clips[on]);
            // The poured gold starts late: the winner first steps up to the loser.
            int late = id == "statue" ? 380 : 0;
            Check(one.ms == two.ms && one.path.Length == two.path.Length && one.ms + late <= scene.ms && scene.ms <= one.ms + late + 100, scene.name + ": Ablauf");
        }
        Check(all["gFS"][0].State == clips["hammerFist"].State && all["gFS"][0].Peak == clips["hammerFist"].peak, "Hammerfaust");
        Check(all["gDT"][0].State == clips["sweep"].State && all["gDT"][0].Peak == clips["sweep"].peak, "Fußfeger");
        foreach (var (act, clip) in new[] { ("gThrow", "throwOver"), ("sThrow", "throwPush"), ("fThrow", "throwPush") })
            Check(all[act][0].State == clips[clip].State && all[act][0].Phase(KombatSim.ThrowAt, false, false) == clips[clip].peak, act + " Griff");
        // The specials play their own clips; falls, the rise and the slide run in real time and hold the last pose.
        foreach (var (act, clip) in new[] { ("gTaler", "goldCoin"), ("sKlinge", "shadowBlade"), ("gBann", "goldBind"), ("gStatue", "goldStatue"), ("sKette", "chainHook"), ("sFontaene", "shadowGeyser") })
            Check(all[act][0].State == clips[clip].State && all[act][0].Phase(KombatSim.Moves[act].shotAt, false, false) == clips[clip].peak, act + " Auslösung");
        foreach (var (act, clip) in new[] { ("gDive", "goldDive"), ("sPort", "portKick"), ("fDive", "goldDive"), ("gSturz", "goldCrown"), ("sRutsch", "shadowSlide") })
        {
            var fall = all[act].Single(); float ms = clips[clip].ms;
            Check(fall.State == clips[clip].State, act + " Clip");
            for (double t = 0; t <= KombatSim.Moves[act].ms; t += 10)
                Check(Math.Abs(fall.Phase(t, false, false) - Math.Min(1, t / ms)) < .0001, $"{act} in Echtzeit bei {t} ms");
        }
        foreach (var act in KombatSim.Moves.Keys.Where(KombatSim.IsStep))
            Check(all[act][0].State == clips[act.EndsWith("Dash") ? "dashStep" : "backStep"].State && all[act][0].Phase(KombatSim.Moves[act].ms, false, false) == 1, act + " Schritt");
        Check(all["breaker"][0].State == clips["sunPulse"].State && all["breaker"][0].Phase(0, false, false) == clips["sunPulse"].peak, "Ausbrecher");
        // The shield stands with the parry and is still up when it ends; the counter begins with the blow, the teleport is one clip.
        var shield = all["gSchild"][0];
        Check(shield.State == clips["goldShield"].State && shield.Phase(KombatSim.ParryFrom, false, false) == clips["goldShield"].peak && shield.Phase(KombatSim.ParryTo, false, false) < .75f, "Goldschild");
        Check(all["gKonter"][0].State == clips["goldCounter"].State && all["gKonter"][0].Phase(0, false, false) == clips["goldCounter"].peak, "Konter");
        Check(all["sSchritt"][0].State == clips["shadowStep"].State && all["sSchritt"][0].Start == 0, "Schattenschritt");
        // Clips only the Flammenteufel have: the blow falls into its window, and once over the last pose holds.
        foreach (var (act, own) in KombatMotion.Own)
        {
            var def = KombatSim.Moves[act]; float last = -1;
            Check(def.hits == null ? own.at == def.shotAt : own.at >= def.hits[0].from && own.at < def.hits[0].to, act + " eigener Clip");
            for (double t = 0; t <= def.ms; t += 10) { float pose = KombatMotion.OwnPhase(own, t, def.ms); Check(pose >= last && pose >= 0 && pose <= 1, $"{act} eigener Clip bei {t} ms"); last = pose; }
            Check(last == 1 && Math.Abs(KombatMotion.OwnPhase(own, own.at, def.ms) - own.peak) < 1e-5f && (own.over == 0 || KombatMotion.OwnPhase(own, own.over, def.ms) == 1), act + " Ende");
        }
        Console.WriteLine($"ok  {all.Count} Züge vor dem Finisher, {contacts} Nahkampfkontakte und {chains} Übergänge");
    }
}
