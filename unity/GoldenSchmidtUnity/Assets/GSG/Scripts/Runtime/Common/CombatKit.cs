using System;
using System.Collections.Generic;
using System.Linq;

namespace GSG
{
    /// <summary>
    /// Building blocks of both fighting games, ported by hand from shared/matches/combat (input.ts,
    /// contact.ts): press buffer size, stick directions of the profiles „Plattform“ and „Duell“, half-open
    /// frame windows and the order by id. FightSim and KombatSim use them; the parity programs in
    /// scripts/unity-fight-sim-test and scripts/unity-kombat-sim-test compile this file with them.
    /// </summary>
    public static class CombatKit
    {
        // A training frame may blend only adjacent steps. Never sweep across a reset, a
        // skipped step or a discontinuity such as a respawn, throw or teleport.
        public static bool TrainingBlend(double elapsedMs, double stepMs, double dx, double dy)
            => elapsedMs == stepMs && dx * dx + dy * dy < 1.5 * 1.5;

        public static double TrainingPosition(double previous, double current, float fraction, bool paused)
            => paused ? current : previous + (current - previous) * fraction;

        /// <summary>At most this many presses wait per fighter (PRESS_MAX).</summary>
        public const int PressMax = 3;

        /// <summary>Profile „Plattform“ (platformDir): 0 neutral, 1 side, 2 up, 3 down; stick y points down as on the devices.</summary>
        public static int PlatformDir(double x, double y)
        {
            if (x * x + y * y < .35 * .35) return 0;
            if (Math.Abs(x) > Math.Abs(y)) return 1;
            return y < 0 ? 2 : 3;
        }

        /// <summary>Upward diagonal of profile „Plattform“ (platformHigh, high kick): at least 0.5 deflection between 35° and 55°.</summary>
        public static bool PlatformHigh(double x, double y)
        {
            double up = -y, ax = Math.Abs(x);
            return x * x + y * y >= .5 * .5 && up >= ax * .7002 && up <= ax * 1.4281;
        }

        /// <summary>Profile „Duell“ (duelDir): relative to the facing, 1 forward, 2 back, 3 down, 4 up; a light touch is neutral.</summary>
        public static int DuelDir(double x, double y, int face)
        {
            if (Math.Abs(y) >= Math.Abs(x)) return y > .5 ? 3 : y < -.5 ? 4 : 0;
            return x * face > .5 ? 1 : x * face < -.5 ? 2 : 0;
        }

        /// <summary>A tap without a direction still takes a direction let go at most this many ms earlier (AIM_MEMORY).</summary>
        public const double AimMemoryMs = 100;

        /// <summary>The last direction of one thumb; <c>at</c> is when it was let go (input.ts: trackAim, aimAtTap).</summary>
        public sealed class AimMemory
        {
            public double x, y, at = double.NegativeInfinity; public bool held;

            /// <summary>Follows the stick: a direction is kept while held, letting go notes the time.</summary>
            public void Track(double sx, double sy, double now)
            {
                if (DuelDir(sx, sy, 1) != 0) { x = sx; y = sy; held = true; }
                else if (held) { held = false; at = now; }
            }

            /// <summary>The stick a tap carries: its own direction, else one let go at most AimMemoryMs before.</summary>
            public (double x, double y) AtTap(double sx, double sy, double now)
                => DuelDir(sx, sy, 1) != 0 || held || now - at > AimMemoryMs ? (sx, sy) : (x, y);
        }

        /// <summary>Double tap of a side: longest first tap, longest gap, deflection below which a side counts as let go (TAP_HOLD, TAP_GAP, TAP_RELEASE).</summary>
        public const double TapHoldMs = 220, TapGapMs = 250, TapRelease = .35;

        /// <summary>The taps of one thumb to the sides (input.ts: trackSideTap, clearSideTap).</summary>
        public sealed class SideTap
        {
            int side, tapped; double since = double.NegativeInfinity, let = double.NegativeInfinity;

            /// <summary>An action button or a lost thumb: the next tap is a first one again.</summary>
            public void Clear() { tapped = 0; since = double.NegativeInfinity; }

            /// <summary>Follows the stick: the side (-1 left, 1 right) the moment it is tapped for the second time, otherwise 0.</summary>
            public int Track(double x, double y, double now)
            {
                int dir = DuelDir(x, y, 1), next = dir == 1 ? 1 : dir == 2 ? -1 : 0;
                if (side != 0)
                {
                    if (next == side || (dir == 0 && Math.Abs(x) >= TapRelease)) return 0;
                    tapped = dir == 0 && now - since <= TapHoldMs ? side : 0;
                    let = now; side = 0;
                }
                if (next == 0) { if (dir != 0) tapped = 0; return 0; }
                bool twice = tapped == next && now - let <= TapGapMs;
                // The second tap is used up: a third one starts over.
                side = next; since = twice ? double.NegativeInfinity : now; tapped = 0;
                return twice ? next : 0;
            }
        }

        /// <summary>Frame windows are half open: active from <paramref name="from"/> up to, not including, <paramref name="to"/> (inWindow).</summary>
        public static bool InWindow(double t, double from, double to) => t >= from && t < to;

        /// <summary>Indices in the order of everything within a sub-step: by id, compared ordinally like JavaScript strings (byId).</summary>
        public static int[] IdOrder(IReadOnlyList<string> ids) => Enumerable.Range(0, ids.Count).OrderBy(i => ids[i], StringComparer.Ordinal).ToArray();
    }
}
