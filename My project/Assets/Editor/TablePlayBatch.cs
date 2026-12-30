using System.IO;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using ProjectInfinity.Table;

namespace ProjectInfinity.EditorTools
{
    public static class TablePlayBatch
    {
        public static void Run()
        {
            EditorSceneManager.OpenScene("Assets/Scenes/SampleScene.unity");
            var bootstrap = BuildTable();
            var draw = bootstrap.GetComponent<TableDrawController>();
            var play = bootstrap.GetComponent<TablePlayController>();

            DrawAndSettle(draw, "Player", 1);
            var first = GameObject.Find("PlayerHandCard00");
            if (first == null || !play.Play(first.transform))
                throw new System.Exception("Could not play the first hand card.");
            Settle(play);
            Capture("Temp/pool-one.png");

            bootstrap = BuildTable();
            draw = bootstrap.GetComponent<TableDrawController>();
            play = bootstrap.GetComponent<TablePlayController>();
            const int crowded = 28;
            DrawAndSettle(draw, "Player", crowded);
            for (int i = 0; i < crowded; i++)
            {
                var card = GameObject.Find("PlayerHandCard" + i.ToString("00"));
                if (card == null || !play.Play(card.transform))
                    throw new System.Exception("Could not play hand card " + i);
                Settle(play);
            }
            Capture("Temp/pool-scrunch.png");

            bootstrap = BuildTable();
            draw = bootstrap.GetComponent<TableDrawController>();
            play = bootstrap.GetComponent<TablePlayController>();
            DrawAndSettle(draw, "Player", 1);
            DrawAndSettle(draw, "Rival", 2);
            var playerHand = GameObject.Find("PlayerHandCard00");
            var rivalCard = GameObject.Find("RivalHandCard00");
            if (playerHand == null) throw new System.Exception("Player hand card missing.");
            if (rivalCard == null) throw new System.Exception("Rival hand card missing.");
            if (Quaternion.Angle(playerHand.transform.rotation, rivalCard.transform.rotation) > 1f)
                throw new System.Exception("Rival hand card is not upright.");
            if (rivalCard.GetComponent<Collider>() == null)
            {
                var box = rivalCard.AddComponent<BoxCollider>();
                box.size = new Vector3(1f, 1f, 0.02f);
            }
            Physics.SyncTransforms();
            var camera = Camera.main;
            var screen = camera.WorldToScreenPoint(rivalCard.transform.position);
            if (!Physics.Raycast(camera.ScreenPointToRay(screen), out var hit, 100f))
                throw new System.Exception("Rival hand click ray missed.");
            var hitCard = hit.transform.name == "Face" ? hit.transform.parent : hit.transform;
            if (hitCard != rivalCard.transform)
                throw new System.Exception("Rival hand click hit " + hitCard.name);
            if (!play.Play(rivalCard.transform))
                throw new System.Exception("Could not play the rival hand card.");
            Settle(play);
            var rivalPool = GameObject.Find("RivalPoolCard00");
            if (rivalPool == null) throw new System.Exception("Rival pool card missing.");
            if (Quaternion.Angle(playerHand.transform.rotation, rivalPool.transform.rotation) > 1f)
                throw new System.Exception("Rival pool card is not upright.");
            Capture("Temp/pool-rival.png");

            var inspect = bootstrap.GetComponent<TableInspectController>();
            if (inspect == null) inspect = bootstrap.gameObject.AddComponent<TableInspectController>();
            if (rivalPool.GetComponent<Collider>() == null)
            {
                var poolBox = rivalPool.AddComponent<BoxCollider>();
                poolBox.size = new Vector3(1f, 1f, 0.02f);
            }
            Physics.SyncTransforms();
            var poolScreen = camera.WorldToScreenPoint(rivalPool.transform.position);
            play.TryClick(poolScreen);
            if (!inspect.IsOpen) throw new System.Exception("Rival pool click did not enlarge the card.");
            Capture("Temp/pool-inspect.png");
            play.TryClick(poolScreen);
            if (inspect.IsOpen) throw new System.Exception("Second click did not close the enlargement.");

            var stageCard = GameObject.CreatePrimitive(PrimitiveType.Quad);
            stageCard.name = "PlayerStageCard00";
            stageCard.transform.SetParent(GameObject.Find(TableBlockoutBuilder.RootName).transform, false);
            var stage = TableBlockoutLayout.Find("PlayerStage");
            stageCard.transform.position = TableBlockoutLayout.PixelToWorld(
                stage.x + stage.w * 0.5f, stage.y + stage.h * 0.5f, 0.06f);
            stageCard.transform.rotation = rivalPool.transform.rotation;
            stageCard.transform.localScale = rivalPool.transform.localScale;
            var stageFace = rivalPool.transform.Find("Face");
            if (stageFace != null)
            {
                var faceCopy = Object.Instantiate(stageFace.gameObject, stageCard.transform, false);
                faceCopy.name = "Face";
            }
            var stageBox = stageCard.GetComponent<BoxCollider>();
            if (stageBox == null) stageBox = stageCard.AddComponent<BoxCollider>();
            stageBox.size = new Vector3(1f, 1f, 0.02f);
            Physics.SyncTransforms();
            var stageScreen = camera.WorldToScreenPoint(stageCard.transform.position);
            play.TryClick(stageScreen);
            if (!inspect.IsOpen) throw new System.Exception("Stage click did not enlarge the card.");
            Capture("Temp/stage-inspect.png");
            inspect.Hide();

            BuildTable();
            EditorSceneManager.MarkSceneDirty(EditorSceneManager.GetActiveScene());
            EditorSceneManager.SaveOpenScenes();
            Debug.Log("Play captures written.");
        }

        static TableBlockoutBootstrap BuildTable()
        {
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
            if (bootstrap.GetComponent<TableInspectController>() == null)
                bootstrap.gameObject.AddComponent<TableInspectController>();
            bootstrap.GetComponent<TableInspectController>().Hide();
            var cam = bootstrap.GetComponent<TableBlockoutCamera>();
            cam.edgePadding = 1f;
            cam.Frame();
            bootstrap.GetComponent<TableDrawController>().ResetMatch();
            bootstrap.GetComponent<TablePlayController>().ResetMatch();
            return bootstrap;
        }

        static void DrawAndSettle(TableDrawController draw, string side, int count)
        {
            const float step = 1f / 60f;
            for (int i = 0; i < count; i++)
            {
                if (!draw.Draw(side))
                    throw new System.Exception(side + " draw failed at " + i);
                while (!draw.TickSide(side, step)) { }
            }
        }

        static void Settle(TablePlayController play)
        {
            const float step = 1f / 60f;
            while (!play.TickMoves(step)) { }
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
