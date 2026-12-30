using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using ProjectInfinity.Table;

namespace ProjectInfinity.EditorTools
{
    [InitializeOnLoad]
    public static class TableBlockoutSceneSetup
    {
        const string Flag = "ProjectInfinity.TableBlockout.Built";

        static TableBlockoutSceneSetup()
        {
            EditorApplication.delayCall += BuildIfNeeded;
        }

        static void BuildIfNeeded()
        {
            if (EditorApplication.isPlayingOrWillChangePlaymode) return;
            if (SessionState.GetBool(Flag, false) && GameObject.Find(TableBlockoutBuilder.RootName) != null
                && SessionState.GetString("ProjectInfinity.TableBlockout.Layout", "") == "match-phase")
                return;
            SessionState.SetString("ProjectInfinity.TableBlockout.Layout", "match-phase");

            var scene = EditorSceneManager.GetActiveScene();
            if (!scene.IsValid() || scene.path != "Assets/Scenes/SampleScene.unity")
                EditorSceneManager.OpenScene("Assets/Scenes/SampleScene.unity");

            TableBlockoutBuilder.Build();

            var bootstrap = Object.FindAnyObjectByType<TableBlockoutBootstrap>();
            if (bootstrap == null)
            {
                var go = new GameObject("TableBlockoutBootstrap");
                bootstrap = go.AddComponent<TableBlockoutBootstrap>();
                go.AddComponent<TableBlockoutCamera>();
            }

            var cam = bootstrap.GetComponent<TableBlockoutCamera>();
            cam.edgePadding = 1f;
            cam.Frame();
            if (bootstrap.GetComponent<TableDrawController>() == null)
                bootstrap.gameObject.AddComponent<TableDrawController>();
            if (bootstrap.GetComponent<TablePlayController>() == null)
                bootstrap.gameObject.AddComponent<TablePlayController>();
            if (bootstrap.GetComponent<TableInspectController>() == null)
                bootstrap.gameObject.AddComponent<TableInspectController>();
            if (bootstrap.GetComponent<TableMatchPhase>() == null)
                bootstrap.gameObject.AddComponent<TableMatchPhase>();
            CaptureGameView();

            EditorSceneManager.MarkSceneDirty(EditorSceneManager.GetActiveScene());
            EditorSceneManager.SaveOpenScenes();
            SessionState.SetBool(Flag, true);
            Debug.Log("Table blockout built from the approved zone map.");
        }

        static void CaptureGameView()
        {
            var camera = Camera.main;
            if (camera == null) return;
            const int width = 1920;
            const int height = 1080;
            var rt = new RenderTexture(width, height, 24);
            var prev = camera.targetTexture;
            camera.targetTexture = rt;
            var blockoutCamera = camera.GetComponent<TableBlockoutCamera>()
                ?? Object.FindAnyObjectByType<TableBlockoutCamera>();
            if (blockoutCamera != null) blockoutCamera.Frame();
            camera.Render();
            RenderTexture.active = rt;
            var tex = new Texture2D(width, height, TextureFormat.RGB24, false);
            tex.ReadPixels(new Rect(0, 0, width, height), 0, 0);
            tex.Apply();
            camera.targetTexture = prev;
            if (blockoutCamera != null) blockoutCamera.Frame();
            RenderTexture.active = null;
            var path = System.IO.Path.Combine(Application.dataPath, "..", "Temp", "blockout-game.png");
            System.IO.File.WriteAllBytes(path, tex.EncodeToPNG());
            Object.DestroyImmediate(tex);
            rt.Release();
            Debug.Log("Wrote " + path);
        }
    }
}
