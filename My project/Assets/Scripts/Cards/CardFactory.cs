using UnityEngine;

namespace ProjectInfinity.Cards
{
    /// <summary>Builds the runtime card mesh prefab (thin box, face + back).</summary>
    public static class CardFactory
    {
        const string PrefabPath = "Assets/Prefabs/Cards/Card.prefab";

        public static GameObject CreateRuntime(CardData data, bool faceUp = true, string instanceUid = null)
        {
            var root = BuildMeshObject();
            var view = root.GetComponent<CardView>();
            view.Bind(data, faceUp, instanceUid);
            return root;
        }

        public static GameObject BuildMeshObject()
        {
            var root = new GameObject("Card");
            root.layer = 0;

            var view = root.AddComponent<CardView>();
            var col = root.GetComponent<BoxCollider>();
            if (col == null) col = root.AddComponent<BoxCollider>();
            col.size = new Vector3(CardDimensions.Width, CardDimensions.Thickness, CardDimensions.Height);
            col.center = Vector3.zero;

            var face = CreateFace(root.transform, "Face", true);
            var back = CreateFace(root.transform, "Back", false);

            var faceMat = MakeUnlit(Color.white);
            var backMat = MakeUnlit(new Color(0.12f, 0.14f, 0.22f));
            face.GetComponent<MeshRenderer>().sharedMaterial = faceMat;
            back.GetComponent<MeshRenderer>().sharedMaterial = backMat;

            view.ConfigureRenderers(
                face.GetComponent<MeshRenderer>(),
                back.GetComponent<MeshRenderer>(),
                faceMat,
                backMat);

            // Name label (readable before art loads)
            var label = new GameObject("Name");
            label.transform.SetParent(face.transform, false);
            label.transform.localPosition = new Vector3(0f, 0.51f, -0.35f);
            label.transform.localRotation = Quaternion.Euler(90f, 0f, 0f);
            label.transform.localScale = new Vector3(
                0.12f / CardDimensions.Width,
                0.12f / CardDimensions.Height,
                0.12f / CardDimensions.Thickness);
            var tm = label.AddComponent<TextMesh>();
            tm.text = "";
            tm.fontSize = 32;
            tm.characterSize = 0.08f;
            tm.anchor = TextAnchor.MiddleCenter;
            tm.alignment = TextAlignment.Center;
            tm.color = new Color(0.95f, 0.95f, 0.97f, 0.9f);

            return root;
        }

        static GameObject CreateFace(Transform parent, string name, bool isFace)
        {
            // Unit quad in XY; rotate flat onto table (XZ) and scale to card size.
            var go = GameObject.CreatePrimitive(PrimitiveType.Quad);
            go.name = name;
            var c = go.GetComponent<Collider>();
            if (Application.isPlaying) Object.Destroy(c);
            else Object.DestroyImmediate(c);
            go.transform.SetParent(parent, false);

            // Quad faces +Z by default. Rotate to face +Y (up), then flip back 180 around Y.
            if (isFace)
            {
                go.transform.localRotation = Quaternion.Euler(90f, 0f, 0f);
                go.transform.localPosition = new Vector3(0f, CardDimensions.Thickness * 0.5f + 0.0002f, 0f);
            }
            else
            {
                go.transform.localRotation = Quaternion.Euler(-90f, 180f, 0f);
                go.transform.localPosition = new Vector3(0f, -CardDimensions.Thickness * 0.5f - 0.0002f, 0f);
            }

            go.transform.localScale = new Vector3(CardDimensions.Width, CardDimensions.Height, 1f);
            return go;
        }

        static Material MakeUnlit(Color color)
        {
            var shader = Shader.Find("Universal Render Pipeline/Unlit")
                ?? Shader.Find("Unlit/Texture")
                ?? Shader.Find("Sprites/Default");
            var mat = new Material(shader);
            if (mat.HasProperty("_BaseColor")) mat.SetColor("_BaseColor", color);
            if (mat.HasProperty("_Color")) mat.SetColor("_Color", color);
            return mat;
        }

#if UNITY_EDITOR
        public static GameObject SavePrefabAsset()
        {
            var temp = BuildMeshObject();
            var dir = System.IO.Path.GetDirectoryName(PrefabPath);
            if (!System.IO.Directory.Exists(dir))
                System.IO.Directory.CreateDirectory(dir);
            var prefab = UnityEditor.PrefabUtility.SaveAsPrefabAsset(temp, PrefabPath);
            Object.DestroyImmediate(temp);
            return prefab;
        }
#endif
    }
}
