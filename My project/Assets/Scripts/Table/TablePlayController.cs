using System.Collections.Generic;
using UnityEngine;
using UnityEngine.InputSystem;

namespace ProjectInfinity.Table
{
    /// <summary>
    /// Click a hand card to send it to that side's Card Pool.
    /// Each pool fills from that player's left. When the row is full, the cards scrunch together.
    /// </summary>
    public class TablePlayController : MonoBehaviour
    {
        public const float MoveSeconds = 0.5f;
        const float PoolPadPx = 20f;
        const float PoolGapPx = 16f;

        readonly List<Transform> playerPool = new List<Transform>();
        readonly List<Transform> rivalPool = new List<Transform>();
        readonly List<CardMove> moves = new List<CardMove>();

        public bool Busy => moves.Count > 0;

        public void ResetMatch()
        {
            playerPool.Clear();
            rivalPool.Clear();
            moves.Clear();
        }

        void Update()
        {
            EnsureHandColliders();
            EnsureInspectColliders();
            var mouse = Mouse.current;
            var draw = GetComponent<TableDrawController>();
            if (mouse != null && mouse.leftButton.wasPressedThisFrame && !Busy && (draw == null || !draw.Busy))
                TryClick(mouse.position.ReadValue());

            TickMoves(Time.deltaTime);
        }

        public bool Play(Transform card)
        {
            if (card == null || Busy) return false;

            string side;
            if (card.name.StartsWith("PlayerHandCard")) side = "Player";
            else if (card.name.StartsWith("RivalHandCard")) side = "Rival";
            else return false;

            var pool = side == "Player" ? playerPool : rivalPool;
            card.name = side + "PoolCard" + pool.Count.ToString("00");
            pool.Add(card);
            ReflowHand(side);
            ReflowPool(side, card);
            return true;
        }

        /// <summary>Advances card-pool motion. Used by the editor capture.</summary>
        public bool TickMoves(float dt)
        {
            for (int i = moves.Count - 1; i >= 0; i--)
            {
                if (moves[i].Tick(dt)) moves.RemoveAt(i);
            }
            return moves.Count == 0;
        }

        public void TryClick(Vector2 screen)
        {
            var inspect = GetComponent<TableInspectController>();
            if (inspect != null && inspect.IsOpen)
            {
                inspect.Hide();
                return;
            }

            var camera = Camera.main;
            if (camera == null) return;
            var ray = camera.ScreenPointToRay(screen);
            if (!Physics.Raycast(ray, out var hit, 100f)) return;

            var card = hit.transform;
            if (card.name == "Face") card = card.parent;
            if (card == null) return;
            if (inspect != null && TableInspectController.CanInspect(card))
            {
                inspect.Show(card);
                return;
            }

            var phase = GetComponent<TableMatchPhase>();
            if (phase != null && phase.HandleClick(card)) return;

            string side = card.name.StartsWith("Rival") ? "Rival" : "Player";
            if (phase != null && card.name.Contains("HandCard") && !phase.CanPlayFromHand(side))
                return;
            Play(card);
        }

        public void ReflowHandNow(string side)
        {
            ReflowHand(side);
        }

        void ReflowHand(string side)
        {
            var handCards = new List<Transform>();
            var root = GameObject.Find(TableBlockoutBuilder.RootName);
            if (root == null) return;
            foreach (Transform child in root.transform)
            {
                if (child.name.StartsWith(side + "HandCard")) handCards.Add(child);
            }
            handCards.Sort((a, b) => string.CompareOrdinal(a.name, b.name));

            var hand = TableBlockoutLayout.Find(side + "Hand");
            float scale = TableBlockoutLayout.HandCardScale;
            float handY = hand.y + hand.h * 0.5f;
            for (int i = 0; i < handCards.Count; i++)
            {
                float slot = TableDrawController.HandSlotX(hand, i, scale);
                var end = TableBlockoutLayout.PixelToWorld(slot, handY, 0.08f + i * 0.002f);
                moves.Add(new CardMove(handCards[i], end, handCards[i].localScale));
            }
        }

        void ReflowPool(string side, Transform incoming)
        {
            var pool = side == "Player" ? playerPool : rivalPool;
            var zone = TableBlockoutLayout.Find(side + "CardPool");
            float poolY = zone.y + zone.h * 0.5f;
            float left = zone.x + PoolPadPx + TableBlockoutLayout.CardPixelWidth * 0.5f;
            float right = zone.x + zone.w - PoolPadPx - TableBlockoutLayout.CardPixelWidth * 0.5f;
            // The rival sits opposite, so that player's left is the right edge of this view.
            bool fromRight = side == "Rival";
            float start = fromRight ? right : left;
            float direction = fromRight ? -1f : 1f;
            float step = TableBlockoutLayout.CardPixelWidth + PoolGapPx;
            if (pool.Count > 1)
            {
                float span = right - left;
                float needed = (pool.Count - 1) * step;
                if (needed > span) step = span / (pool.Count - 1);
            }

            var fullScale = new Vector3(TableBlockoutLayout.CardWidth, TableBlockoutLayout.CardHeight, 1f);
            for (int i = 0; i < pool.Count; i++)
            {
                float px = start + direction * i * step;
                var end = TableBlockoutLayout.PixelToWorld(px, poolY, 0.06f + i * 0.001f);
                var card = pool[i];
                if (card == incoming) moves.Add(new CardMove(card, end, fullScale));
                else moves.Add(new CardMove(card, end, card.localScale));
            }
        }

        void EnsureHandColliders()
        {
            var root = GameObject.Find(TableBlockoutBuilder.RootName);
            if (root == null) return;
            foreach (Transform child in root.transform)
            {
                if (!child.name.StartsWith("PlayerHandCard") && !child.name.StartsWith("RivalHandCard")) continue;
                EnsureCollider(child);
            }
        }

        void EnsureInspectColliders()
        {
            var root = GameObject.Find(TableBlockoutBuilder.RootName);
            if (root == null) return;
            foreach (Transform child in root.transform)
            {
                if (!TableInspectController.CanInspect(child)) continue;
                EnsureCollider(child);
            }
        }

        static void EnsureCollider(Transform card)
        {
            if (card.GetComponent<Collider>() != null) return;
            var box = card.gameObject.AddComponent<BoxCollider>();
            box.size = new Vector3(1f, 1f, 0.02f);
        }

        sealed class CardMove
        {
            readonly Transform card;
            readonly Vector3 start;
            readonly Vector3 end;
            readonly Vector3 startScale;
            readonly Vector3 endScale;
            readonly Quaternion rotation;
            float elapsed;

            public CardMove(Transform card, Vector3 end, Vector3 endScale)
            {
                this.card = card;
                start = card.position;
                this.end = end;
                startScale = card.localScale;
                this.endScale = endScale;
                rotation = card.rotation;
            }

            public bool Tick(float dt)
            {
                if (card == null) return true;
                elapsed += dt;
                float t = Mathf.Clamp01(elapsed / MoveSeconds);
                float path = TableDrawController.PathAt(t);
                var pos = Vector3.Lerp(start, end, path);
                pos.y += Mathf.Sin(path * Mathf.PI) * 0.35f;
                card.position = pos;
                card.rotation = rotation;
                card.localScale = Vector3.Lerp(startScale, endScale, path);
                if (t >= 1f)
                {
                    card.position = end;
                    card.localScale = endScale;
                    card.rotation = rotation;
                }
                return t >= 1f;
            }
        }
    }
}
