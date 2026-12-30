namespace ProjectInfinity.Table
{
    /// <summary>
    /// Current play format. Standard is the format in use now.
    /// End Phase destinations live here so another format can replace the build rules
    /// without rewriting the table controllers.
    /// </summary>
    public static class TableFormat
    {
        public const string StandardName = "Standard";

        public static string CurrentName => StandardName;

        public static TableFormatRules Current => Standard;

        public static readonly TableFormatRules Standard = new TableFormatRules(StandardName);
    }

    public enum TableClearDestination
    {
        Discard,
        Stage,
        Momentum
    }

    /// <summary>Standard Format rules for deck construction and the End Phase.</summary>
    public sealed class TableFormatRules
    {
        public string Name { get; }

        /// <summary>Standard Format keeps the starting character out of the 60-card main deck.</summary>
        public bool AllowCharacterInMainDeck { get; }

        public TableFormatRules(string name)
        {
            Name = name;
            AllowCharacterInMainDeck = false;
        }

        public bool MainDeckAllows(string cardId)
        {
            if (AllowCharacterInMainDeck) return true;
            return TableCardCatalog.TypeOf(cardId) != "character";
        }

        /// <summary>
        /// Standard clearing: foundations, assets, and backups build to the stage.
        /// An attack that dealt damage may go to momentum. Attacks are handled later,
        /// so those attacks discard until that choice exists.
        /// Actions and other cards that do not build discard.
        /// Character cards are not legal in a Standard main deck.
        /// </summary>
        public TableClearDestination Destination(string cardId, bool dealtDamage)
        {
            string type = TableCardCatalog.TypeOf(cardId);
            if (type == "foundation" || type == "asset" || type == "backup")
                return TableClearDestination.Stage;
            if (type == "attack" && dealtDamage)
                return TableClearDestination.Momentum;
            return TableClearDestination.Discard;
        }
    }
}
