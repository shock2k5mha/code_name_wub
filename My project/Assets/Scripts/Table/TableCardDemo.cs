using System.Collections.Generic;
using System.Linq;
using UnityEngine;
using ProjectInfinity.Cards;

namespace ProjectInfinity.Table
{
    /// <summary>
    /// Demo: loads the catalog, places characters / pool / deck / hand cards on PlayTable3D.
    /// </summary>
    public class TableCardDemo : MonoBehaviour
    {
        public Transform tableRoot;
        public int handCount = 5;
        public int poolCount = 3;
        public int deckVisible = 8;
        public bool loadOnStart = true;

        readonly List<CardView> _spawned = new();

        void Start()
        {
            if (loadOnStart) BuildDemo();
        }

        [ContextMenu("Rebuild Demo Cards")]
        public void BuildDemo()
        {
            ClearSpawned();
            CardCatalog.EnsureLoaded();

            if (tableRoot == null)
            {
                var t = GameObject.Find("PlayTable3D");
                if (t != null) tableRoot = t.transform;
            }
            if (tableRoot == null)
            {
                Debug.LogError("TableCardDemo: PlayTable3D not found");
                return;
            }

            EnsureInput();

            var characters = CardCatalog.OfType("character").Take(8).ToList();
            var attacks = CardCatalog.OfType("attack").Take(40).ToList();
            var foundations = CardCatalog.OfType("foundation").Take(40).ToList();

            PlaceSide("PlayerSide", isLocal: true, characters, attacks, foundations, 0);
            PlaceSide("RivalSide", isLocal: false, characters, attacks, foundations, 1);

            Debug.Log($"TableCardDemo spawned {_spawned.Count} cards");
        }

        void PlaceSide(string sideName, bool isLocal,
            List<CardData> characters, List<CardData> attacks, List<CardData> foundations, int sideIndex)
        {
            var side = tableRoot.Find(sideName);
            if (side == null) return;

            var characterZone = side.Find("Character")?.GetComponent<ZoneMarker>();
            var stageZone = side.Find("Stage")?.GetComponent<ZoneMarker>();
            var poolZone = side.Find("CardPool")?.GetComponent<ZoneMarker>();
            var deckZone = side.Find("Deck")?.GetComponent<ZoneMarker>();
            var discardZone = side.Find("Discard")?.GetComponent<ZoneMarker>();

            // Starting character
            if (characterZone != null && characters.Count > sideIndex)
            {
                var cv = Spawn(characters[sideIndex], faceUp: true);
                cv.SnapToZone(characterZone);
            }

            // A couple commits / attacks on stage (offset so they don't stack perfectly)
            if (stageZone != null)
            {
                for (int i = 0; i < 2; i++)
                {
                    var data = foundations.Count > sideIndex * 2 + i
                        ? foundations[sideIndex * 2 + i]
                        : attacks[i];
                    var cv = Spawn(data, faceUp: true);
                    float x = -0.15f + i * 0.35f;
                    cv.SnapToZone(stageZone, new Vector3(x, 0f, 0.05f - i * 0.02f));
                }
            }

            // Card pool row
            if (poolZone != null)
            {
                int n = Mathf.Min(poolCount, attacks.Count);
                float spacing = CardDimensions.Width * 1.15f;
                float startX = -((n - 1) * spacing) * 0.5f;
                for (int i = 0; i < n; i++)
                {
                    var data = attacks[(sideIndex * 3 + i) % attacks.Count];
                    var cv = Spawn(data, faceUp: true);
                    cv.SnapToZone(poolZone, new Vector3(startX + i * spacing, 0f, 0f));
                }
            }

            // Deck stack (face-down)
            if (deckZone != null)
            {
                for (int i = 0; i < deckVisible; i++)
                {
                    var data = foundations[(sideIndex * 10 + i) % Mathf.Max(1, foundations.Count)];
                    var cv = Spawn(data, faceUp: false);
                    cv.SnapToZone(deckZone, new Vector3(0f, i * (CardDimensions.Thickness + 0.0008f), 0f));
                }
            }

            // One discard face-up
            if (discardZone != null && foundations.Count > 0)
            {
                var cv = Spawn(foundations[(sideIndex + 3) % foundations.Count], faceUp: true);
                cv.SnapToZone(discardZone);
            }

            // Hand — fan near the outer edge of the side (local -Z for player)
            if (isLocal)
                PlaceHand(side, attacks, foundations, sideIndex);
            else
                PlaceHand(side, attacks, foundations, sideIndex);
        }

        void PlaceHand(Transform side, List<CardData> attacks, List<CardData> foundations, int sideIndex)
        {
            // Sit just outside the stage band toward the player rim (local -Z)
            int n = handCount;
            float spacing = CardDimensions.Width * 1.05f;
            float startX = -((n - 1) * spacing) * 0.5f;
            float z = -0.72f;
            float y = 0.06f;

            for (int i = 0; i < n; i++)
            {
                CardData data;
                if (i % 2 == 0 && attacks.Count > 0)
                    data = attacks[(sideIndex * 7 + i) % attacks.Count];
                else if (foundations.Count > 0)
                    data = foundations[(sideIndex * 7 + i) % foundations.Count];
                else
                    continue;

                var cv = Spawn(data, faceUp: true);
                cv.transform.SetParent(side, false);
                float tilt = (i - (n - 1) * 0.5f) * 4f;
                cv.transform.localPosition = new Vector3(startX + i * spacing, y, z);
                cv.transform.localRotation = Quaternion.Euler(8f, tilt, 0f);
                cv.RememberRestPose();
            }
        }

        CardView Spawn(CardData data, bool faceUp)
        {
            var go = CardFactory.CreateRuntime(data, faceUp);
            // Update name label
            var tm = go.GetComponentInChildren<TextMesh>();
            if (tm != null) tm.text = faceUp && data != null ? Truncate(data.name, 18) : "";
            var view = go.GetComponent<CardView>();
            _spawned.Add(view);
            return view;
        }

        static string Truncate(string s, int max)
        {
            if (string.IsNullOrEmpty(s) || s.Length <= max) return s;
            return s.Substring(0, max - 1) + "…";
        }

        void ClearSpawned()
        {
            foreach (var c in _spawned)
                if (c != null) DestroyImmediate(c.gameObject);
            _spawned.Clear();
        }

        void EnsureInput()
        {
            if (FindAnyObjectByType<CardInput>() == null)
            {
                var go = new GameObject("CardInput");
                go.AddComponent<CardInput>();
            }
        }
    }
}
