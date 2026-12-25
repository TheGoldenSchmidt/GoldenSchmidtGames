using System;
using System.Collections.Generic;
using System.Text;

namespace GSG
{
    /// <summary>
    /// The recordings of all games in one file (built by scripts/assets/build-sounds.mjs, IMA ADPCM). Own format instead
    /// of imported clips: loops stay seamless in the browser and the web app reads the same data.
    /// </summary>
    public sealed class SoundBank
    {
        public sealed class Clip { public string name; public int rate, length, value, index, at; }

        static readonly int[] Steps =
        {
            7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 19, 21, 23, 25, 28, 31, 34, 37, 41, 45, 50, 55, 60, 66, 73, 80, 88, 97, 107, 118, 130, 143, 157, 173, 190, 209, 230, 253, 279, 307, 337, 371,
            408, 449, 494, 544, 598, 658, 724, 796, 876, 963, 1060, 1166, 1282, 1411, 1552, 1707, 1878, 2066, 2272, 2499, 2749, 3024, 3327, 3660, 4026, 4428, 4871, 5358, 5894, 6484, 7132,
            7845, 8630, 9493, 10442, 11487, 12635, 13899, 15289, 16818, 18500, 20350, 22385, 24623, 27086, 29794, 32767
        };
        static readonly int[] Next = { -1, -1, -1, -1, 2, 4, 6, 8 };

        readonly byte[] data;
        /// <summary>All recordings by name; several under one name are variations of the same sound.</summary>
        public readonly Dictionary<string, List<Clip>> clips = new Dictionary<string, List<Clip>>();

        public SoundBank(byte[] data)
        {
            this.data = data;
            if (data.Length < 6 || Encoding.ASCII.GetString(data, 0, 4) != "GSGS") throw new FormatException("Keine Klangbank");
            int count = BitConverter.ToUInt16(data, 4), p = 6; var all = new List<Clip>();
            for (int i = 0; i < count; i++)
            {
                int n = data[p]; var c = new Clip { name = Encoding.ASCII.GetString(data, p + 1, n) }; p += 1 + n;
                c.rate = BitConverter.ToUInt16(data, p); c.length = (int)BitConverter.ToUInt32(data, p + 2); c.value = BitConverter.ToInt16(data, p + 6); c.index = data[p + 8]; p += 9;
                all.Add(c);
                if (!clips.TryGetValue(c.name, out var list)) clips[c.name] = list = new List<Clip>();
                list.Add(c);
            }
            foreach (var c in all) { c.at = p; p += (c.length + 1) / 2; }
            if (p != data.Length) throw new FormatException("Klangbank unvollständig");
        }

        public float[] Decode(Clip c)
        {
            var samples = new float[c.length]; int value = c.value, index = c.index;
            for (int i = 0; i < samples.Length; i++)
            {
                int code = data[c.at + (i >> 1)] >> ((i & 1) * 4) & 15, size = Steps[index], move = size >> 3;
                if ((code & 4) != 0) move += size;
                if ((code & 2) != 0) move += size >> 1;
                if ((code & 1) != 0) move += size >> 2;
                value = Math.Max(-32768, Math.Min(32767, (code & 8) != 0 ? value - move : value + move));
                index = Math.Max(0, Math.Min(88, index + Next[code & 7]));
                samples[i] = value / 32768f;
            }
            return samples;
        }
    }
}
