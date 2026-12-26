using UnityEngine;
using UnityEngine.Rendering.Universal;

namespace GSG
{
    /// <summary>
    /// Fits the shadow map to what the camera shows. The map has a fixed number of texels, so
    /// spreading it over 55 m in a small arena made the edges coarse. Looking down, it reaches to
    /// the farthest ground on screen; looking along the ground, to <see cref="Far"/>.
    /// </summary>
    public class ShadowReach : MonoBehaviour
    {
        public const float Far = 48f, Near = 16f;
        /// <summary>Steps, so the edges only jump when the view really changes.</summary>
        const float Step = 4f;
        /// <summary>Ground a little below the arena still receives shadows (water, falling figures).</summary>
        const float Below = 2f;

        /// <summary>Distance a game asks for itself (side views with a near backdrop), 0 = from the camera.</summary>
        public static float Fixed;

        UniversalRenderPipelineAsset urp;
        float before;
        int wait;

        void OnEnable()
        {
            Fixed = 0f; wait = 0;
            urp = UniversalRenderPipeline.asset;
            if (!urp) return;
            before = urp.shadowDistance;
            Shader.SetGlobalFloat("_SunTexel", 0.5f / urp.mainLightShadowmapResolution);
        }

        // The pipeline asset outlives the scene (and Play Mode in the editor).
        void OnDisable() { if (urp) urp.shadowDistance = before; }

        void LateUpdate()
        {
            if (!urp || --wait > 0) return;
            wait = 15;
            var cam = Camera.main;
            if (!cam) return;
            float need = Fixed > 0f ? Fixed : Needed(cam.transform.position.y + Below, cam.ViewportPointToRay(new Vector3(0f, 1f, 0f)).direction.y);
            float now = urp.shadowDistance, next = Mathf.Clamp(Mathf.Ceil(need / Step) * Step, Near, Far);
            // Shrinking waits for a clear margin, or a camera near a step would switch back and forth.
            if (next > now || need < now - Step * 1.5f) urp.shadowDistance = next;
        }

        /// <summary>Distance along the top corner of the picture to the ground; a flat view never reaches it.</summary>
        public static float Needed(float height, float down) => down < -0.05f && height > 0f ? Mathf.Min(height / -down, Far) : Far;
    }
}
