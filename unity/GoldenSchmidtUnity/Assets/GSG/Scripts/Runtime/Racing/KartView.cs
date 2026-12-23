using UnityEngine;

namespace GSG.Racing
{
    /// <summary>One drawn kart: follows its <see cref="Kart"/> and shows drift charge, turbo, spin, armour and rescue.</summary>
    public sealed class KartView
    {
        public readonly RaceVehicle car;
        readonly Kart kart;
        readonly Renderer[] hull;
        readonly GameObject balloon, crown;
        static Material golden;
        System.Numerics.Vector3 lastPos, lastFwd, lastUp;
        float sparkIn, trick = 1f, size = 1f, flat = 1f;
        /// <summary>Drawn place without hop and spin: the camera follows this.</summary>
        public Vector3 Base { get; private set; }

        public KartView(Kart kart, Seat seat, Transform parent, bool own)
        {
            this.kart = kart;
            car = RaceGarage.Kart(parent, seat.Color);
            car.name = "Kart " + seat.name;
            car.AddMarks(0.62f, -0.66f, 0.22f); car.AddFlames(1f);
            car.Board(seat, 1.02f, 0.05f, -0.06f, own);
            hull = car.body.GetComponentsInChildren<MeshRenderer>();
            var bag = new MeshBag(); RaceProps.Balloon(bag, new Vector3(0f, 3.4f, 0f), 0.55f, seat.Color, Palette.Paper);
            balloon = bag.Build(car.transform, "Rettungsballon"); balloon.SetActive(false);
            var top = new MeshBag();
            top.Prism(Vector3.zero, 0.2f, 0.24f, 0.14f, 8, Palette.Gold); for (int i = 0; i < 4; i++) top.Prism(Quaternion.Euler(0f, i * 90f, 0f) * new Vector3(0f, 0.12f, 0.19f), 0.07f, 0f, 0.18f, 5, Palette.Accent);
            crown = top.Build(car.transform, "Krone", null, false, true); crown.transform.localPosition = new Vector3(0f, 1.95f, -0.2f); crown.SetActive(false);
            Remember();
        }

        public void Remember() { lastPos = kart.body.pos; lastFwd = kart.fwd; lastUp = kart.up; }
        public void Trick() => trick = 0f;
        public void Sparks(int n, Color c) { Fx.Sparks(car.RearLeft - car.transform.up * 0.15f, c, n); Fx.Sparks(car.RearRight - car.transform.up * 0.15f, c, n); }

        public void Draw(float share, float dt, bool leads)
        {
            var k = kart;
            Base = Vector3.Lerp(lastPos.U(), k.body.pos.U(), share);
            Vector3 fwd = Vector3.Slerp(lastFwd.U(), k.fwd.U(), share), up = Vector3.Slerp(lastUp.U(), k.up.U(), share), pos = Base + up * k.hop;
            bool saved = k.respawn > 0f && k.respawn < 0.75f;
            if (saved) pos += Vector3.up * (k.respawn / 0.75f * 3f);
            var rot = Quaternion.LookRotation(fwd, up) * Quaternion.Euler(0f, k.lean * Mathf.Rad2Deg, 0f);
            if (k.spin > 0f) rot *= Quaternion.Euler(0f, Ease.OutCubic(1f - k.spin / k.SpinTime) * 720f, 0f);
            if (trick < 1f) { trick = Mathf.Min(1f, trick + dt / 0.45f); if (!Fx.Reduced) rot *= Quaternion.Euler(0f, 0f, Ease.OutCubic(trick) * 360f); }
            car.transform.SetPositionAndRotation(pos, rot);
            size = Mathf.MoveTowards(size, k.Size, dt * 2.5f); flat = Mathf.MoveTowards(flat, k.squash > 0f ? 0.28f : 1f, dt * (k.squash > 0f ? 9f : 3f));
            car.transform.localScale = new Vector3(size * (1f + (1f - flat) * 0.35f), size * flat, size * (1f + (1f - flat) * 0.35f));
            if (balloon.activeSelf != saved) balloon.SetActive(saved);
            if (crown.activeSelf != leads) crown.SetActive(leads);
            if (dt <= 0f) return;
            crown.transform.localRotation = Quaternion.Euler(0f, Time.time * 90f, 0f);
            car.Animate(k.speed, k.Drifting ? k.steer * 0.5f - k.drift * 0.35f : k.steer, -k.steer * 4f - k.drift * 5f, k.boost > 0f ? -5f : 0f, dt);
            bool down = k.body.grounded && k.hop <= 0f;
            car.Marks(down && (k.Drifting || k.spin > 0f) && k.body.spot.onRoad);
            bool turbo = k.boost > 0.02f && k.boostSpeed > 28f;
            car.Burn(turbo ? k.boostSpeed > 34f ? 1.25f : 0.95f : 0f, k.boostSpeed > 35.5f ? Palette.DriftSparks[2] : Palette.LavaGlow);
            if (car.driver) car.driver.Tick(k.body.vel.U(), dt);
            Gold(k.armor > 0.6f || (k.armor > 0f && Mathf.Repeat(Time.time * 8f, 1f) < 0.5f));
            sparkIn -= dt;
            if (sparkIn > 0f) return;
            sparkIn = 0.05f;
            if (k.Drifting && down) { if (k.level > 0) Sparks(2, Palette.DriftSparks[k.level - 1]); else { Fx.Dust(car.RearLeft, Palette.Paper, 1); Fx.Dust(car.RearRight, Palette.Paper, 1); } }
            if (down && !k.body.spot.onRoad && k.speed > 6f) Fx.Dust(car.RearLeft, Palette.IsleGrass, 1);
            if (k.armor > 0f) Fx.Glow(pos + Vector3.up * 0.5f + Random.insideUnitSphere * 0.6f, Palette.Accent, 1);
        }

        bool gold;
        void Gold(bool on)
        {
            if (gold == on) return;
            gold = on;
            if (!golden) golden = new Material(Kit.Toon(Palette.Hex("#ffb61e"), 0f, 0.35f, Palette.GoldDeep * 0.12f)) { name = "Goldrüstung" };
            foreach (var r in hull) if (r && r.name == "Hülle") r.sharedMaterial = on ? golden : MeshBag.Painted;
        }
    }
}
