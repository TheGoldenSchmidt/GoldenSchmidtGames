using UnityEngine;

namespace GSG.Racing
{
    /// <summary>Drawn vehicle of both games: body that leans and squats, four wheels, skid marks and exhaust.</summary>
    public class RaceVehicle : MonoBehaviour
    {
        public Transform body, seat;
        /// <summary>Where a driver sits, grips the wheel and puts the feet (right side), relative to the body.</summary>
        public Vector3 hips, hand, foot;
        /// <summary>Front left, front right, rear left, rear right.</summary>
        public readonly Transform[] wheels = new Transform[4], hubs = new Transform[4];
        public readonly System.Collections.Generic.List<Transform> pipes = new();
        public Figure driver;
        /// <summary>What sits in the car: the figure or the <see cref="SmallDriver"/>.</summary>
        public GameObject rider;
        TrailRenderer[] marks;
        readonly System.Collections.Generic.List<Transform> flames = new();
        Material flame;
        float radius, roll, spin, squat, squatSpeed, lean, pitch;

        public static RaceVehicle Create(Transform parent, string name)
        {
            var v = new GameObject(name).AddComponent<RaceVehicle>();
            v.transform.SetParent(parent, false);
            v.body = new GameObject("Karosserie").transform; v.body.SetParent(v.transform, false);
            v.seat = new GameObject("Sitz").transform; v.seat.SetParent(v.body, false);
            return v;
        }

        public void AddWheels(float track, float front, float rear, float radius, float width, Color rim, float rearScale = 1.12f)
        {
            this.radius = radius;
            for (int i = 0; i < 4; i++)
            {
                bool left = i % 2 == 0, back = i > 1; float k = back ? rearScale : 1f;
                hubs[i] = new GameObject("Achse " + i).transform; hubs[i].SetParent(transform, false);
                hubs[i].localPosition = new Vector3((left ? -1f : 1f) * track, radius * k, back ? rear : front);
                var bag = new MeshBag(); var axle = Quaternion.Euler(0f, 0f, 90f); float w = width * k, r = radius * k, side = left ? 1f : -1f;
                bag.Prism(new Vector3(w / 2f, 0f, 0f), r, r, w, 14, Palette.Hex("#2a2438"), Palette.Hex("#3a3350"), axle);
                bag.Prism(new Vector3(-side * w * 0.5f - side * 0.035f + 0.02f, 0f, 0f), r * 0.62f, r * 0.62f, 0.04f, 10, rim, rim, axle);
                for (int s = 0; s < 5; s++)
                {
                    float a = s * 72f; var q = Quaternion.Euler(a, 0f, 0f);
                    bag.Box(new Vector3(-side * (w * 0.5f + 0.045f), 0f, 0f) + q * new Vector3(0f, r * 0.34f, 0f), new Vector3(0.03f, r * 0.5f, r * 0.17f), Palette.Ink, q);
                }
                var wheel = bag.Build(hubs[i], "Rad", null, false, true);
                wheels[i] = wheel.transform;
            }
        }

        public void AddMarks(float track, float rear, float width)
        {
            marks = new TrailRenderer[2];
            for (int i = 0; i < 2; i++)
            {
                var go = new GameObject("Reifenspur"); go.transform.SetParent(transform, false);
                go.transform.localPosition = new Vector3(i == 0 ? -track : track, 0.035f, rear);
                go.transform.localRotation = Quaternion.Euler(-90f, 0f, 0f);
                var t = go.AddComponent<TrailRenderer>();
                t.sharedMaterial = Resources.Load<Material>("GSG/Materials/ParticleSoft");
                t.alignment = LineAlignment.TransformZ; t.time = 3.5f; t.minVertexDistance = 0.6f;
                t.startWidth = t.endWidth = width; t.numCapVertices = 0;
                t.startColor = new Color(0.1f, 0.06f, 0.16f, 0.6f); t.endColor = new Color(0.1f, 0.06f, 0.16f, 0f);
                t.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off; t.emitting = false;
                marks[i] = t;
            }
        }

        public void Marks(bool on) { if (marks != null) foreach (var m in marks) m.emitting = on; }
        public void ClearMarks() { if (marks != null) foreach (var m in marks) { m.emitting = false; m.Clear(); } }
        /// <summary>Exhaust flames; hidden until <see cref="Burn"/> gives them strength.</summary>
        public void AddFlames(float size)
        {
            flame = new Material(Kit.Toon(Palette.LavaGlow, 0f, 0f, Palette.LavaGlow * 2f)) { name = "Flamme" };
            foreach (var pipe in pipes)
            {
                var bag = new MeshBag();
                bag.Prism(Vector3.zero, 0.09f * size, 0.14f * size, 0.18f * size, 7, Color.white, null, Quaternion.Euler(-90f, 0f, 0f)); bag.Prism(new Vector3(0f, 0f, -0.18f * size), 0.14f * size, 0f, 0.75f * size, 7, Color.white, null, Quaternion.Euler(-90f, 0f, 0f));
                var go = bag.Build(pipe, "Flamme", flame, false); go.SetActive(false);
                flames.Add(go.transform);
            }
        }

        public void Burn(float strength, Color color)
        {
            foreach (var f in flames)
            {
                bool on = strength > 0.02f;
                if (f.gameObject.activeSelf != on) f.gameObject.SetActive(on);
                if (on) f.localScale = new Vector3(1f, 1f, Fx.Reduced ? 1f : 0.75f + 0.5f * Random.value) * strength;
            }
            if (strength > 0.02f) { flame.SetColor("_BaseColor", color); flame.SetColor("_EmissionColor", color * 0.9f); }
        }

        /// <summary>A push down into the springs (landing).</summary>
        /// <summary>Steering wheel that turns by itself (Goldpfeil only).</summary>
        [System.NonSerialized] public Transform steering;
        public void Bump(float strength) => squatSpeed -= strength;
        public Vector3 RearLeft => hubs[2].position; public Vector3 RearRight => hubs[3].position;

        /// <param name="speed">Forward speed in m/s, <paramref name="turn"/> steering −1…1.</param>
        public void Animate(float speed, float turn, float leanTo, float pitchTo, float dt)
        {
            if (dt <= 0f) return;
            spin += speed / Mathf.Max(0.1f, radius) * Mathf.Rad2Deg * dt;
            roll = Mathf.Lerp(roll, turn * 24f, 1f - Mathf.Exp(-14f * dt));
            for (int i = 0; i < 4; i++)
            {
                if (i < 2) hubs[i].localRotation = Quaternion.Euler(0f, roll, 0f);
                wheels[i].localRotation = Quaternion.Euler(spin % 360f, 0f, 0f);
            }
            squatSpeed += (-squat * 170f - squatSpeed * 15f) * dt; squat = Mathf.Clamp(squat + squatSpeed * dt, -0.16f, 0.14f);
            lean = Mathf.Lerp(lean, leanTo, 1f - Mathf.Exp(-9f * dt)); pitch = Mathf.Lerp(pitch, pitchTo, 1f - Mathf.Exp(-7f * dt));
            body.localPosition = new Vector3(0f, squat, 0f);
            body.localRotation = Quaternion.Euler(pitch, 0f, lean);
        }

        /// <summary>Cheers behind the wheel.</summary>
        public void Cheer(float seconds)
        {
            if (!driver) return;
            driver.Shot("cheer", seconds);
            if (driver.TryGetComponent<DriverPose>(out var pose)) pose.free = seconds;
        }

        /// <summary>The driver sits: base humans with their driving animation, all others through <see cref="DriverPose"/>.</summary>
        public void Board(Seat who, float scale, float height, float back, bool own = true)
        {
            if (SmallDriver.On) { rider = SmallDriver.Create(this, who.Color); return; }
            driver = Figure.Spawn(who.figureId, who.slot, seat);
            rider = driver.gameObject;
            driver.transform.localScale = Vector3.one * scale;
            driver.transform.localPosition = new Vector3(0f, height, back);
            if (System.Array.IndexOf(Figure.BaseIds, who.figureId) < 0) DriverPose.Seat(driver, body, hips, hand, foot);
            driver.Loop("drive", 0f);
            Seated(driver, own);
            driver.Changed += () => Seated(driver, own);
            if (own) return;
            foreach (var r in driver.GetComponentsInChildren<Renderer>())
            {
                var with = r.sharedMaterials;
                if (with.Length > 1) contours.Add((r, with, new[] { with[0] }));
            }
        }

        static void Seated(Figure driver, bool own)
        {
            // The hull already throws the shadow; the face of the others is never seen up close.
            foreach (var r in driver.GetComponentsInChildren<Renderer>()) { r.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off; if (!own && r.name.StartsWith("Eyebrows")) r.enabled = false; }
            // Whoever is behind the camera is neither posed nor skinned. The bounds hold every seated and cheering pose.
            foreach (var r in driver.GetComponentsInChildren<SkinnedMeshRenderer>(true))
            {
                var root = r.rootBone ? r.rootBone : r.transform;
                r.updateWhenOffscreen = false;
                r.localBounds = new Bounds(root.InverseTransformPoint(driver.transform.position + Vector3.up * 0.7f), Vector3.one * (3f / Mathf.Max(1e-4f, root.lossyScale.x)));
            }
            if (driver.animator) driver.animator.cullingMode = AnimatorCullingMode.CullUpdateTransforms;
            if (driver.legacy) driver.legacy.cullingType = AnimationCullingType.BasedOnRenderers;
        }

        readonly System.Collections.Generic.List<(Renderer r, Material[] with, Material[] without)> contours = new();
        bool near = true;
        /// <summary>Far drivers are drawn without their ink contour (half the triangles, no visible difference).</summary>
        public void Near(bool on)
        {
            if (near == on) return;
            near = on;
            foreach (var c in contours) if (c.r) c.r.sharedMaterials = on ? c.with : c.without;
        }
    }
}
