using System;
using System.Linq;
using System.Reflection;
using GSG.ConsoleEdition;
using GSG.Kombat;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.UIElements;
using Object = UnityEngine.Object;

namespace GSG.EditorTools
{
    // Batch entry point without -quit. Exercise the original scene directly, then via the room bridge.
    public static class GSGConsoleRegression
    {
        const string State = "GSG.ConsoleRegression";
        const BindingFlags Private = BindingFlags.Instance | BindingFlags.NonPublic;
        static double started;

        public static void Run()
        {
            EditorSceneManager.OpenScene("Assets/GSG/Scenes/GoldenKombat.unity");
            SessionState.SetInt(State, 1);
            Init(); // Also when the project skips domain reload on play.
            EditorApplication.EnterPlaymode();
        }

        [InitializeOnLoadMethod]
        static void Init()
        {
            if (SessionState.GetInt(State, 0) == 0) return;
            started = EditorApplication.timeSinceStartup;
            EditorApplication.update -= Check;
            EditorApplication.update += Check;
        }

        static void Check()
        {
            try
            {
                if (EditorApplication.timeSinceStartup - started > 60) throw new TimeoutException(State);
                if (!EditorApplication.isPlaying || Time.frameCount < 3) return;
                var game = Object.FindAnyObjectByType<KombatGame>();
                if (!game || !Hud.Instance) return;
                var hud = Hud.Instance;
                if (ConsoleStart.Current || hud.Root.Q("btn-a") == null || hud.Root.Q("stick-zone") == null)
                    throw new InvalidOperationException("Touch-HUD fehlt oder ConsoleStart aktiv.");
                var sim = (KombatSim)typeof(KombatGame).GetField("sim", Private).GetValue(game);
                switch (SessionState.GetInt(State, 0))
                {
                    case 1:
                        if (!hud.HasOverlay || MatchBridge.Online) throw new InvalidOperationException("Starttafel fehlt.");
                        typeof(MatchGame).GetMethod("Begin", Private).Invoke(game, null);
                        SessionState.SetInt(State, 2);
                        break;
                    case 2:
                        if (game.phase != MatchGame.Phase.Play) return;
                        typeof(KombatGame).GetMethod("PickFaction", Private).Invoke(game, new object[] { "garde" });
                        SessionState.SetInt(State, 3);
                        break;
                    case 3:
                        if (sim.phase != "fight") return;
                        if (sim.players[0].faction != "garde" || sim.players[1].faction == "") throw new InvalidOperationException("Wahl");
                        Debug.Log("[ConsoleRegression] Lokal OK");
                        MatchBridge.Create();
                        var setup = new OnlineSetup {
                            type = "setup", game = "goldenkombat", viewer = "b", duelV2 = true,
                            players = new[] {
                                new OnlinePlayer { id = "a", name = "A", figure = "rig_max" },
                                new OnlinePlayer { id = "b", name = "B", figure = "rig_sonnenschmied", slot = 1 }
                            }
                        };
                        Object.FindAnyObjectByType<MatchBridge>().OnMessage(JsonUtility.ToJson(setup));
                        SessionState.SetInt(State, 4);
                        break;
                    case 4:
                        if (!MatchBridge.Online || sim.players[1].id != "b") return;
                        Object.FindAnyObjectByType<MatchBridge>().OnMessage(
                            "{\"type\":\"snap\",\"phase\":\"fight\",\"round\":1,\"fighters\":[" +
                            "{\"x\":-2,\"ground\":true,\"hp\":92,\"faction\":\"garde\"}," +
                            "{\"x\":2,\"ground\":true,\"face\":-1,\"hp\":81,\"faction\":\"schatten\"}]}");
                        SessionState.SetInt(State, 5);
                        break;
                    case 5:
                        if (sim.players.Last().hp != 81 || hud.HasOverlay || sim.phase != "fight") return;
                        Debug.Log("[ConsoleRegression] Raum OK");
                        Exit(0);
                        break;
                }
            }
            catch (Exception ex) { Debug.LogException(ex); Exit(1); }
        }

        static void Exit(int code)
        {
            EditorApplication.update -= Check;
            SessionState.EraseInt(State);
            EditorApplication.Exit(code);
        }
    }
}
