using System;
using System.Collections.Generic;
using System.Linq;
using ProjectInfinity.Cards;

namespace ProjectInfinity.Game
{
    /// <summary>
    /// Growing port of web/src/lib/game/engine.ts.
    /// Deck index 0 is the top (matches TS shift()).
    /// Response windows / encoded abilities are stubbed (no-op pass-through).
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

            if (action.type == GameActionType.Continue)
                return ApplyContinue(state);

            if (action.type == GameActionType.Play)
                return ApplyPlay(state, action.uid);

            if (action.type == GameActionType.Commit)
                return ApplyCommit(state, action.cardUids ?? Array.Empty<string>());

            if (action.type == GameActionType.FailCheck)
                return ApplyFail(state);

            if (action.type == GameActionType.Pass && state.step == Step.Enhance)
                return ApplyEnhancePass(state);

            if (action.type == GameActionType.EndCombat)
            {
                if (state.step != Step.Combat || state.check != null) return current;
                EndCombat(state);
                return state;
            }

            return current;
        }

        static GameState ApplyMulligan(GameState state, GameActionType choice, string[] uids)
        {
            var seat = state.mulliganSeat;
            var player = state.players[(int)seat];
            var rng = Rng(state);

            if (choice == GameActionType.Mulligan)
            {
                var unique = new HashSet<string>(uids ?? Array.Empty<string>());
                var returning = player.hand.Where(c => unique.Contains(c.uid)).ToList();
                if (returning.Count == 0)
                {
                    SaveRng(state, rng);
                    return state;
                }

                foreach (var card in returning)
                    TakeFrom(player.hand, card.uid);

                player.deck.AddRange(returning);
                Draw(player, returning.Count, rng);
                rng.Shuffle(player.deck);

                bool hasFoundation = player.hand.Any(c =>
                    CardCatalog.TryGet(c.cardId, out var d) && d.IsFoundation);

                if (player.wentFirst && !state.firstPlayerMayMulliganAgain && !hasFoundation)
                {
                    state.firstPlayerMayMulliganAgain = true;
                    Log(state, "mulligans and may do so once more, because the new hand has no foundations.", seat);
                    SaveRng(state, rng);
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
                SaveRng(state, rng);
                return state;
            }

            state.step = Step.Combat;
            BeginTurn(state, rng);
            SaveRng(state, rng);
            return state;
        }

        static GameState ApplyContinue(GameState state)
        {
            if (state.check != null || state.step is Step.Enhance or Step.Block or Step.Combat)
                return state;

            var rng = Rng(state);
            if (state.step == Step.Ready)
            {
                var player = state.players[(int)state.active];
                player.characterCommitted = false;
                foreach (var card in player.stage)
                {
                    card.committed = false;
                    card.stunned = false;
                }
                Log(state, "readies.", state.active);
                state.step = Step.Draw;
                SaveRng(state, rng);
                return state;
            }

            if (state.step == Step.Draw)
            {
                var player = state.players[(int)state.active];
                int before = player.hand.Count;
                DrawUp(player, rng);
                int drawn = player.hand.Count - before;
                Log(state, drawn > 0 ? $"draws {drawn}." : "is already at hand size.", state.active);
                state.step = Step.Combat;
                SaveRng(state, rng);
                return state;
            }

            return state;
        }

        static GameState ApplyPlay(GameState state, string uid)
        {
            if (state.step != Step.Combat || state.check != null || string.IsNullOrEmpty(uid))
                return state;

            var rng = Rng(state);
            var player = state.players[(int)state.active];
            var card = FindIn(player.hand, uid);
            if (card == null || !CardCatalog.TryGet(card.cardId, out var printed))
                return state;

            if (string.Equals(printed.type, "attack", StringComparison.OrdinalIgnoreCase) && player.openingTurn)
            {
                Log(state, "cannot attack on their first turn.", state.active);
                return state;
            }

            if (printed.type is not ("attack" or "foundation" or "asset" or "action"))
            {
                Log(state, "cannot play that card from hand yet.", state.active);
                return state;
            }

            var checkedCard = CheckCard(player, rng);
            if (checkedCard == null)
            {
                Log(state, "has no cards left to check.", state.active);
                SaveRng(state, rng);
                return state;
            }

            int difficulty = (printed.hasDifficulty ? printed.difficulty : 0) + Progressive(player);
            int value = checkedCard.Value.value;
            TakeFrom(player.hand, uid);

            Log(state,
                $"checks {CardName(checkedCard.Value.checkedCard)}, a {value}, against difficulty {difficulty}.",
                state.active);

            if (value >= difficulty)
            {
                SucceedPlay(state, card);
                SaveRng(state, rng);
                return state;
            }

            state.check = new CheckState
            {
                seat = state.active,
                cardUid = uid,
                kind = "play",
                difficulty = difficulty,
                checkedUid = checkedCard.Value.checkedCard.uid,
                checkValue = value,
            };
            player.removed.Add(card);
            SaveRng(state, rng);
            return state;
        }

        static GameState ApplyCommit(GameState state, string[] uids)
        {
            if (state.check == null) return state;
            int shortfall = state.check.difficulty - state.check.checkValue;
            var unique = uids.Distinct().ToArray();
            if (unique.Length != shortfall)
            {
                Log(state, $"must commit exactly {shortfall} to pass the check.", state.check.seat);
                return state;
            }

            var player = state.players[(int)state.check.seat];
            foreach (var uid in unique)
            {
                if (uid == "character")
                {
                    if (player.characterCommitted) return state;
                    continue;
                }
                var card = FindIn(player.stage, uid);
                if (card == null || card.committed || !IsFoundation(card))
                {
                    Log(state, "can only commit foundations and the character.", state.check.seat);
                    return state;
                }
            }

            foreach (var uid in unique)
            {
                if (uid == "character") player.characterCommitted = true;
                else
                {
                    var card = FindIn(player.stage, uid);
                    if (card != null) card.committed = true;
                }
            }

            var held = FindIn(player.removed, state.check.cardUid);
            if (held == null) return state;
            TakeFrom(player.removed, held.uid);
            SucceedPlay(state, held);
            return state;
        }

        static GameState ApplyFail(GameState state)
        {
            if (state.check == null) return state;
            var player = state.players[(int)state.check.seat];
            var card = FindIn(player.removed, state.check.cardUid);
            if (card != null)
            {
                TakeFrom(player.removed, card.uid);
                player.discard.Add(card);
            }
            state.check = null;
            Log(state, "fails the check.", state.active);
            // Simplified: end combat after failed play check (skip response window).
            EndCombat(state);
            return state;
        }

        static GameState ApplyEnhancePass(GameState state)
        {
            // Stub: no encoded abilities yet — two passes move to block, then auto-skip block → end combat.
            if (!state.passed)
            {
                state.passed = true;
                state.priority = Rival(state.priority);
                Log(state, "passes Enhance.", state.priority == state.active ? Rival(state.active) : state.active);
                return state;
            }

            state.step = Step.Block;
            state.passed = false;
            Log(state, "the Block step begins.");
            // Auto skip-block for now (no AI / input yet)
            state.blockResult = "none";
            Log(state, "the attack is not blocked.");
            // Simplified damage: apply printed damage then end combat
            ApplySimpleDamage(state);
            EndCombat(state);
            return state;
        }

        static void SucceedPlay(GameState state, CardInstance card)
        {
            var player = state.players[(int)state.active];
            CardCatalog.TryGet(card.cardId, out var printed);
            player.cardPool.Add(card);
            state.check = null;
            Log(state, $"plays {printed?.name ?? "a card"}.", state.active);

            if (printed != null && string.Equals(printed.type, "attack", StringComparison.OrdinalIgnoreCase))
            {
                state.attackUid = card.uid;
                state.blockResult = null;
                state.step = Step.Enhance;
                state.priority = state.active;
                state.passed = false;
                Log(state, "the Enhance step begins.");
            }
        }

        static void ApplySimpleDamage(GameState state)
        {
            if (string.IsNullOrEmpty(state.attackUid)) return;
            var attacker = state.players[(int)state.active];
            var attack = FindIn(attacker.cardPool, state.attackUid);
            if (attack == null || !CardCatalog.TryGet(attack.cardId, out var printed)) return;
            int dmg = Math.Max(0, (printed.hasDamage ? printed.damage : 0) + attack.damageMod);
            if (dmg <= 0) return;
            var defender = state.players[(int)Rival(state.active)];
            defender.health = Math.Max(0, defender.health - dmg);
            attack.dealtDamage = true;
            Log(state, $"deals {dmg} damage. {defender.name} is at {defender.health}.");
            if (defender.health <= 0)
            {
                state.winner = state.active;
                state.step = Step.Over;
                Log(state, "wins the match.", state.active);
            }
        }

        static void EndCombat(GameState state)
        {
            if (state.winner.HasValue) return;
            var rng = Rng(state);
            var player = state.players[(int)state.active];
            ClearPool(state);
            player.openingTurn = false;
            state.attackUid = null;
            state.blockResult = null;
            state.check = null;
            state.active = Rival(state.active);
            state.turn += 1;
            Log(state, "turn begins.");
            BeginTurn(state, rng);
            SaveRng(state, rng);
        }

        static void ClearPool(GameState state)
        {
            var player = state.players[(int)state.active];
            var built = new List<string>();
            var discarded = new List<string>();
            foreach (var card in player.cardPool.ToList())
            {
                CardCatalog.TryGet(card.cardId, out var printed);
                string name = printed?.name ?? "a card";
                if (printed != null && printed.type is "foundation" or "asset" or "backup")
                {
                    card.committed = false;
                    card.stunned = false;
                    player.stage.Add(card);
                    built.Add(name);
                }
                else
                {
                    player.discard.Add(card);
                    discarded.Add(name);
                }
            }
            player.cardPool.Clear();
            if (built.Count > 0) Log(state, $"builds {string.Join(", ", built)}.", state.active);
            if (discarded.Count > 0) Log(state, $"discards {string.Join(", ", discarded)}.", state.active);
        }

        static void BeginTurn(GameState state, SeededRng rng)
        {
            var player = state.players[(int)state.active];
            if (player.openingTurn && player.wentFirst)
            {
                state.step = Step.Combat;
                Log(state, "skips the Start Phase and cannot attack this turn.", state.active);
                return;
            }
            state.step = Step.Ready;
            Log(state, "begins the Start Phase.", state.active);
        }

        static (CardInstance checkedCard, int value)? CheckCard(PlayerState player, SeededRng rng)
        {
            CycleIfEmpty(player, rng);
            if (player.deck.Count == 0) return null;
            var checkedCard = player.deck[0];
            player.deck.RemoveAt(0);
            player.discard.Add(checkedCard);
            int value = 0;
            if (CardCatalog.TryGet(checkedCard.cardId, out var printed) && printed.hasCheck)
                value = printed.check;
            return (checkedCard, value);
        }

        static int Progressive(PlayerState player) => player.cardPool.Count;

        static bool IsFoundation(CardInstance card) =>
            CardCatalog.TryGet(card.cardId, out var d) && d.IsFoundation;

        static string CardName(CardInstance card) =>
            CardCatalog.TryGet(card.cardId, out var d) ? d.name : "a card";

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

        public static CardInstance FindIn(List<CardInstance> list, string uid) =>
            list.Find(c => c.uid == uid);

        public static CardInstance TakeFrom(List<CardInstance> list, string uid)
        {
            int i = list.FindIndex(c => c.uid == uid);
            if (i < 0) return null;
            var card = list[i];
            list.RemoveAt(i);
            return card;
        }

        static SeededRng Rng(GameState state) => new(state.rngState == 0 ? state.seed : state.rngState);
        static void SaveRng(GameState state, SeededRng rng) => state.rngState = rng.State;

        static void Log(GameState state, string message, Seat? seat = null)
        {
            string who = seat.HasValue ? state.players[(int)seat.Value].name : "Game";
            state.log.Add($"{who} {message}");
        }

        public static GameState Clone(GameState src)
        {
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
                attackUid = src.attackUid,
                blockResult = src.blockResult,
                check = src.check == null ? null : new CheckState
                {
                    seat = src.check.seat,
                    cardUid = src.check.cardUid,
                    kind = src.check.kind,
                    difficulty = src.check.difficulty,
                    checkedUid = src.check.checkedUid,
                    checkValue = src.check.checkValue,
                },
                log = new List<string>(src.log),
                logActions = new List<GameAction>(src.logActions),
                players = new PlayerState[2],
            };
            for (int i = 0; i < 2; i++)
                clone.players[i] = ClonePlayer(src.players[i]);
            return clone;
        }

        static PlayerState ClonePlayer(PlayerState p) => new()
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
