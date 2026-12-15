using System;
using System.Collections.Generic;
using System.Linq;
using ProjectInfinity.Cards;

namespace ProjectInfinity.Game
{
    /// <summary>
    /// Partial port of web/src/lib/game/engine.ts — createGame + mulligan/keep so far.
    /// Deck index 0 is the top (matches TS shift()).
    /// </summary>
    public static class GameEngine
    {
        public static Seat Rival(Seat seat) => seat == Seat.First ? Seat.Second : Seat.First;

        public static GameState Apply(GameState current, GameAction action)
        {
            if (current == null) return null;
            if (current.winner.HasValue || current.step == Step.Over)
                return Clone(current);

            var state = Clone(current);

            if (action.type == GameActionType.Mulligan || action.type == GameActionType.Keep)
            {
                var uids = action.type == GameActionType.Mulligan
                    ? (action.cardUids ?? Array.Empty<string>())
                    : Array.Empty<string>();
                return ApplyMulligan(state, action.type, uids);
            }

            if (state.step == Step.Mulligan)
                return current;

            // Further steps land here as the port grows.
            return current;
        }

        static GameState ApplyMulligan(GameState state, GameActionType choice, string[] uids)
        {
            var seat = state.mulliganSeat;
            var player = state.players[(int)seat];
            var rng = new SeededRng(state.rngState);

            if (choice == GameActionType.Mulligan)
            {
                var unique = new HashSet<string>(uids ?? Array.Empty<string>());
                var returning = player.hand.Where(c => unique.Contains(c.uid)).ToList();
                if (returning.Count == 0)
                {
                    state.rngState = rng.State;
                    return state;
                }

                foreach (var card in returning)
                    TakeFrom(player.hand, card.uid);

                // Bottom, then draw, then shuffle (TS: push, draw, shuffle)
                player.deck.AddRange(returning);
                Draw(player, returning.Count, rng);
                rng.Shuffle(player.deck);

                bool hasFoundation = player.hand.Any(c =>
                    CardCatalog.TryGet(c.cardId, out var d) &&
                    string.Equals(d.type, "foundation", StringComparison.OrdinalIgnoreCase));

                if (player.wentFirst && !state.firstPlayerMayMulliganAgain && !hasFoundation)
                {
                    state.firstPlayerMayMulliganAgain = true;
                    Log(state, "mulligans and may do so once more, because the new hand has no foundations.", seat);
                    state.rngState = rng.State;
                    state.logActions.Add(new GameAction { type = choice, seat = seat.ToString(), cardUids = uids });
                    return state;
                }

                Log(state, $"mulligans {returning.Count}.", seat);
            }
            else
            {
                Log(state, "keeps.", seat);
            }

            state.firstPlayerMayMulliganAgain = false;
            var next = Rival(seat);
            int firstIndex = Array.FindIndex(state.players, p => p.wentFirst);
            if (!state.players[(int)next].wentFirst && (int)seat == firstIndex)
            {
                state.mulliganSeat = next;
                state.rngState = rng.State;
                state.logActions.Add(new GameAction { type = choice, seat = seat.ToString(), cardUids = uids });
                return state;
            }

            state.step = Step.Combat;
            BeginTurn(state, rng);
            state.rngState = rng.State;
            state.logActions.Add(new GameAction { type = choice, seat = seat.ToString(), cardUids = uids });
            return state;
        }

        static void BeginTurn(GameState state, SeededRng rng)
        {
            var player = state.players[(int)state.active];
            // Mirror TS beginTurn: first player's opening turn skips Start Phase.
            if (player.openingTurn && player.wentFirst)
            {
                state.step = Step.Combat;
                Log(state, "skips the Start Phase and cannot attack this turn.", state.active);
                return;
            }
            state.step = Step.Ready;
            Log(state, "begins the Start Phase.", state.active);
        }

        public static void Draw(PlayerState player, int count, SeededRng rng)
        {
            for (int i = 0; i < count; i++)
            {
                CycleIfEmpty(player, rng);
                if (player.deck.Count == 0) return;
                var next = player.deck[0];
                player.deck.RemoveAt(0);
                player.hand.Add(next);
            }
        }

        public static void DrawUp(PlayerState player, SeededRng rng)
        {
            int missing = player.handSize - player.hand.Count;
            if (missing > 0) Draw(player, missing, rng);
        }

        static void CycleIfEmpty(PlayerState player, SeededRng rng)
        {
            if (player.deck.Count > 0 || player.discard.Count == 0) return;
            rng.Shuffle(player.discard);
            player.deck.AddRange(player.discard);
            player.discard.Clear();
        }

        public static CardInstance TakeFrom(List<CardInstance> list, string uid)
        {
            int i = list.FindIndex(c => c.uid == uid);
            if (i < 0) return null;
            var card = list[i];
            list.RemoveAt(i);
            return card;
        }

        static void Log(GameState state, string message, Seat? seat = null)
        {
            string who = seat.HasValue ? state.players[(int)seat.Value].name : "Game";
            state.log.Add($"{who} {message}");
        }

        public static GameState Clone(GameState src)
        {
            // Shallow-ish deep clone sufficient for lists of card instances.
            var clone = new GameState
            {
                seed = src.seed,
                rngState = src.rngState,
                nextUid = src.nextUid,
                active = src.active,
                turn = src.turn,
                step = src.step,
                priority = src.priority,
                passed = src.passed,
                mulliganSeat = src.mulliganSeat,
                firstPlayerMayMulliganAgain = src.firstPlayerMayMulliganAgain,
                winner = src.winner,
                log = new List<string>(src.log),
                logActions = new List<GameAction>(src.logActions),
                players = new PlayerState[2],
            };
            for (int i = 0; i < 2; i++)
                clone.players[i] = ClonePlayer(src.players[i]);
            return clone;
        }

        static PlayerState ClonePlayer(PlayerState p)
        {
            return new PlayerState
            {
                name = p.name,
                characterId = p.characterId,
                health = p.health,
                maxHealth = p.maxHealth,
                handSize = p.handSize,
                wentFirst = p.wentFirst,
                openingTurn = p.openingTurn,
                characterCommitted = p.characterCommitted,
                deck = CloneCards(p.deck),
                hand = CloneCards(p.hand),
                discard = CloneCards(p.discard),
                momentum = CloneCards(p.momentum),
                stage = CloneCards(p.stage),
                cardPool = CloneCards(p.cardPool),
                removed = CloneCards(p.removed),
            };
        }

        static List<CardInstance> CloneCards(List<CardInstance> list)
        {
            var copy = new List<CardInstance>(list.Count);
            foreach (var c in list)
            {
                copy.Add(new CardInstance
                {
                    uid = c.uid,
                    cardId = c.cardId,
                    committed = c.committed,
                    stunned = c.stunned,
                    dealtDamage = c.dealtDamage,
                    speedMod = c.speedMod,
                    damageMod = c.damageMod,
                });
            }
            return copy;
        }
    }
}
