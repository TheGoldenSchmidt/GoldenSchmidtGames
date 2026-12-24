using UnityEngine;

namespace GSG.Racing
{
    /// <summary>
    /// Seats figures that have no driving animation: hips on the seat, hands on the wheel, feet on the pedals.
    /// Works on the bone names of the own and the admin figures; runs after the animator.
    /// </summary>
    public class DriverPose : MonoBehaviour
    {
        /// <summary>Hips, right rim of the wheel and right pedal, relative to the car body; the left side is mirrored.</summary>
        public Vector3 hips, hand, foot;
        /// <summary>Seconds in which the arms are free to cheer.</summary>
        public float free;
        Transform car, hip;
        readonly Transform[,] limbs = new Transform[4, 3];

        public static void Seat(Figure driver, Transform car, Vector3 hips, Vector3 hand, Vector3 foot)
        {
            var p = driver.gameObject.AddComponent<DriverPose>();
            p.car = car; p.hips = hips; p.hand = hand; p.foot = foot;
        }

        /// <summary>Admin figures arrive a moment later, so the bones are looked up until they are there.</summary>
        bool Find()
        {
            if (hip) return true;
            foreach (var t in GetComponentsInChildren<Transform>())
            {
                if (t.name == "Hips") hip = t;
                for (int i = 0; i < 4; i++)
                {
                    string side = i % 2 == 0 ? "L" : "R";
                    for (int k = 0; k < 3; k++) if (t.name == (i < 2 ? k == 2 ? "Hand" : k == 1 ? "LowerArm" : "UpperArm" : k == 2 ? "Foot" : k == 1 ? "LowerLeg" : "UpperLeg") + side) limbs[i, k] = t;
                }
            }
            return hip;
        }

        void LateUpdate()
        {
            if (!car || !Find()) return;
            free -= Time.deltaTime;
            transform.position += car.TransformPoint(hips) - hip.position;
            for (int i = free > 0f ? 2 : 0; i < 4; i++)
            {
                if (!limbs[i, 0] || !limbs[i, 1] || !limbs[i, 2]) continue;
                // Which side of the car the limb is on decides, not its name: imported rigs may be mirrored.
                float side = Mathf.Sign(car.InverseTransformPoint(limbs[i, 0].position).x);
                var to = i < 2 ? hand : foot; to.x *= side;
                Bend(limbs[i, 0], limbs[i, 1], limbs[i, 2], car.TransformPoint(to), car.TransformDirection(i < 2 ? new Vector3(side * 0.7f, -1f, -0.2f) : new Vector3(side * 0.35f, 1f, 0.2f)));
            }
        }

        /// <summary>Two bones reach for a point, the joint between them points towards <paramref name="pole"/>.</summary>
        static void Bend(Transform upper, Transform lower, Transform end, Vector3 to, Vector3 pole)
        {
            Vector3 a = upper.position; float l1 = Vector3.Distance(a, lower.position), l2 = Vector3.Distance(lower.position, end.position);
            var dir = to - a; float d = Mathf.Clamp(dir.magnitude, Mathf.Abs(l1 - l2) + 0.001f, l1 + l2 - 0.001f); dir.Normalize();
            pole = Vector3.ProjectOnPlane(pole, dir).normalized;
            float cos = Mathf.Clamp((l1 * l1 + d * d - l2 * l2) / (2f * l1 * d), -1f, 1f);
            var joint = a + dir * (l1 * cos) + pole * (l1 * Mathf.Sqrt(1f - cos * cos));
            upper.rotation = Quaternion.FromToRotation(lower.position - a, joint - a) * upper.rotation;
            lower.rotation = Quaternion.FromToRotation(end.position - lower.position, a + dir * d - lower.position) * lower.rotation;
        }
    }
}
