using UnityEngine;

namespace GSG
{
    /// <summary>
    /// A scene in the numbers of the web view: right-handed, the winner at the origin looking along +z, the loser ahead,
    /// the camera on the -x side. Places and turns are computed in those numbers and leave through here, so nothing is
    /// drawn mirrored whichever way the winner faces. <see cref="at"/> carries the solid things (no scale).
    /// </summary>
    public sealed class WebSpace
    {
        public readonly Transform at;
        public WebSpace(string name) => at = new GameObject(name).transform;

        public static Vector3 Flip(Vector3 p) => new(-p.x, p.y, p.z);
        public static Quaternion Flip(Quaternion q) => new(q.x, -q.y, -q.z, q.w);

        /// <summary>Origin at x on the ground, +z towards `face`.</summary>
        public void Place(float x, int face) => at.SetPositionAndRotation(new Vector3(x, 0f, 0f), Quaternion.Euler(0f, face * 90f, 0f));

        public Vector3 World(Vector3 p) => at.TransformPoint(Flip(p));
        public Vector3 Way(Vector3 v) => at.TransformDirection(Flip(v));
        public Quaternion World(Quaternion q) => at.rotation * Flip(q);
        public Vector3 Back(Vector3 world) => Flip(at.InverseTransformPoint(world));
        public Vector3 BackWay(Vector3 world) => Flip(at.InverseTransformDirection(world));
        public Matrix4x4 Matrix(Vector3 p, Quaternion q, Vector3 s) => Matrix4x4.TRS(World(p), World(q), s);

        /// <summary>Places a child of <see cref="at"/>, or of one placed like this.</summary>
        public static void Put(Transform child, Vector3 p, Quaternion q, Vector3 scale)
        {
            child.localPosition = Flip(p); child.localRotation = Flip(q); child.localScale = scale;
        }
        public static void Put(Transform child, Vector3 p) => child.localPosition = Flip(p);

        /// <summary>Turned around x, then y, then z of the turned thing (radians), the web view's default order.</summary>
        public static Quaternion Turn(float x, float y, float z) => About(x, Vector3.right) * About(y, Vector3.up) * About(z, Vector3.forward);
        public static Quaternion TurnYXZ(float x, float y, float z) => About(y, Vector3.up) * About(x, Vector3.right) * About(z, Vector3.forward);
        public static Quaternion About(float angle, Vector3 axis) => Quaternion.AngleAxis(angle * Mathf.Rad2Deg, axis);
    }
}
