using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using ProjectInfinity.Table;

namespace ProjectInfinity.EditorTools
{
    public static class TableBlockoutBatch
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

            if (TableBlockoutBuilder.LoadSiteCard(TablePlayerDeck.CharacterId, TablePlayerDeck.CharacterImageUrl) == null)
                throw new System.Exception("Alisa character art did not load.");
            const string foundationId = "cha03gmm-017";
            if (TableBlockoutBuilder.LoadSiteCard(foundationId, TablePlayerDeck.ImageUrl(foundationId)) == null)
                throw new System.Exception("Foundation art did not load.");

            var camera = Camera.main;
            const int width = 1920;
            const int height = 1080;
            var rt = new RenderTexture(width, height, 24);
            camera.targetTexture = rt;
            blockoutCamera.Frame();
            camera.Render();
            RenderTexture.active = rt;
            var tex = new Texture2D(width, height, TextureFormat.RGB24, false);
            tex.ReadPixels(new Rect(0, 0, width, height), 0, 0);
            tex.Apply();
            var path = System.IO.Path.GetFullPath("Temp/blockout-game.png");
            System.IO.File.WriteAllBytes(path, tex.EncodeToPNG());
            camera.targetTexture = null;
            camera.aspect = 16f / 9f;
            blockoutCamera.Frame();
            EditorSceneManager.MarkSceneDirty(EditorSceneManager.GetActiveScene());
            EditorSceneManager.SaveOpenScenes();
            Debug.Log("Wrote " + path);
        }
    }
}
