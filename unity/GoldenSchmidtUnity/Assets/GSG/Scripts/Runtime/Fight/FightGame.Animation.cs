using UnityEngine;
using Math = System.Math;

namespace GSG.Fight
{
    public partial class FightGame
    {
        static void ResetPose(View v, Brawler b)
        {
            v.yaw = b.face * 115f; v.spin = 0;
            v.lastAct = ""; v.lastActAt = -1; v.lastHitUntil = 0; v.linked = false;
            v.wasGround = b.ground >= 0; v.airJumps = b.airJumps;
            v.blockedAt = v.reactAt = v.contactAt = v.takeOff = v.landing = -10000;
            v.stopUntil = -1; v.swing = null; v.aim = 0;
            v.figure.Resume(); v.blend.Cancel(); v.blend.ClearContact();
        }

        static Vector3 ClimbPosition(Brawler b, double now)
        {
            // The rules keep the invulnerable fighter on the ledge until the climb ends.
            float t = b.act == "climb" ? Mathf.Clamp01((float)((now - b.actAt) / FightSim.Moves["climb"].ms)) : 0;
            float top = (float)FightSim.StageTop;
            float foot = (float)(b.ledge < 0 ? FightSim.StageX0 + .6 : FightSim.StageX1 - .6);
            return W(Mathf.SmoothStep((float)b.x, foot, (t - .25f) / .75f), Half + Mathf.SmoothStep((float)b.y, top, t / .8f));
        }

        static void HitPose(View v, Brawler b, double now, bool heavy, string move)
        {
            // The simulation already gave the victim vertical velocity. Use the stance before contact.
            v.reaction = !v.wasGround ? "k_airHit" : heavy ? "k_hit"
                : move is "up" or "airUp" or "kickHigh" or "rakete" or "sUp" or "sAirUp" or "sHigh" or "sSprung" or "fUp" or "fAirUp" or "fHigh" or "fHaken" ? "k_hitHead" : "k_hitLight";
            v.lastHitUntil = b.hitUntil;
            v.reactAt = now;
            v.takeOff = v.landing = -10000;
        }

        void ContactPose(int target, int by, string cls, string move)
        {
            var v = views[target]; var b = sim.players[target];
            v.blend.Cancel(); v.blend.ClearContact(); v.swing = null;
            // The first frames of the reaction start at guard. Show the initial recoil during hit stop.
            switch (cls)
            {
                case "block":
                    v.blockedAt = sim.time;
                    v.figure.Sample(b.act == "blockLow" || v.lastAct == "blockLow" ? "k_blockLowHit" : "k_blockHit", .14f);
                    break;
                case "parry":
                    v.contactAt = b.actAt;
                    v.figure.Sample("k_parry", Motions["parry"].Peak);
                    break;
                case "break":
                    v.figure.Sample("k_shieldBreak", .1f);
                    break;
                default:
                    HitPose(v, b, sim.time, cls == "heavy", move);
                    v.figure.Sample(v.reaction, .12f);
                    break;
            }

            // A delayed projectile must never rewind a new action. During a trade the hurt pose wins.
            if (by < 0 || by == target || string.IsNullOrEmpty(move) || !Motions.TryGetValue(move, out var motion)
                || FightSim.Moves[move].hits == null) return;
            var striker = views[by]; var attacker = sim.players[by];
            if (attacker.hitUntil > sim.time || (attacker.act != move && striker.lastAct != move)) return;
            striker.blend.Cancel();
            striker.contactAt = attacker.act == move ? attacker.actAt : striker.lastActAt;
            striker.figure.Sample(motion.State, motion.Peak);
            var hit = FightSim.Moves[move].hits[0];
            striker.blend.Contact(move, attacker.face, hit.x, hit.y, 0);
            striker.swing = motion;
            striker.swingWeight = 1;
        }

        void Animate(View v, Brawler b, double now, float dt)
        {
            double age = now - b.actAt;
            bool ground = b.ground >= 0, stunned = sim.time < b.hitUntil;
            Motions.TryGetValue(b.act, out var motion);
            if (b.act != v.lastAct || b.actAt != v.lastActAt)
            {
                v.linked = motion != null && motion.Follows(v.lastAct, b.actAt - v.lastActAt);
                v.blend.Cancel();
                if (b.act != "")
                {
                    if (Hud.DebugInput && v.seat.isPlayer)
                        Debug.Log($"[GSG] Kampf {b.act} → {motion?.clip ?? b.act}");
                    if (motion != null && FightSim.Moves[b.act].hits != null)
                        Sfx.Play(b.act.StartsWith("sword") || b.act.StartsWith("sKling") ? "blade" : FightSim.Moves[b.act].weight == "heavy" ? "heave" : "swing", v.seat.isPlayer ? 1f : .5f);
                    var def = FightSim.Moves[b.act];
                    if (def.rise != null || def.dash != null) Fx.Dust(v.root.position, b.faction == "garde" ? Palette.Door : Smoke(b.faction), 10);
                    if (b.act is "stampfLand" or "sSturzLand" or "fSturzLand") { Fx.Dust(W(b.x, b.y), Palette.IsleSand, 22); Shake(.25f); Sfx.Play(b.act == "fSturzLand" ? "burst" : "smash", .8f, .9f); }
                    if (b.act == "roll" || b.act == "airDodge") Sfx.Play("dive", v.seat.isPlayer ? .8f : .4f, 1.1f);
                    v.yaw = b.face * 115f;
                    if (motion != null && b.actAt != v.contactAt && !trainingPaused)
                        v.blend.Begin(now, motion.BlendAt(age));
                    else if (b.act is "roll" or "charge" or "getup" && !trainingPaused)
                        v.blend.Begin(now, 45);
                }
                v.lastAct = b.act; v.lastActAt = b.actAt;
            }
            if (b.hitUntil > v.lastHitUntil + 1 && stunned) HitPose(v, b, sim.time, b.tumble, "");
            if (ground || b.act != "" || b.ledge != 0) v.takeOff = -10000;
            if (!ground || b.act != "") v.landing = -10000;
            if (ground && !v.wasGround)
            {
                if (!trainingPaused) v.figure.Squash();
                Fx.Dust(W(b.x, b.y), Palette.Paper, 6);
                if (b.act == "" && !stunned) v.landing = now;
            }
            if (!ground && b.ledge == 0 && b.act == "" && !stunned)
            {
                if (b.airJumps < v.airJumps)
                {
                    v.takeOff = now; v.secondJump = true;
                    if (!trainingPaused) v.blend.Begin(now, 45);
                    Fx.Dust(W(b.x, b.y), Palette.Paper, 8);
                    Sfx.Play("jump", v.seat.isPlayer ? .6f : .25f, 1.25f);
                }
                else if (v.wasGround && b.vy > 5)
                {
                    v.takeOff = now; v.secondJump = false;
                    Sfx.Play("jump", v.seat.isPlayer ? .4f : .15f, 1f);
                }
            }
            v.wasGround = ground; v.airJumps = b.airJumps;
            v.swing = null; v.blend.ClearContact();
            if (stunned || trainingPaused) v.blend.Cancel();
            v.blend.Sample(now);
            Pose(v, b, motion, now, age, ground, stunned);
            v.blend.Fist(b.weapon == "" && b.act is not ("sunPulse" or "sunQuake" or "sFontaene" or "fWalze" or "fBall") && sim.winner != b.id);

            float yaw = b.ledge != 0 ? b.face * 75f : b.face * 115f;
            v.yaw = trainingPaused ? yaw : Mathf.MoveTowardsAngle(v.yaw, yaw, 900f * dt);
            bool tumbling = stunned && b.tumble && !ground && !Fx.Reduced;
            v.spin = tumbling ? v.spin - b.face * 620f * dt : ground ? 0f : Mathf.MoveTowardsAngle(v.spin, 0f, 900f * dt);
            v.root.rotation = Quaternion.Euler(0f, 0f, v.spin) * Quaternion.Euler(0f, v.yaw, 0f);
            v.figure.Tick(new Vector3((float)b.vx, 0f, 0f), dt);
            if (tumbling && Random.value < dt * 20f) Fx.Dust(v.root.position, Palette.Paper, 1);
        }

        void Pose(View v, Brawler b, FightMotion motion, double now, double age, bool ground, bool stunned)
        {
            if (sim.winner == b.id && sim.endAt >= 0)
                v.figure.Sample("k_victory", (float)((now - sim.endAt) / CombatClips.All["cheer"].ms));
            else if (stunned)
            {
                double elapsed = now - v.reactAt;
                if (b.tumble && elapsed > 370) v.blend.Loop(trainingPaused ? now : -1, "k_ninjaAir", .1f);
                else v.figure.Sample(v.reaction, CombatClip.Between(.12f, 1, elapsed / Math.Max(1, b.hitUntil - v.reactAt)));
            }
            else if (motion != null)
            {
                // A contact may occur before the midpoint of the window. Never rewind after hit stop.
                if (b.actAt == v.contactAt) age = Math.Max(motion.ContactMs, age);
                v.figure.Sample(motion.State, motion.Phase(age, v.linked));
                var hit = FightSim.Moves[b.act].hits?[0];
                if (hit != null) v.blend.Contact(b.act, b.face, hit.x, hit.y, age - motion.ContactMs);
                if (b.weapon == "sword" && b.act.StartsWith("sword", System.StringComparison.Ordinal))
                {
                    v.swing = motion;
                    v.swingWeight = Mathf.SmoothStep(1, 0, (float)Math.Abs(age - motion.ContactMs) / 120f);
                }
            }
            else if (b.ledge != 0) v.figure.Sample("k_climb", Motions["climb"].Start);
            else if (b.act == "charge") v.figure.Sample("k_charge", (float)(age / FightSim.ChargeMax));
            else if (FightSim.IsGuard(b.act))
            {
                bool low = b.act == "blockLow";
                if (now - v.blockedAt < 260 && v.blockedAt >= b.actAt)
                    v.figure.Sample(low ? "k_blockLowHit" : "k_blockHit", CombatClip.Between(.14f, 1, (now - v.blockedAt) / 260));
                else v.blend.Loop(trainingPaused ? now : -1, low ? "k_blockLow" : "k_blockHigh", .045f);
            }
            else if (b.act == "broken")
            {
                float duration = CombatClips.All["shieldBreak"].ms;
                if (age < duration) v.figure.Sample("k_shieldBreak", Mathf.Max(.1f, (float)age / duration));
                else v.blend.Loop(trainingPaused ? now : -1, "k_dizzy", .08f);
            }
            else if (b.act == "roll") v.figure.Sample("k_roll", (float)(age / FightSim.Moves[b.act].ms));
            else if (b.act == "getup")
            {
                // The simulation enters getup on impact. Fit the bounce and the rise inside its lockout.
                const double settle = 100;
                if (age < settle) v.figure.Sample("k_knockdown", CombatClip.Between(CombatClips.All["knockdown"].ground, 1, age / settle));
                else v.figure.Sample("k_getUp", (float)((age - settle) / (FightSim.Moves[b.act].ms - settle)));
            }
            else if (b.act == "landLag" || ground && now - v.landing < 200)
            {
                var clip = CombatClips.All["land"];
                double t = b.act == "landLag" ? age / FightSim.Moves[b.act].ms : (now - v.landing) / 200;
                v.figure.Sample(clip.State, CombatClip.Between(clip.linkIn, clip.linkOut, t));
            }
            else if (!ground) v.blend.Air(now - v.takeOff, v.secondJump, trainingPaused ? now : -1);
            else if (b.weapon == "" && Math.Abs(b.vx) > .6 && Math.Abs(b.vx) < 3)
                v.blend.Loop(trainingPaused ? now : -1, b.face * b.vx > 0 ? "k_advance" : "k_retreat", .09f);
            else if (Math.Abs(b.vx) > .6)
                v.blend.Loop(trainingPaused ? now : -1, Math.Abs(b.vx) > 5 ? "sprint" : "jog", .09f, Mathf.Clamp((float)Math.Abs(b.vx) / 6f, .7f, 1.4f));
            else v.blend.Loop(trainingPaused ? now : -1, b.weapon switch
            {
                "sword" => "k_swordIdle", "blaster" => "k_pistolIdle", "wand" => "k_spellIdle", _ => "k_fightIdle"
            }, .09f);
        }

        void SetProp(View v, string kind, string act = "", bool hanging = false)
        {
            // Spell and potion clips use the left hand. The common throw winds up with the right.
            bool left = hanging || act != "throw" && (kind is "wand" or "potion" || act == "pickup");
            var hand = left && v.figure.SpellHand ? v.figure.SpellHand : v.figure.Hand;
            if (v.propKind == kind && (v.prop || kind == "") && v.hand == hand) return;
            if (v.prop && v.propKind != kind) { Destroy(v.prop.gameObject); v.prop = null; }
            v.hand = hand; v.propKind = kind;
            if (kind == "" || !hand) return;
            if (!v.prop) v.prop = MakeItem(kind, hand);
            else v.prop.SetParent(hand, false);
            float s = 1f / Mathf.Max(.01f, Mathf.Abs(hand.lossyScale.x));
            v.prop.localScale = Vector3.one * s * (kind == "sword" ? 1f : kind == "blaster" ? .8f : kind == "wand" ? .9f : .5f);
            v.prop.localPosition = Vector3.up * (.055f * s);
        }

        void Aim(View v, Brawler b, FightInput input)
        {
            if (b.act != "shoot") { v.aim = 0; return; }
            if (!b.fired)
            {
                v.aim = FightSim.StickDir(input.x, input.y) switch { 2 => 25, 3 => -25, _ => 0 };
                return;
            }
            // The stick may have been released while the shot is still on screen.
            foreach (var shot in sim.shots)
                if (shot.owner == b.id && shot.kind == "bullet" && shot.born >= b.actAt)
                    v.aim = Mathf.Atan2((float)shot.vy, Mathf.Abs((float)shot.vx)) * Mathf.Rad2Deg;
        }

        void LateUpdate()
        {
            for (int i = 0; i < views.Count; i++)
            {
                var v = views[i];
                if (!v.shown) continue;
                v.blend.Apply();
                var b = sim.players[i];
                if (b.ledge != 0)
                {
                    float edge = (float)(b.ledge < 0 ? FightSim.StageX0 : FightSim.StageX1);
                    float lifted = (v.body.position.y - (float)b.y) / .55f;
                    v.blend.Hang(edge, (float)FightSim.StageTop, Mathf.SmoothStep(1, 0, lifted));
                }
                if (v.prop && v.hand) Grip(v, b);
            }
        }

        static void Grip(View v, Brawler b)
        {
            // Both rigs share the hand's Y axis, but their wrists differ by a quarter turn.
            var forward = Vector3.right * b.face;
            if (v.propKind == "blaster")
            {
                var pitch = Quaternion.AngleAxis(v.aim * b.face, Vector3.forward);
                if (v.aim != 0 && b.act == "shoot") v.blend.Aim(pitch);
                v.prop.rotation = Quaternion.LookRotation(pitch * forward, Vector3.up);
                return;
            }
            Vector3 axis = Vector3.up;
            if (v.propKind == "sword")
            {
                axis = (v.hand.up + Vector3.up * 1.15f).normalized;
                if (v.swing != null)
                {
                    var hit = FightSim.Moves[v.swing.act].hits[0];
                    var reach = v.body.position + W(b.face * hit.x, hit.y) - v.hand.position;
                    if (v.swing.act != "swordAirDown" && v.swing.act != "swordUp")
                        reach.x = b.face * Mathf.Max(.45f, b.face * reach.x);
                    axis = Vector3.Slerp(axis, reach.normalized, v.swingWeight);
                }
            }
            else if (v.propKind == "wand")
                axis = b.act == "spell" ? v.hand.up : (Vector3.up + .4f * forward).normalized;
            else if (v.propKind == "potion" && b.act == "drink")
                axis = (v.body.position + Vector3.up * 1.65f - v.hand.position).normalized;
            v.prop.rotation = Quaternion.FromToRotation(Vector3.up, axis);
        }
    }
}
