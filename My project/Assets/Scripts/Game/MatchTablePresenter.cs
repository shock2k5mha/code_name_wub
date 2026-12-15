using System.Collections.Generic;
using UnityEngine;
using ProjectInfinity.Cards;
using ProjectInfinity.Table;

namespace ProjectInfinity.Game
{
    /// <summary>Pushes GameState zone contents onto PlayTable3D CardViews.</summary>
    public class MatchTablePresenter : MonoBehaviour
    {
        public Transform tableRoot;

        readonly List<CardView> _views = new();

        public void Present(GameState state)
        {
            Clear();
            if (tableRoot == null || state?.players == null) return;

            // Hotseat: only the active seat sees their hand face-up.
            PresentSide(state.players[0], "PlayerSide", faceHandUp: state.active == Seat.First);
            PresentSide(state.players[1], "RivalSide", faceHandUp: state.active == Seat.Second);
        }

        void PresentSide(PlayerState player, string sideName, bool faceHandUp)
        {
            var side = tableRoot.Find(sideName);
            if (side == null) return;

            var characterZone = side.Find("Character")?.GetComponent<ZoneMarker>();
            var deckZone = side.Find("Deck")?.GetComponent<ZoneMarker>();
            var discardZone = side.Find("Discard")?.GetComponent<ZoneMarker>();
            var stageZone = side.Find("Stage")?.GetComponent<ZoneMarker>();
            var poolZone = side.Find("CardPool")?.GetComponent<ZoneMarker>();

            if (characterZone != null && CardCatalog.TryGet(player.characterId, out var character))
            {
                var cv = Spawn(character, faceUp: true, uid: "character:" + player.characterId);
                cv.SnapToZone(characterZone);
            }

            // Deck stack (backs) — top of deck is index 0
            if (deckZone != null)
            {
                int show = Mathf.Min(8, player.deck.Count);
                for (int i = 0; i < show; i++)
                {
                    var inst = player.deck[i];
                    if (!CardCatalog.TryGet(inst.cardId, out var data))
                        continue;
                    var cv = Spawn(data, faceUp: false, uid: inst.uid);
                    cv.SnapToZone(deckZone, new Vector3(0f, (show - 1 - i) * (CardDimensions.Thickness + 0.0008f), 0f));
                }
            }

            if (discardZone != null && player.discard.Count > 0)
            {
                var top = player.discard[player.discard.Count - 1];
                if (CardCatalog.TryGet(top.cardId, out var data))
                {
                    var cv = Spawn(data, faceUp: true, uid: top.uid);
                    cv.SnapToZone(discardZone);
                }
            }

            if (stageZone != null)
            {
                for (int i = 0; i < player.stage.Count; i++)
                {
                    var inst = player.stage[i];
                    if (!CardCatalog.TryGet(inst.cardId, out var data)) continue;
                    var cv = Spawn(data, faceUp: true, uid: inst.uid);
                    float x = -0.35f + i * (CardDimensions.Width * 1.1f);
                    cv.SnapToZone(stageZone, new Vector3(x, 0f, inst.committed ? 0.08f : 0f),
                        yawDegrees: inst.committed ? 90f : 0f);
                }
            }

            if (poolZone != null)
            {
                int n = player.cardPool.Count;
                float spacing = CardDimensions.Width * 1.15f;
                float startX = n <= 1 ? 0f : -((n - 1) * spacing) * 0.5f;
                for (int i = 0; i < n; i++)
                {
                    var inst = player.cardPool[i];
                    if (!CardCatalog.TryGet(inst.cardId, out var data)) continue;
                    var cv = Spawn(data, faceUp: true, uid: inst.uid);
                    cv.SnapToZone(poolZone, new Vector3(startX + i * spacing, 0f, 0f));
                }
            }

            // Hand fan — pitched toward the 45° camera so faces read clearly
            int hn = player.hand.Count;
            if (hn > 0)
            {
                float spacing = CardDimensions.Width * 1.08f;
                float startX = -((hn - 1) * spacing) * 0.5f;
                for (int i = 0; i < hn; i++)
                {
                    var inst = player.hand[i];
                    if (!CardCatalog.TryGet(inst.cardId, out var data)) continue;
                    var cv = Spawn(data, faceUp: faceHandUp, uid: inst.uid);
                    cv.transform.SetParent(side, false);
                    float tilt = (i - (hn - 1) * 0.5f) * 4f;
                    // Pitch ~45° toward camera for the local player; rival stays flatter/backs
                    float pitch = faceHandUp ? 42f : 12f;
                    cv.transform.localPosition = new Vector3(startX + i * spacing, faceHandUp ? 0.12f : 0.06f, -0.78f);
                    cv.transform.localRotation = Quaternion.Euler(pitch, tilt, 0f);
                    cv.RememberRestPose();
                }
            }
        }

        CardView Spawn(CardData data, bool faceUp, string uid)
        {
            var go = CardFactory.CreateRuntime(data, faceUp, uid);
            var view = go.GetComponent<CardView>();
            _views.Add(view);
            return view;
        }

        void Clear()
        {
            foreach (var v in _views)
            {
                if (v == null) continue;
                if (Application.isPlaying) Destroy(v.gameObject);
                else DestroyImmediate(v.gameObject);
            }
            _views.Clear();
        }
    }
}
