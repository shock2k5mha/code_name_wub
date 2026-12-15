namespace ProjectInfinity.Game
{
    /// <summary>
    /// Action names mirror web/src/lib/game/engine.ts so Unity and the hub share a contract.
    /// Full reducer port comes next; this is the wire/schema surface.
    /// </summary>
    public enum GameActionType
    {
        Mulligan,
        Keep,
        Continue,
        Play,
        Commit,
        FailCheck,
        Pass,
        Enhance,
        Stun,
        SpendMomentum,
        Blitz,
        Response,
        Block,
        SkipBlock,
        EndCombat,
    }

    [System.Serializable]
    public class GameAction
    {
        public GameActionType type;
        public string seat;       // "first" | "second"
        public string cardId;     // optional
        public int[] indices;     // mulligan / multi-select
        public string targetId;   // optional
        public int amount;        // momentum spend, etc.
    }
}
