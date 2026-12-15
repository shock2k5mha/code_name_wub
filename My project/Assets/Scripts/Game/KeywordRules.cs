using System;
using System.Collections.Generic;
using ProjectInfinity.Cards;

namespace ProjectInfinity.Game
{
    /// <summary>
    /// Port of web/src/lib/game/keyword-rules.ts + keyword-grants.ts.
    /// Keyword names the digital match can carry out from printed ratings.
    /// </summary>
    public static class KeywordRules
    {
        public static readonly string[] AllNames =
        {
            "Breaker", "Combo", "Deadlock", "Deflect", "Desperation", "Echo", "Elusive",
            "EX", "Flash", "Form", "Frenzy", "Gauge", "Multiple", "Powerful", "Quest",
            "Reversal", "Safe", "Shift", "Stun", "Tenacious", "Tension", "Terrain",
            "Throw", "Unique",
        };

        public static bool KeywordIsLive(PrintedKeywordData keyword, int rivalFoundations) =>
            keyword != null && (!keyword.deadlock || rivalFoundations > 10);

        public static bool LiveKeyword(CardData card, string name, int rivalFoundations)
        {
            if (card?.keywords == null) return false;
            foreach (var kw in card.keywords)
            {
                if (!string.Equals(kw.name, name, StringComparison.OrdinalIgnoreCase)) continue;
                if (KeywordIsLive(kw, rivalFoundations)) return true;
            }
            return false;
        }

        public static PrintedKeywordData FindLive(CardData card, string name, int rivalFoundations)
        {
            if (card?.keywords == null) return null;
            foreach (var kw in card.keywords)
            {
                if (!string.Equals(kw.name, name, StringComparison.OrdinalIgnoreCase)) continue;
                if (KeywordIsLive(kw, rivalFoundations)) return kw;
            }
            return null;
        }

        /// <summary>Desperation replaces printed difficulty while at half health or less.</summary>
        public static int? DesperationDifficulty(CardData card, int health, int maxHealth, int rivalFoundations)
        {
            if (health * 2 > maxHealth) return null;
            var kw = FindLive(card, "Desperation", rivalFoundations);
            if (kw == null || !kw.hasRating) return null;
            return kw.rating;
        }

        public static List<EncodedAbility> ResponseGrants(CardData card)
        {
            var grants = new List<EncodedAbility>();
            if (card?.keywords == null) return grants;

            for (int i = 0; i < card.keywords.Count; i++)
            {
                var kw = card.keywords[i];
                if (!kw.hasRating) continue;
                if (string.Equals(kw.name, "Breaker", StringComparison.OrdinalIgnoreCase))
                {
                    grants.Add(new EncodedAbility
                    {
                        id = $"kw-{card.id}-breaker-{i}",
                        cardId = card.id,
                        kind = AbilityKind.Response,
                        deadlock = kw.deadlock,
                        triggerEvent = "blocked",
                        triggerSelf = true,
                        triggerYou = true,
                        triggerZone = "cardPool",
                        responseResult = ResponseResultType.Breaker,
                        responseAmount = kw.rating,
                        text = $"Breaker: After you block with this card, your rival's next check to play a card gets -{kw.rating}.",
                    });
                }
                else if (string.Equals(kw.name, "Deflect", StringComparison.OrdinalIgnoreCase))
                {
                    grants.Add(new EncodedAbility
                    {
                        id = $"kw-{card.id}-deflect-{i}",
                        cardId = card.id,
                        kind = AbilityKind.Response,
                        deadlock = kw.deadlock,
                        triggerEvent = "before-damage",
                        responseResult = ResponseResultType.Deflect,
                        responseAmount = kw.rating,
                        text = $"Deflect: Before the damage step, that attack gets -{kw.rating} damage. Add this card to your card pool.",
                    });
                }
            }

            return grants;
        }
    }
}
