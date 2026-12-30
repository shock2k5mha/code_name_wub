using System.Collections.Generic;
using UnityEngine;
using UnityEngine.InputSystem;

namespace ProjectInfinity.Table
{
    /// <summary>
    /// Opening setup, then turn flow: Start Phase steps, Combat Phase, then End Phase.
    /// The bottom player goes first. The first player's first Review Step is skipped.
    /// </summary>
    public class TableMatchPhase : MonoBehaviour
    {
        public enum Step
        {
            Ready,
            Review,
            Draw,
            Combat,
            End
        }

        enum Setup
        {
            Opening,
            PlayerMulligan,
            PlayerRedraw,
            RivalMulligan,
            RivalRedraw,
            RivalReview,
            RivalExtraDraw,
            Done
        }

        public string ActiveSide { get; private set; } = "Player";
        public Step Current { get; private set; } = Step.Ready;
        public int TurnNumber { get; private set; } = 1;
        public bool InSetup => setup != Setup.Done;
        public bool WaitingForChoice => setup == Setup.PlayerMulligan || setup == Setup.RivalMulligan || setup == Setup.RivalReview;

        Setup setup = Setup.Opening;
        int drawsLeft;
        bool drawingStep;
        int redrawLeft;
        string redrawSide;
        readonly HashSet<Transform> rivalMulligan = new HashSet<Transform>();
        bool skippedFirstReview;
        bool extraDrawStarted;
        bool clearingPool;
        string clearingSide;

        public bool CanAdvance
        {
            get
            {
                if (InSetup || Current == Step.End || drawingStep) return false;
                var draw = GetComponent<TableDrawController>();
                var play = GetComponent<TablePlayController>();
                if (draw != null && draw.Busy) return false;
                if (play != null && play.Busy) return false;
                return true;
            }
        }

        public string Label
        {
            get
            {
                if (setup == Setup.Opening) return TableFormat.CurrentName + " · Opening Hands";
                if (setup == Setup.PlayerMulligan || setup == Setup.PlayerRedraw)
                    return TableFormat.CurrentName + " · Player · Mulligan entire hand?";
                if (setup == Setup.RivalMulligan || setup == Setup.RivalRedraw)
                    return TableFormat.CurrentName + " · Rival · Choose cards to mulligan";
                if (setup == Setup.RivalReview) return TableFormat.CurrentName + " · Rival · Review a card?";
                if (setup == Setup.RivalExtraDraw) return TableFormat.CurrentName + " · Rival · Extra Draw";
                if (Current == Step.Combat) return TableFormat.CurrentName + " · " + ActiveSide + " · Combat Phase";
                if (Current == Step.End) return TableFormat.CurrentName + " · " + ActiveSide + " · End Phase";
                return TableFormat.CurrentName + " · " + ActiveSide + " · Start Phase · " + Current + " Step";
            }
        }

        public void ResetMatch()
        {
            ActiveSide = "Player";
            Current = Step.Ready;
            TurnNumber = 1;
            setup = Setup.Opening;
            drawsLeft = 0;
            drawingStep = false;
            redrawLeft = 0;
            redrawSide = null;
            rivalMulligan.Clear();
            skippedFirstReview = false;
            extraDrawStarted = false;
            clearingPool = false;
            clearingSide = null;
            RefreshLabel();
        }

        public bool CanPlayFromHand(string side)
        {
            return !InSetup && Current == Step.Combat && side == ActiveSide;
        }

        public void Advance()
        {
            if (InSetup)
            {
                KeepSetupChoice();
                return;
            }
            if (!CanAdvance) return;

            if (Current == Step.Ready)
            {
                if (ActiveSide == "Player" && TurnNumber == 1 && !skippedFirstReview)
                {
                    skippedFirstReview = true;
                    Current = Step.Draw;
                }
                else Current = Step.Review;
            }
            else if (Current == Step.Review) Current = Step.Draw;
            else if (Current == Step.Draw) BeginDrawStep();
            else if (Current == Step.Combat)
            {
                Current = Step.End;
                clearingPool = true;
                clearingSide = ActiveSide;
            }
        }

        public bool HandleClick(Transform hit)
        {
            if (hit == null) return false;
            if (!InSetup) return hit.name.StartsWith("PhaseChoice");

            if (hit.name == "PhaseChoiceKeep")
            {
                KeepSetupChoice();
                return true;
            }
            if (hit.name == "PhaseChoiceMulligan")
            {
                TakeMulligan();
                return true;
            }
            if (hit.name == "PhaseChoiceDone")
            {
                TakeMulligan();
                return true;
            }

            if (setup == Setup.RivalMulligan && hit.name.StartsWith("RivalHandCard"))
            {
                ToggleRivalMulligan(hit);
                return true;
            }
            if (setup == Setup.RivalReview && hit.name.StartsWith("RivalHandCard"))
            {
                ReviewRivalCard(hit);
                return true;
            }
            return true;
        }

        public void KeepSetupChoice()
        {
            if (setup == Setup.PlayerMulligan) setup = Setup.RivalMulligan;
            else if (setup == Setup.RivalMulligan)
            {
                ClearRivalMarks();
                setup = Setup.RivalReview;
            }
            else if (setup == Setup.RivalReview) setup = Setup.RivalExtraDraw;
            RefreshLabel();
        }

        public void TakeMulligan()
        {
            var draw = GetComponent<TableDrawController>();
            if (draw == null || draw.Busy) return;

            if (setup == Setup.PlayerMulligan)
            {
                redrawLeft = ReturnHand("Player");
                redrawSide = "Player";
                setup = Setup.PlayerRedraw;
            }
            else if (setup == Setup.RivalMulligan)
            {
                redrawLeft = ReturnSelectedRival();
                redrawSide = "Rival";
                setup = redrawLeft > 0 ? Setup.RivalRedraw : Setup.RivalReview;
            }
            RefreshLabel();
        }

        public void ReviewRivalCard(Transform card)
        {
            if (setup != Setup.RivalReview || card == null) return;
            var draw = GetComponent<TableDrawController>();
            if (draw == null || !draw.DiscardFromHand(card)) return;
            var play = GetComponent<TablePlayController>();
            if (play != null) play.ReflowHandNow("Rival");
            setup = Setup.RivalExtraDraw;
            RefreshLabel();
        }

        /// <summary>Advances setup and the phase clock. Used by the editor capture.</summary>
        public void TickPhase()
        {
            var draw = GetComponent<TableDrawController>();
            var play = GetComponent<TablePlayController>();
            if (draw != null && draw.Busy) return;
            if (play != null && play.Busy) return;

            if (InSetup)
            {
                TickSetup(draw);
                RefreshLabel();
                return;
            }

            if (drawingStep)
            {
                if (drawsLeft > 0)
                {
                    if (draw != null && draw.Draw(ActiveSide)) drawsLeft--;
                    return;
                }
                drawingStep = false;
                Current = Step.Combat;
                return;
            }

            if (Current != Step.End) return;

            if (clearingPool)
            {
                if (play != null && play.Busy) return;
                if (play != null && play.ClearRightmost(clearingSide)) return;
                if (clearingSide == ActiveSide)
                {
                    clearingSide = ActiveSide == "Player" ? "Rival" : "Player";
                    return;
                }
                clearingPool = false;
                clearingSide = null;
            }

            ActiveSide = ActiveSide == "Player" ? "Rival" : "Player";
            if (ActiveSide == "Player") TurnNumber++;
            Current = Step.Ready;
            RefreshLabel();
        }

        void Update()
        {
            var keyboard = Keyboard.current;
            if (keyboard != null && keyboard.tKey.wasPressedThisFrame)
                Advance();

            TickPhase();
            RefreshLabel();
        }

        void TickSetup(TableDrawController draw)
        {
            if (draw == null) return;

            if (setup == Setup.Opening)
            {
                bool playerShort = TableDrawController.HandCount("Player") < TablePlayerDeck.HandSize;
                bool rivalShort = TableDrawController.HandCount("Rival") < TablePlayerDeck.HandSize;
                if (playerShort) draw.Draw("Player");
                if (rivalShort) draw.Draw("Rival");
                if (!playerShort && !rivalShort) setup = Setup.PlayerMulligan;
                return;
            }

            if (setup == Setup.PlayerRedraw || setup == Setup.RivalRedraw)
            {
                if (redrawLeft > 0)
                {
                    if (draw.Draw(redrawSide)) redrawLeft--;
                    return;
                }
                setup = setup == Setup.PlayerRedraw ? Setup.RivalMulligan : Setup.RivalReview;
                var play = GetComponent<TablePlayController>();
                if (play != null) play.ReflowHandNow(redrawSide);
                return;
            }

            if (setup == Setup.RivalExtraDraw)
            {
                if (!extraDrawStarted)
                {
                    if (draw.Draw("Rival")) extraDrawStarted = true;
                    return;
                }
                setup = Setup.Done;
                ActiveSide = "Player";
                Current = Step.Ready;
                TurnNumber = 1;
            }
        }

        int ReturnHand(string side)
        {
            var draw = GetComponent<TableDrawController>();
            var cards = HandCards(side);
            int moved = 0;
            foreach (var card in cards)
            {
                if (draw.ReturnToBottom(card)) moved++;
            }
            return moved;
        }

        int ReturnSelectedRival()
        {
            var draw = GetComponent<TableDrawController>();
            int moved = 0;
            var selected = new List<Transform>(rivalMulligan);
            rivalMulligan.Clear();
            foreach (var card in selected)
            {
                if (card != null && draw.ReturnToBottom(card)) moved++;
            }
            var play = GetComponent<TablePlayController>();
            if (play != null) play.ReflowHandNow("Rival");
            return moved;
        }

        void ToggleRivalMulligan(Transform card)
        {
            if (!rivalMulligan.Add(card))
            {
                rivalMulligan.Remove(card);
                card.position -= Vector3.up * 0.08f;
            }
            else card.position += Vector3.up * 0.08f;
        }

        void ClearRivalMarks()
        {
            foreach (var card in rivalMulligan)
            {
                if (card != null) card.position -= Vector3.up * 0.08f;
            }
            rivalMulligan.Clear();
        }

        static List<Transform> HandCards(string side)
        {
            var cards = new List<Transform>();
            var root = GameObject.Find(TableBlockoutBuilder.RootName);
            if (root == null) return cards;
            foreach (Transform child in root.transform)
            {
                if (child.name.StartsWith(side + "HandCard")) cards.Add(child);
            }
            return cards;
        }

        public void RefreshLabel()
        {
            var root = GameObject.Find(TableBlockoutBuilder.RootName);
            if (root == null) return;

            var label = root.transform.Find("PhaseLabel");
            if (label == null)
            {
                var go = new GameObject("PhaseLabel");
                go.transform.SetParent(root.transform, false);
                go.transform.localPosition = new Vector3(0f, 0.12f, 0f);
                go.transform.localRotation = Quaternion.Euler(90f, 0f, 0f);
                var created = go.AddComponent<TextMesh>();
                created.fontSize = 64;
                created.characterSize = 0.11f;
                created.anchor = TextAnchor.MiddleCenter;
                created.alignment = TextAlignment.Center;
                created.color = TableBlockoutLayout.LineColor;
                label = go.transform;
            }

            var text = label.GetComponent<TextMesh>();
            if (text != null) text.text = Label;
            RefreshChoices(root.transform);
        }

        void RefreshChoices(Transform root)
        {
            bool playerAsk = setup == Setup.PlayerMulligan;
            bool rivalAsk = setup == Setup.RivalMulligan;
            bool reviewAsk = setup == Setup.RivalReview;
            SetChoice(root, "PhaseChoiceKeep", playerAsk || rivalAsk || reviewAsk, playerAsk || rivalAsk ? "Keep" : "Skip", -1.3f);
            SetChoice(root, "PhaseChoiceMulligan", playerAsk, "Mulligan", 1.3f);
            SetChoice(root, "PhaseChoiceDone", rivalAsk, "Done", 1.3f);
        }

        static void SetChoice(Transform root, string name, bool visible, string text, float x)
        {
            var choice = root.Find(name);
            if (choice == null)
            {
                var go = new GameObject(name);
                go.transform.SetParent(root, false);
                go.transform.localRotation = Quaternion.Euler(90f, 0f, 0f);
                var created = go.AddComponent<TextMesh>();
                created.fontSize = 48;
                created.characterSize = 0.09f;
                created.anchor = TextAnchor.MiddleCenter;
                created.alignment = TextAlignment.Center;
                created.color = TableBlockoutLayout.LineColor;
                var box = go.AddComponent<BoxCollider>();
                box.size = new Vector3(2.2f, 0.4f, 0.2f);
                choice = go.transform;
            }

            choice.gameObject.SetActive(visible);
            choice.localPosition = new Vector3(x, 0.12f, -0.45f);
            var label = choice.GetComponent<TextMesh>();
            if (label != null) label.text = text;
        }

        void BeginDrawStep()
        {
            int missing = TablePlayerDeck.HandSize - TableDrawController.HandCount(ActiveSide);
            drawsLeft = Mathf.Max(0, missing);
            drawingStep = true;
            if (drawsLeft == 0)
            {
                drawingStep = false;
                Current = Step.Combat;
            }
        }
    }
}
