using System.IO;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using ProjectInfinity.Table;

namespace ProjectInfinity.EditorTools
{
    public static class TableDrawBatch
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

            var blockoutCamera = bootstrap.GetComponent<TableBlockoutCamera>();
            blockoutCamera.edgePadding = 1f;
            blockoutCamera.Frame();

            var draw = bootstrap.GetComponent<TableDrawController>();
            if (draw == null) draw = bootstrap.gameObject.AddComponent<TableDrawController>();

            LogEase();
            if (!draw.Draw("Player"))
                throw new System.Exception("Player draw did not start.");

            // Halfway along the path is the end of the fast segment.
            const float step = 1f / 60f;
            float elapsed = 0f;
            bool midSaved = false;
            while (elapsed < TableDrawController.DrawSeconds + step)
            {
                bool done = draw.TickSide("Player", step);
                elapsed += step;
                if (!midSaved && draw.PathProgress("Player") >= 0.5f)
                {
                    Capture("Temp/draw-mid.png");
                    midSaved = true;
                }
                if (done) break;
            }

            Capture("Temp/draw-settled.png");

            TableBlockoutBuilder.Build();
            if (!draw.Draw("Rival"))
                throw new System.Exception("Rival draw did not start.");
            while (!draw.TickSide("Rival", step)) { }
            Capture("Temp/draw-rival.png");

            var count = GameObject.Find("RivalDeckCount");
            var label = count != null ? count.GetComponent<TextMesh>() : null;
            var hand = GameObject.Find("RivalHandCard00");
            Debug.Log("Rival draw settled. deck=" + (label != null ? label.text : "?")
                + " hand=" + (hand != null)
                + " face=" + (hand != null && hand.transform.Find("Face") != null));

            // Leave the scene on the match start, not mid-draw.
            TableBlockoutBuilder.Build();
            blockoutCamera.Frame();
            EditorSceneManager.MarkSceneDirty(EditorSceneManager.GetActiveScene());
            EditorSceneManager.SaveOpenScenes();
        }

        static void LogEase()
        {
            float prev = 0f;
            for (int i = 0; i <= 10; i++)
            {
                float t = i / 10f;
                float path = TableDrawController.PathAt(t);
                Debug.Log("Draw ease t=" + t.ToString("0.00") + " path=" + path.ToString("0.000")
                    + " step=" + (path - prev).ToString("0.000"));
                prev = path;
            }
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
