namespace ProjectInfinity.Table
{
    /// <summary>
    /// Test deck for the current board: the saved Test: Alisa Bosconovitch list, 60 cards.
    /// The first draw takes the last card in this list.
    /// </summary>
    public static class TablePlayerDeck
    {
        public const string CharacterId = "tk802-001";
        public const string CharacterImageUrl = "https://uvsultra.online/images/extensions/tk802/001-preview.jpg";
        public const int HandSize = 6;

        public static readonly string[] CardIds =
        {
            "cha03gmm-007", "cha03gmm-007", "cha03gmm-007", "cha03gmm-007",
            "cha03gmm-008", "cha03gmm-008", "cha03gmm-008", "cha03gmm-008",
            "cha03gmm-017", "cha03gmm-017", "cha03gmm-017", "cha03gmm-017",
            "cha03gmm-018", "cha03gmm-018", "cha03gmm-018", "cha03gmm-018",
            "gdz01-058", "gdz01-058", "gdz01-058", "gdz01-058",
            "gdz01-059", "gdz01-059", "gdz01-059", "gdz01-059",
            "gdz01-060", "gdz01-060", "gdz01-060", "gdz01-060",
            "gdz01-061", "gdz01-061", "gdz01-061", "gdz01-061",
            "gdz01-062", "gdz01-062", "gdz01-062", "gdz01-062",
            "gdz01-063", "gdz01-063", "gdz01-063", "gdz01-063",
            "gdz01-101", "gdz01-101", "gdz01-101", "gdz01-101",
            "gdz01-102", "gdz01-102", "gdz01-102", "gdz01-102",
            "gdz01-112", "gdz01-112", "gdz01-112", "gdz01-112",
            "gdz01-114", "gdz01-114", "gdz01-114", "gdz01-114",
            "gdz01-124", "gdz01-124", "gdz01-124", "gdz01-124",
        };

        public static bool MainDeckIsLegal()
        {
            return DeckCardsAreLegal(CardIds);
        }

        public static bool DeckCardsAreLegal(string[] cardIds)
        {
            if (cardIds == null) return true;
            foreach (var id in cardIds)
            {
                if (!TableFormat.Current.DeckCardAllowed(id)) return false;
            }
            return true;
        }

        public static string ImageUrl(string cardId)
        {
            // gdz01-058 -> https://uvsultra.online/images/extensions/gdz01/058-preview.jpg
            var set = cardId.Substring(0, cardId.IndexOf('-'));
            var number = cardId.Substring(cardId.IndexOf('-') + 1);
            return "https://uvsultra.online/images/extensions/" + set + "/" + number + "-preview.jpg";
        }
    }
}
