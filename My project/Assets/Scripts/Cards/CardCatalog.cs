using System;
using System.Collections.Generic;
using System.IO;
using UnityEngine;

namespace ProjectInfinity.Cards
{
    /// <summary>Loads the hub card catalog from StreamingAssets/cards.json.</summary>
    public static class CardCatalog
    {
        [Serializable]
        class CardList
        {
            public List<RawCard> items;
        }

        [Serializable]
        class RawCard
        {
            public string id;
            public string name;
            public string type;
            public string set;
            public string setName;
            public string number;
            public string rarity;
            public string effect;
            public string imageUrl;
            public string[] symbols;
            public string[] traits;
            public string[] attunedSymbols;
            public RawKeyword[] keywords;
            public int difficulty = int.MinValue;
            public int check = int.MinValue;
            public int block = int.MinValue;
            public string blockZone;
            public int speed = int.MinValue;
            public int damage = int.MinValue;
            public string attackZone;
            public int vitality = int.MinValue;
            public int handSize = int.MinValue;
        }

        [Serializable]
        class RawKeyword
        {
            public string name;
            public int rating = int.MinValue;
            public bool deadlock;
            public string requirement;
        }

        static Dictionary<string, CardData> _byId;
        static List<CardData> _all;

        public static IReadOnlyList<CardData> All
        {
            get
            {
                EnsureLoaded();
                return _all;
            }
        }

        public static bool TryGet(string id, out CardData card)
        {
            EnsureLoaded();
            return _byId.TryGetValue(id, out card);
        }

        public static CardData Get(string id)
        {
            if (!TryGet(id, out var card))
                throw new KeyNotFoundException("Card not found: " + id);
            return card;
        }

        public static IEnumerable<CardData> OfType(string type)
        {
            EnsureLoaded();
            foreach (var c in _all)
                if (string.Equals(c.type, type, StringComparison.OrdinalIgnoreCase))
                    yield return c;
        }

        public static void EnsureLoaded()
        {
            if (_all != null) return;

            var path = Path.Combine(Application.streamingAssetsPath, "cards.json");
            if (!File.Exists(path))
            {
                var alt = Path.GetFullPath(Path.Combine(Application.dataPath, "..", "..", "web", "src", "data", "cards.json"));
                if (File.Exists(alt))
                {
                    var raw = File.ReadAllText(alt);
                    if (raw.TrimStart().StartsWith("["))
                        raw = "{\"items\":" + raw + "}";
                    Parse(raw);
                    return;
                }

                Debug.LogError("CardCatalog: missing cards.json at " + path);
                _all = new List<CardData>();
                _byId = new Dictionary<string, CardData>();
                return;
            }

            Parse(File.ReadAllText(path));
        }

        static void Parse(string json)
        {
            var list = JsonUtility.FromJson<CardList>(json);
            _all = new List<CardData>(list.items?.Count ?? 0);
            _byId = new Dictionary<string, CardData>(list.items?.Count ?? 0);
            if (list.items == null) return;

            foreach (var raw in list.items)
            {
                if (raw == null || string.IsNullOrEmpty(raw.id)) continue;
                var card = ToCard(raw);
                _all.Add(card);
                _byId[card.id] = card;
            }

            Debug.Log($"CardCatalog loaded {_all.Count} cards");
        }

        static CardData ToCard(RawCard raw)
        {
            var card = new CardData
            {
                id = raw.id,
                name = raw.name,
                type = raw.type,
                set = raw.set,
                setName = raw.setName,
                number = raw.number,
                rarity = raw.rarity,
                effect = raw.effect,
                imageUrl = raw.imageUrl,
                blockZone = raw.blockZone,
                attackZone = raw.attackZone,
            };

            if (raw.symbols != null) card.symbols.AddRange(raw.symbols);
            if (raw.traits != null) card.traits.AddRange(raw.traits);
            if (raw.attunedSymbols != null) card.attunedSymbols.AddRange(raw.attunedSymbols);

            if (raw.keywords != null)
            {
                foreach (var k in raw.keywords)
                {
                    if (k == null || string.IsNullOrEmpty(k.name)) continue;
                    var pk = new PrintedKeywordData
                    {
                        name = k.name,
                        deadlock = k.deadlock,
                        requirement = k.requirement,
                    };
                    if (k.rating != int.MinValue)
                    {
                        pk.hasRating = true;
                        pk.rating = k.rating;
                    }
                    card.keywords.Add(pk);
                }
            }

            Assign(raw.difficulty, v => { card.hasDifficulty = true; card.difficulty = v; });
            Assign(raw.check, v => { card.hasCheck = true; card.check = v; });
            Assign(raw.block, v => { card.hasBlock = true; card.block = v; });
            Assign(raw.speed, v => { card.hasSpeed = true; card.speed = v; });
            Assign(raw.damage, v => { card.hasDamage = true; card.damage = v; });
            Assign(raw.vitality, v => { card.hasVitality = true; card.vitality = v; });
            Assign(raw.handSize, v => { card.hasHandSize = true; card.handSize = v; });
            return card;
        }

        static void Assign(int raw, Action<int> set)
        {
            if (raw != int.MinValue) set(raw);
        }

        public static void Unload()
        {
            _all = null;
            _byId = null;
        }
    }
}
