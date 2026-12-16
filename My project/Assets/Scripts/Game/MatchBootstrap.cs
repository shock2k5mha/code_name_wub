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
        public bool useFrozenPool = true;
        public bool autoKeepMulligan = true;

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

            // Demo cards must not sit on the board when a real match boots.
            foreach (var demo in FindObjectsByType<TableCardDemo>())
            {
                demo.loadOnStart = false;
                demo.enabled = false;
                DestroyImmediate(demo);
            }

            EnsureFreshTable();

            var characters = CardCatalog.OfType("character").Take(2).ToList();
            if (characters.Count < 2)
            {
                Debug.LogError("MatchBootstrap: need at least 2 characters in catalog");
                return;
            }

            string[] main;
            if (useFrozenPool)
            {
                // Seed decks with frozen encoded cards + filler foundations/attacks.
                var frozen = Abilities.FrozenCardIds
                    .Where(id => CardCatalog.TryGet(id, out _))
                    .SelectMany(id => Enumerable.Repeat(id, 3))
                    .ToArray();
                // Prefer low-difficulty attacks so early hotseat can pass checks.
                var easyAttacks = CardCatalog.OfType("attack")
                    .Where(c => c.hasDifficulty && c.difficulty <= 2)
                    .Take(12)
                    .Select(c => c.id);
                var moreAttacks = CardCatalog.OfType("attack").Take(12).Select(c => c.id);
                var foundations = CardCatalog.OfType("foundation").Take(24).Select(c => c.id);
                main = frozen.Concat(foundations).Concat(easyAttacks).Concat(moreAttacks).ToArray();
            }
            else
            {
                main = CardCatalog.OfType("foundation").Take(30)
                    .Concat(CardCatalog.OfType("attack").Take(20))
                    .Select(c => c.id).ToArray();
            }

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
            if (autoKeepMulligan)
            {
                State = GameEngine.Apply(State, new GameAction { type = GameActionType.Keep });
                State = GameEngine.Apply(State, new GameAction { type = GameActionType.Keep });
            }

            Debug.Log(
                $"MatchBootstrap seed={seed} step={State.step} active={State.active} " +
                $"P0 hand={State.players[0].hand.Count} deck={State.players[0].deck.Count} " +
                $"P1 hand={State.players[1].hand.Count} deck={State.players[1].deck.Count}");

            var presenter = GetComponent<MatchTablePresenter>();
            if (presenter == null) presenter = gameObject.AddComponent<MatchTablePresenter>();
            presenter.tableRoot = tableRoot;
            presenter.Present(State);

            // Controller before Hud so Awake can resolve the reference.
            var controller = GetComponent<MatchController>() ?? gameObject.AddComponent<MatchController>();
            var hud = GetComponent<MatchHud>() ?? gameObject.AddComponent<MatchHud>();
            hud.controller = controller;
            hud.bootstrap = this;
            controller.bootstrap = this;
            if (controller.presenter == null)
                controller.presenter = presenter;

            if (FindAnyObjectByType<CardInput>() == null)
            {
                var inputGo = new GameObject("CardInput");
                inputGo.AddComponent<CardInput>();
            }
            controller.cardInput = FindAnyObjectByType<CardInput>();

            var camRig = GetComponent<MatchTableCamera>() ?? gameObject.AddComponent<MatchTableCamera>();
            camRig.tableRoot = tableRoot;
            camRig.targetCamera = Camera.main;
            camRig.Frame();
        }

        void EnsureFreshTable()
        {
            // Always rebuild so BoardWidth / zone layout changes apply immediately.
            Transform parent = tableRoot != null ? tableRoot.parent : null;
            if (tableRoot != null)
            {
                DestroyImmediate(tableRoot.gameObject);
                tableRoot = null;
            }

            var stale = GameObject.Find("PlayTable3D");
            while (stale != null)
            {
                DestroyImmediate(stale);
                stale = GameObject.Find("PlayTable3D");
            }

            var built = PlayTable3DBuilder.Build(parent);
            tableRoot = built.transform;
        }
    }
}
