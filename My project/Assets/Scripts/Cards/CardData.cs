using System;
using System.Collections.Generic;

namespace ProjectInfinity.Cards
{
    [Serializable]
    public class PrintedKeywordData
    {
        public string name;
        public int rating;
        public bool hasRating;
        public bool deadlock;
        public string requirement;
    }

    [Serializable]
    public class CardData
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
        public List<string> symbols = new();
        public List<string> traits = new();
        public List<string> attunedSymbols = new();
        public List<PrintedKeywordData> keywords = new();

        public int difficulty;
        public bool hasDifficulty;
        public int check;
        public bool hasCheck;
        public int block;
        public bool hasBlock;
        public string blockZone;
        public int speed;
        public bool hasSpeed;
        public int damage;
        public bool hasDamage;
        public string attackZone;
        public int vitality;
        public bool hasVitality;
        public int handSize;
        public bool hasHandSize;

        public bool IsCharacter =>
            string.Equals(type, "character", StringComparison.OrdinalIgnoreCase);

        public bool IsFoundation =>
            string.Equals(type, "foundation", StringComparison.OrdinalIgnoreCase);
    }
}
