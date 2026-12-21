#if UNITY_STANDALONE_WIN || UNITY_EDITOR_WIN
using System.Collections;
using System.IO;
using System.Linq;
using UnityEngine;
using UnityEngine.InputSystem;
using UnityEngine.InputSystem.LowLevel;
using static UnityEngine.InputSystem.LowLevel.GamepadButton;

namespace GSG.ConsoleEdition
{
    // Opt-in player acceptance test. Only input events, never modify fighters, scores or rules.
    internal sealed class ConsoleCheck
    {
        readonly ConsoleFlow flow;
        readonly string output = Path.GetFullPath("Pruefung");
        Gamepad a, b;
        public ConsoleCheck(ConsoleFlow flow) { this.flow = flow; }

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

        IEnumerator Shot(string name)
        {
            yield return null;
            yield return null;
            ScreenCapture.CaptureScreenshot(Path.Combine(output, name + ".png"));
            yield return null;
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
            yield return Tap(a, DpadLeft);
            Require(flow.Swap && flow.Two, "Zwei Plätze getauscht");
            yield return Shot("03-Modus");
            yield return Tap(a, South);
            yield return Tap(a, South);
            Require(flow.Screen == Page.Join && flow.Missing == 1, "Doppelbeitritt abgelehnt");
            yield return Tap(b, South);
            yield return AwaitPage(Page.Duel);
            yield return Shot("04-Wahl");
            yield return Tap(b, DpadLeft);
            yield return Tap(b, South);
            yield return Tap(a, South);
            yield return Shot("05-VS");
            yield return Tap(b, Start);
            Require(flow.Owner == 1 && flow.Frozen, "Pause P2");
            yield return Tap(b, DpadDown);
            yield return Tap(b, South);
            yield return Shot("06-Kombos");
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
            yield return Tap(a, DpadDown);
            yield return Tap(a, South);
            yield return AwaitPage(Page.Duel);
            Require(flow.Match.players.All(p => p.faction == ""), "Fraktionen ändern");
            yield return Tap(a, Start);
            yield return Tap(a, DpadUp);
            yield return Tap(a, South);
            yield return Tap(a, DpadDown);
            yield return Tap(a, South);
            yield return AwaitPage(Page.Games);
            foreach (bool duo in new[] { true, false, false })
            {
                yield return Tap(a, South);
                yield return Tap(a, DpadRight);
                if (duo) yield return Tap(a, DpadDown);
                yield return Tap(a, South);
                if (duo) yield return Tap(b, South);
                yield return AwaitPage(Page.Duel);
                if (duo) yield return Tap(b, South);
                if (flow.Swap || duo) yield return Tap(a, DpadRight);
                yield return Tap(a, South);
                yield return Fight(0, duo ? "10" : flow.Swap ? "11" : "12");
                yield return Tap(a, East);
                yield return AwaitPage(Page.Games);
            }
            yield return Tap(a, East);
            yield return Tap(a, DpadDown);
            yield return Tap(a, South);
            yield return Tap(a, DpadDown);
            Require(flow.Screen == Page.Confirm && flow.Focus == 1, "PASS · fünf Duelle und Rückkehr");
            yield return Tap(a, South);
        }

        static IEnumerator Stick(Gamepad pad, Vector2 direction, int frames)
        {
            InputSystem.QueueStateEvent(pad, new GamepadState { leftStick = direction });
            for (int i = 0; i < frames; i++) yield return null;
            InputSystem.QueueStateEvent(pad, new GamepadState());
            yield return null;
        }

        IEnumerator Poses(string prefix)
        {
            // Both pads drive the same pose on different rigs. Record at the actual render size.
            InputSystem.QueueStateEvent(a, new GamepadState { leftStick = Vector2.left });
            InputSystem.QueueStateEvent(b, new GamepadState { leftStick = Vector2.right });
            for (int i = 0; i < 20; i++) yield return null;
            yield return Shot(prefix + "-Distanz");
            InputSystem.QueueStateEvent(a, new GamepadState { leftStick = Vector2.right });
            InputSystem.QueueStateEvent(b, new GamepadState { leftStick = Vector2.left });
            yield return Shot(prefix + "-Lauf");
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
                if (button == South) for (int i = 0; i < 5; i++) yield return null;
                yield return Shot(prefix + "-" + (kick ? "Tritt" : button.ToString()));
                InputSystem.QueueStateEvent(a, default(GamepadState));
                InputSystem.QueueStateEvent(b, default(GamepadState));
                for (int i = 0; i < 22; i++) yield return null;
                if (button == West) kicked = true;
            }
        }

        IEnumerator Finish(int seat, Gamepad pad, string prefix)
        {
            var sim = flow.Match;
            var fighter = sim.players[seat];
            var def = Kombat.KombatSim.Fatalities[fighter.Faction];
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
            Time.captureDeltaTime = .15f;
        }

        IEnumerator Fight(int attacker, string prefix)
        {
            var sim = flow.Match;
            var pad = attacker == 0 ? a : b;
            for (int i = 0; i < 180 && sim.phase != "fight"; i++) yield return null;
            var figures = Object.FindObjectsByType<Figure>();
            Require(sim.phase == "fight" && Object.FindObjectsByType<AudioListener>().Length == 1 &&
                Enumerable.Range(0, 2).All(i => figures.Any(x => x.animator && x.gameObject.name == "Figur " + flow.FigureId(i))),
                $"{flow.Name(0)} gegen {flow.Name(1)}");
            yield return Shot(prefix + "-Kampf");
            if (flow.Two && prefix != "09") yield return Poses(prefix);
            Time.captureDeltaTime = .15f;
            for (int i = 0; i < 3200 && !sim.done; i++)
            {
                var state = new GamepadState();
                if (flow.Two && prefix != "09" && sim.phase == "finish" && sim.phaseAt >= 0)
                    yield return Finish(attacker, pad, prefix);
                if (sim.phase == "fight")
                {
                    var dx = sim.players[1-attacker].x - sim.players[attacker].x;
                    if (System.Math.Abs(dx) > .9) state.leftStick = new Vector2(Mathf.Sign((float)dx), 0);
                    if (i % 2 == 0) state = state.WithButton(i % 12 == 0 ? North : West);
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
    }
}
#endif
