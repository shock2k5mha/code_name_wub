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

        /// <summary>
        /// Standard Format: a card needs a printed difficulty to be in the main deck or side deck.
        /// The starting character is separate and is not part of either deck.
        /// </summary>
        public bool RequirePrintedDifficulty { get; }

        public TableFormatRules(string name)
        {
            Name = name;
            RequirePrintedDifficulty = true;
        }

        public bool DeckCardAllowed(string cardId)
        {
            if (!RequirePrintedDifficulty) return true;
            return TableCardCatalog.HasPrintedDifficulty(cardId);
        }

        /// <summary>
        /// Standard clearing: foundations, assets, and backups build to the stage.
        /// An attack that dealt damage may go to momentum. Attacks are handled later,
        /// so those attacks discard until that choice exists.
        /// Actions and other cards that do not build discard.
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
