using System;
using System.Collections.Generic;
using System.Linq;
using ProjectInfinity.Cards;

namespace ProjectInfinity.Game
{
    /// <summary>Frozen digital pool — mirrors web/src/lib/game/abilities.ts.</summary>
    public enum AbilityKind { Enhance, Response, Blitz }

    public enum EnhanceGrantType { Stun, Powerful, Ex }

    public enum ResponseResultType { Health, ClearSelf, NextAttackDamage, BuildArmor, Breaker, Deflect }

    public enum BlitzResultType { UniquePoolNamesDamage, RivalHandDamage, OnlyAttackRivalFoundationToHand }

    public class EncodedAbility
    {
        public string id;
        public string cardId;
        public AbilityKind kind;
        public bool commitSelf;
        public bool deadlock;
        public string text;

        // Enhance
        public int speed;
        public int damage;
        public EnhanceGrantType? grant;

        // Response (minimal for frozen pool)
        public string triggerEvent; // "played" | "blocked" | "damage-taken"
        public bool triggerSelf;
        public bool triggerYou;
        public bool triggerAnother;
        public string triggerCardType;
        public string triggerTrait;
        public string triggerZone;
        public ResponseResultType? responseResult;
        public int responseAmount;

        // Blitz
        public BlitzResultType? blitzResult;
    }

    public static class Abilities
    {
        public static readonly EncodedAbility[] All =
        {
            new()
            {
                id = "tk802-070-enhance", cardId = "tk802-070", kind = AbilityKind.Enhance,
                commitSelf = true, speed = 1, damage = 1,
                text = "Enhance Commit: This attack gets +1 speed and +1 damage.",
            },
            new()
            {
                id = "aot01-192-enhance", cardId = "aot01-192", kind = AbilityKind.Enhance,
                commitSelf = true, speed = 2, damage = 0,
                text = "Enhance Commit: This attack gets +2 speed.",
            },
            new()
            {
                id = "aot01-347-response", cardId = "aot01-347", kind = AbilityKind.Response,
                commitSelf = false, triggerEvent = "played", triggerSelf = true, triggerCardType = "foundation",
                responseResult = ResponseResultType.Health, responseAmount = 1,
                text = "Response: After you play this foundation, gain 1 health.",
            },
            new()
            {
                id = "tk802-016-response", cardId = "tk802-016", kind = AbilityKind.Response,
                commitSelf = false, triggerEvent = "played", triggerYou = true, triggerAnother = true,
                triggerTrait = "Punch", triggerZone = "cardPool",
                responseResult = ResponseResultType.ClearSelf,
                text = "Response [Card Pool]: After you play another Punch, clear this card from your card pool.",
            },
            new()
            {
                id = "mha09-012-response", cardId = "mha09-012", kind = AbilityKind.Response,
                commitSelf = true, triggerEvent = "blocked", triggerYou = true, triggerTrait = "Armor",
                responseResult = ResponseResultType.NextAttackDamage, responseAmount = -3,
                text = "Response Commit: After you block with an Armor card, your rival's next attack gets -3 damage.",
            },
            new()
            {
                id = "mha09-001-response", cardId = "mha09-001", kind = AbilityKind.Response,
                commitSelf = true, triggerEvent = "damage-taken", triggerYou = true,
                responseResult = ResponseResultType.BuildArmor,
                text = "Response Commit: After you take damage, build 1 Armor foundation from your discard pile.",
            },
            new()
            {
                id = "mha09-006-blitz", cardId = "mha09-006", kind = AbilityKind.Blitz,
                commitSelf = false, blitzResult = BlitzResultType.UniquePoolNamesDamage,
                text = "Blitz: This attack gets +X damage. X equals the number of differently named cards in your card pool.",
            },
            new()
            {
                id = "aot01-033-blitz-foundation", cardId = "aot01-033", kind = AbilityKind.Blitz,
                commitSelf = false, blitzResult = BlitzResultType.OnlyAttackRivalFoundationToHand,
                text = "Blitz: If this is the only attack in your card pool, your rival adds 1 foundation from their stage to their hand.",
            },
            new()
            {
                id = "aot01-033-blitz-hand", cardId = "aot01-033", kind = AbilityKind.Blitz,
                commitSelf = false, blitzResult = BlitzResultType.RivalHandDamage,
                text = "Blitz: This attack gets +1 damage for each card in your rival's hand.",
            },
        };

        /// <summary>Card IDs we treat as the first digital-legal pool.</summary>
        public static readonly string[] FrozenCardIds =
        {
            "tk802-070", "aot01-192", "aot01-347", "tk802-016",
            "mha09-012", "mha09-001", "mha09-006", "aot01-033",
        };

        public static IEnumerable<EncodedAbility> ForCard(string cardId) =>
            All.Where(a => a.cardId == cardId);

        public static EncodedAbility Get(string abilityId) =>
            All.FirstOrDefault(a => a.id == abilityId);

        public static List<EncodedAbility> KeywordEnhanceGrants(CardData card, bool asAttack)
        {
            var grants = new List<EncodedAbility>();
            if (card?.keywords == null) return grants;

            for (int i = 0; i < card.keywords.Count; i++)
            {
                var kw = card.keywords[i];
                if (!kw.hasRating) continue;
                if (string.Equals(kw.name, "Stun", StringComparison.OrdinalIgnoreCase))
                {
                    grants.Add(new EncodedAbility
                    {
                        id = $"kw-{card.id}-stun-{i}",
                        cardId = card.id,
                        kind = AbilityKind.Enhance,
                        commitSelf = false,
                        deadlock = kw.deadlock,
                        speed = 0,
                        damage = 0,
                        grant = EnhanceGrantType.Stun,
                        responseAmount = kw.rating,
                        text = $"Stun: Your rival commits {kw.rating} foundation(s).",
                    });
                }
            }

            if (!asAttack) return grants;

            foreach (var name in new[] { "Powerful", "EX" })
            {
                for (int i = 0; i < card.keywords.Count; i++)
                {
                    var kw = card.keywords[i];
                    if (!kw.hasRating) continue;
                    if (!string.Equals(kw.name, name, StringComparison.OrdinalIgnoreCase)) continue;
                    grants.Add(new EncodedAbility
                    {
                        id = $"kw-{card.id}-{name.ToLowerInvariant()}-{i}",
                        cardId = card.id,
                        kind = AbilityKind.Enhance,
                        commitSelf = false,
                        deadlock = kw.deadlock,
                        speed = 0,
                        damage = 0,
                        grant = name == "Powerful" ? EnhanceGrantType.Powerful : EnhanceGrantType.Ex,
                        responseAmount = kw.rating,
                        text = $"{name}: Discard 1 or more momentum. This attack gets +{kw.rating} {(name == "Powerful" ? "damage" : "speed")} for each card discarded.",
                    });
                }
            }

            return grants;
        }
    }
}
