using System;
using UnityEngine;
using Object = UnityEngine.Object;

namespace GSG.ConsoleEdition
{
    // The two fighters of the choice page: the real models in fight stance, each drawn by its own camera into a picture for the menu.
    sealed class ConsoleStage : IDisposable
    {
        const int Width = 536, Height = 656; // twice the menu's frame, 1:1 on a 1080p screen
        readonly GameObject root = new("Figurenwahl");
        readonly Transform[] spots = new Transform[2];
        readonly Figure[] figures = new Figure[2];
        readonly string[] ids = new string[2];
        readonly bool[] cheered = new bool[2];
        public readonly RenderTexture[] Pictures = new RenderTexture[2];

        public ConsoleStage()
        {
            // Out of the main camera's sight. The light only exists while the page is open.
            root.transform.position = Vector3.down * 500f;
            var look = root.AddComponent<SceneLook>();
            look.fogStart = 100f; look.fogEnd = 400f;
            look.Apply();
            var sun = new GameObject("Licht").AddComponent<Light>();
            sun.transform.SetParent(root.transform, false);
            sun.transform.rotation = Quaternion.Euler(40f, 28f, 0f);
            sun.type = LightType.Directional;
            sun.color = Palette.Hex("#ffe9c4");
            sun.intensity = 1.25f;
            sun.shadows = LightShadows.Soft;
            for (int i = 0; i < 2; i++)
            {
                var spot = spots[i] = new GameObject("Platz " + i).transform;
                spot.SetParent(root.transform, false);
                spot.localPosition = Vector3.right * (i * 30f);
                Kit.Cyl(spot, Palette.KombatPlum, Vector3.down * 0.05f, 0.62f, 0.1f, 0f);
                var color = Palette.Player(i);
                Kit.Part(spot, "Spielerring", Kit.Torus(0.62f, 0.035f), Kit.Toon(color, 0f, 0f, color * 0.6f), Vector3.zero, null, false);
                var picture = Pictures[i] = new RenderTexture(Width, Height, 24) { antiAliasing = 4 };
                var cam = new GameObject("Kamera").AddComponent<Camera>();
                cam.transform.SetParent(spot, false);
                cam.transform.localPosition = new Vector3(0f, 1.25f, -5.2f);
                cam.transform.localRotation = Quaternion.Euler(4f, 0f, 0f);
                cam.fieldOfView = 23.5f;
                cam.clearFlags = CameraClearFlags.SolidColor;
                cam.backgroundColor = Color.clear;
                cam.allowHDR = false; // keeps the picture's alpha
                cam.farClipPlane = 20f;
                cam.targetTexture = picture;
            }
        }

        public void Show(ConsoleFlow flow)
        {
            for (int i = 0; i < 2; i++)
            {
                if (ids[i] != flow.FigureId(i)) Enter(i, ids[i] = flow.FigureId(i));
                bool chosen = flow.Chosen(i);
                if (chosen && !cheered[i] && !Fx.Reduced && figures[i]) figures[i].Shot("k_cheer", 1.2f);
                cheered[i] = chosen;
                if (figures[i]) figures[i].Tick(Vector3.zero, Time.deltaTime);
            }
        }

        void Enter(int i, string id)
        {
            if (figures[i]) Object.Destroy(figures[i].gameObject);
            var figure = figures[i] = Figure.Spawn(id, i, spots[i]);
            // Three-quarter view towards the opponent, unscaled as in the arena.
            figure.transform.localRotation = Quaternion.Euler(0f, i == 0 ? 138f : 222f, 0f);
            // No base human in between: a forge figure appears once its file is loaded.
            figure.SetVisible(false);
            if (LabFigures.Known(id)) LabFigures.Request(id, loaded => { if (figure && loaded) Stand(figure); });
            else Stand(figure);
        }

        static void Stand(Figure figure)
        {
            figure.SetVisible(true);
            figure.Loop("k_fightIdle", 0f);
        }

        public void Dispose()
        {
            Object.Destroy(root);
            foreach (var picture in Pictures) { picture.Release(); Object.Destroy(picture); }
        }
    }
}
