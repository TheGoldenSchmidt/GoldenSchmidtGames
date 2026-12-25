using UnityEngine;

namespace GSG.Racing
{
    /// <summary>
    /// A small helmeted driver of about 250 triangles in one mesh, without skeleton and animation. It takes
    /// everyone's seat, so the same race can be driven with and without figures to compare how warm the phone
    /// gets. Developers and admins choose it on the title card (<c>?fahrer=wahl</c>); no figure of the app.
    /// </summary>
    public static class SmallDriver
    {
        const string Key = "gsg.fahrer.klein";
        static string Link => AppLink.Param("fahrer");

        /// <summary>The title card offers the choice.</summary>
        public static bool Offered => !MatchBridge.Online && Link == "wahl";
        /// <summary><c>?fahrer=klein</c> always seats it (measurements), otherwise the choice of the title card counts.</summary>
        public static bool On => !MatchBridge.Online && (Link == "klein" || (Offered && PlayerPrefs.GetInt(Key, 0) == 1));

        public static void Choose(bool small) { PlayerPrefs.SetInt(Key, small ? 1 : 0); PlayerPrefs.Save(); }

        /// <summary>Sits on the hips of the car, holds its wheel and reaches its pedals.</summary>
        public static GameObject Create(RaceVehicle car, Color color)
        {
            var bag = new MeshBag();
            Vector3 hips = car.hips, neck = hips + new Vector3(0f, 0.32f, -0.02f), head = neck + new Vector3(0f, 0.17f, 0.02f);
            Color dark = Color.Lerp(color, Palette.Ink, 0.45f);
            bag.Prism(hips + new Vector3(0f, -0.06f, 0f), 0.17f, 0.12f, 0.4f, 8, color, dark);
            bag.Loft(new[] { Ring(head, -0.17f, 0.11f), Ring(head, -0.06f, 0.185f), Ring(head, 0.08f, 0.175f), Ring(head, 0.185f, 0.08f) }, new[] { color });
            bag.Box(head + new Vector3(0f, 0.005f, 0.135f), new Vector3(0.24f, 0.1f, 0.1f), Palette.Ink);
            bag.Box(head + new Vector3(0f, 0.12f, -0.01f), new Vector3(0.05f, 0.15f, 0.3f), Palette.Gold);
            foreach (float s in new[] { -1f, 1f })
            {
                Vector3 hand = Side(car.hand, s), foot = Side(car.foot, s);
                Limb(bag, neck + new Vector3(s * 0.13f, -0.06f, 0f), hand, 0.075f, color);
                bag.Box(hand, Vector3.one * 0.1f, Palette.Paper);
                Limb(bag, hips + new Vector3(s * 0.09f, 0f, 0.05f), foot, 0.1f, dark);
                bag.Box(foot + new Vector3(0f, 0f, 0.03f), new Vector3(0.1f, 0.09f, 0.17f), Palette.Ink);
            }
            return bag.Build(car.body, "Kleiner Fahrer", null, false, true);
        }

        static Vector3 Side(Vector3 right, float s) => new Vector3(right.x * s, right.y, right.z);
        static void Limb(MeshBag bag, Vector3 from, Vector3 to, float thick, Color color) => bag.Box((from + to) / 2f, new Vector3(thick, thick, (to - from).magnitude), color, Quaternion.LookRotation(to - from));
        static Vector3[] Ring(Vector3 middle, float height, float radius)
        {
            var ring = new Vector3[8];
            for (int i = 0; i < ring.Length; i++) { float a = (i + 0.5f) * Mathf.PI / 4f; ring[i] = middle + new Vector3(Mathf.Cos(a) * radius, height, Mathf.Sin(a) * radius); }
            return ring;
        }
    }
}
