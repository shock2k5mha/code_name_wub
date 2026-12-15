using UnityEngine;
using ProjectInfinity.Cards;
using ProjectInfinity.Table;

namespace ProjectInfinity.Game
{
    /// <summary>
    /// Local hotseat driver: selected hand card → Play; keyboard shortcuts for Keep/Continue/EndCombat/Fail.
    /// </summary>
    public class MatchController : MonoBehaviour
    {
        public MatchBootstrap bootstrap;
        public MatchTablePresenter presenter;
        public CardInput cardInput;
        public bool autoPresent = true;

        public GameState State => bootstrap != null ? bootstrap.State : null;

        void Awake()
        {
            if (bootstrap == null) bootstrap = GetComponent<MatchBootstrap>();
            if (presenter == null) presenter = GetComponent<MatchTablePresenter>();
            if (cardInput == null) cardInput = FindAnyObjectByType<CardInput>();
        }

        void Update()
        {
            if (State == null) return;

            // Keep / mulligan helpers
            if (Input.GetKeyDown(KeyCode.K) && State.step == Step.Mulligan)
                Apply(new GameAction { type = GameActionType.Keep });

            if (Input.GetKeyDown(KeyCode.C))
                Apply(new GameAction { type = GameActionType.Continue });

            if (Input.GetKeyDown(KeyCode.E))
                Apply(new GameAction { type = GameActionType.EndCombat });

            if (Input.GetKeyDown(KeyCode.F) && State.check != null)
                Apply(new GameAction { type = GameActionType.FailCheck });

            if (Input.GetKeyDown(KeyCode.P) && State.step == Step.Enhance)
                Apply(new GameAction { type = GameActionType.Pass });

            // Double-click / Enter on selected hand card → Play
            if (cardInput != null && cardInput.Selected != null)
            {
                bool confirm = Input.GetKeyDown(KeyCode.Return) || Input.GetMouseButtonDown(1);
                if (confirm)
                    TryPlaySelected();
            }
        }

        public void TryPlaySelected()
        {
            var view = cardInput?.Selected;
            if (view?.Data == null || State == null) return;
            if (State.step != Step.Combat || State.check != null) return;

            if (string.IsNullOrEmpty(view.InstanceUid))
            {
                Debug.Log("MatchController: selected card has no instance uid");
                return;
            }

            var player = State.players[(int)State.active];
            if (player.hand.Find(c => c.uid == view.InstanceUid) == null)
            {
                Debug.Log("MatchController: selected card is not in the active player's hand");
                return;
            }

            Apply(new GameAction { type = GameActionType.Play, uid = view.InstanceUid });
        }

        public void Apply(GameAction action)
        {
            if (bootstrap == null || bootstrap.State == null) return;
            var next = GameEngine.Apply(bootstrap.State, action);
            // MatchBootstrap.State setter — use reflection-free field via public API
            SetState(next);
            if (autoPresent && presenter != null)
                presenter.Present(next);

            if (next.log.Count > 0)
                Debug.Log("[Match] " + next.log[next.log.Count - 1]);
        }

        void SetState(GameState state)
        {
            // MatchBootstrap exposes State { get; private set; } — add a method there.
            bootstrap.SetState(state);
        }
    }
}
