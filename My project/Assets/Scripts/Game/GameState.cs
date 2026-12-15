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
    public class GameState
    {
        public PlayerState[] players = new PlayerState[2];
        public Seat active;
        public int turn;
        public Step step;
        public Seat priority;
        public bool passed;
        public uint seed;
        public int nextUid;
        public List<GameAction> log = new();
    }

    public static class MatchFactory
    {
        public struct DeckLoad
        {
            public string name;
            public string characterId;
            public string[] mainCardIds;
        }

        /// <summary>
        /// Mirrors web createGame setup: build decks, draw opening hands, mulligan step.
        /// Full apply() reducer ports next; this gets a deterministic match started.
        /// </summary>
        public static GameState CreateGame(DeckLoad first, DeckLoad second, uint seed, Seat? firstSeat = null)
        {
            CardCatalog.EnsureLoaded();
            var rng = new SeededRng(seed);

            var state = new GameState
            {
                seed = seed,
                nextUid = 1,
                turn = 1,
                step = Step.Mulligan,
                passed = false,
            };

            Seat starter = firstSeat ?? (rng.NextInt(2) == 0 ? Seat.First : Seat.Second);
            state.active = starter;
            state.priority = starter;

            state.players[0] = BuildPlayer(first, wentFirst: starter == Seat.First, rng, ref state.nextUid);
            state.players[1] = BuildPlayer(second, wentFirst: starter == Seat.Second, rng, ref state.nextUid);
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
            player.deck = main;

            int draw = player.handSize;
            for (int i = 0; i < draw && player.deck.Count > 0; i++)
            {
                var top = player.deck[player.deck.Count - 1];
                player.deck.RemoveAt(player.deck.Count - 1);
                player.hand.Add(top);
            }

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
