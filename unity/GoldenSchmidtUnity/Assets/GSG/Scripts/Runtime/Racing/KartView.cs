using UnityEngine;

namespace GSG.Racing
{
    /// <summary>One drawn kart: follows its <see cref="Kart"/> and shows drift charge, turbo, spin, armour and rescue.</summary>
    public sealed class KartView
    {
        public readonly RaceVehicle car;
        readonly Kart kart;
        readonly Renderer[] hull;
        readonly GameObject balloon, crown, parasol;
        static Material golden;
        System.Numerics.Vector3 lastPos, lastFwd, lastUp;
        float sparkIn, trick = 1f, size = 1f, flat = 1f, sail;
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
            parasol = Parasol(seat.Color); parasol.SetActive(false);
            Remember();
        }

        /// <summary>Striped sail on two lines, opens over the glider gaps.</summary>
        GameObject Parasol(Color color)
        {
            var bag = new MeshBag(); const int sides = 10, rows = 3; const float r = 1.75f;
            Vector3 P(int i, int k) { float a = i * Mathf.PI * 2f / sides, w = k / (float)rows * 1.15f; return new Vector3(Mathf.Cos(a) * Mathf.Sin(w) * r, 2.1f + Mathf.Cos(w) * r * 0.72f, Mathf.Sin(a) * Mathf.Sin(w) * r * 0.8f - 0.2f); }
            for (int i = 0; i < sides; i++)
                for (int k = 0; k < rows; k++)
                {
                    Vector3 a = P(i, k), b = P(i + 1, k), c = P(i + 1, k + 1), d = P(i, k + 1), o = (a + b + c + d) / 4f - new Vector3(0f, 2f, -0.2f); var paint = i % 2 == 0 ? color : Palette.Paper;
                    if (k == 0) { bag.Tri(a, c, d, o, paint); bag.Tri(a, c, d, -o, paint); } else { bag.Quad(a, b, c, d, o, paint); bag.Quad(a, b, c, d, -o, Color.Lerp(paint, Palette.Ink, 0.2f)); }
                }
            for (int i = 0; i < 4; i++)
            {
                Vector3 to = P(1 + i * 5 / 2, rows), from = new Vector3(Mathf.Sign(to.x) * 0.42f, 0.55f, to.z > 0f ? 0.3f : -0.55f), way = to - from;
                bag.Box((from + to) / 2f, new Vector3(0.035f, 0.035f, way.magnitude), Palette.Ink, Quaternion.LookRotation(way));
            }
            bag.Prism(new Vector3(0f, 2.1f + r * 0.7f, -0.2f), 0.14f, 0f, 0.35f, 6, Palette.Gold);
            return bag.Build(car.transform, "Gleitschirm", null, true, true);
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
            sail = Mathf.MoveTowards(sail, k.gliding ? 1f : 0f, dt * 5f);
            if (parasol.activeSelf != sail > 0.02f) parasol.SetActive(sail > 0.02f);
            if (sail > 0.02f) { float open = Fx.Reduced ? 1f : Ease.OutBack(sail); parasol.transform.localScale = new Vector3(open, 0.4f + 0.6f * sail, open); }
            if (dt <= 0f) return;
            crown.transform.localRotation = Quaternion.Euler(0f, Time.time * 90f, 0f);
            car.Animate(k.speed, Mathf.Lerp(k.steer, k.steer * 0.5f - k.swing * 0.35f, k.sway), -k.steer * 4f - k.swing * k.sway * 4f, k.boost > 0f ? -5f : 0f, dt);
            bool down = k.body.grounded && k.hop <= 0f; if (k.cannon > KartSim.CannonWait && Random.value < 0.5f) Fx.Dust(pos, Palette.Paper, 1);
            car.Marks(down && (k.Drifting || k.spin > 0f) && k.body.spot.onRoad);
            bool turbo = k.boost > 0.02f && k.boostSpeed > 28f;
            if (!turbo) flame = Palette.LavaGlow;
            // A charged drift already smoulders in the colour of its level: let go now.
            if (!turbo && k.Drifting && k.level > 0) car.Burn(0.3f + 0.12f * k.level, Palette.DriftSparks[k.level - 1]);
            else car.Burn(turbo ? k.boostSpeed > 34f ? 1.25f : 0.95f : 0f, k.boostSpeed > 35.5f ? Palette.DriftSparks[2] : flame);
            if (car.driver) car.driver.Tick(k.body.vel.U(), dt);
            Gold(k.armor > 0.6f || (k.armor > 0f && Mathf.Repeat(Time.time * 8f, 1f) < 0.5f));
            sparkIn -= dt;
            if (sparkIn > 0f) return;
            sparkIn = 0.05f;
            if (k.Drifting && down) { if (k.level > 0) { var c = Palette.DriftSparks[k.level - 1]; Sparks(3, c); Fx.Glow(car.RearLeft, c, 1); Fx.Glow(car.RearRight, c, 1); } else { Fx.Dust(car.RearLeft, Palette.Paper, 1); Fx.Dust(car.RearRight, Palette.Paper, 1); } }
            if (down && !k.body.spot.onRoad && k.speed > 6f) Fx.Dust(car.RearLeft, Palette.IsleGrass, 1);
            if (k.armor > 0f) Fx.Glow(pos + Vector3.up * 0.5f + Random.insideUnitSphere * 0.6f, Palette.Accent, 1);
        }

        /// <summary>Colour of the running turbo: the drift level it came from.</summary>
        public Color flame = Palette.LavaGlow;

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
