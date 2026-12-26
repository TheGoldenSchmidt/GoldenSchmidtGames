using System.Collections.Generic;
using UnityEngine;

namespace GSG.Racing
{
    public partial class KartGame
    {
        KartView[] views;
        readonly List<ChaseCam> cams = new();
        readonly List<RaceSound> sounds = new();
        GameObject[][] boxViews; GameObject[] coinViews;
        readonly Dictionary<int, GameObject> shotViews = new();
        readonly List<int> gone = new();
        readonly List<(Transform arm, Hammer hammer, bool[] struck)> hammers = new();

        void BuildViews()
        {
            views = new KartView[sim.karts.Length];
            for (int i = 0; i < views.Length; i++) views[i] = new KartView(sim.karts[i], seats[i], world, i < humans);
            for (int i = 0; i < humans; i++)
            {
                var cam = ChaseCam.Create(i, humans == 1 ? null : new Rect(i * 0.5f, 0f, 0.5f, 1f));
                cam.distance = 5.1f; cam.height = 2.25f; cam.ahead = 5.5f; cam.aim = 0.9f; cam.fov = humans == 1 ? 62f : 70f; cam.fovFast = humans == 1 ? 82f : 86f; cam.swing = 6.5f;
                cams.Add(cam);
                sounds.Add(RaceSound.Create(transform, true, humans == 1 ? 1f : 0.6f));
            }
            boxViews = new GameObject[track.items.Count][];
            for (int r = 0; r < boxViews.Length; r++)
            {
                boxViews[r] = new GameObject[track.items[r].lats.Length];
                for (int i = 0; i < boxViews[r].Length; i++) boxViews[r][i] = LuckBox(track.On(track.items[r].s, track.items[r].lats[i], 0.85f), track.Facing(track.items[r].s));
            }
            coinViews = new GameObject[track.coins.Count];
            for (int i = 0; i < coinViews.Length; i++) coinViews[i] = Coin(track.On(track.coins[i].s, track.coins[i].lat, 0.55f));
            foreach (var h in track.hammers) hammers.Add((ForgeHammer(h), h, new bool[1]));
            BuildParts();
        }

        // ---- meshes, each made once ---------------------------------------------------------------

        static readonly Dictionary<string, GameObject> molds = new();

        /// <summary>A copy of a mesh object that is built on first use (the original stays hidden).</summary>
        GameObject Cast(string name, bool outline, System.Action<MeshBag> make, bool shadow = false)
        {
            if (!molds.TryGetValue(name, out var mold) || !mold)
            {
                var bag = new MeshBag(); make(bag);
                molds[name] = mold = bag.Build(world, name, null, shadow, outline);
                mold.SetActive(false);
            }
            var go = Instantiate(mold, world); go.name = name; go.SetActive(true);
            return go;
        }

        GameObject Coin(Vector3 at)
        {
            var go = Cast("Münze", false, b =>
            {
                var q = Quaternion.Euler(90f, 0f, 0f);
                b.Prism(new Vector3(0f, 0f, -0.06f), 0.42f, 0.42f, 0.12f, 14, Palette.GoldDeep, Palette.Gold, q);
                foreach (float s in new[] { -1f, 1f }) { b.Box(new Vector3(0f, 0.1f, s * 0.07f), new Vector3(0.34f, 0.12f, 0.03f), Palette.Accent); b.Box(new Vector3(0f, -0.08f, s * 0.07f), new Vector3(0.14f, 0.28f, 0.03f), Palette.Accent); }
            });
            go.transform.position = at;
            return go;
        }

        GameObject LuckBox(Vector3 at, Quaternion rot)
        {
            var go = Cast("Goldwürfel", true, b =>
            {
                b.Box(Vector3.zero, Vector3.one * 0.95f, Palette.Rune, null, Palette.Seesaw);
                foreach (var q in new[] { Quaternion.identity, Quaternion.Euler(0f, 90f, 0f), Quaternion.Euler(0f, 180f, 0f), Quaternion.Euler(0f, 270f, 0f) })
                {
                    void Bit(float x, float y, float w, float h) => b.Box(q * new Vector3(x, y, 0.5f), new Vector3(w, h, 0.05f), Palette.Paper, q);
                    Bit(0f, 0.28f, 0.36f, 0.1f); Bit(0.17f, 0.17f, 0.1f, 0.2f); Bit(0.06f, 0.04f, 0.26f, 0.1f); Bit(-0.02f, -0.07f, 0.1f, 0.14f); Bit(-0.02f, -0.27f, 0.11f, 0.11f);
                    foreach (float x in new[] { -0.45f, 0.45f }) b.Box(q * new Vector3(x, 0f, 0.45f), new Vector3(0.12f, 1.02f, 0.12f), Palette.Gold, q);
                }
                foreach (float y in new[] { -0.47f, 0.47f }) foreach (float s in new[] { -0.45f, 0.45f }) { b.Box(new Vector3(0f, y, s), new Vector3(1.02f, 0.12f, 0.12f), Palette.Gold); b.Box(new Vector3(s, y, 0f), new Vector3(0.12f, 0.12f, 1.02f), Palette.Gold); }
            });
            go.transform.SetPositionAndRotation(at, rot);
            return go;
        }

        Transform ForgeHammer(Hammer h)
        {
            var frame = new MeshBag(); var spot = track.At(h.s); var rot = Quaternion.LookRotation(spot.fwd.U(), spot.up.U());
            float w = h.half * 2f, side = h.lat == 0f ? 1f : Mathf.Sign(h.lat);
            frame.Place(track.On(h.s, h.lat), rot);
            // Striped anvil plate marks the danger zone.
            for (int i = 0; i < 6; i++) frame.Box(new Vector3((i - 2.5f) * w / 6f, 0.02f, 0f), new Vector3(w / 6f, 0.05f, 4.4f), i % 2 == 0 ? Palette.Accent : Palette.Ink);
            float post = h.lat == 0f ? spot.half + spot.shoulderR + 0.9f : side * (spot.half + spot.shoulderR + 0.9f) - h.lat;
            foreach (float x in h.lat == 0f ? new[] { -post, post } : new[] { post }) { frame.Box(new Vector3(x, 3.6f, 0f), new Vector3(0.9f, 8f, 1.2f), Palette.Stone2); frame.Box(new Vector3(x, 7.8f, 0f), new Vector3(1.3f, 0.6f, 1.6f), Palette.Gold); }
            float from = h.lat == 0f ? -post : 0f; frame.Box(new Vector3((from + post) / 2f, 7.2f, 0f), new Vector3(Mathf.Abs(post - from) + 0.6f, 0.6f, 0.8f), Palette.RaceTimber);
            frame.Build(world, "Hammergestell");
            var bag = new MeshBag();
            bag.Box(new Vector3(0f, 1.1f, 0f), new Vector3(w * 0.82f, 2.2f, 3.4f), Palette.Stone2, null, Palette.Stone); bag.Box(new Vector3(0f, 0.2f, 0f), new Vector3(w * 0.88f, 0.4f, 3.7f), Palette.Gold); bag.Box(new Vector3(0f, 2.1f, 0f), new Vector3(w * 0.88f, 0.3f, 3.7f), Palette.Gold);
            bag.Box(new Vector3(0f, 4f, 0f), new Vector3(0.7f, 4f, 0.7f), Palette.RaceTimber);
            var go = bag.Build(world, "Schmiedehammer", null, true, true);
            go.transform.SetPositionAndRotation(track.On(h.s, h.lat), rot);
            return go.transform;
        }

        GameObject ShotView(Shot s) => s.kind switch
        {
            KartItem.Tracker => Cast("Spürhammer", true, b => { b.Box(new Vector3(0f, 0.12f, 0.1f), new Vector3(0.9f, 0.46f, 0.46f), Palette.Pusher, null, Palette.BarLow); b.Box(new Vector3(0.42f, 0.12f, 0.1f), new Vector3(0.14f, 0.54f, 0.54f), Palette.Gold); b.Box(new Vector3(-0.42f, 0.12f, 0.1f), new Vector3(0.14f, 0.54f, 0.54f), Palette.Gold); b.Box(new Vector3(0f, 0.12f, -0.5f), new Vector3(0.14f, 0.14f, 0.9f), Palette.IslePlank); }, true),
            KartItem.Oil => Cast("Ölpfütze", false, b => { b.Prism(Vector3.zero, 1.45f, 1.25f, 0.05f, 11, Palette.Ink, Palette.Hex("#2b1c45")); b.Prism(new Vector3(0.9f, 0f, 0.7f), 0.55f, 0.45f, 0.05f, 8, Palette.Ink, Palette.Hex("#2b1c45")); b.Prism(new Vector3(-0.4f, 0.04f, 0.3f), 0.4f, 0.3f, 0.03f, 8, Palette.Hold); }),
            KartItem.Anvil => Cast("Amboss", true, b =>
            {
                b.Box(new Vector3(0f, 0.25f, 0f), new Vector3(2f, 0.5f, 1.3f), Palette.Stone2); b.Box(new Vector3(0f, 0.8f, 0f), new Vector3(1.1f, 0.7f, 0.9f), Palette.Stone2); b.Box(new Vector3(0f, 1.4f, 0f), new Vector3(2.5f, 0.6f, 1.2f), Palette.Stone2, null, Palette.Gold);
                b.Prism(new Vector3(1.25f, 1.45f, 0f), 0.3f, 0f, 1f, 7, Palette.Gold, null, Quaternion.Euler(0f, 0f, -90f));
            }, true),
            _ => Cast("Goldklumpen", true, b => { b.Rock(Vector3.zero, Vector3.one * 0.95f, Palette.GoldDeep, Palette.Accent, 4); }, true)
        };

        void Draw(float dt)
        {
            float share = Mathf.Clamp01(lag / KartSim.Dt), t = Time.time;
            foreach (var k in sim.karts) views[k.index].Draw(share, dt, sim.running && k.place == 1 && !k.finished && k.respawn <= 0f);
            if (Online) foreach (var k in sim.karts) { bool there = !sim.Vanished(k); var g = views[k.index].car.gameObject; if (g.activeSelf != there) g.SetActive(there); }
            foreach (var v in views)
            {
                bool near = false;
                foreach (var c in cams) near |= (c.view.transform.position - v.Base).sqrMagnitude < 18f * 18f;
                v.car.Near(near);
            }
            for (int r = 0; r < boxViews.Length; r++)
                for (int i = 0; i < boxViews[r].Length; i++)
                {
                    var g = boxViews[r][i].transform; float back = sim.boxes[r][i]; float size = back > 0.4f ? 0f : 1f - back / 0.4f;
                    if (g.gameObject.activeSelf != size > 0.01f) g.gameObject.SetActive(size > 0.01f);
                    g.localScale = Vector3.one * size; g.localRotation = Quaternion.Euler(18f, t * 70f + i * 40f, 18f);
                }
            for (int i = 0; i < coinViews.Length; i++)
            {
                bool on = sim.coins[i] <= 0f;
                if (coinViews[i].activeSelf != on) coinViews[i].SetActive(on);
                if (on) coinViews[i].transform.localRotation = Quaternion.Euler(0f, t * 160f + i * 25f, 0f);
            }
            DrawHammers();
            DrawParts(t, dt);
            DrawShots(t);
            for (int i = 0; i < humans; i++)
            {
                var k = sim.karts[i]; bool live = Live && sim.running && dt > 0f;
                if (live) sounds[i].Drive(k.speed / Kart.TopSpeed * 0.85f, true, k.Drifting && k.hop <= 0f ? 0.7f : k.spin > 0f ? 1f : 0f, !k.body.grounded, k.boost > 0f, dt);
                else if (dt > 0f && (phase == Phase.Countdown || (OnTV && Live))) sounds[i].Drive(hud && hud.Held("drift") ? 0.3f : 0.02f, false, 0f, false, false, dt);
                else if (dt <= 0f || !Live) sounds[i].Mute();
            }
            PulseWorld(t);
        }

        void DrawHammers()
        {
            foreach (var (arm, h, struck) in hammers)
            {
                // Falls in the last eighth of the beat, rests a moment, then winds up slowly.
                float at = sim.HammerAt(h, sim.Clock), y = at < 0.12f ? 0f : at < 0.72f ? Mathf.SmoothStep(0f, 4.4f, (at - 0.12f) / 0.6f) : at < 0.88f ? 4.4f + (at > 0.8f && !Fx.Reduced ? Mathf.Sin(at * 400f) * 0.05f : 0f) : 4.4f * (1f - Mathf.Pow((at - 0.88f) / 0.12f, 2f));
                var spot = track.At(h.s); arm.position = track.On(h.s, h.lat, y + 0.04f);
                bool down = at < 0.12f && sim.running;
                if (down && !struck[0])
                {
                    float near = 0f; for (int i = 0; i < humans; i++) near = Mathf.Max(near, 1f - (views[i].car.transform.position - arm.position).magnitude / 45f);
                    if (near > 0f) { Sfx.Play("anvil", near, 0.95f); if (near > 0.4f) Fx.Shake(0.25f * near); Fx.Sparks(arm.position + Vector3.up * 0.3f, Palette.LavaGlow, 16); Fx.Dust(arm.position, Palette.Stone, 8); }
                }
                struck[0] = down;
            }
        }

        void DrawShots(float t)
        {
            foreach (var id in shotViews.Keys) gone.Add(id);
            foreach (var s in sim.shots)
            {
                if (!shotViews.TryGetValue(s.id, out var go)) shotViews[s.id] = go = ShotView(s);
                gone.Remove(s.id);
                var tr = go.transform; tr.position = s.pos.U(); var spot = track.Facing(s.s);
                tr.rotation = s.kind switch { KartItem.Oil => spot, KartItem.Anvil => spot * Quaternion.Euler(0f, 0f, s.life > 0.55f ? Mathf.Sin(t * 9f) * 5f : 0f), KartItem.Tracker => spot * Quaternion.Euler(t * 900f, 0f, 0f), _ => spot * Quaternion.Euler(t * 700f, 0f, t * 200f) };
                if (s.kind == KartItem.Tracker && Random.value < 0.5f) Fx.Sparks(tr.position, Palette.Pusher, 1);
            }
            foreach (var c in sim.rain)
            {
                if (!shotViews.TryGetValue(c.id, out var go)) shotViews[c.id] = go = Coin(Vector3.zero);
                gone.Remove(c.id);
                go.transform.SetPositionAndRotation(track.On(c.s, c.lat, 0.55f + c.height), Quaternion.Euler(0f, t * 200f, 0f));
            }
            foreach (int id in gone) { var go = shotViews[id]; if (go) { Fx.Shards(go.transform.position, Palette.Gold, 4); Destroy(go); } shotViews.Remove(id); }
            gone.Clear();
        }
    }
}
