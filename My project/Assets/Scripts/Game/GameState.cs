using System;
using System.Collections.Generic;
using ProjectInfinity.Cards;

namespace ProjectInfinity.Game
{
    public enum Seat : byte { First = 0, Second = 1 }

    public enum Step
    {
        Mulligan,
        Ready,
        Draw,
        Combat,
        Response,
        Blitz,
        Enhance,
        Block,
        End,
        Over,
    }

    [Serializable]
    public class CardInstance
    {
        public string uid;
        public string cardId;
        public bool committed;
        public bool stunned;
        public bool dealtDamage;
        public int speedMod;
        public int damageMod;
    }

    [Serializable]
    public class PlayerState
    {
        public string name;
        public string characterId;
        public int health;
        public int maxHealth;
        public int handSize;
        public bool wentFirst;
        public bool openingTurn;
        public bool characterCommitted;
        public List<CardInstance> deck = new();
        public List<CardInstance> hand = new();
        public List<CardInstance> discard = new();
        public List<CardInstance> momentum = new();
        public List<CardInstance> stage = new();
        public List<CardInstance> cardPool = new();
        public List<CardInstance> removed = new();
    }

    [Serializable]
    public class CheckState
    {
        public Seat seat;
        public string cardUid;
        public string kind; // "play" | "block"
        public int difficulty;
        public string checkedUid;
        public int checkValue;
    }

    [Serializable]
    public class GameState
    {
        public PlayerState[] players = new PlayerState[2];
        public Seat active;
        public int turn = 1;
        public Step step;
        public Seat priority;
        public bool passed;
        public uint seed;
        public uint rngState;
        public int nextUid = 1;
        public Seat mulliganSeat;
        public bool firstPlayerMayMulliganAgain;
        public Seat? winner;
        public string attackUid;
        public string blockResult; // "none" | "partial" | "complete"
        public CheckState check;
        public System.Collections.Generic.List<string> usedAbilities = new();
        public int[] nextAttackDamage = new int[2];
        public int[] playCheckMod = new int[2];
        /// <summary>Attack uid that already received a Deflect this sequence.</summary>
        public string deflectedAttackUid;
        public List<string> log = new();
        public List<GameAction> logActions = new();
    }

    public static class MatchFactory
    {
        public struct DeckLoad
        {
            public string name;
            public string characterId;
            public string[] mainCardIds;
        }

        /// <summary>Mirrors web createGame: shuffle decks, draw opening hands, mulligan step.</summary>
        public static GameState CreateGame(DeckLoad first, DeckLoad second, uint seed, Seat? firstSeat = null)
        {
            CardCatalog.EnsureLoaded();
            var rng = new SeededRng(seed);

            Seat starter = firstSeat ?? (rng.NextInt(2) == 0 ? Seat.First : Seat.Second);

            var state = new GameState
            {
                seed = seed,
                active = starter,
                priority = starter,
                mulliganSeat = starter,
                turn = 1,
                step = Step.Mulligan,
                passed = false,
                nextUid = 1,
            };

            state.players[0] = BuildPlayer(first, wentFirst: starter == Seat.First, rng, ref state.nextUid);
            state.players[1] = BuildPlayer(second, wentFirst: starter == Seat.Second, rng, ref state.nextUid);

            GameEngine.DrawUp(state.players[0], rng);
            GameEngine.DrawUp(state.players[1], rng);

            state.rngState = rng.State;
            state.log.Add("Both players draw their opening hands. Mulligan, starting with the first player.");
            return state;
        }

        static PlayerState BuildPlayer(DeckLoad load, bool wentFirst, SeededRng rng, ref int nextUid)
        {
            if (!CardCatalog.TryGet(load.characterId, out var character))
                throw new InvalidOperationException("Unknown character: " + load.characterId);

            var player = new PlayerState
            {
                name = string.IsNullOrEmpty(load.name) ? character.name : load.name,
                characterId = load.characterId,
                handSize = character.hasHandSize ? character.handSize : 6,
                health = character.hasVitality ? character.vitality : 25,
                maxHealth = character.hasVitality ? character.vitality : 25,
                wentFirst = wentFirst,
                openingTurn = true,
                // First player starts with character already committed (TS makePlayer).
                characterCommitted = wentFirst,
            };

            var main = new List<CardInstance>();
            if (load.mainCardIds != null)
            {
                foreach (var id in load.mainCardIds)
                {
                    if (!CardCatalog.TryGet(id, out _)) continue;
                    main.Add(NewInstance(id, ref nextUid));
                }
            }

            rng.Shuffle(main);
            player.deck = main; // index 0 = top
            return player;
        }

        public static CardInstance NewInstance(string cardId, ref int nextUid)
        {
            return new CardInstance
            {
                uid = "c" + (nextUid++),
                cardId = cardId,
            };
        }
    }
}
