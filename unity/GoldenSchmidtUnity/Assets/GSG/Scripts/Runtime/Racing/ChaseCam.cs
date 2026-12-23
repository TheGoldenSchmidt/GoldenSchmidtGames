using Unity.Cinemachine;
using UnityEngine;

namespace GSG.Racing
{
    /// <summary>
    /// Chase camera of both racing games: it sticks to the plane the vehicle drives on (loops, steep walls) and
    /// swings after it sideways, so drifts show the flank. Several cameras can share the screen (split screen).
    /// </summary>
    public class ChaseCam : MonoBehaviour
    {
        public float distance = 6.4f, height = 2.5f, ahead = 5f, aim = 1.1f, fov = 62f, fovFast = 78f, swing = 5.5f;
        public Camera view;
        CinemachineCamera cam;
        ParticleSystem streaks;
        Vector3 pos, fwd = Vector3.forward, up = Vector3.up, drop;
        float offset, zoom, kick, roll, inside;
        /// <summary>The camera sits behind the wheel; <see cref="Inside"/> says how far it has moved in.</summary>
        public bool cockpit;
        public float Inside => inside;
        public Vector3 seatAt = new(0f, 1.18f, 0.1f);
        bool fresh = true;

        /// <param name="slot">Player on this screen; each gets a camera, a brain and a Cinemachine channel.</param>
        public static ChaseCam Create(int slot = 0, Rect? part = null)
        {
            var main = Camera.main;
            var view = main;
            if (slot > 0)
            {
                view = Instantiate(main.gameObject).GetComponent<Camera>();
                view.name = "Kamera " + (slot + 1); view.tag = "Untagged";
                var ear = view.GetComponent<AudioListener>();
                if (ear) DestroyImmediate(ear);
            }
            if (part.HasValue) view.rect = part.Value;
            var channel = (OutputChannels)(1 << (slot + 1));
            var brain = view.GetComponent<CinemachineBrain>();
            if (!brain) brain = view.gameObject.AddComponent<CinemachineBrain>();
            brain.ChannelMask = channel;
            var rig = new GameObject("Verfolger " + (slot + 1)).AddComponent<ChaseCam>();
            rig.view = view;
            rig.cam = rig.gameObject.AddComponent<CinemachineCamera>();
            rig.cam.OutputChannel = channel;
            var lens = rig.cam.Lens; lens.NearClipPlane = 0.2f; lens.FarClipPlane = 620f; rig.cam.Lens = lens;
            var shake = rig.gameObject.AddComponent<CinemachineImpulseListener>();
            shake.Gain = 1f; shake.UseCameraSpace = true;
            rig.streaks = Streaks(view.transform);
            return rig;
        }

        /// <summary>Wind streaks around the edge of the picture: only at high speed, never in the middle.</summary>
        static ParticleSystem Streaks(Transform view)
        {
            var go = new GameObject("Fahrtwind");
            go.transform.SetParent(view, false);
            go.transform.localPosition = new Vector3(0f, 0f, 26f);
            var ps = go.AddComponent<ParticleSystem>();
            ps.Stop(true, ParticleSystemStopBehavior.StopEmittingAndClear);
            var main = ps.main;
            main.loop = true; main.playOnAwake = true; main.startLifetime = 0.32f; main.startSpeed = 0f; main.startSize = 0.05f;
            main.startColor = new Color(1f, 0.97f, 0.9f, 0.4f); main.simulationSpace = ParticleSystemSimulationSpace.Local; main.maxParticles = 90;
            var emission = ps.emission; emission.rateOverTime = 0f;
            var shape = ps.shape; shape.shapeType = ParticleSystemShapeType.Circle; shape.radius = 9f; shape.radiusThickness = 0.35f; shape.scale = new Vector3(1.5f, 1f, 1f);
            var velocity = ps.velocityOverLifetime; velocity.enabled = true; velocity.space = ParticleSystemSimulationSpace.Local;
            velocity.x = new ParticleSystem.MinMaxCurve(0f); velocity.y = new ParticleSystem.MinMaxCurve(0f); velocity.z = new ParticleSystem.MinMaxCurve(-85f);
            var r = go.GetComponent<ParticleSystemRenderer>();
            r.sharedMaterial = Resources.Load<Material>("GSG/Materials/ParticleSoft");
            r.renderMode = ParticleSystemRenderMode.Stretch; r.velocityScale = 0.05f; r.lengthScale = 1f;
            r.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;
            ps.Play();
            return ps;
        }

        public void Snap() => fresh = true;
        /// <summary>A short pull back of the lens on a boost.</summary>
        public void Kick(float strength) => kick = Mathf.Max(kick, Fx.Reduced ? strength * 0.3f : strength);

        /// <summary>
        /// Follows one drawn frame. <paramref name="way"/> is the direction of travel, <paramref name="fast"/> 0…1 the speed feeling.
        /// </summary>
        public void Follow(Vector3 target, Vector3 way, Vector3 surface, float fast, bool airborne, float dt, Vector3? front = null)
        {
            var nose = front ?? way;
            way = Vector3.ProjectOnPlane(way, surface).normalized;
            if (way.sqrMagnitude < 0.5f) way = Vector3.ProjectOnPlane(fwd, surface).normalized;
            if (fresh) { up = surface; fwd = way; offset = 0f; drop = Vector3.zero; zoom = fast; pos = target; fresh = false; }
            up = Vector3.Slerp(up, surface, 1f - Mathf.Exp(-(airborne ? 3.5f : Vector3.Angle(up, surface) > 14f ? 18f : 9f) * dt)).normalized;
            // Turning is caught up with softly, pitching (loop) at once.
            var before = Vector3.ProjectOnPlane(fwd, up).normalized; var now = Vector3.ProjectOnPlane(way, up).normalized;
            offset = Mathf.Clamp(offset - Vector3.SignedAngle(before, now, up), -70f, 70f) * Mathf.Exp(-swing * dt);
            fwd = way;
            zoom = Mathf.Lerp(zoom, fast, 1f - Mathf.Exp(-3.5f * dt));
            kick = Mathf.MoveTowards(kick, 0f, dt * 1.3f);
            // Bumps of the road reach the camera softened.
            drop = Vector3.ClampMagnitude(drop + (target - pos) , 0.5f); drop = Vector3.Lerp(drop, Vector3.zero, 1f - Mathf.Exp(-60f * dt)); pos = target;
            var dir = Quaternion.AngleAxis(offset, up) * now;
            roll = Mathf.Lerp(roll, Fx.Reduced ? 0f : Mathf.Clamp(offset * 0.12f, -5f, 5f), 1f - Mathf.Exp(-6f * dt));
            float far = distance + 1.4f * kick;
            transform.position = target - dir * far + up * height;
            transform.rotation = Quaternion.LookRotation(target + dir * ahead + up * aim - transform.position, up) * Quaternion.Euler(0f, 0f, roll);
            float wide = Mathf.Lerp(fov, fovFast, zoom) + 9f * kick;
            inside = Mathf.MoveTowards(inside, cockpit ? 1f : 0f, dt * 3.6f);
            if (inside > 0f)
            {
                // Behind the wheel: fixed to the vehicle, but it still looks a little into the turn.
                float t = Ease.InOutSine(inside); var hull = Quaternion.LookRotation(nose, surface);
                var eye = target + hull * seatAt; var view = Quaternion.Slerp(hull, Quaternion.LookRotation(way, surface), 0.55f) * Quaternion.Euler(4f, 0f, 0f);
                transform.SetPositionAndRotation(Vector3.Lerp(transform.position, eye, t), Quaternion.Slerp(transform.rotation, view, t));
                wide = Mathf.Lerp(wide, Mathf.Lerp(74f, 92f, zoom) + 6f * kick, t);
            }
            var lens = cam.Lens; lens.FieldOfView = wide; cam.Lens = lens;
            var emission = streaks.emission; emission.rateOverTime = Fx.Reduced ? 0f : 130f * Mathf.Clamp01((zoom - 0.62f) / 0.38f + kick * 0.8f);
        }

        /// <summary>After the finish: swings from behind to the front of the vehicle and stays there while it rolls on.</summary>
        public void Circle(Vector3 target, Vector3 way, float since, float dt)
        {
            way = Vector3.ProjectOnPlane(way, Vector3.up).normalized; var from = Vector3.ProjectOnPlane(fwd, Vector3.up).normalized;
            fwd = Vector3.Slerp(from, way, 1f - Mathf.Exp(-4f * dt)); up = Vector3.up; offset = 0f; pos = target;
            float turn = Mathf.SmoothStep(0f, 1f, since / 3.6f), look = 1f - Mathf.SmoothStep(0f, 1f, since / 1.2f);
            zoom = Mathf.Lerp(zoom, 0f, 1f - Mathf.Exp(-3f * dt)); kick = 0f; roll = 0f;
            transform.position = target + Quaternion.AngleAxis(180f + 145f * turn, up) * fwd * distance + up * Mathf.Lerp(height, height * 0.62f, turn);
            transform.rotation = Quaternion.LookRotation(target + fwd * (ahead * look) + up * Mathf.Lerp(aim * 0.8f, aim, look) - transform.position);
            inside = 0f;
            var lens = cam.Lens; lens.FieldOfView = Mathf.Lerp(Mathf.Lerp(fov, fovFast, zoom), fov * 0.86f, turn); cam.Lens = lens;
            var emission = streaks.emission; emission.rateOverTime = 0f;
        }
    }
}
