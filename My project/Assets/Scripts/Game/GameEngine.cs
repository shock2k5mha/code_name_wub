using System;
using System.Collections.Generic;
using System.Linq;
using ProjectInfinity.Cards;

namespace ProjectInfinity.Game
{
    /// <summary>
    /// Growing port of web/src/lib/game/engine.ts.
    /// Deck index 0 is the top (matches TS shift()).
    /// Frozen-pool enhance / response / blitz abilities are live; stun choice UI is auto.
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

            if (action.type == GameActionType.Enhance)
                return ApplyEnhance(state, action.abilityId, action.uid);

            if (action.type == GameActionType.Pass && state.step is Step.Enhance or Step.Blitz)
                return ApplyEnhancePass(state);

            if (action.type == GameActionType.Block)
                return ApplyBlock(state, action.uid);

            if (action.type == GameActionType.SkipBlock)
                return ApplySkipBlock(state);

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

            int rivalFoundations = FoundationCount(state.players[(int)Rival(state.active)]);
            int? desperation = KeywordRules.DesperationDifficulty(
                printed, player.health, player.maxHealth, rivalFoundations);
            int baseDiff = desperation ?? (printed.hasDifficulty ? printed.difficulty : 0);
            int difficulty = baseDiff + Progressive(player);
            int modifier = state.playCheckMod[(int)state.active];
            state.playCheckMod[(int)state.active] = 0;
            int value = checkedCard.Value.value + modifier;
            TakeFrom(player.hand, uid);

            if (desperation != null)
                Log(state, $"Desperation sets the difficulty to {desperation.Value}.", state.active);
            if (modifier != 0)
                Log(state, $"the check gets {modifier}.", state.active);
            Log(state,
                $"checks {CardName(checkedCard.Value.checkedCard)}, a {checkedCard.Value.value}, against difficulty {difficulty}.",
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
            if (state.check.kind == "block")
                return ResolveBlock(state, held);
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
            string kind = state.check.kind;
            state.check = null;
            Log(state, "fails the check.", state.active);
            if (kind == "block")
            {
                state.blockResult = "none";
                BeginDamage(state);
                return state;
            }
            EndCombat(state);
            return state;
        }

        static GameState ApplyEnhance(GameState state, string abilityId, string uid)
        {
            if (state.step != Step.Enhance || string.IsNullOrEmpty(abilityId))
                return state;

            var ability = Abilities.Get(abilityId);
            if (ability == null)
            {
                foreach (var entry in LegalEnhances(state))
                {
                    if (entry.ability.id == abilityId)
                    {
                        ability = entry.ability;
                        break;
                    }
                }
            }
            if (ability == null || ability.kind != AbilityKind.Enhance)
                return state;

            var seat = state.priority;
            var player = state.players[(int)seat];
            var source = FindEnhanceSource(state, seat, ability.cardId, uid);
            if (source == null) return state;
            if (state.usedAbilities.Contains(ability.id + ":" + source.uid)) return state;

            if (ability.deadlock && FoundationCount(state.players[(int)Rival(seat)]) <= 10)
                return state;

            if (ability.commitSelf)
            {
                if (source.committed) return state;
                source.committed = true;
            }

            var attack = AttackOf(state);
            if (attack == null) return state;

            attack.speedMod += ability.speed;
            attack.damageMod += ability.damage;

            if (ability.grant == EnhanceGrantType.Stun)
            {
                int count = ability.responseAmount;
                AutoStun(state, Rival(seat), count);
            }
            else if (ability.grant is EnhanceGrantType.Powerful or EnhanceGrantType.Ex)
            {
                // Hotseat: spend all available momentum (min 1 required).
                if (player.momentum.Count < 1)
                {
                    Log(state, "needs momentum to use that keyword.", seat);
                    return state;
                }
                int spent = player.momentum.Count;
                player.discard.AddRange(player.momentum);
                player.momentum.Clear();
                int bonus = ability.responseAmount * spent;
                if (ability.grant == EnhanceGrantType.Powerful) attack.damageMod += bonus;
                else attack.speedMod += bonus;
                Log(state, $"discards {spent} momentum. The attack gets +{bonus}.", seat);
            }

            state.usedAbilities.Add(ability.id + ":" + source.uid);
            state.passed = false;
            Log(state, $"uses {ability.text}", seat);
            return state;
        }

        static GameState ApplyEnhancePass(GameState state)
        {
            var passer = state.priority;
            if (!state.passed)
            {
                state.passed = true;
                state.priority = Rival(state.priority);
                Log(state, "passes Enhance.", passer);
                return state;
            }

            // Both sides passed
            state.step = Step.Block;
            state.passed = false;
            state.priority = Rival(state.active);
            Log(state, "the Block step begins.");
            return state;
        }

        static GameState ApplySkipBlock(GameState state)
        {
            if (state.step != Step.Block || state.check != null) return state;
            state.blockResult = "none";
            Log(state, "the attack is not blocked.");
            BeginDamage(state);
            return state;
        }

        static GameState ApplyBlock(GameState state, string uid)
        {
            if (state.step != Step.Block || state.check != null || string.IsNullOrEmpty(uid))
                return state;

            var rng = Rng(state);
            var defenderSeat = Rival(state.active);
            var defender = state.players[(int)defenderSeat];
            var card = FindIn(defender.hand, uid);
            if (card == null || !CardCatalog.TryGet(card.cardId, out var printed)) return state;

            var numbers = AttackNumbers(state);
            if (numbers == null) return state;
            if (!BlockIsValid(numbers.Value.zone, printed.blockZone ?? "mid")) return state;

            var checkedCard = CheckCard(defender, rng);
            if (checkedCard == null)
            {
                Log(state, "has no cards left to check.", defenderSeat);
                SaveRng(state, rng);
                return state;
            }

            int difficulty = numbers.Value.speed + (printed.hasBlock ? printed.block : 0) + Progressive(defender);
            TakeFrom(defender.hand, uid);
            Log(state, $"checks a {checkedCard.Value.value} against block difficulty {difficulty}.", defenderSeat);

            if (checkedCard.Value.value >= difficulty)
            {
                SaveRng(state, rng);
                return ResolveBlock(state, card);
            }

            defender.removed.Add(card);
            state.check = new CheckState
            {
                seat = defenderSeat,
                cardUid = uid,
                kind = "block",
                difficulty = difficulty,
                checkedUid = checkedCard.Value.checkedCard.uid,
                checkValue = checkedCard.Value.value,
            };
            SaveRng(state, rng);
            return state;
        }

        static GameState ResolveBlock(GameState state, CardInstance card)
        {
            var defender = state.players[(int)Rival(state.active)];
            CardCatalog.TryGet(card.cardId, out var printed);
            var numbers = AttackNumbers(state);
            defender.cardPool.Add(card);
            state.check = null;
            string blockZone = printed?.blockZone ?? "mid";
            bool matches = numbers == null || blockZone == numbers.Value.zone;
            state.blockResult = matches ? "complete" : "partial";
            Log(state, matches
                ? $"{printed?.name ?? "The block"} completely blocks the attack."
                : $"{printed?.name ?? "The block"} partially blocks the attack.",
                Rival(state.active));
            TryBlockedResponses(state, Rival(state.active), printed);
            BeginDamage(state);
            return state;
        }

        static void SucceedPlay(GameState state, CardInstance card)
        {
            var player = state.players[(int)state.active];
            CardCatalog.TryGet(card.cardId, out var printed);
            player.cardPool.Add(card);
            state.check = null;
            Log(state, $"plays {printed?.name ?? "a card"}.", state.active);

            // Frozen-pool response: aot01-347 after playing foundation
            TrySimplePlayResponses(state, card, printed);

            if (printed != null && string.Equals(printed.type, "attack", StringComparison.OrdinalIgnoreCase))
            {
                state.attackUid = card.uid;
                state.blockResult = null;
                state.usedAbilities.Clear();
                int waiting = state.nextAttackDamage[(int)state.active];
                if (waiting != 0)
                {
                    card.damageMod += waiting;
                    state.nextAttackDamage[(int)state.active] = 0;
                    Log(state, $"the attack gets {waiting} damage.");
                }
                // Blitz keywords/abilities resolve before Enhance priority.
                var blitzes = Abilities.ForCard(card.cardId).Where(a => a.kind == AbilityKind.Blitz).ToList();
                if (blitzes.Count > 0)
                    ApplyBlitzes(state, card, blitzes);

                int rivalFoundations = FoundationCount(state.players[(int)Rival(state.active)]);
                if (KeywordRules.LiveKeyword(printed, "Flash", rivalFoundations))
                {
                    state.step = Step.Block;
                    state.priority = Rival(state.active);
                    state.passed = false;
                    Log(state, "Flash skips the Enhance step.");
                    Log(state, "the Block step begins.");
                }
                else
                {
                    state.step = Step.Enhance;
                    state.priority = state.active;
                    state.passed = false;
                    Log(state, "the Enhance step begins.");
                }
            }
        }

        static void TrySimplePlayResponses(GameState state, CardInstance card, CardData printed)
        {
            if (printed == null) return;
            var player = state.players[(int)state.active];

            // Responses on the card just played (e.g. aot01-347 health)
            foreach (var ability in Abilities.ForCard(card.cardId))
            {
                if (ability.kind != AbilityKind.Response) continue;
                if (ability.triggerEvent != "played") continue;
                if (ability.triggerSelf && ability.triggerCardType != null &&
                    !string.Equals(ability.triggerCardType, printed.type, StringComparison.OrdinalIgnoreCase))
                    continue;
                if (ability.responseResult == ResponseResultType.Health)
                {
                    player.health = Math.Min(player.maxHealth, player.health + ability.responseAmount);
                    Log(state, ability.text, state.active);
                }
            }

            // Card-pool responses to playing another Punch (tk802-016 clear-self)
            bool isPunch = printed.traits != null &&
                printed.traits.Any(t => t.IndexOf("Punch", StringComparison.OrdinalIgnoreCase) >= 0);
            if (!isPunch) return;

            foreach (var poolCard in player.cardPool.ToList())
            {
                if (poolCard.uid == card.uid) continue;
                foreach (var ability in Abilities.ForCard(poolCard.cardId))
                {
                    if (ability.kind != AbilityKind.Response) continue;
                    if (ability.triggerEvent != "played") continue;
                    if (!ability.triggerAnother || ability.triggerTrait == null) continue;
                    if (ability.triggerTrait.IndexOf("Punch", StringComparison.OrdinalIgnoreCase) < 0) continue;
                    if (ability.responseResult != ResponseResultType.ClearSelf) continue;
                    TakeFrom(player.cardPool, poolCard.uid);
                    player.discard.Add(poolCard);
                    Log(state, ability.text, state.active);
                }
            }
        }

        static void TryBlockedResponses(GameState state, Seat seat, CardData blockPrinted)
        {
            if (blockPrinted == null) return;
            var player = state.players[(int)seat];
            var blockCard = player.cardPool.LastOrDefault();

            // Keyword Breaker on the blocking card
            foreach (var ability in KeywordRules.ResponseGrants(blockPrinted))
            {
                if (ability.responseResult != ResponseResultType.Breaker) continue;
                int rivalFoundations = FoundationCount(state.players[(int)state.active]);
                if (ability.deadlock && rivalFoundations <= 10) continue;
                state.playCheckMod[(int)state.active] -= ability.responseAmount;
                Log(state, ability.text, seat);
            }

            // Encoded Armor responses (e.g. mha09-012)
            bool isArmor = blockPrinted.traits != null &&
                blockPrinted.traits.Any(t => t.IndexOf("Armor", StringComparison.OrdinalIgnoreCase) >= 0);
            if (!isArmor) return;

            foreach (var source in player.stage.Concat(player.hand).Concat(player.cardPool).ToList())
            {
                foreach (var ability in Abilities.ForCard(source.cardId))
                {
                    if (ability.kind != AbilityKind.Response) continue;
                    if (ability.triggerEvent != "blocked") continue;
                    if (ability.responseResult != ResponseResultType.NextAttackDamage) continue;
                    if (ability.commitSelf)
                    {
                        if (source.committed) continue;
                        source.committed = true;
                    }
                    state.nextAttackDamage[(int)state.active] += ability.responseAmount;
                    Log(state, ability.text, seat);
                    return;
                }
            }
        }

        static void ApplyBlitzes(GameState state, CardInstance attack, List<EncodedAbility> blitzes)
        {
            var player = state.players[(int)state.active];
            var rival = state.players[(int)Rival(state.active)];
            foreach (var b in blitzes)
            {
                if (b.blitzResult == BlitzResultType.UniquePoolNamesDamage)
                {
                    int x = player.cardPool
                        .Select(c => CardCatalog.TryGet(c.cardId, out var d) ? d.name : c.cardId)
                        .Distinct().Count();
                    attack.damageMod += x;
                    Log(state, $"Blitz: +{x} damage from unique card-pool names.", state.active);
                }
                else if (b.blitzResult == BlitzResultType.RivalHandDamage)
                {
                    attack.damageMod += rival.hand.Count;
                    Log(state, $"Blitz: +{rival.hand.Count} damage from rival hand size.", state.active);
                }
                else if (b.blitzResult == BlitzResultType.OnlyAttackRivalFoundationToHand)
                {
                    int attacks = player.cardPool.Count(c =>
                        CardCatalog.TryGet(c.cardId, out var d) &&
                        string.Equals(d.type, "attack", StringComparison.OrdinalIgnoreCase));
                    if (attacks == 1)
                    {
                        var f = rival.stage.FirstOrDefault(c => IsFoundation(c));
                        if (f != null)
                        {
                            TakeFrom(rival.stage, f.uid);
                            rival.hand.Add(f);
                            Log(state, "Blitz: rival returns a foundation to hand.", state.active);
                        }
                    }
                }
            }
        }

        static void BeginDamage(GameState state)
        {
            if (state.winner.HasValue) return;

            if (string.IsNullOrEmpty(state.attackUid))
            {
                ReturnToCombat(state);
                return;
            }

            var attacker = state.players[(int)state.active];
            var attack = FindIn(attacker.cardPool, state.attackUid);
            if (attack == null || !CardCatalog.TryGet(attack.cardId, out var printed))
            {
                ReturnToCombat(state);
                return;
            }

            // Deflect (before damage): auto-play one Deflect from defender's hand if present.
            TryAutoDeflect(state);

            int rivalFoundations = FoundationCount(state.players[(int)Rival(state.active)]);
            bool throwLive = KeywordRules.LiveKeyword(printed, "Throw", rivalFoundations);
            int dmg = Math.Max(0, (printed.hasDamage ? printed.damage : 0) + attack.damageMod);

            if (state.blockResult == "complete")
                dmg = throwLive ? (dmg + 1) / 2 : 0;
            else if (state.blockResult == "partial")
                dmg = (dmg + 1) / 2;

            var defender = state.players[(int)Rival(state.active)];
            attack.dealtDamage = dmg > 0;
            if (dmg > 0)
            {
                defender.health = Math.Max(0, defender.health - dmg);
                Log(state, $"the attack deals {dmg} damage. {defender.name} is at {defender.health}.");
                TryDamageTakenResponses(state, Rival(state.active));
            }
            else
            {
                Log(state, "the attack deals no damage.");
            }

            if (defender.health <= 0)
            {
                state.winner = state.active;
                state.step = Step.Over;
                Log(state, "wins the match.", state.active);
                return;
            }

            // UniVersus: after an attack resolves, stay in Combat for more plays.
            state.attackUid = null;
            state.blockResult = null;
            state.deflectedAttackUid = null;
            ReturnToCombat(state);
        }

        static void ReturnToCombat(GameState state)
        {
            state.step = Step.Combat;
            state.passed = false;
            state.priority = state.active;
            state.check = null;
        }

        static void TryAutoDeflect(GameState state)
        {
            if (string.IsNullOrEmpty(state.attackUid)) return;
            if (state.deflectedAttackUid == state.attackUid) return;

            var defender = state.players[(int)Rival(state.active)];
            var attack = AttackOf(state);
            if (attack == null) return;

            int rivalFoundations = FoundationCount(state.players[(int)state.active]);
            foreach (var card in defender.hand.ToList())
            {
                if (!CardCatalog.TryGet(card.cardId, out var data)) continue;
                foreach (var ability in KeywordRules.ResponseGrants(data))
                {
                    if (ability.responseResult != ResponseResultType.Deflect) continue;
                    if (ability.deadlock && rivalFoundations <= 10) continue;
                    TakeFrom(defender.hand, card.uid);
                    defender.cardPool.Add(card);
                    attack.damageMod -= ability.responseAmount;
                    state.deflectedAttackUid = attack.uid;
                    Log(state, ability.text, Rival(state.active));
                    return;
                }
            }
        }

        static void TryDamageTakenResponses(GameState state, Seat seat)
        {
            // mha09-001: build armor from discard — best-effort frozen pool
            var player = state.players[(int)seat];
            bool TryBuildArmor(EncodedAbility ability, bool canCommit, System.Action commit)
            {
                if (ability.kind != AbilityKind.Response) return false;
                if (ability.triggerEvent != "damage-taken") return false;
                if (ability.responseResult != ResponseResultType.BuildArmor) return false;
                if (ability.commitSelf && !canCommit) return false;
                var armor = player.discard.FirstOrDefault(c =>
                    CardCatalog.TryGet(c.cardId, out var d) &&
                    d.traits != null && d.traits.Any(t => t.IndexOf("Armor", StringComparison.OrdinalIgnoreCase) >= 0));
                if (armor == null) return false;
                if (ability.commitSelf) commit();
                TakeFrom(player.discard, armor.uid);
                armor.committed = false;
                player.stage.Add(armor);
                Log(state, ability.text, seat);
                return true;
            }

            // Character card responses (mha09-001 is a character)
            foreach (var ability in Abilities.ForCard(player.characterId))
            {
                if (TryBuildArmor(ability, !player.characterCommitted, () => player.characterCommitted = true))
                    return;
            }

            foreach (var card in player.stage.Concat(player.hand).ToList())
            {
                foreach (var ability in Abilities.ForCard(card.cardId))
                {
                    if (TryBuildArmor(ability, !card.committed, () => card.committed = true))
                        return;
                }
            }
        }

        static void AutoStun(GameState state, Seat seat, int count)
        {
            var player = state.players[(int)seat];
            var ready = player.stage.Where(c => !c.committed && IsFoundation(c)).Take(count).ToList();
            foreach (var c in ready)
            {
                c.committed = true;
                c.stunned = true;
            }
            Log(state, ready.Count > 0
                ? $"stuns {ready.Count} foundation(s)."
                : "has no foundation to stun.", seat);
        }

        public static (EncodedAbility ability, string uid)[] LegalEnhances(GameState state)
        {
            if (state.step != Step.Enhance) return Array.Empty<(EncodedAbility, string)>();
            var seat = state.priority;
            var player = state.players[(int)seat];
            var list = new List<(EncodedAbility, string)>();

            int rivalFoundations = FoundationCount(state.players[(int)Rival(seat)]);
            void Consider(CardInstance card, bool asAttack)
            {
                if (!CardCatalog.TryGet(card.cardId, out var data)) return;
                foreach (var ability in Abilities.ForCard(card.cardId).Where(a => a.kind == AbilityKind.Enhance))
                {
                    if (state.usedAbilities.Contains(ability.id + ":" + card.uid)) continue;
                    if (ability.commitSelf && card.committed) continue;
                    if (ability.deadlock && rivalFoundations <= 10) continue;
                    list.Add((ability, card.uid));
                }
                foreach (var grant in Abilities.KeywordEnhanceGrants(data, asAttack))
                {
                    if (state.usedAbilities.Contains(grant.id + ":" + card.uid)) continue;
                    if (grant.deadlock && rivalFoundations <= 10) continue;
                    if (grant.grant is EnhanceGrantType.Powerful or EnhanceGrantType.Ex
                        && state.players[(int)seat].momentum.Count < 1)
                        continue;
                    list.Add((grant, card.uid));
                }
            }

            foreach (var c in player.stage) Consider(c, false);
            foreach (var c in player.cardPool) Consider(c, c.uid == state.attackUid);
            return list.ToArray();
        }

        public static CardInstance[] LegalBlocks(GameState state)
        {
            if (state.step != Step.Block || state.check != null) return Array.Empty<CardInstance>();
            var numbers = AttackNumbers(state);
            if (numbers == null) return Array.Empty<CardInstance>();
            var defender = state.players[(int)Rival(state.active)];
            return defender.hand.Where(card =>
            {
                if (!CardCatalog.TryGet(card.cardId, out var printed) || !printed.hasBlock) return false;
                return BlockIsValid(numbers.Value.zone, printed.blockZone ?? "mid");
            }).ToArray();
        }

        static CardInstance FindEnhanceSource(GameState state, Seat seat, string cardId, string uid)
        {
            var player = state.players[(int)seat];
            if (!string.IsNullOrEmpty(uid))
            {
                return FindIn(player.stage, uid) ?? FindIn(player.cardPool, uid);
            }
            return player.stage.FirstOrDefault(c => c.cardId == cardId)
                   ?? player.cardPool.FirstOrDefault(c => c.cardId == cardId);
        }

        public static CardInstance AttackOf(GameState state)
        {
            if (string.IsNullOrEmpty(state.attackUid)) return null;
            return FindIn(state.players[(int)state.active].cardPool, state.attackUid);
        }

        public static (int speed, int damage, string zone)? AttackNumbers(GameState state)
        {
            var attack = AttackOf(state);
            if (attack == null || !CardCatalog.TryGet(attack.cardId, out var printed)) return null;
            return (
                Math.Max(0, (printed.hasSpeed ? printed.speed : 0) + attack.speedMod),
                Math.Max(0, (printed.hasDamage ? printed.damage : 0) + attack.damageMod),
                printed.attackZone ?? "mid"
            );
        }

        static bool BlockIsValid(string attackZone, string blockZone)
        {
            if (attackZone == "mid") return true;
            if (attackZone == "high") return blockZone is "high" or "mid";
            return blockZone is "low" or "mid";
        }

        static int FoundationCount(PlayerState player) =>
            player.stage.Count(IsFoundation);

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
                usedAbilities = new List<string>(src.usedAbilities ?? new List<string>()),
                nextAttackDamage = src.nextAttackDamage != null ? (int[])src.nextAttackDamage.Clone() : new int[2],
                playCheckMod = src.playCheckMod != null ? (int[])src.playCheckMod.Clone() : new int[2],
                deflectedAttackUid = src.deflectedAttackUid,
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
