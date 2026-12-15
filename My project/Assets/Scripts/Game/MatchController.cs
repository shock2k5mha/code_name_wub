using UnityEngine;
using UnityEngine.InputSystem;
using ProjectInfinity.Cards;
using ProjectInfinity.Table;

namespace ProjectInfinity.Game
{
    /// <summary>
    /// Local hotseat driver: selected hand card → Play; keyboard shortcuts for Keep/Continue/EndCombat/Fail.
    /// Uses the new Input System (project activeInputHandler = Input System Package).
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

            var keyboard = Keyboard.current;
            var mouse = Mouse.current;

            if (keyboard != null)
            {
                if (keyboard.kKey.wasPressedThisFrame && State.step == Step.Mulligan)
                    Apply(new GameAction { type = GameActionType.Keep });

                if (keyboard.cKey.wasPressedThisFrame)
                    Apply(new GameAction { type = GameActionType.Continue });

                if (keyboard.eKey.wasPressedThisFrame)
                    Apply(new GameAction { type = GameActionType.EndCombat });

                if (keyboard.fKey.wasPressedThisFrame && State.check != null)
                    Apply(new GameAction { type = GameActionType.FailCheck });

                if (keyboard.pKey.wasPressedThisFrame && State.step is Step.Enhance or Step.Blitz)
                    Apply(new GameAction { type = GameActionType.Pass });

                if (keyboard.bKey.wasPressedThisFrame && State.step == Step.Block)
                    Apply(new GameAction { type = GameActionType.SkipBlock });
            }

            // RMB / Enter: play from hand, or block with hand, depending on step
            if (cardInput != null && cardInput.Selected != null)
            {
                bool confirm =
                    (keyboard != null && keyboard.enterKey.wasPressedThisFrame) ||
                    (mouse != null && mouse.rightButton.wasPressedThisFrame);
                if (confirm)
                    TryPlaySelected();
            }
        }

        public void TryPlaySelected()
        {
            var view = cardInput?.Selected;
            if (view?.Data == null || State == null) return;
            if (string.IsNullOrEmpty(view.InstanceUid))
            {
                Debug.Log("MatchController: selected card has no instance uid");
                return;
            }

            if (State.step == Step.Block && State.check == null)
            {
                var defender = State.players[(int)GameEngine.Rival(State.active)];
                if (defender.hand.Find(c => c.uid == view.InstanceUid) != null)
                {
                    Apply(new GameAction { type = GameActionType.Block, uid = view.InstanceUid });
                    return;
                }
            }

            if (State.step != Step.Combat || State.check != null) return;

            var player = State.players[(int)State.active];
            if (player.hand.Find(c => c.uid == view.InstanceUid) == null)
            {
                Debug.Log("MatchController: selected card is not in the active player's hand");
                return;
            }

            Apply(new GameAction { type = GameActionType.Play, uid = view.InstanceUid });
        }

        /// <summary>Commit exactly the shortfall using character then uncommitted foundations.</summary>
        public void TryCommitExact()
        {
            if (State?.check == null) return;
            int need = State.check.difficulty - State.check.checkValue;
            if (need <= 0) return;

            var player = State.players[(int)State.check.seat];
            var uids = new System.Collections.Generic.List<string>();
            if (!player.characterCommitted)
            {
                uids.Add("character");
                need--;
            }
            foreach (var card in player.stage)
            {
                if (need <= 0) break;
                if (card.committed) continue;
                if (!CardCatalog.TryGet(card.cardId, out var d) || !d.IsFoundation) continue;
                uids.Add(card.uid);
                need--;
            }

            if (uids.Count != State.check.difficulty - State.check.checkValue)
            {
                Debug.Log($"MatchController: need exactly {State.check.difficulty - State.check.checkValue} commits, only have {uids.Count}");
                return;
            }

            Apply(new GameAction { type = GameActionType.Commit, cardUids = uids.ToArray() });
        }

        public void Apply(GameAction action)
        {
            if (bootstrap == null) bootstrap = GetComponent<MatchBootstrap>();
            if (bootstrap == null || bootstrap.State == null) return;
            if (presenter == null) presenter = GetComponent<MatchTablePresenter>();

            var next = GameEngine.Apply(bootstrap.State, action);
            bootstrap.SetState(next);
            if (autoPresent && presenter != null)
                presenter.Present(next);

            if (next.log.Count > 0)
                Debug.Log("[Match] " + next.log[next.log.Count - 1]);
        }
    }
}
