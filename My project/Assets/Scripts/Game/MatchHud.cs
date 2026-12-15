using System.Collections.Generic;
using System.Text;
using UnityEngine;
using UnityEngine.EventSystems;
using UnityEngine.InputSystem.UI;
using UnityEngine.UI;
using ProjectInfinity.Cards;

namespace ProjectInfinity.Game
{
    /// <summary>Screen-space match controls + scrolling log.</summary>
    public class MatchHud : MonoBehaviour
    {
        public MatchController controller;
        public MatchBootstrap bootstrap;

        Text _status;
        Text _log;
        Button _keep;
        Button _continue;
        Button _endCombat;
        Button _fail;
        Button _pass;
        Button _skipBlock;
        Button _playSelected;
        Button _commitExact;
        Transform _enhancePanel;
        readonly List<Button> _enhanceButtons = new();

        void Awake()
        {
            try
            {
                EnsureRefs();
                EnsureEventSystem();
                BuildUi();
            }
            catch (System.Exception ex)
            {
                Debug.LogError("MatchHud.Awake failed: " + ex);
            }
        }

        void Start()
        {
            // Controller may be AddComponent'd after us during Rebuild — resolve again.
            EnsureRefs();
            if (transform.Find("MatchHudCanvas") == null)
                BuildUi();
        }

        void OnEnable()
        {
            EnsureRefs();
            if (transform.Find("MatchHudCanvas") == null)
                BuildUi();
        }

        void Update()
        {
            EnsureRefs();
            if (transform.Find("MatchHudCanvas") == null)
                BuildUi();
            Refresh();
        }

        void EnsureRefs()
        {
            if (controller == null) controller = GetComponent<MatchController>() ?? FindAnyObjectByType<MatchController>();
            if (bootstrap == null) bootstrap = GetComponent<MatchBootstrap>() ?? FindAnyObjectByType<MatchBootstrap>();
        }

        static void EnsureEventSystem()
        {
            var existing = FindAnyObjectByType<EventSystem>();
            if (existing == null)
            {
                var es = new GameObject("EventSystem");
                if (Application.isPlaying) DontDestroyOnLoad(es);
                es.AddComponent<EventSystem>();
                var created = es.AddComponent<InputSystemUIInputModule>();
                TryAssignDefaultActions(created);
                return;
            }

            // Project is Input System–only — StandaloneInputModule receives no mouse events.
            var legacy = existing.GetComponent<StandaloneInputModule>();
            if (legacy != null)
            {
                if (Application.isPlaying) Destroy(legacy);
                else DestroyImmediate(legacy);
            }

            var module = existing.GetComponent<InputSystemUIInputModule>();
            if (module == null) module = existing.gameObject.AddComponent<InputSystemUIInputModule>();
            TryAssignDefaultActions(module);
        }

        static void TryAssignDefaultActions(InputSystemUIInputModule module)
        {
            if (module == null || module.actionsAsset != null) return;
            try { module.AssignDefaultActions(); }
            catch (System.Exception ex) { Debug.LogWarning("MatchHud: AssignDefaultActions failed: " + ex.Message); }
        }

        void BuildUi()
        {
            // Rebuild if an older layout is still present (e.g. bottom-blocking HudRoot).
            var existing = transform.Find("MatchHudCanvas");
            if (existing != null)
            {
                if (Application.isPlaying) Destroy(existing.gameObject);
                else DestroyImmediate(existing.gameObject);
            }

            var canvasGo = new GameObject("MatchHudCanvas");
            canvasGo.transform.SetParent(transform, false);
            var canvas = canvasGo.AddComponent<Canvas>();
            canvas.renderMode = RenderMode.ScreenSpaceOverlay;
            canvas.sortingOrder = 100;
            canvasGo.AddComponent<CanvasScaler>().uiScaleMode = CanvasScaler.ScaleMode.ScaleWithScreenSize;
            canvasGo.GetComponent<CanvasScaler>().referenceResolution = new Vector2(1920, 1080);
            canvasGo.AddComponent<GraphicRaycaster>();

            // Status/log sit in a non-blocking overlay so hand cards stay clickable.
            // Only buttons (and enhance chips) receive raycasts.
            var root = Panel(canvasGo.transform, "HudRoot", new Color(0f, 0f, 0f, 0f));
            var rootRt = root.GetComponent<RectTransform>();
            rootRt.anchorMin = Vector2.zero;
            rootRt.anchorMax = Vector2.one;
            rootRt.offsetMin = Vector2.zero;
            rootRt.offsetMax = Vector2.zero;
            root.GetComponent<Image>().raycastTarget = false;

            var statusBg = Panel(root.transform, "StatusBg", new Color(0f, 0f, 0f, 0.55f));
            statusBg.GetComponent<Image>().raycastTarget = false;
            var statusBgRt = statusBg.GetComponent<RectTransform>();
            // Top strip — keeps the bottom half free for the local hand.
            statusBgRt.anchorMin = new Vector2(0.01f, 0.78f);
            statusBgRt.anchorMax = new Vector2(0.62f, 0.99f);
            statusBgRt.offsetMin = Vector2.zero;
            statusBgRt.offsetMax = Vector2.zero;

            _status = MakeText(statusBg.transform, "Status", 18, TextAnchor.UpperLeft);
            var statusRt = _status.GetComponent<RectTransform>();
            statusRt.anchorMin = new Vector2(0.02f, 0.45f);
            statusRt.anchorMax = new Vector2(0.98f, 0.98f);
            statusRt.offsetMin = Vector2.zero;
            statusRt.offsetMax = Vector2.zero;
            _status.raycastTarget = false;

            _log = MakeText(statusBg.transform, "Log", 14, TextAnchor.UpperLeft);
            var logRt = _log.GetComponent<RectTransform>();
            logRt.anchorMin = new Vector2(0.02f, 0.02f);
            logRt.anchorMax = new Vector2(0.98f, 0.42f);
            logRt.offsetMin = Vector2.zero;
            logRt.offsetMax = Vector2.zero;
            _log.horizontalOverflow = HorizontalWrapMode.Wrap;
            _log.verticalOverflow = VerticalWrapMode.Truncate;
            _log.raycastTarget = false;

            var btnPanel = Panel(root.transform, "Buttons", new Color(0f, 0f, 0f, 0.45f));
            btnPanel.GetComponent<Image>().raycastTarget = false;
            var btnRt = btnPanel.GetComponent<RectTransform>();
            // Right rail only — does not cover the hand fan.
            btnRt.anchorMin = new Vector2(0.78f, 0.08f);
            btnRt.anchorMax = new Vector2(0.99f, 0.72f);
            btnRt.offsetMin = Vector2.zero;
            btnRt.offsetMax = Vector2.zero;

            var grid = btnPanel.AddComponent<GridLayoutGroup>();
            grid.cellSize = new Vector2(168, 44);
            grid.spacing = new Vector2(6, 6);
            grid.constraint = GridLayoutGroup.Constraint.FixedColumnCount;
            grid.constraintCount = 1;
            grid.childAlignment = TextAnchor.UpperCenter;
            grid.padding = new RectOffset(8, 8, 8, 8);

            _keep = MakeButton(btnPanel.transform, "Keep", () => Fire(GameActionType.Keep));
            _continue = MakeButton(btnPanel.transform, "Continue", () => Fire(GameActionType.Continue));
            _playSelected = MakeButton(btnPanel.transform, "Play Selected", () =>
            {
                EnsureRefs();
                controller?.TryPlaySelected();
            });
            _endCombat = MakeButton(btnPanel.transform, "End Combat", () => Fire(GameActionType.EndCombat));
            _fail = MakeButton(btnPanel.transform, "Fail Check", () => Fire(GameActionType.FailCheck));
            _commitExact = MakeButton(btnPanel.transform, "Commit Exact", () =>
            {
                EnsureRefs();
                controller?.TryCommitExact();
            });
            _pass = MakeButton(btnPanel.transform, "Pass", () => Fire(GameActionType.Pass));
            _skipBlock = MakeButton(btnPanel.transform, "Skip Block", () => Fire(GameActionType.SkipBlock));

            var enhanceGo = Panel(canvasGo.transform, "EnhancePanel", new Color(0f, 0f, 0f, 0.45f));
            enhanceGo.GetComponent<Image>().raycastTarget = false;
            _enhancePanel = enhanceGo.transform;
            var enhRt = enhanceGo.GetComponent<RectTransform>();
            // Mid-right, above the button rail — not over the hand.
            enhRt.anchorMin = new Vector2(0.55f, 0.74f);
            enhRt.anchorMax = new Vector2(0.77f, 0.98f);
            enhRt.offsetMin = Vector2.zero;
            enhRt.offsetMax = Vector2.zero;
            var enhGrid = enhanceGo.AddComponent<GridLayoutGroup>();
            enhGrid.cellSize = new Vector2(260, 40);
            enhGrid.spacing = new Vector2(6, 6);
            enhGrid.constraint = GridLayoutGroup.Constraint.FixedColumnCount;
            enhGrid.constraintCount = 2;
            enhGrid.childAlignment = TextAnchor.MiddleLeft;
            enhanceGo.SetActive(false);
        }

        void Fire(GameActionType type)
        {
            EnsureRefs();
            if (controller == null)
            {
                Debug.LogWarning("MatchHud: no MatchController — button ignored");
                return;
            }
            controller.Apply(new GameAction { type = type });
        }

        void Refresh()
        {
            var state = bootstrap != null ? bootstrap.State : null;
            if (state == null)
            {
                if (_status != null) _status.text = "No match";
                return;
            }

            var active = state.players[(int)state.active];
            var rival = state.players[(int)GameEngine.Rival(state.active)];
            string check = state.check != null
                ? $" CHECK {state.check.kind} {state.check.checkValue}/{state.check.difficulty} (need {state.check.difficulty - state.check.checkValue} commit)"
                : "";
            var nums = GameEngine.AttackNumbers(state);
            string attack = nums != null
                ? $" ATK spd {nums.Value.speed} dmg {nums.Value.damage} {nums.Value.zone}"
                : "";
            string selected = "";
            if (controller?.cardInput?.Selected?.Data != null)
                selected = $"\nSelected: {controller.cardInput.Selected.Data.name} — Play Selected or double-click";
            string hint = HintFor(state, active);
            _status.text =
                $"Turn {state.turn} · {state.step} · Active {active.name} · Priority {state.players[(int)state.priority].name}\n" +
                $"{active.name} HP {active.health}/{active.maxHealth}  hand {active.hand.Count}  stage {active.stage.Count}  pool {active.cardPool.Count}\n" +
                $"{rival.name} HP {rival.health}/{rival.maxHealth}  hand {rival.hand.Count}  stage {rival.stage.Count}" +
                check + attack + selected + "\n" + hint;

            var sb = new StringBuilder();
            int start = Mathf.Max(0, state.log.Count - 8);
            for (int i = start; i < state.log.Count; i++)
                sb.AppendLine(state.log[i]);
            _log.text = sb.ToString();

            SetActive(_keep, state.step == Step.Mulligan);
            SetActive(_continue, state.step is Step.Ready or Step.Draw);
            SetActive(_playSelected, (state.step == Step.Combat || state.step == Step.Block) && state.check == null);
            SetActive(_endCombat, state.step == Step.Combat && state.check == null);
            SetActive(_fail, state.check != null);
            SetActive(_commitExact, state.check != null);
            SetActive(_pass, state.step == Step.Enhance);
            SetActive(_skipBlock, state.step == Step.Block && state.check == null);

            RefreshEnhanceButtons(state);
        }

        void RefreshEnhanceButtons(GameState state)
        {
            if (_enhancePanel == null) return;
            bool show = state.step == Step.Enhance;
            _enhancePanel.gameObject.SetActive(show);
            if (!show) return;

            var legal = GameEngine.LegalEnhances(state);
            while (_enhanceButtons.Count < legal.Length)
            {
                int idx = _enhanceButtons.Count;
                var btn = MakeButton(_enhancePanel, "Enhance", () => UseEnhance(idx));
                _enhanceButtons.Add(btn);
            }

            for (int i = 0; i < _enhanceButtons.Count; i++)
            {
                bool on = i < legal.Length;
                _enhanceButtons[i].gameObject.SetActive(on);
                if (!on) continue;
                var label = _enhanceButtons[i].GetComponentInChildren<Text>();
                if (label != null)
                {
                    string text = legal[i].ability.text ?? legal[i].ability.id;
                    if (text.Length > 42) text = text.Substring(0, 40) + "…";
                    label.text = text;
                    label.fontSize = 14;
                }
            }
        }

        void UseEnhance(int index)
        {
            EnsureRefs();
            var state = bootstrap?.State;
            if (state == null || controller == null) return;
            var legal = GameEngine.LegalEnhances(state);
            if (index < 0 || index >= legal.Length) return;
            var e = legal[index];
            controller.Apply(new GameAction
            {
                type = GameActionType.Enhance,
                abilityId = e.ability.id,
                uid = e.uid,
            });
        }

        static string HintFor(GameState state, PlayerState active)
        {
            if (state.check != null)
                return "Pass the check with Commit Exact, or Fail Check (fails end combat).";
            return state.step switch
            {
                Step.Mulligan => "Keep your hand (or mulligan later).",
                Step.Ready => "Continue — ready foundations.",
                Step.Draw => "Continue — draw up to hand size.",
                Step.Combat when active.openingTurn =>
                    "Opening turn: play foundations only, then End Combat. No attacks yet.",
                Step.Combat => "Click a hand card, then Play Selected (or double-click). You may play multiple attacks; End Combat ends your turn.",
                Step.Enhance => "Use an enhance button or Pass. Both players must pass.",
                Step.Block => "Skip Block, or select a blocker and Play Selected / double-click.",
                Step.Over => state.winner.HasValue
                    ? $"{state.players[(int)state.winner.Value].name} wins."
                    : "Match over.",
                _ => "",
            };
        }

        static void SetActive(Button b, bool on)
        {
            if (b == null) return;
            // Hide inert buttons so a step only shows actions that do something.
            b.gameObject.SetActive(on);
            b.interactable = on;
            var colors = b.colors;
            colors.colorMultiplier = 1f;
            b.colors = colors;
        }

        static GameObject Panel(Transform parent, string name, Color color)
        {
            var go = new GameObject(name, typeof(RectTransform), typeof(Image));
            go.transform.SetParent(parent, false);
            go.GetComponent<Image>().color = color;
            return go;
        }

        static Text MakeText(Transform parent, string name, int size, TextAnchor anchor)
        {
            var go = new GameObject(name, typeof(RectTransform), typeof(Text));
            go.transform.SetParent(parent, false);
            var t = go.GetComponent<Text>();
            t.font = Resources.GetBuiltinResource<Font>("LegacyRuntime.ttf");
            if (t.font == null) t.font = Resources.GetBuiltinResource<Font>("Arial.ttf");
            t.fontSize = size;
            t.color = Color.white;
            t.alignment = anchor;
            t.horizontalOverflow = HorizontalWrapMode.Wrap;
            t.verticalOverflow = VerticalWrapMode.Truncate;
            t.raycastTarget = false;
            return t;
        }

        static Button MakeButton(Transform parent, string label, UnityEngine.Events.UnityAction onClick)
        {
            var go = new GameObject(label, typeof(RectTransform), typeof(Image), typeof(Button));
            go.transform.SetParent(parent, false);
            var img = go.GetComponent<Image>();
            img.color = new Color(0.18f, 0.2f, 0.24f, 0.95f);
            img.raycastTarget = true;
            var btn = go.GetComponent<Button>();
            btn.targetGraphic = img;
            btn.transition = Selectable.Transition.ColorTint;
            btn.onClick.AddListener(onClick);

            var text = MakeText(go.transform, "Label", 18, TextAnchor.MiddleCenter);
            text.text = label;
            var tr = text.GetComponent<RectTransform>();
            tr.anchorMin = Vector2.zero;
            tr.anchorMax = Vector2.one;
            tr.offsetMin = Vector2.zero;
            tr.offsetMax = Vector2.zero;
            return btn;
        }
    }
}
