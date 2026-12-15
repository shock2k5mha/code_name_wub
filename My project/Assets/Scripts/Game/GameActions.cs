namespace ProjectInfinity.Game
{
    /// <summary>Action names mirror web/src/lib/game/engine.ts.</summary>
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
        public string seat;
        public string cardId;
        public string uid;
        public string[] cardUids;
        public string abilityId;
        public string targetId;
        public int amount;
    }
}
