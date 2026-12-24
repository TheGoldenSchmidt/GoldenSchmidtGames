namespace GSG.Racing
{
    /// <summary>
    /// Two letters for every number of the generator: which try was driven to the finish, and the mark of its shape.
    /// Written by „scripts/unity-race-sim-test -- table“ after every change to generator, parts, physics or bots.
    /// </summary>
    public static partial class TrackTable
    {
        public const string Letters = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";

        public static bool Find(bool kart, int number, out int attempt, out char mark)
        {
            string all = kart ? Kart : Tricky; attempt = 0; mark = ' ';
            if (number < 0 || number * 2 + 1 >= all.Length) return false;
            attempt = Letters.IndexOf(all[number * 2]); mark = all[number * 2 + 1];
            return attempt >= 0;
        }
    }
}
