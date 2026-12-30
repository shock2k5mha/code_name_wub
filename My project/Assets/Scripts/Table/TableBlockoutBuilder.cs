using System.IO;
using UnityEngine;

namespace ProjectInfinity.Table
{
    /// <summary>Builds the approved 2D table blockout: flat mat, zone outlines, card-size stand-ins.</summary>
    public static class TableBlockoutBuilder
    {
        public const string RootName = "TableBlockout";

        public static GameObject Build()
        {
            var existing = GameObject.Find(RootName);
            if (existing != null)
            {
                if (Application.isPlaying) Object.Destroy(existing);
                else Object.DestroyImmediate(existing);
            }

            var root = new GameObject(RootName);
            CreateMat(root.transform);
            foreach (var zone in TableBlockoutLayout.Zones)
                CreateZone(root.transform, zone);
            PlaceStandIns(root.transform);
            return root;
        }

        static void CreateMat(Transform parent)
        {
            var mat = GameObject.CreatePrimitive(PrimitiveType.Quad);
            mat.name = "Mat";
            mat.transform.SetParent(parent, false);
            mat.transform.localRotation = Quaternion.Euler(90f, 0f, 0f);
            mat.transform.localPosition = Vector3.zero;
            var size = TableBlockoutLayout.MatSize;
            mat.transform.localScale = new Vector3(size.x, size.y, 1f);
            ApplyColor(mat, TableBlockoutLayout.MatColor);
            StripCollider(mat);
        }

        static void CreateZone(Transform parent, TableBlockoutLayout.Zone zone)
        {
            var go = new GameObject(zone.name);
            go.transform.SetParent(parent, false);
            go.transform.localPosition = TableBlockoutLayout.ZoneCenter(zone, 0.01f);
            var size = TableBlockoutLayout.ZoneSize(zone);
            float t = 0.035f;
            CreateEdge(go.transform, "N", new Vector3(0f, 0f, size.z * 0.5f), new Vector3(size.x, 0.01f, t));
            CreateEdge(go.transform, "S", new Vector3(0f, 0f, -size.z * 0.5f), new Vector3(size.x, 0.01f, t));
            CreateEdge(go.transform, "E", new Vector3(size.x * 0.5f, 0f, 0f), new Vector3(t, 0.01f, size.z));
            CreateEdge(go.transform, "W", new Vector3(-size.x * 0.5f, 0f, 0f), new Vector3(t, 0.01f, size.z));
            CreateLabel(go.transform, zone.name, size);
        }

        static void CreateEdge(Transform parent, string name, Vector3 localPos, Vector3 scale)
        {
            var edge = GameObject.CreatePrimitive(PrimitiveType.Cube);
            edge.name = name;
            edge.transform.SetParent(parent, false);
            edge.transform.localPosition = localPos;
            edge.transform.localScale = scale;
            ApplyColor(edge, TableBlockoutLayout.LineColor);
            StripCollider(edge);
        }

        static void CreateLabel(Transform parent, string text, Vector3 size)
        {
            var label = new GameObject("Label");
            label.transform.SetParent(parent, false);
            // Keep names inside the zone so the edge-to-edge camera does not clip them.
            bool narrow = size.x < 2.2f;
            bool rival = text.StartsWith("Rival");
            // Both sides read upright from this view.
            label.transform.localRotation = Quaternion.Euler(90f, 0f, 0f);
            var tm = label.AddComponent<TextMesh>();
            tm.text = text.Replace("Player", "").Replace("Rival", "");
            tm.fontSize = 48;
            tm.color = TableBlockoutLayout.LineColor;
            if (narrow)
            {
                // Momentum sits beside the character, so its name stays inside its own box.
                if (text.EndsWith("Momentum"))
                {
                    float inset = rival ? size.z * 0.5f - 0.12f : -size.z * 0.5f + 0.12f;
                    label.transform.localPosition = new Vector3(0f, 0.02f, inset);
                    tm.characterSize = 0.035f;
                    tm.anchor = TextAnchor.MiddleCenter;
                    tm.alignment = TextAlignment.Center;
                }
                else
                {
                    // Cards fill these zones, so the name sits just outside the card.
                    float outside = rival ? size.z * 0.5f + 0.16f : -size.z * 0.5f - 0.16f;
                    label.transform.localPosition = new Vector3(0f, 0.02f, outside);
                    tm.characterSize = 0.045f;
                    tm.anchor = TextAnchor.MiddleCenter;
                    tm.alignment = TextAlignment.Center;
                }
            }
            else
            {
                // Player names sit on the near edge. Rival names sit on the far edge.
                // The rival Card Pool fills from the right, so that name sits on the left.
                bool rivalPool = text == "RivalCardPool";
                float z = rival ? size.z * 0.5f - 0.12f : -size.z * 0.5f + 0.12f;
                float x = rivalPool ? -size.x * 0.5f + 0.12f : size.x * 0.5f - 0.12f;
                label.transform.localPosition = new Vector3(x, 0.02f, z);
                tm.characterSize = 0.08f;
                tm.anchor = rivalPool ? TextAnchor.UpperLeft : (rival ? TextAnchor.UpperRight : TextAnchor.LowerRight);
                tm.alignment = rivalPool ? TextAlignment.Left : TextAlignment.Right;
            }
        }

        static void PlaceStandIns(Transform parent)
        {
            // Match start for this pass: character and a 60-card deck only.
            // Player character uses the site preview for the current test deck.
            PlaceZoneCard(parent, "PlayerCharacterCard", TableBlockoutLayout.Find("PlayerCharacter"), TableBlockoutLayout.CardColor, 0f,
                LoadSiteCard(TablePlayerDeck.CharacterId, TablePlayerDeck.CharacterImageUrl));
            PlaceZoneCard(parent, "RivalCharacterCard", TableBlockoutLayout.Find("RivalCharacter"), TableBlockoutLayout.CardColor, 0f,
                LoadSiteCard(TablePlayerDeck.CharacterId, TablePlayerDeck.CharacterImageUrl));
            PlaceDeck(parent, "Player", TableBlockoutLayout.Find("PlayerDeck"), 1f);
            PlaceDeck(parent, "Rival", TableBlockoutLayout.Find("RivalDeck"), -1f);
        }

        static void PlaceDeck(Transform parent, string side, TableBlockoutLayout.Zone zone, float outward)
        {
            var deck = new GameObject(side + "DeckStack");
            deck.transform.SetParent(parent, false);
            float cx = CenterX(zone);
            float cy = CenterY(zone);
            const float stepPx = 0.85f;
            float topY = 0.02f;
            for (int i = 0; i < TableBlockoutLayout.DeckSize; i++)
            {
                int fromTop = TableBlockoutLayout.DeckSize - 1 - i;
                float px = cx + outward * fromTop * stepPx;
                topY = 0.02f + i * 0.0012f;
                PlaceCard(deck.transform, side + "Deck" + i.ToString("00"), px, cy, 0f, TableBlockoutLayout.BackColor, topY);
            }

            var count = new GameObject(side + "DeckCount");
            count.transform.SetParent(deck.transform, false);
            count.transform.localPosition = TableBlockoutLayout.PixelToWorld(cx, cy, topY + 0.01f);
            count.transform.localRotation = Quaternion.Euler(90f, 0f, 0f);
            var tm = count.AddComponent<TextMesh>();
            tm.text = TableBlockoutLayout.DeckSize.ToString();
            tm.fontSize = 48;
            tm.characterSize = 0.07f;
            tm.anchor = TextAnchor.MiddleCenter;
            tm.alignment = TextAlignment.Center;
            tm.color = TableBlockoutLayout.LineColor;
        }

        static float CenterX(TableBlockoutLayout.Zone zone)
        {
            return zone.x + zone.w * 0.5f;
        }

        static float CenterY(TableBlockoutLayout.Zone zone)
        {
            return zone.y + zone.h * 0.5f;
        }

        static void PlaceZoneCard(Transform parent, string name, TableBlockoutLayout.Zone zone, Color color, float yaw, Texture2D art = null)
        {
            PlaceCard(parent, name, CenterX(zone), CenterY(zone), yaw, color, art: art);
        }

        static void PlaceCard(Transform parent, string name, float px, float py, float yaw, Color color, float y = 0.03f, float scale = 1f, Texture2D art = null)
        {
            var card = GameObject.CreatePrimitive(PrimitiveType.Quad);
            card.name = name;
            card.transform.SetParent(parent, false);
            card.transform.localPosition = TableBlockoutLayout.PixelToWorld(px, py, y);
            card.transform.localRotation = Quaternion.Euler(90f, yaw, 0f);
            card.transform.localScale = new Vector3(
                TableBlockoutLayout.CardWidth * scale,
                TableBlockoutLayout.CardHeight * scale,
                1f);
            if (art != null) ApplyTexture(card, art);
            else ApplyColor(card, color);
            StripCollider(card);
        }

        /// <summary>
        /// Loads the same hosted preview the site uses. The image stays in the local Library cache, not in git.
        /// </summary>
        public static Texture2D LoadSiteCard(string cardId, string imageUrl)
        {
            var dir = Path.GetFullPath(Path.Combine(Application.dataPath, "..", "Library", "CardCache"));
            Directory.CreateDirectory(dir);
            var path = Path.Combine(dir, cardId + ".jpg");
            if (!File.Exists(path))
            {
                try
                {
                    using (var client = new System.Net.WebClient())
                        client.DownloadFile(imageUrl, path);
                }
                catch (System.Exception ex)
                {
                    Debug.LogWarning("Could not load site card " + cardId + ": " + ex.Message);
                    return null;
                }
            }

            var bytes = File.ReadAllBytes(path);
            var texture = new Texture2D(2, 2, TextureFormat.RGBA32, false);
            if (!texture.LoadImage(bytes))
            {
                Debug.LogWarning("Site card image was not a readable picture: " + cardId);
                return null;
            }
            texture.name = cardId;
            texture.hideFlags = HideFlags.DontSave;
            texture.wrapMode = TextureWrapMode.Clamp;
            texture.filterMode = FilterMode.Bilinear;
            return texture;
        }

        static void StripCollider(GameObject go)
        {
            var col = go.GetComponent<Collider>();
            if (col == null) return;
            if (Application.isPlaying) Object.Destroy(col);
            else Object.DestroyImmediate(col);
        }

        public static void ApplyTexture(GameObject go, Texture2D texture)
        {
            var shader = Shader.Find("Universal Render Pipeline/Unlit")
                ?? Shader.Find("Unlit/Texture")
                ?? Shader.Find("Sprites/Default");
            var mat = new Material(shader);
            if (mat.HasProperty("_BaseMap")) mat.SetTexture("_BaseMap", texture);
            if (mat.HasProperty("_MainTex")) mat.SetTexture("_MainTex", texture);
            if (mat.HasProperty("_BaseColor")) mat.SetColor("_BaseColor", Color.white);
            if (mat.HasProperty("_Color")) mat.SetColor("_Color", Color.white);
            go.GetComponent<Renderer>().sharedMaterial = mat;
        }

        public static void ApplyColor(GameObject go, Color color)
        {
            var shader = Shader.Find("Universal Render Pipeline/Unlit")
                ?? Shader.Find("Unlit/Color")
                ?? Shader.Find("Sprites/Default");
            var mat = new Material(shader);
            if (mat.HasProperty("_BaseColor")) mat.SetColor("_BaseColor", color);
            if (mat.HasProperty("_Color")) mat.SetColor("_Color", color);
            go.GetComponent<Renderer>().sharedMaterial = mat;
        }
    }
}
