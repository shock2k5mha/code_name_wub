using System.Linq;
using UnityEngine;
using ProjectInfinity.Cards;
using ProjectInfinity.Table;

namespace ProjectInfinity.Game
{
    /// <summary>
    /// Editor/play bootstrap: create a seeded match from catalog cards and refresh the 3D table.
    /// </summary>
    public class MatchBootstrap : MonoBehaviour
    {
        public Transform tableRoot;
        public uint seed = 42;
        public bool rebuildOnStart = true;

        public GameState State { get; private set; }

        public void SetState(GameState state) => State = state;

        void Start()
        {
            if (rebuildOnStart) Rebuild();
        }

        [ContextMenu("Rebuild Match")]
        public void Rebuild()
        {
            CardCatalog.EnsureLoaded();
            if (tableRoot == null)
            {
                var t = GameObject.Find("PlayTable3D");
                if (t != null) tableRoot = t.transform;
            }

            var characters = CardCatalog.OfType("character").Take(2).ToList();
            if (characters.Count < 2)
            {
                Debug.LogError("MatchBootstrap: need at least 2 characters in catalog");
                return;
            }

            var foundations = CardCatalog.OfType("foundation").Take(30).Select(c => c.id).ToArray();
            var attacks = CardCatalog.OfType("attack").Take(20).Select(c => c.id).ToArray();
            var main = foundations.Concat(attacks).ToArray();

            var first = new MatchFactory.DeckLoad
            {
                name = "Player",
                characterId = characters[0].id,
                mainCardIds = main,
            };
            var second = new MatchFactory.DeckLoad
            {
                name = "Rival",
                characterId = characters[1].id,
                mainCardIds = main,
            };

            State = MatchFactory.CreateGame(first, second, seed);
            Debug.Log(
                $"MatchBootstrap seed={seed} step={State.step} active={State.active} " +
                $"P0 hand={State.players[0].hand.Count} deck={State.players[0].deck.Count} " +
                $"P1 hand={State.players[1].hand.Count} deck={State.players[1].deck.Count}");

            var presenter = GetComponent<MatchTablePresenter>();
            if (presenter == null) presenter = gameObject.AddComponent<MatchTablePresenter>();
            presenter.tableRoot = tableRoot;
            presenter.Present(State);
        }
    }
}
