using System;
using System.Collections.Generic;
using System.Linq;
using UnityEngine;

namespace GSG.Kombat
{
    /// <summary>
    /// The big fatalities for two figures with props and bodies that come apart: "Galgen" of the Schattenklan
    /// (KombatGame.Gallows.cs) and "Goldene Statue" of the Goldene Garde (KombatGame.GoldPour.cs). The clips carry the
    /// bodies, Resources/GSG/FinishScenes.json (written from the catalogue of the web view) the moments; here stands who
    /// is where. A function of the time of the rules; reduced motion shows the end picture at once.
    /// </summary>
    public partial class KombatGame
    {
        // ---- data ---------------------------------------------------------------------------------------

        [Serializable] sealed class SceneFile { public SceneData[] scenes; }
        [Serializable] sealed class SceneMoment { public string key; public float ms; }
        [Serializable] sealed class SceneCut { public float ms; public string[] parts; }
        [Serializable] sealed class SceneSwing { public float ms, deg; /** A turning point. */ public bool turn; }
        [Serializable]
        sealed class SceneData
        {
            public string id, attacker, victim;
            /// <summary>Between the starting points (m).</summary>
            public float distance;
            /// <summary>ms: the bare fist lands, the moments, the blows of the weapon, what comes off when (`rest`: all that is left).</summary>
            public float[] contacts, blows; public SceneMoment[] moments; public SceneCut[] cuts;
            /// <summary>The body at the rope, degrees away from the winner.</summary>
            public SceneSwing[] swing;
            /// <summary>The weapon: spans in which both hands hold it, and its course of ms, pitch and yaw (degrees).</summary>
            public float[] both, keys;

            public float Sec(string key) => moments.First(m => m.key == key).ms / 1000f;
            public IEnumerable<Dismember.Cut> Cuts()
            {
                var before = new HashSet<Piece>();
                foreach (var c in cuts.OrderBy(c => c.ms))
                {
                    var pieces = c.parts.Contains("rest") ? ((Piece[])Enum.GetValues(typeof(Piece))).Where(p => !before.Contains(p)).ToArray() : c.parts.Select(p => (Piece)Enum.Parse(typeof(Piece), p, true)).ToArray();
                    foreach (var p in pieces) before.Add(p);
                    yield return new Dismember.Cut { at = c.ms / 1000f, pieces = pieces };
                }
            }
        }
        static Dictionary<string, SceneData> bigScenes;
        /// <summary>The big scene of a fatality of the rules, null for the others.</summary>
        static SceneData BigScene(string fatality)
        {
            bigScenes ??= JsonUtility.FromJson<SceneFile>(Resources.Load<TextAsset>("GSG/FinishScenes").text).scenes.ToDictionary(s => s.id);
            return fatality == "statue" ? bigScenes["goldPour"] : fatality == "galgen" ? bigScenes["gallows"] : null;
        }

        // ---- the running scene --------------------------------------------------------------------------

        FinishScene finishing; string finishFailed = "";
        readonly Dismember[] torn = new Dismember[2]; readonly string[] tornFor = { "", "" };

        /// <summary>The running scene of the two, null outside it.</summary>
        FinishScene Finishing()
        {
            var def = sim.phase is "fatality" or "end" && sim.loser != null ? sim.Finisher() : null; var data = def == null ? null : BigScene(def.id);
            int w = data == null ? -1 : Seat(sim.winner), l = data == null ? -1 : Seat(sim.loser);
            if (w < 0 || l < 0 || sim.gone[w] || sim.gone[l]) { EndFinish(); return null; }
            if (finishing != null && finishing.data == data && finishing.by == views[w] && finishing.Stands) return finishing;
            string key = $"{sim.winner}/{sim.phaseAt}/{data.id}"; if (finishFailed == key) return null;
            EndFinish(); finishFailed = key;
            Dismember body = TornFor(l) == tornFor[l] && torn[l] != null && torn[l].Fits ? torn[l] : NewTorn(l, data); torn[l] = null;
            finishing = data.id == "gallows" ? new GallowsScene(this, data, views[w], views[l], body) : new GoldPourScene(this, data, views[w], views[l], body);
            finishing.Begin(); finishFailed = ""; return finishing;
        }
        void EndFinish() { if (finishing == null) return; var scene = finishing; finishing = null; scene.Dispose(); }

        /// <summary>Which body is taken apart by whom: what has been prepared for it holds as long as this stays the same.</summary>
        string TornFor(int victim) => $"{sim.players[1 - victim].Faction}/{sim.players[victim].Faction}/{views[victim].figure.GetEntityId()}";
        Dismember NewTorn(int victim, SceneData data) => new(views[victim].figure.transform, data.Cuts(), FluidOf(views[victim]) == Palette.Molten);
        /// <summary>Before a match, finds the seams of both bodies, one mesh a frame: too slow for the moment of the fatality.</summary>
        void PrepareFinish()
        {
            if (sim.phase is not ("vs" or "intro")) return;
            for (int i = 0; i < 2 && i < sim.players.Count; i++)
            {
                if (sim.gone[i]) continue;
                string key = TornFor(i); var def = KombatSim.Fatalities[sim.players[1 - i].Faction].FirstOrDefault(f => BigScene(f.id) != null);
                if (tornFor[i] != key || torn[i] != null && !torn[i].Fits) { torn[i]?.Dispose(); torn[i] = def == null ? null : NewTorn(i, BigScene(def.id)); tornFor[i] = key; return; }
                if (torn[i] is { Ready: false }) { torn[i].Step(); return; }
            }
        }

        /// <summary>Ms into the scene; it goes on where the result is shown.</summary>
        float FinishMs(double now) => (float)(now - sim.phaseAt + (sim.phase == "end" ? sim.Finisher().ms : 0));
        void LateFinish() => finishing?.Late();

        abstract class FinishScene : GoreScene
        {
            /// <summary>What still flies when the clips are over comes to rest (s); a winner who looks left turns on to the camera over this span (s).</summary>
            const float Settle = .8f, TurnOn = .55f;
            protected readonly CombatClip strike, fall; protected readonly Dismember body; protected readonly int face;
            /// <summary>Length of the clips and of the scene (s); the winner first closes in for `delay` (ms).</summary>
            readonly float seconds, length; protected float delay;
            /// <summary>Where the winner stood against the place the scene has for him (m along it).</summary>
            protected readonly float away; float end; float shown; bool begun;
            /// <summary>Way to the winner's fist on the body (m).</summary>
            protected float own;

            protected FinishScene(KombatGame game, SceneData scene, View attacker, View victim, Dismember torn) : base(game, scene, attacker, victim)
            {
                body = torn; strike = CombatClips.All[data.attacker]; fall = CombatClips.All[data.victim]; seconds = strike.ms / 1000f; length = seconds + Settle;
                float a = by.root.position.x, b = on.root.position.x; face = b >= a ? 1 : -1; float x = b - face * data.distance; away = (a - x) * face; space.Place(x, face);
            }
            /// <summary>Both models are still the ones the scene was made for.</summary>
            public bool Stands => by.figure == winner.of && on.figure == loser.of && winner.hips && loser.hips && body.Fits;

            /// <summary>The scene for this pair: distances, parts, props. The fight pose is kept to blend from.</summary>
            public void Begin()
            {
                var (place, turn) = (by.root.position, by.root.rotation); var (placeOn, turnOn) = (on.root.position, on.root.rotation);
                foreach (var v in new[] { by, on }) { if (!calm) v.blend.Begin(0, 160); v.figure.Resume(); v.figure.EndShot(); }
                while (!body.Ready) body.Step();
                Touch(); Fit(); Build(); Rain();
                // Where the winner's chest looks in the end, read from the shoulders.
                Sample(length, by); var across = Vector3.Cross(Spot(winner.upperArm[0]) - Spot(winner.upperArm[1]), Vector3.up); end = Mathf.Atan2(across.x, across.z);
                by.root.SetPositionAndRotation(place, turn); on.root.SetPositionAndRotation(placeOn, turnOn); begun = true;
            }

            /// <summary>The first punch with the bare fist ends on the body.</summary>
            void Touch()
            {
                if (data.contacts.Length == 0) return;
                float t = data.contacts[0] / 1000f; own = 0f; Sample(t); var fist = Palm(1); var hit = body.Meet(space, new[] { new Vector2(fist.x, fist.y) }, fist.z - 1f, true)[0];
                if (hit is { } h) own = Mathf.Clamp(h.at.z - .06f - fist.z, -.5f, .5f);
            }
            /// <summary>Way of the winner (m) on top of his clip.</summary>
            protected abstract float Way(float t);
            /// <summary>Measures the way.</summary>
            protected abstract void Fit();
            protected abstract void Build();
            /// <summary>Moves the loser, whose bones stand in the pose of `t`.</summary>
            protected virtual void Hang(float t) { }

            float Phase(float t) => Mathf.Min(.9999f, t / seconds);
            protected void Put(View v, Vector3 feet, Quaternion q) { var turn = space.World(q); v.root.SetPositionAndRotation(space.World(feet) + turn * (Vector3.up * Half), turn); }
            protected static readonly Quaternion Round = WebSpace.About(Mathf.PI, Vector3.up);
            protected Vector3 Feet(float t) { var (forward, up) = strike.Way(Phase(t)); return V(0f, up, forward + Way(t)); }
            protected Vector3 FeetOn(float t) { var (forward, up) = fall.Way(Phase(t)); return V(0f, up, data.distance - forward); }

            protected override void Sample(float t, View only = null)
            {
                foreach (var v in new[] { by, on })
                {
                    if (only != null && v != only) continue;
                    v.figure.Sample(v == by ? strike.State : fall.State, Phase(t)); if (v.figure.animator) v.figure.animator.Update(0f);
                    if (v == by) Put(v, Feet(t), Quaternion.identity); else { Put(v, FeetOn(t), Round); Hang(t); }
                }
            }

            float Time(float ms) => calm ? length : Mathf.Clamp((ms - delay) / 1000f, 0f, length);

            /// <summary>One of the two in the scene, in place of the usual drawing.</summary>
            public void Draw(View v, double now, float dt)
            {
                float ms = g.FinishMs(now), t = shown = Time(ms); bool win = v == by; int index = g.views.IndexOf(v);
                v.offset = Vector2.zero; v.sink = 0f; v.stopUntil = -1; v.wasGround = true; v.lastAct = g.sim.players[index].act; v.gripped = false;
                v.blend.Restore(); v.figure.Resume(); v.blend.ClearContact(); v.blend.Fist(win && Armed(t)); v.blend.Sample(ms);
                v.figure.Sample(win ? strike.State : fall.State, Phase(t));
                if (win)
                {
                    var feet = Feet(t); if (!calm && ms < delay) feet.z = Lerp(away, feet.z, Smooth(ms / delay));
                    float from = data.blows[^1] / 1000f + .3f, yaw = face < 0 ? -2f * end * Smooth((t - from) / TurnOn) : 0f;
                    turned = WebSpace.About(yaw, Vector3.up); Put(v, feet, turned);
                }
                else Put(v, FeetOn(t), Round);
                v.yaw = (win ? face : -face) * 90f; v.figure.Tick(Vector3.zero, dt);
                v.shield?.Hide(); v.stars.gameObject.SetActive(false); v.ring.gameObject.SetActive(false); if (v.marker) v.marker.gameObject.SetActive(false);
            }
            /// <summary>He holds the weapon.</summary>
            protected virtual bool Armed(float t) => t * 1000f >= data.keys[0];

            /// <summary>After the poses of this frame.</summary>
            public void Late() { if (!begun) return; Hang(shown); body.Set(shown); Paint(shown); }

            /// <summary>Closer on the loser for the main part: share, distance of the middle to the loser towards the winner, height and width of the picture (m).</summary>
            public abstract (float from, float to, float near, float high, float wide) Shot { get; }
            /// <summary>Where the loser stands from the winner: 1 to the right, -1 to the left.</summary>
            public int Side => face;
            public (float k, float x, float high, float wide) Frame(double now)
            {
                var (from, to, near, high, wide) = Shot; float k = calm ? 1f : Smooth((g.FinishMs(now) - from) / (to - from));
                return (k, space.World(V(0f, 0f, data.distance - near)).x, high, wide);
            }
            protected void Jolt(float t, float force) => Cue(t, () => g.Shake(force));

            public override void Dispose()
            {
                foreach (var v in new[] { by, on }) if (v.figure) { v.blend.Cancel(); v.blend.Fist(false); }
                body.Dispose(); base.Dispose(); g.SetHidden(by, false); g.SetHidden(on, false);
            }
        }
    }
}
