namespace ProjectInfinity.Game
{
    /// <summary>Deterministic RNG for lockstep / action-log replay (replaces Math.random).</summary>
    public sealed class SeededRng
    {
        uint _state;

        public SeededRng(uint seed)
        {
            _state = seed == 0 ? 0xA341316Cu : seed;
        }

        public uint NextUInt()
        {
            // xorshift32
            uint x = _state;
            x ^= x << 13;
            x ^= x >> 17;
            x ^= x << 5;
            _state = x;
            return x;
        }

        public int NextInt(int maxExclusive)
        {
            if (maxExclusive <= 0) return 0;
            return (int)(NextUInt() % (uint)maxExclusive);
        }

        public float NextFloat()
        {
            return (NextUInt() & 0xFFFFFF) / 16777216f;
        }

        public void Shuffle<T>(System.Collections.Generic.IList<T> list)
        {
            for (int i = list.Count - 1; i > 0; i--)
            {
                int j = NextInt(i + 1);
                (list[i], list[j]) = (list[j], list[i]);
            }
        }
    }
}
