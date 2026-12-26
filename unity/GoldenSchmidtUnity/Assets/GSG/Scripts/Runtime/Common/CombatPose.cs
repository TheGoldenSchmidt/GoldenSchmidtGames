using System.Linq;
using UnityEngine;

namespace GSG
{
    /// <summary>
    /// Animator.Play samples an exact move phase, but cuts straight to it. Save the pose actually on
    /// screen when the move changes, then blend into the moving target after animation evaluation.
    /// No second animation clock, extra Animator states or frame-by-frame allocations.
    /// </summary>
    sealed class CombatPose
    {
        readonly Figure figure;
        readonly Transform[] bones;
        readonly Quaternion[] rotations;
        readonly Transform hips, spine, armL, armR, thighL, thighR, toesL, toesR;
        readonly bool shortReach;
        // Aiming is additive. Keep the unmodified rotations so a stopped animator cannot accumulate it.
        readonly (Transform bone, Quaternion rotation)[] adjusted = new (Transform, Quaternion)[2];
        int adjustmentCount;
        Transform pivot, tip;
        Vector3 target;
        float turn, armTurn, influence;
        readonly SkinnedMeshRenderer fist;
        readonly int fistIndex;
        readonly float fistWeight;
        Vector3 position;
        double start, duration;
        float weight = 1;

        public CombatPose(Figure figure, string id)
        {
            this.figure = figure;
            fist = figure.GetComponentsInChildren<SkinnedMeshRenderer>(true)
                .FirstOrDefault(r => r.sharedMesh && r.sharedMesh.GetBlendShapeIndex("Fist_R") >= 0);
            if (fist)
            {
                fistIndex = fist.sharedMesh.GetBlendShapeIndex("Fist_R");
                // glTFast can import a full-strength morph at 1 instead of the usual 100.
                fistWeight = fist.sharedMesh.GetBlendShapeFrameWeight(fistIndex, 0);
            }
            hips = figure.GetComponentsInChildren<Transform>(true).FirstOrDefault(t => t.name == "Hips" || t.name == "pelvis");
            if (!hips) return;
            bones = hips.GetComponentsInChildren<Transform>(true);
            rotations = new Quaternion[bones.Length];
            shortReach = id is "rig_max" or "lab_max_forge" or "lab_kroesus";
            spine = Find("spine_01", "Spine");
            armL = Find("upperarm_l", "UpperArmL"); armR = Find("upperarm_r", "UpperArmR");
            thighL = Find("thigh_l", "UpperLegL"); thighR = Find("thigh_r", "UpperLegR");
            toesL = Find("ball_l", "ToesL"); toesR = Find("ball_r", "ToesR");
            Transform Find(string kit, string own) => bones.FirstOrDefault(b => b.name == kit || b.name == own);
        }

        // Paused training still receives individual steps. A zero-speed cross-fade would leave
        // the fighter stuck in the previous state. Sample the loop at the requested step instead.
        public void Loop(double time, string state, float fade = .1f, float speed = 1f)
        {
            if (time < 0) { figure.Loop(state, fade, speed); return; }
            float ms = CombatClips.ByState.TryGetValue(state, out var clip) ? clip.ms : 1000;
            figure.Sample(state, Mathf.Repeat((float)time * speed / ms, 1));
        }

        // The airborne jump skips the crouch on the floor. Frames 3–10 of NinjaJump_Start
        // draw up the legs. The remaining frames would hold the same pose for another 630 ms.
        public void Air(double elapsed, bool second, double loopTime)
        {
            if (elapsed < 0 || elapsed >= 210) Loop(loopTime, "air", .08f);
            else if (second) figure.Sample("k_ninjaStart", CombatClip.Between(3f / 29, 10f / 29, elapsed / 210));
            else figure.Sample("k_jumpStart", (float)(elapsed / 210));
        }

        public void Fist(bool closed)
        {
            if (fist) fist.SetBlendShapeWeight(fistIndex, closed ? fistWeight : 0f);
        }

        public void Begin(double now, double ms)
        {
            Cancel();
            if (!hips || ms <= 0) return;
            // Show some motion even on the first frame. At low frame rates the next one may already hit.
            start = now - Mathf.Min(20, Time.deltaTime * 500);
            duration = ms;
            position = hips.localPosition;
            for (int i = 0; i < bones.Length; i++) rotations[i] = bones[i].localRotation;
        }

        public void Sample(double now)
        {
            if (duration <= 0) return;
            weight = Mathf.SmoothStep(0, 1, (float)((now - start) / duration));
            if (weight >= 1) Cancel();
        }

        public void Cancel() { duration = 0; weight = 1; }

        // Centre the striking limb on the fight plane near impact. The shorter limbs of Max can
        // otherwise stop just outside the active circle. Never move the player or the supporting leg.
        public void Contact(string act, int face, double x, double y, double offsetMs)
        {
            influence = Mathf.SmoothStep(1, 0, (float)System.Math.Abs(offsetMs) / 120f);
            if (influence <= 0) return;
            tip = null; armTurn = 0;
            switch (act)
            {
                case "kickHigh" when shortReach: pivot = thighL; tip = toesL; break;
                case "gBT" or "fHigh" when shortReach: pivot = thighR; tip = toesR; break;
                case "gFS" when shortReach: pivot = armR; tip = figure.Hand; break;
                case "airDown": pivot = hips; turn = -21 * face; break;
                // The raised right fist must reach the circle on both sides of the stage.
                case "rakete": pivot = spine; turn = -18 * face; armTurn = -20 * face; break;
                case "sS3": pivot = spine; turn = -4 * face; break;
                default: influence = 0; return;
            }
            target = new Vector3((float)x * face, (float)y, 0);
        }

        public void ClearContact() => influence = 0;

        public void Restore()
        {
            while (adjustmentCount > 0)
            {
                var (bone, rotation) = adjusted[--adjustmentCount];
                if (bone) bone.localRotation = rotation;
            }
        }

        void Rotate(Transform bone, Quaternion delta)
        {
            adjusted[adjustmentCount++] = (bone, bone.localRotation);
            bone.rotation = delta * bone.rotation;
        }

        // The hand remains at the ledge while the existing climb clip starts pulling up.
        public void Hang(float edge, float top, float amount)
        {
            if (amount <= 0 || !armR || !figure.Hand || influence > 0) return;
            var grip = new Vector3(edge, top - .04f, armR.position.z);
            var delta = Quaternion.FromToRotation(figure.Hand.position - armR.position, grip - armR.position);
            Rotate(armR, Quaternion.Slerp(Quaternion.identity, delta, amount));
        }

        public void Aim(Quaternion pitch)
        {
            if (!armL || !armR || influence > 0) return;
            Rotate(armL, pitch); Rotate(armR, pitch);
        }

        public void Apply()
        {
            if (!hips) return;
            if (weight < 1) Blend();
            if (influence <= 0 || !pivot) return;
            var direction = figure.transform.position + target - pivot.position;
            direction.z = 0;
            var delta = tip ? Quaternion.FromToRotation(tip.position - pivot.position, direction)
                : Quaternion.AngleAxis(turn, Vector3.forward);
            delta = Quaternion.RotateTowards(Quaternion.identity, delta, 27);
            Rotate(pivot, Quaternion.Slerp(Quaternion.identity, delta, influence));
            if (armTurn != 0 && armR) Rotate(armR, Quaternion.AngleAxis(armTurn * influence, Vector3.forward));
        }

        void Blend()
        {
            hips.localPosition = Vector3.Lerp(position, hips.localPosition, weight);
            for (int i = 0; i < bones.Length; i++)
                bones[i].localRotation = Quaternion.Slerp(rotations[i], bones[i].localRotation, weight);
        }
    }
}
