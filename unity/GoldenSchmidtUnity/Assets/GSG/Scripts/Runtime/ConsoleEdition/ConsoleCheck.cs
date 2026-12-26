#if UNITY_STANDALONE || UNITY_EDITOR_WIN
using System.Collections;
using System.IO;
using System.Linq;
using UnityEngine;
using UnityEngine.InputSystem;
using UnityEngine.InputSystem.LowLevel;
using UnityEngine.Rendering;
using UnityEngine.UIElements;
using static UnityEngine.InputSystem.LowLevel.GamepadButton;
using Keys = UnityEngine.InputSystem.Key;

namespace GSG.ConsoleEdition
{
    // Opt-in player acceptance test. Only input events, never modify fighters, scores or rules.
    internal sealed class ConsoleCheck
    {
        readonly ConsoleFlow flow;
        readonly string output = Path.GetFullPath("Pruefung");
        // Without a graphics card drawing takes most of the time: draw every eighth frame between the shots. The game runs unchanged,
        // but bodies only deform in drawn frames: draw all of them before a picture.
        readonly int interval = SystemInfo.graphicsDeviceName.Contains("llvmpipe") ? 8 : 1;
        Gamepad a, b;
        Keyboard board;
        readonly RenderTexture world = new(Screen.width, Screen.height, 24);
        readonly RenderTexture overlay = new(Screen.width, Screen.height, 24);
        readonly Texture2D pixels = new(Screen.width, Screen.height, TextureFormat.RGBA32, false);

        public ConsoleCheck(ConsoleFlow flow, PanelSettings panel)
        {
            this.flow = flow;
            // A hidden window has no usable swap chain. Render the same camera and panel offscreen.
            world.Create();
            overlay.Create();
            panel.clearColor = true;
            panel.colorClearValue = Color.clear;
            panel.targetTexture = overlay;
            Debug.Log($"[Console] Renderziel {world.width}x{world.height}, {SystemInfo.graphicsDeviceType}, {SystemInfo.graphicsDeviceName}");
        }

        // Two cameras share the picture in a race for two.
        void RenderWorld()
        {
            foreach (var camera in Camera.allCameras.Where(c => !c.targetTexture).OrderBy(c => c.depth))
                RenderPipeline.SubmitRenderRequest(camera, new RenderPipeline.StandardRequest { destination = world });
        }

        void Capture(string name)
        {
            RenderWorld();
            var old = RenderTexture.active;
            var rect = new Rect(0, 0, world.width, world.height);
            RenderTexture.active = world;
            pixels.ReadPixels(rect, 0, 0, false);
            var background = pixels.GetPixels32();
            RenderTexture.active = overlay;
            pixels.ReadPixels(rect, 0, 0, false);
            RenderTexture.active = old;
            if (name.EndsWith("-Kampf"))
                Require(background.Any(p => p.r > 30 && p.g > 30), "Arena gerendert");
            var ui = pixels.GetRawTextureData<Color32>();
            // The UI Toolkit target uses premultiplied alpha.
            for (int i = 0; i < background.Length; i++)
            {
                var p = ui[i];
                var bg = background[i];
                int opacity = 255 - p.a;
                ui[i] = new Color32((byte)Mathf.Min(255, p.r + bg.r * opacity / 255),
                    (byte)Mathf.Min(255, p.g + bg.g * opacity / 255),
                    (byte)Mathf.Min(255, p.b + bg.b * opacity / 255), 255);
            }
            File.WriteAllBytes(Path.Combine(output, name + ".png"), pixels.EncodeToPNG());
        }

        void Require(bool ok, string action)
        {
            string summary = $"[Console] {action} · {flow.Screen} {flow.Match?.phase} {flow.Match?.time}";
            if (!ok)
            {
                Debug.LogError(summary);
                Application.Quit(2);
                throw new System.InvalidOperationException(summary);
            }
            Debug.Log(summary);
        }

        static IEnumerator Tap(Gamepad pad, GamepadButton button)
        {
            InputSystem.QueueStateEvent(pad, new GamepadState().WithButton(button));
            yield return null;
            InputSystem.QueueStateEvent(pad, new GamepadState());
            yield return null;
        }

        IEnumerator Type(params Keys[] keys)
        {
            foreach (var key in keys)
            {
                InputSystem.QueueStateEvent(board, new KeyboardState(key));
                yield return null;
                InputSystem.QueueStateEvent(board, new KeyboardState());
                yield return null;
            }
        }

        IEnumerator Shot(string name, int after = 0)
        {
            OnDemandRendering.renderFrameInterval = 1;
            yield return null;
            yield return null;
            Capture(name);
            yield return null;
            OnDemandRendering.renderFrameInterval = after > 0 ? after : interval;
        }

        IEnumerator AwaitPage(Page page)
        {
            for (int i = 0; i < 80 && flow.Screen != page; i++) yield return null;
            Require(flow.Screen == page, "Erwartet " + page);
        }

        public IEnumerator Run()
        {
            Directory.CreateDirectory(output);
            Application.runInBackground = true;
            InputSystem.settings.backgroundBehavior = InputSettings.BackgroundBehavior.IgnoreFocus;
            Time.captureDeltaTime = .05f;
            yield return Shot("01-Start");
            a = InputSystem.AddDevice<Gamepad>();
            b = InputSystem.AddDevice<Gamepad>();
            yield return Tap(a, South);
            yield return AwaitPage(Page.Games);
            yield return Shot("02-Spiele");
            yield return Tap(a, South);
            yield return Tap(a, DpadDown);
            Require(flow.Two, "Zwei Plätze");
            yield return Shot("03-Modus");
            yield return Tap(a, South);
            yield return Tap(a, South);
            Require(flow.Screen == Page.Join && flow.Missing == 1, "Doppelbeitritt abgelehnt");
            yield return Tap(b, South);
            yield return AwaitPage(Page.Figures);
            yield return Read();
            yield return Shot("03-Figuren");
            yield return Point(a, 0, ConsoleFlow.Sun);
            yield return Tap(a, South);
            Require(flow.Chosen(0) && flow.FigureId(1) != ConsoleFlow.Sun, "Bestätigte Figur vergeben");
            yield return Point(b, 1, ConsoleFlow.Max);
            yield return Tap(b, South);
            yield return AwaitPage(Page.Duel);
            for (int i = 0; i < 10; i++) yield return null;
            yield return Shot("05-VS");
            yield return Tap(b, Start);
            Require(flow.Owner == 1 && flow.Frozen, "Pause P2");
            yield return Tap(b, DpadDown);
            yield return Tap(b, South);
            yield return Shot("06-Kombos");
            yield return Tap(b, East);
            yield return Tap(b, DpadDown);
            yield return Tap(b, South);
            Require(flow.Screen == Page.Options && flow.Settings.Length == 7, "Optionen in der Pause");
            yield return Shot("06-Optionen");
            int first = flow.Device(0);
            yield return Tap(b, DpadRight);
            Require(flow.Device(1) == first, "Controller tauschen die Plätze");
            yield return Tap(a, DpadLeft);
            Require(flow.Device(0) == first, "und wieder zurück");
            yield return Tap(b, East);
            yield return Tap(b, East);
            yield return Fight(1, "07");
            yield return Tap(a, South);
            yield return AwaitPage(Page.Duel);
            Require(flow.Match.players.All(p => p.faction == "garde" && p.rounds == 0), "Revanche");
            InputSystem.RemoveDevice(b);
            double time = flow.Match.time;
            yield return Shot("08-Trennung");
            Require(flow.Screen == Page.Missing && flow.Match.time == time, "P2 getrennt, Zeit steht");
            b = InputSystem.AddDevice<Gamepad>();
            yield return Tap(b, South);
            Require(flow.Screen == Page.Pause && flow.Device(0) == a.deviceId, "P2 neu belegt");
            yield return Tap(b, South);
            yield return Fight(0, "09");
            yield return Tap(a, South);
            yield return AwaitPage(Page.Duel);
            yield return Tap(a, Start);
            yield return Tap(a, DpadUp);
            yield return Tap(a, South);
            yield return Tap(a, DpadDown);
            yield return Tap(a, South);
            yield return AwaitPage(Page.Games);
            var duels = new System.Collections.Generic.List<(string name, bool duo, string first, string second)> {
                ("10", true, "lab_schmidt_forge", "lab_kroesus"),
                ("11", false, "lab_max_forge", "lab_schmidt_forge"),
                ("12", false, "lab_kroesus", ConsoleFlow.Max),
                ("13", true, ConsoleFlow.Mili, "lab_max_forge")
            };
            foreach (var duel in duels)
            {
                yield return Tap(a, South);
                if (flow.Two != duel.duo) yield return Tap(a, DpadDown); // the last mode stays selected
                yield return Tap(a, South);
                if (duel.duo) yield return Tap(b, South);
                yield return AwaitPage(Page.Figures);
                yield return Point(a, 0, duel.first);
                yield return Tap(a, South);
                yield return Point(duel.duo ? b : a, 1, duel.second);
                yield return Shot(duel.name + "-Figuren");
                yield return Tap(duel.duo ? b : a, South);
                yield return AwaitPage(Page.Duel);
                yield return Fight(0, duel.name);
                if (duel.name == "10")
                {
                    yield return Tap(a, South);
                    yield return AwaitPage(Page.Duel);
                    yield return Fight(1, "10b");
                }
                if (!duel.duo) { yield return Tap(a, East); yield return AwaitPage(Page.Games); continue; }
                yield return Tap(a, DpadDown);
                yield return Tap(a, South);
                yield return AwaitPage(Page.Figures);
                Require(flow.FigureId(0) == duel.first && flow.Device(1) == b.deviceId, "Figuren ändern");
                yield return Tap(a, East);
                yield return Tap(a, East);
                Require(flow.Screen == Page.Games && flow.Device(1) < 0, "Zurück gibt P2 frei");
            }
            yield return Kart();
            yield return Typed();
            yield return TypedRaces();
            yield return Type(Keys.Escape, Keys.W, Keys.Space, Keys.DownArrow);
            Require(flow.Screen == Page.Confirm && flow.Focus == 1, $"PASS · {duels.Count + 5} Duelle, 3 Rennen, Versus und Rückkehr");
            yield return Type(Keys.Enter);
        }

        /// <summary>Without any controller: one player on the whole keyboard against the bot, then two on its halves.</summary>
        IEnumerator Typed()
        {
            InputSystem.RemoveDevice(a);
            InputSystem.RemoveDevice(b);
            Require(flow.Screen == Page.Home && flow.Device(0) < 0, "Kein Controller mehr");
            board = InputSystem.AddDevice<Keyboard>();
            yield return Shot("20-Tastatur-Start");
            foreach (bool two in new[] { false, true })
            {
                string prefix = two ? "22" : "21";
                if (!two) yield return Type(Keys.Space);
                yield return Type(Keys.Enter);
                Require(flow.Screen == Page.Mode && flow.Device(0) == KeyMap.Left, "Tastatur ist P1");
                yield return Type(two ? Keys.DownArrow : Keys.W);
                if (flow.Two != two) yield return Type(Keys.W);
                yield return Type(Keys.Space);
                if (two) { yield return Shot(prefix + "-Tastatur-Beitritt"); yield return Type(Keys.Enter); }
                yield return AwaitPage(Page.Figures);
                yield return Shot(prefix + "-Tastatur-Figuren");
                yield return Type(Keys.Space, Keys.Enter);
                yield return AwaitPage(Page.Duel);
                yield return Shot(prefix + "-Tastatur-VS");
                var sim = flow.Match;
                for (int i = 0; i < 180 && sim.phase != "fight"; i++) yield return null;
                InputSystem.QueueStateEvent(board, two ? new KeyboardState(Keys.D, Keys.LeftArrow) : new KeyboardState(Keys.RightArrow));
                double gap = System.Math.Abs(sim.players[1].x - sim.players[0].x);
                for (int i = 0; i < 90 && System.Math.Abs(sim.players[1].x - sim.players[0].x) > 1.05; i++) yield return null;
                Require(sim.phase == "fight" && System.Math.Abs(sim.players[1].x - sim.players[0].x) < gap - 1, "Laufen mit der Tastatur");
                double dealt = sim.players[0].dealt;
                for (int i = 0; i < 60 && sim.players[0].dealt == dealt; i++) yield return Type(two ? Keys.F : Keys.J);
                Require(sim.players[0].dealt > dealt, "Treffer mit der Tastatur");
                yield return Drawn();
                Capture(prefix + "-Tastatur-Treffer");
                yield return Type(Keys.Escape, Keys.S, Keys.Space);
                Require(flow.Screen == Page.Help && flow.Owner == 0, "Hilfe mit der Tastatur");
                yield return Shot(prefix + "-Tastatur-Hilfe");
                yield return Type(Keys.Escape, Keys.W, Keys.W, Keys.Space, Keys.S, Keys.Space);
                yield return AwaitPage(Page.Games);
            }
        }

        /// <summary>GoldenSchmidts Kart Adventure on a split screen, both with figures from files.</summary>
        IEnumerator Kart()
        {
            yield return Tap(a, DpadRight);
            yield return Tap(a, South);
            Require(flow.Screen == Page.Track && flow.Target == "kart", "Strecke wählen");
            yield return Shot("14-Strecken");
            yield return Tap(a, South);
            if (!flow.Two) yield return Tap(a, DpadDown);
            yield return Tap(a, South);
            yield return Tap(b, South);
            yield return AwaitPage(Page.Figures);
            yield return Point(a, 0, "lab_kroesus");
            yield return Tap(a, South);
            yield return Point(b, 1, ConsoleFlow.Mili);
            yield return Tap(b, South);
            yield return AwaitPage(Page.Duel);
            yield return Shot("14-Start");
            yield return Drive("14", 2, () =>
            {
                InputSystem.QueueStateEvent(a, new GamepadState { rightTrigger = 1f });
                InputSystem.QueueStateEvent(b, new GamepadState().WithButton(South));
            });
            InputSystem.QueueStateEvent(a, default(GamepadState));
            InputSystem.QueueStateEvent(b, default(GamepadState));
            yield return null;
            yield return Tap(b, Start);
            Require(flow.Screen == Page.Pause && flow.Owner == 1 && flow.Frozen, "Rennen steht in der Pause");
            foreach (var button in new[] { DpadUp, South, DpadDown, South }) yield return Tap(b, button);
            yield return AwaitPage(Page.Games);
        }

        /// <summary>One player on the whole keyboard: GoldenSchmidts Kart Adventure and GoldenSchmidts Tricky Tracks.</summary>
        IEnumerator TypedRaces()
        {
            foreach (string game in new[] { "kart", "trickytracks" })
            {
                string prefix = game == "kart" ? "23" : "24";
                yield return Type(Keys.D, Keys.Space);
                Require(flow.Screen == Page.Track && flow.Target == game, "Strecke wählen mit der Tastatur");
                yield return Shot(prefix + "-Tastatur-Strecken");
                yield return Type(Keys.Space);
                if (game == "trickytracks") yield return Type(Keys.Space); // alone against the clock
                if (game == "kart")
                {
                    if (flow.Two) yield return Type(Keys.W);
                    yield return Type(Keys.Enter);
                    Require(flow.Screen == Page.Figures && flow.Solo, "Allein nur die eigene Figur");
                    yield return Shot(prefix + "-Tastatur-Figur");
                    yield return Type(Keys.Space);
                }
                yield return AwaitPage(Page.Duel);
                yield return Drive(prefix + "-Tastatur", 1, () => InputSystem.QueueStateEvent(board, new KeyboardState(Keys.W)));
                InputSystem.QueueStateEvent(board, new KeyboardState());
                yield return null;
                yield return Type(Keys.Escape, Keys.S, Keys.Space);
                Require(flow.Screen == Page.Help, "Steuerung mit der Tastatur");
                yield return Shot(prefix + "-Tastatur-Hilfe");
                yield return Type(Keys.Escape, Keys.W, Keys.W, Keys.Space, Keys.S, Keys.Space);
                yield return AwaitPage(Page.Games);
            }
            yield return Versus();
        }

        /// <summary>GoldenSchmidts Tricky Tracks for two at one keyboard: a drive, the hand-over with an empty tank, the pause and the item page from the options.</summary>
        IEnumerator Versus()
        {
            yield return Type(Keys.Space, Keys.Space);
            Require(flow.Screen == Page.Mode && flow.Target == "trickytracks", "Modus wählen");
            yield return Type(Keys.S);
            yield return Shot("25-Versus-Modus");
            yield return Type(Keys.Space);
            yield return AwaitPage(Page.Duel); // P1 begins at once
            Require(flow.Tracks.Versus == 2, "Versus zu zweit");
            for (int i = 0; i < 160; i++) { InputSystem.QueueStateEvent(board, new KeyboardState(Keys.W)); yield return null; }
            yield return Shot("25-Versus-Fahrt");
            InputSystem.QueueStateEvent(board, new KeyboardState());
            // With an empty tank the second press on restart gives the lap up, then it is the turn of P2.
            var duel = Object.FindAnyObjectByType<Racing.TrickyGame>().Duel;
            duel.fuel[0] = 0f;
            yield return Type(Keys.K, Keys.K);
            yield return AwaitPage(Page.Turn);
            Require(duel.turn == 1, "Versus gibt an P2 weiter");
            yield return Shot("25-Versus-Wechsel");
            yield return Type(Keys.Space);
            Require(flow.Screen == Page.Duel, "P2 fährt");
            yield return Type(Keys.Escape, Keys.S, Keys.S, Keys.Space, Keys.W, Keys.Space);
            Require(flow.Screen == Page.Items, "Items aus den Optionen");
            yield return Shot("25-Items");
            yield return Type(Keys.Escape, Keys.Escape, Keys.W, Keys.W, Keys.W, Keys.Space, Keys.S, Keys.Space);
            yield return AwaitPage(Page.Games);
        }

        /// <summary>Holds the gas through the countdown and eight seconds of the race; every player's figure has to get somewhere.</summary>
        IEnumerator Drive(string prefix, int players, System.Action gas)
        {
            Transform Driver(int i) => Object.FindObjectsByType<Figure>().Select(f => f.transform)
                .First(t => t.name == "Figur " + (flow.Target == "kart" ? flow.FigureId(i) : ConsoleFlow.Sun));
            var from = Enumerable.Range(0, players).Select(i => Driver(i).position).ToArray();
            for (int i = 0; i < 230; i++) { gas(); yield return null; }
            for (int i = 0; i < players; i++)
                Require(flow.Screen == Page.Duel && Vector3.Distance(from[i], Driver(i).position) > 25f, $"{flow.Label(i)} fährt {flow.Target}");
            yield return Shot(prefix + "-Fahrt");
        }

        /// <summary>Waits until every figure on offer that comes from a file has been read.</summary>
        IEnumerator Read()
        {
            for (int i = 0; i < ConsoleFlow.Figures.Length; i++)
            {
                string id = ConsoleFlow.Figures[i].id;
                if (!LabFigures.Known(id)) continue;
                GameObject figure = null;
                bool done = false;
                LabFigures.Request(id, loaded => { figure = loaded; done = true; });
                while (!done) yield return null;
                Require(figure, "Gelesen " + id);
            }
        }

        IEnumerator Point(Gamepad pad, int seat, string id)
        {
            for (int i = 0; i < ConsoleFlow.Figures.Length && flow.FigureId(seat) != id; i++) yield return Tap(pad, DpadRight);
            Require(flow.FigureId(seat) == id && !flow.Chosen(seat), $"{flow.Label(seat)} auf {flow.Name(seat)}");
        }

        static IEnumerator Stick(Gamepad pad, Vector2 direction, int frames)
        {
            InputSystem.QueueStateEvent(pad, new GamepadState { leftStick = direction });
            for (int i = 0; i < frames; i++) yield return null;
            InputSystem.QueueStateEvent(pad, new GamepadState());
            yield return null;
        }

        /// <summary>The arena draws one rules step behind, the animator poses after the coroutines: two frames until a step is in the picture.</summary>
        static IEnumerator Drawn()
        {
            yield return null;
            yield return null;
        }

        IEnumerator Poses(string prefix)
        {
            OnDemandRendering.renderFrameInterval = 1;
            // Both pads drive the same pose on different rigs. Record at the actual render size.
            InputSystem.QueueStateEvent(a, new GamepadState { leftStick = Vector2.left });
            InputSystem.QueueStateEvent(b, new GamepadState { leftStick = Vector2.right });
            for (int i = 0; i < 20; i++) yield return null;
            yield return Shot(prefix + "-Distanz", 1);
            InputSystem.QueueStateEvent(a, new GamepadState { leftStick = Vector2.right });
            InputSystem.QueueStateEvent(b, new GamepadState { leftStick = Vector2.left });
            yield return Shot(prefix + "-Lauf", 1);
            for (int i = 0; i < 8; i++) yield return null;
            InputSystem.QueueStateEvent(a, default(GamepadState));
            InputSystem.QueueStateEvent(b, default(GamepadState));
            for (int i = 0; i < 6; i++) yield return null;
            bool kicked = false;
            foreach (var button in new[] { South, West, RightShoulder, West, North })
            {
                bool kick = button == West && kicked;
                var input = new GamepadState().WithButton(button);
                if (kick) input = input.WithButton(DpadDown);
                InputSystem.QueueStateEvent(a, kick ? input.WithButton(DpadRight) : input);
                InputSystem.QueueStateEvent(b, kick ? input.WithButton(DpadLeft) : input);
                if (button == West)
                {
                    var sim = flow.Match;
                    var fighter = sim.players[0];
                    for (int i = 0; i < 12; i++)
                    {
                        yield return null;
                        var hit = Kombat.KombatSim.MoveOf(fighter.act)?.hits?.FirstOrDefault();
                        if (hit != null && sim.time - fighter.actAt >= hit.from) break;
                    }
                    var window = Kombat.KombatSim.MoveOf(fighter.act)?.hits?.FirstOrDefault();
                    double age = sim.time - fighter.actAt;
                    Require(window != null && age >= window.from && age <= window.to, $"{fighter.act} nach {age} ms");
                    yield return Drawn();
                    Capture(prefix + (kick ? "-Tritt" : "-Schlag"));
                }
                else
                {
                    for (int i = 0; i < (button == South ? 5 : 3); i++) yield return null;
                    yield return Shot(prefix + (button == South ? "-Sprung" : button == North ? "-Spezial" : "-Block"), 1);
                }
                InputSystem.QueueStateEvent(a, default(GamepadState));
                InputSystem.QueueStateEvent(b, default(GamepadState));
                for (int i = 0; i < 22; i++) yield return null;
                if (button == West) kicked = true;
            }
        }

        IEnumerator Melee(int seat, Gamepad pad, string prefix)
        {
            var sim = flow.Match;
            var player = sim.players[seat];
            var other = sim.players[1-seat];
            OnDemandRendering.renderFrameInterval = 1;
            for (int i = 0; i < 90 && System.Math.Abs(player.x - other.x) > 1.05; i++)
            {
                InputSystem.QueueStateEvent(pad, new GamepadState { leftStick = Vector2.right * player.face });
                yield return null;
            }
            InputSystem.QueueStateEvent(pad, default(GamepadState));
            for (int i = 0; i < 4; i++) yield return null;
            double hp = other.hp;
            yield return Tap(pad, West);
            for (int i = 0; i < 8 && other.hp == hp; i++) yield return null;
            Require(other.hp < hp, "Nahkampf " + flow.Name(seat));
            yield return Drawn();
            Capture(prefix + "-Kontakt");
        }

        IEnumerator Finish(int seat, Gamepad pad, string prefix, int which)
        {
            var sim = flow.Match;
            var fighter = sim.players[seat];
            var fatalities = Kombat.KombatSim.Fatalities[fighter.Faction];
            which = System.Math.Min(which, fatalities.Length - 1); // the Flammenteufel have one
            var def = fatalities[which];
            Time.captureDeltaTime = .05f;
            yield return Stick(pad, Vector2.zero, 18);
            yield return Shot(prefix + "-Finish");
            for (int i = 0; i < 58; i++)
            {
                double gap = System.Math.Abs(fighter.x - sim.players[1-seat].x);
                if (gap >= def.min && gap <= def.max) break;
                yield return Stick(pad, Vector2.right * fighter.face * (gap > def.max ? 1 : -1), 2);
            }
            foreach (int d in def.seq)
                yield return Stick(pad, d == 3 ? Vector2.down : Vector2.right * fighter.face * (d == 1 ? 1 : -1), 2);
            yield return Tap(pad, def.button == "a" ? West : North);
            Require(sim.phase == "fatality", def.name);
            for (int i = 0; i < 56; i++) yield return null;
            yield return Shot(prefix + "-Fatality");
            if (which == 1) { for (int i = 0; i < 52; i++) yield return null; yield return Shot(prefix + "-Trophaee"); }
            Time.captureDeltaTime = .15f;
        }

        IEnumerator Fight(int attacker, string prefix)
        {
            var sim = flow.Match;
            var pad = attacker == 0 ? a : b;
            for (int i = 0; i < 180 && sim.phase != "fight"; i++) yield return null;
            var figures = Object.FindObjectsByType<Figure>();
            Require(sim.phase == "fight" && Object.FindObjectsByType<AudioListener>().Length == 1 &&
                Enumerable.Range(0, 2).All(i => figures.Any(x => (x.animator || x.legacy) && x.gameObject.name == "Figur " + flow.FigureId(i))),
                $"{flow.Name(0)} gegen {flow.Name(1)}");
            yield return Shot(prefix + "-Kampf");
            bool poses = prefix is "07" or "10" or "13", nails = prefix is "09" or "13";
            if (poses) yield return Poses(prefix);
            if (flow.Two) yield return Melee(attacker, pad, prefix);
            Time.captureDeltaTime = .15f;
            bool hit = false, ko = false, meteor = false;
            for (int i = 0; i < 3200 && !sim.done; i++)
            {
                var state = new GamepadState();
                bool hammer = !meteor && sim.players[attacker].act == "gMeteor";
                OnDemandRendering.renderFrameInterval = !hit || hammer || sim.phase == "ko" ? 1 : interval;
                if (!hit && sim.phase == "fight" && sim.players[1-attacker].stun == "hit")
                {
                    Time.captureDeltaTime = .05f;
                    yield return Drawn();
                    Capture(prefix + "-Treffer");
                    Time.captureDeltaTime = .15f;
                    hit = true;
                }
                if (!ko && sim.phase == "ko" && sim.time - sim.phaseAt >= 500)
                {
                    Capture(prefix + "-KO");
                    ko = true;
                }
                if ((poses || nails) && sim.phase == "finish" && sim.phaseAt >= 0)
                    yield return Finish(attacker, pad, prefix, nails ? 1 : 0);
                if (hammer && sim.time - sim.players[attacker].actAt >= 600)
                {
                    Capture(prefix + "-Meteorhammer");
                    meteor = true;
                }
                if (sim.phase == "fight")
                {
                    var dx = sim.players[1-attacker].x - sim.players[attacker].x;
                    if (System.Math.Abs(dx) > .9) state.leftStick = new Vector2(Mathf.Sign((float)dx), 0);
                    // Meteorhammer: jump, then down and Spezial in the air.
                    bool jumps = hit && !meteor && sim.players[attacker].Faction == "garde" && System.Math.Abs(dx) < 2.6;
                    if (jumps && !sim.players[attacker].ground)
                        state = i % 2 == 0 ? new GamepadState { leftStick = Vector2.down }.WithButton(North) : new GamepadState { leftStick = Vector2.down };
                    else if (jumps && i % 16 == 0) state = new GamepadState().WithButton(South);
                    else if (i % 2 == 0) state = state.WithButton(i % 12 == 0 ? North : West);
                }
                InputSystem.QueueStateEvent(pad, state);
                yield return null;
            }
            InputSystem.QueueStateEvent(pad, new GamepadState());
            Time.captureDeltaTime = .05f;
            Require(flow.Screen == Page.Result && sim.players.Sum(p => p.dealt) > 0 &&
                (flow.Two ? flow.BotSteps == 0 && sim.winner == sim.players[attacker].id : flow.BotSteps > 0),
                $"Ergebnis {sim.winner} {sim.players[0].rounds}:{sim.players[1].rounds}, KI {flow.BotSteps}");
            yield return Shot(prefix + "-Ergebnis");
        }

        // Dedicated real-time run without screenshots or accelerated steps.
        public IEnumerator Measure()
        {
            Application.runInBackground = true;
            InputSystem.settings.backgroundBehavior = InputSettings.BackgroundBehavior.IgnoreFocus;
            yield return null;
            a = InputSystem.AddDevice<Gamepad>();
            for (int i = 0; i < 3; i++) yield return Tap(a, South);
            yield return AwaitPage(Page.Figures);
            yield return Read();
            for (int i = 0; i < 2; i++) yield return Tap(a, South); // own figure, then the bot's
            yield return AwaitPage(Page.Duel);
            yield return Tap(a, South);
            while (flow.Match.phase != "fight") yield return null;
            var durations = new System.Collections.Generic.List<double>();
            int moves = 0;
            double start = Time.realtimeSinceStartupAsDouble, last = start, nextMove = start;
            while (last - start < 60)
            {
                if (flow.Match.done)
                {
                    yield return Tap(a, South);
                    yield return AwaitPage(Page.Duel);
                    while (flow.Match.phase != "fight") yield return null;
                    double resume = Time.realtimeSinceStartupAsDouble;
                    start += resume - last; // exclude loading and the VS screen
                    last = resume;
                }
                var sim = flow.Match;
                var input = new GamepadState();
                if (sim.phase == "fight")
                {
                    double gap = sim.players[1].x - sim.players[0].x;
                    if (System.Math.Abs(gap) > 1.2) input.leftStick = Vector2.right * System.Math.Sign(gap);
                    if (last >= nextMove)
                    {
                        input = input.WithButton(moves++ % 3 == 0 ? North : West);
                        nextMove = last + .44;
                    }
                }
                InputSystem.QueueStateEvent(a, input);
                yield return null;
                RenderWorld();
                double now = Time.realtimeSinceStartupAsDouble;
                durations.Add((now - last) * 1000);
                last = now;
            }
            durations.Sort();
            Require(last - start >= 60, $"{world.width}x{world.height} {last-start:F2}s, {moves} Angriffe, " +
                $"{durations.Count/(last-start):F2} FPS, p95 {durations[durations.Count*95/100]:F2} ms, " +
                $"max {durations.Last():F2} ms, {durations.Count(d => d > 33.4)} über 33,4 ms");
            Application.Quit();
        }
    }
}
#endif
