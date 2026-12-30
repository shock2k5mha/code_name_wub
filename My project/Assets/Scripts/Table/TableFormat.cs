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

    /// <summary>Standard Format rules for leaving the card pool during the End Phase.</summary>
    public sealed class TableFormatRules
    {
        public string Name { get; }

        public TableFormatRules(string name)
        {
            Name = name;
        }

        /// <summary>
        /// Standard clearing: foundations, assets, and backups build to the stage.
        /// A copy of the starting character builds and attaches.
        /// An attack that dealt damage may go to momentum. Attacks have not dealt damage yet,
        /// so those attacks discard until the attack sequence exists.
        /// Actions, failed plays, and other characters discard.
        /// </summary>
        public TableClearDestination Destination(string cardId, string startingCharacterId, bool dealtDamage)
        {
            string type = TableCardCatalog.TypeOf(cardId);
            if (type == "foundation" || type == "asset" || type == "backup")
                return TableClearDestination.Stage;
            if (type == "character" && cardId == startingCharacterId)
                return TableClearDestination.Stage;
            if (type == "attack" && dealtDamage)
                return TableClearDestination.Momentum;
            return TableClearDestination.Discard;
        }
    }
}
