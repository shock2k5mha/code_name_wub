using System.Collections.Generic;
using System.IO;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using ProjectInfinity.Table;

namespace ProjectInfinity.EditorTools
{
    public static class TablePhaseBatch
    {
        public static void Run()
        {
            EditorSceneManager.OpenScene("Assets/Scenes/SampleScene.unity");
            TableBlockoutBuilder.Build();

            var bootstrap = Object.FindAnyObjectByType<TableBlockoutBootstrap>();
            if (bootstrap == null)
            {
                var go = new GameObject("TableBlockoutBootstrap");
                bootstrap = go.AddComponent<TableBlockoutBootstrap>();
                go.AddComponent<TableBlockoutCamera>();
            }
            if (bootstrap.GetComponent<TableDrawController>() == null)
                bootstrap.gameObject.AddComponent<TableDrawController>();
            if (bootstrap.GetComponent<TablePlayController>() == null)
                bootstrap.gameObject.AddComponent<TablePlayController>();
            if (bootstrap.GetComponent<TableMatchPhase>() == null)
                bootstrap.gameObject.AddComponent<TableMatchPhase>();

            var cam = bootstrap.GetComponent<TableBlockoutCamera>();
            cam.edgePadding = 1f;
            cam.Frame();

            var draw = bootstrap.GetComponent<TableDrawController>();
            var play = bootstrap.GetComponent<TablePlayController>();
            if (play == null) play = bootstrap.gameObject.AddComponent<TablePlayController>();
            var phase = bootstrap.GetComponent<TableMatchPhase>();
            draw.ResetMatch();
            play.ResetMatch();
            phase.ResetMatch();

            if (!TablePlayerDeck.MainDeckIsLegal())
                throw new System.Exception("Standard Format main deck contains a card without a printed difficulty.");
            if (TableFormat.Current.DeckCardAllowed("aot01-001"))
                throw new System.Exception("A card without a printed difficulty was allowed in a Standard deck.");
            if (!TableFormat.Current.DeckCardAllowed("cb02-001"))
                throw new System.Exception("A character with a printed difficulty was rejected from a Standard deck.");
            if (GameObject.Find("PlayerMomentum") == null || GameObject.Find("RivalMomentum") == null)
                throw new System.Exception("Momentum zones are missing.");
            AssertShuffled(draw.PlayerOrder, "Player");
            AssertShuffled(draw.RivalOrder, "Rival");
            SettleSetupDraws(draw, play, phase);
            if (!phase.InSetup || phase.Label.IndexOf("Mulligan", System.StringComparison.Ordinal) < 0)
                throw new System.Exception("Opening hands did not reach the first mulligan.");
            if (TableDrawController.HandCount("Player") != TablePlayerDeck.HandSize
                || TableDrawController.HandCount("Rival") != TablePlayerDeck.HandSize)
                throw new System.Exception("Opening hands were not drawn to hand size.");
            phase.RefreshLabel();
            if (GameObject.Find("PhaseChoiceMulligan") == null || GameObject.Find("PhaseChoiceKeep") == null)
                throw new System.Exception("Mulligan choices are missing.");
            Capture("Temp/setup-mulligan.png");

            phase.TakeMulligan();
            SettleSetupDraws(draw, play, phase);
            if (TableDrawController.HandCount("Player") != TablePlayerDeck.HandSize)
                throw new System.Exception("Player mulligan did not redraw the hand.");
            if (draw.DeckCount("Player") != TableBlockoutLayout.DeckSize - TablePlayerDeck.HandSize)
                throw new System.Exception("Player mulligan did not return cards to the deck.");

            if (phase.Label.IndexOf("Rival", System.StringComparison.Ordinal) < 0)
                throw new System.Exception("Player mulligan did not pass to the rival mulligan.");
            phase.KeepSetupChoice();
            SettleSetupDraws(draw, play, phase);
            if (phase.InSetup || !phase.CanAdvance)
                throw new System.Exception("Setup did not finish after the rival mulligan.");
            if (TableDrawController.HandCount("Rival") != TablePlayerDeck.HandSize)
                throw new System.Exception("Second player reviewed or drew before the first turn.");

            phase.RefreshLabel();
            var phaseLabel = GameObject.Find("PhaseLabel");
            var phaseText = phaseLabel != null ? phaseLabel.GetComponent<TextMesh>() : null;
            if (phaseText == null || phaseText.text != phase.Label)
                throw new System.Exception("Phase label is missing from the middle of the field.");
            if (phase.Current != TableMatchPhase.Step.Ready || phase.ActiveSide != "Player")
                throw new System.Exception("Match did not start on the first player's Ready Step.");
            if (phase.CanPlayFromHand("Player"))
                throw new System.Exception("Hand play was allowed before Combat Phase.");

            phase.Advance();
            if (phase.Current != TableMatchPhase.Step.Draw)
                throw new System.Exception("First Review Step was not skipped.");
            phase.Advance();
            SettleDrawStep(draw, play, phase);
            if (phase.Current != TableMatchPhase.Step.Combat)
                throw new System.Exception("Draw Step did not reach Combat Phase.");
            if (TableDrawController.HandCount("Player") != TablePlayerDeck.HandSize)
                throw new System.Exception("Draw Step changed a full hand.");
            if (!phase.CanPlayFromHand("Player") || phase.CanPlayFromHand("Rival"))
                throw new System.Exception("Combat Phase play permission is wrong.");

            var foundations = 0;
            var attacks = 0;
            for (int i = 0; i < TablePlayerDeck.HandSize; i++)
            {
                string id = draw.PlayerOrder[draw.PlayerOrder.Length - 1 - i];
                if (id == "cha03gmm-017" || id == "cha03gmm-018" || id.StartsWith("gdz01-06"))
                    foundations++;
                if (id == "cha03gmm-007" || id == "cha03gmm-008" || id == "gdz01-059"
                    || id == "gdz01-112" || id == "gdz01-114" || id == "gdz01-124")
                    attacks++;
            }

            Transform attack = FindHandCard("Player", "attack");
            if (attack != null && (phase.CanPlayCard(attack) || play.Play(attack)))
                throw new System.Exception("An attack was played on turn 1.");
            Transform first = FindPlayableHandCard("Player");
            if (first == null || !play.Play(first))
                throw new System.Exception("Could not play a hand card during Combat Phase.");
            Settle(play);
            phase.RefreshLabel();
            Capture("Temp/phase-combat.png");

            phase.Advance();
            if (phase.Current != TableMatchPhase.Step.End)
                throw new System.Exception("Combat Phase did not advance to End Phase.");
            if (phase.Label.IndexOf(TableFormat.StandardName, System.StringComparison.Ordinal) < 0)
                throw new System.Exception("The current format is not marked as Standard.");
            var played = first.GetComponent<TableCardTag>();
            string playedId = played != null ? played.CardId : null;
            string playedType = TableCardCatalog.TypeOf(playedId);
            SettleEndPhase(draw, play, phase, "Rival");
            if (play.PoolCount("Player") != 0 || play.PoolCount("Rival") != 0)
                throw new System.Exception("End Phase left cards in a card pool.");
            bool builds = playedType == "foundation" || playedType == "asset" || playedType == "backup";
            if (builds && play.StageCount("Player") != 1)
                throw new System.Exception("A Standard foundation did not build to the stage.");
            if (!builds && play.StageCount("Player") != 0)
                throw new System.Exception("A card that should discard was built to the stage.");
            if (phase.ActiveSide != "Rival" || phase.Current != TableMatchPhase.Step.Ready)
                throw new System.Exception("End Phase did not pass the turn to the rival.");
            if (phase.TurnNumber != 1)
                throw new System.Exception("The turn number advanced before the second player's first turn.");

            phase.Advance();
            if (phase.Current != TableMatchPhase.Step.Review)
                throw new System.Exception("Second player did not reach the Review Step.");
            phase.Advance();
            if (phase.Current != TableMatchPhase.Step.Review)
                throw new System.Exception("Second player skipped the first Review Step.");
            Transform rivalReview = FindHandCard("Rival", null);
            int rivalHandBeforeReview = TableDrawController.HandCount("Rival");
            if (rivalReview == null || !phase.HandleClick(rivalReview))
                throw new System.Exception("Second player could not review a hand card.");
            if (phase.Current != TableMatchPhase.Step.Draw)
                throw new System.Exception("Review did not advance to the Draw Step.");
            if (TableDrawController.HandCount("Rival") != rivalHandBeforeReview - 1)
                throw new System.Exception("Review did not send the card to the discard pile.");
            if (rivalReview.name.IndexOf("DiscardCard", System.StringComparison.Ordinal) < 0)
                throw new System.Exception("Reviewed card was not discarded.");

            SettleMoves(play);
            phase.Advance();
            SettleDrawStep(draw, play, phase);
            if (phase.Current != TableMatchPhase.Step.Combat)
                throw new System.Exception("Second player Draw Step did not reach Combat Phase.");
            if (TableDrawController.HandCount("Rival") != TablePlayerDeck.HandSize + 1)
                throw new System.Exception("Second player did not draw back to hand size plus the extra card.");
            Transform rivalAttack = FindHandCard("Rival", "attack");
            if (rivalAttack != null && (phase.CanPlayCard(rivalAttack) || play.Play(rivalAttack)))
                throw new System.Exception("An attack was played on the second player's first turn.");

            phase.Advance();
            SettleEndPhase(draw, play, phase, "Player");
            if (phase.ActiveSide != "Player" || phase.Current != TableMatchPhase.Step.Ready || phase.TurnNumber != 2)
                throw new System.Exception("Second player's turn did not pass back to the first player.");

            phase.Advance();
            if (phase.Current != TableMatchPhase.Step.Review)
                throw new System.Exception("Review Step was skipped after turn 1.");
            Transform playerReview = FindHandCard("Player", null);
            int playerHandBeforeReview = TableDrawController.HandCount("Player");
            if (playerReview == null || !phase.HandleClick(playerReview))
                throw new System.Exception("Could not review a hand card after turn 1.");
            if (phase.Current != TableMatchPhase.Step.Draw)
                throw new System.Exception("Review after turn 1 did not advance to the Draw Step.");
            if (TableDrawController.HandCount("Player") != playerHandBeforeReview - 1)
                throw new System.Exception("Review after turn 1 did not discard the chosen card.");

            phase.RefreshLabel();
            Capture("Temp/phase-end.png");
            Debug.Log("Phase check hand foundations=" + foundations + " attacks=" + attacks
                + " first=" + draw.PlayerOrder[draw.PlayerOrder.Length - 1]);

            TableBlockoutBuilder.Build();
        }

        static Transform FindHandCard(string side, string cardType)
        {
            var table = GameObject.Find(TableBlockoutBuilder.RootName);
            if (table == null) return null;
            foreach (Transform child in table.transform)
            {
                if (!child.name.StartsWith(side + "HandCard")) continue;
                if (cardType == null) return child;
                var tag = child.GetComponent<TableCardTag>();
                string type = tag != null ? tag.CardType : null;
                if (string.IsNullOrEmpty(type) && tag != null) type = TableCardCatalog.TypeOf(tag.CardId);
                if (type == cardType) return child;
            }
            return null;
        }

        static Transform FindPlayableHandCard(string side)
        {
            var table = GameObject.Find(TableBlockoutBuilder.RootName);
            if (table == null) return null;
            foreach (Transform child in table.transform)
            {
                if (!child.name.StartsWith(side + "HandCard")) continue;
                var tag = child.GetComponent<TableCardTag>();
                string type = tag != null ? tag.CardType : null;
                if (string.IsNullOrEmpty(type) && tag != null) type = TableCardCatalog.TypeOf(tag.CardId);
                if (type != "attack") return child;
            }
            return null;
        }

        static void AssertShuffled(string[] order, string side)
        {
            if (order == null || order.Length != TablePlayerDeck.CardIds.Length)
                throw new System.Exception(side + " deck was not shuffled into 60 cards.");
            var expected = new Dictionary<string, int>();
            foreach (var id in TablePlayerDeck.CardIds)
            {
                if (!expected.ContainsKey(id)) expected[id] = 0;
                expected[id]++;
            }
            foreach (var id in order)
            {
                if (!expected.ContainsKey(id) || expected[id] == 0)
                    throw new System.Exception(side + " shuffle changed the deck list.");
                expected[id]--;
            }
        }

        static void SettleSetupDraws(TableDrawController draw, TablePlayController play, TableMatchPhase phase)
        {
            const float step = 1f / 60f;
            for (int guard = 0; guard < 4000; guard++)
            {
                phase.TickPhase();
                draw.TickSide("Player", step);
                draw.TickSide("Rival", step);
                if (play != null) play.TickMoves(step);
                if (!phase.InSetup && (play == null || !play.Busy)) return;
                if (phase.WaitingForChoice && !draw.Busy && (play == null || !play.Busy)) return;
            }
            throw new System.Exception("Setup draws did not finish. setupWait=" + phase.WaitingForChoice
                + " inSetup=" + phase.InSetup
                + " label=" + phase.Label
                + " playerHand=" + TableDrawController.HandCount("Player")
                + " rivalHand=" + TableDrawController.HandCount("Rival")
                + " playerDeck=" + draw.DeckCount("Player")
                + " rivalDeck=" + draw.DeckCount("Rival")
                + " busy=" + draw.Busy
                + " playBusy=" + (play != null && play.Busy));
        }

        static void SettleDrawStep(TableDrawController draw, TablePlayController play, TableMatchPhase phase)
        {
            const float step = 1f / 60f;
            for (int guard = 0; guard < 2000; guard++)
            {
                if (phase.Current == TableMatchPhase.Step.Draw && phase.CanAdvance) phase.Advance();
                phase.TickPhase();
                draw.TickSide("Player", step);
                draw.TickSide("Rival", step);
                if (play != null) play.TickMoves(step);
                if (phase.Current == TableMatchPhase.Step.Combat && !draw.Busy && (play == null || !play.Busy)) return;
            }
            throw new System.Exception("Draw Step did not finish.");
        }

        static void SettleEndPhase(TableDrawController draw, TablePlayController play, TableMatchPhase phase, string nextSide)
        {
            const float step = 1f / 60f;
            for (int guard = 0; guard < 4000; guard++)
            {
                phase.TickPhase();
                draw.TickSide("Player", step);
                draw.TickSide("Rival", step);
                play.TickMoves(step);
                if (phase.Current == TableMatchPhase.Step.Ready && phase.ActiveSide == nextSide && !play.Busy)
                    return;
            }
            throw new System.Exception("End Phase did not finish clearing the card pools.");
        }

        static void Settle(TablePlayController play)
        {
            const float step = 1f / 60f;
            while (!play.TickMoves(step)) { }
        }

        static void SettleMoves(TablePlayController play)
        {
            if (play == null) return;
            const float step = 1f / 60f;
            for (int guard = 0; guard < 2000 && play.Busy; guard++)
                play.TickMoves(step);
        }

        static void Capture(string relativePath)
        {
            var camera = Camera.main;
            var blockoutCamera = Object.FindAnyObjectByType<TableBlockoutCamera>();
            if (blockoutCamera != null) blockoutCamera.Frame();
            const int width = 1920;
            const int height = 1080;
            var rt = new RenderTexture(width, height, 24);
            camera.targetTexture = rt;
            camera.Render();
            RenderTexture.active = rt;
            var tex = new Texture2D(width, height, TextureFormat.RGB24, false);
            tex.ReadPixels(new Rect(0, 0, width, height), 0, 0);
            tex.Apply();
            var path = Path.GetFullPath(relativePath);
            Directory.CreateDirectory(Path.GetDirectoryName(path));
            File.WriteAllBytes(path, tex.EncodeToPNG());
            camera.targetTexture = null;
            RenderTexture.active = null;
            Object.DestroyImmediate(tex);
            rt.Release();
            Debug.Log("Wrote " + path);
        }
    }
}
