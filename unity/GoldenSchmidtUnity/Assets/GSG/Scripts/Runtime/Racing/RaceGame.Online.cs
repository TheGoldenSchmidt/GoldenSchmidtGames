using System;
using System.Collections.Generic;
using UnityEngine;

namespace GSG.Racing
{
    /// <summary>Reports of vehicles and what happened, as flat rows (<see cref="RaceGuest.Fields"/>, <see cref="KartSim.EventFields"/>).</summary>
    [Serializable] public class RaceRows { public string type = "race"; public float clock; public float[] rows, events; }
    /// <summary>„race-go": the race starts in this many milliseconds (negative: it runs already). „race-pilot": this phone drives the bots.</summary>
    [Serializable] public class RaceOrder { public string type; public float startIn; public bool pilot; }
    [Serializable] public class RaceGoal { public string type = "race-goal"; public int seat; public float time; }

    /// <summary>
    /// A race of the room (<c>shared/race.ts</c>): the room chooses the track, gives the start and keeps the
    /// standings; every phone drives its own vehicle and tells the others some fourteen times a second.
    /// </summary>
    public abstract partial class RaceGame : IOnlineRace
    {
        const float Every = 0.07f;
        /// <summary>Seat in the room of every local seat; the own one is always first here.</summary>
        protected int[] roomSeats = Array.Empty<int>();
        protected int people;
        protected bool pilot;
        double startsAt = double.MaxValue;
        float sentAt;
        readonly HashSet<int> told = new();
        readonly List<float> rows = new(), happened = new();
        protected RaceNames names;

        /// <summary>Seconds since the start of the race; runs on when the phone hangs for a moment.</summary>
        protected float RaceClock => (float)(Time.realtimeSinceStartupAsDouble - startsAt);
        protected override bool WaitsForSignal => true;

        void JoinTrack()
        {
            var s = MatchBridge.Setup;
            track = Choice.Named(s.track, s.number);
            pilot = s.pilot;
            int own = Mathf.Max(0, Array.FindIndex(s.players, p => p.id == s.viewer));
            var order = new List<int> { own };
            for (int i = 0; i < s.players.Length; i++) { if (i != own) order.Add(i); if (!s.players[i].bot) people = i + 1; }
            roomSeats = order.ToArray();
            var all = seats; seats = order.ConvertAll(i => all[i]);
            for (int i = 0; i < seats.Count; i++) seats[i].index = i;
        }

        /// <summary>The time the room already knows for a seat (after a reload), 0 = still driving.</summary>
        protected float KnownTime(int local) { var t = MatchBridge.Setup.times; int i = roomSeats[local]; return t != null && i < t.Length ? t[i] : 0f; }

        /// <summary>Everything is built: from now on the room may give the start.</summary>
        protected void JoinRoom()
        {
            for (int i = 0; i < seats.Count; i++) if (KnownTime(i) > 0f) told.Add(i);
            var resume = MatchBridge.Setup.resume;
            if (!string.IsNullOrEmpty(resume)) Resume(JsonUtility.FromJson<RaceRows>(resume));
            MatchBridge.Register(this);
        }

        /// <summary>After a reload: the last reports the room has, the own one among them.</summary>
        protected abstract void Resume(RaceRows last);
        protected abstract void Hear(float[] rows, float[] events, float late);
        protected abstract void Report(List<float> rows, List<float> events);
        protected virtual void Lead(bool on) { }
        protected virtual void Turn(RaceTurn now) { }

        public void OnRace(string type, string json)
        {
            if (type == "race")
            {
                var news = JsonUtility.FromJson<RaceRows>(json);
                Hear(news.rows, news.events, RaceClock - news.clock);
                return;
            }
            if (type == "race-turn") { Turn(JsonUtility.FromJson<RaceTurn>(json)); return; }
            var order = JsonUtility.FromJson<RaceOrder>(json);
            if (pilot != order.pilot) { pilot = order.pilot; Lead(pilot); }
            if (type != "race-go" || startsAt < double.MaxValue) return;
            startsAt = Time.realtimeSinceStartupAsDouble + order.startIn / 1000f;
            Signal(order.startIn / 1000f);
        }

        /// <summary>Tells the room where the own vehicles are; call it every frame.</summary>
        protected void TellRoom()
        {
            if (Time.unscaledTime - sentAt < Every) return;
            sentAt = Time.unscaledTime;
            rows.Clear(); happened.Clear(); Report(rows, happened);
            MatchBridge.Post(JsonUtility.ToJson(new RaceRows { clock = RaceClock, rows = rows.ToArray(), events = happened.ToArray() }));
        }

        protected void TellGoal(int local, float time)
        {
            if (told.Add(local)) MatchBridge.Post(JsonUtility.ToJson(new RaceGoal { seat = roomSeats[local], time = time }));
        }
    }
}
