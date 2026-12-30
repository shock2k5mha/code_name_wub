using UnityEngine;
using UnityEngine.InputSystem;

namespace ProjectInfinity.Table
{
    /// <summary>
    /// Draws the top deck card into the hand.
    /// Play mode: D draws for the player, R draws for the rival.
    /// </summary>
    public class TableDrawController : MonoBehaviour
    {
        public const float DrawSeconds = 0.5f;
        const float FastUntil = 0.25f;

        public bool Busy => player != null || rival != null;

        public void ResetMatch()
        {
            player = null;
            rival = null;
            playerSerial = 0;
            rivalSerial = 0;
            if (!TablePlayerDeck.MainDeckIsLegal())
                Debug.LogError("Standard Format requires a printed difficulty on every main deck and side deck card.");
            playerDeck = new System.Collections.Generic.List<string>(ShuffledDeck());
            rivalDeck = new System.Collections.Generic.List<string>(ShuffledDeck());
        }

        public string[] PlayerOrder => playerDeck != null ? playerDeck.ToArray() : null;
        public string[] RivalOrder => rivalDeck != null ? rivalDeck.ToArray() : null;

        public int DeckCount(string side)
        {
            var deck = side == "Player" ? playerDeck : rivalDeck;
            return deck == null ? 0 : deck.Count;
        }

        DrawMotion player;
        DrawMotion rival;
        int playerSerial;
        int rivalSerial;
        System.Collections.Generic.List<string> playerDeck;
        System.Collections.Generic.List<string> rivalDeck;

        void Update()
        {
            var phase = GetComponent<TableMatchPhase>();
            var keyboard = Keyboard.current;
            if (keyboard != null && (phase == null || !phase.InSetup))
            {
                if (keyboard.dKey.wasPressedThisFrame) Draw("Player");
                if (keyboard.rKey.wasPressedThisFrame) Draw("Rival");
            }

            float dt = Time.deltaTime;
            if (player != null && player.Tick(dt)) player = null;
            if (rival != null && rival.Tick(dt)) rival = null;
        }

        public bool Draw(string side)
        {
            if (side == "Player" && player != null) return false;
            if (side == "Rival" && rival != null) return false;

            var motion = BeginDraw(side);
            if (motion == null) return false;
            if (side == "Player") player = motion;
            else rival = motion;
            return true;
        }

        /// <summary>Advances an in-flight draw. Used by the editor capture.</summary>
        public bool TickSide(string side, float dt)
        {
            var motion = side == "Player" ? player : rival;
            if (motion == null) return true;
            bool done = motion.Tick(dt);
            if (done)
            {
                if (side == "Player") player = null;
                else rival = null;
            }
            return done;
        }

        public float PathProgress(string side)
        {
            var motion = side == "Player" ? player : rival;
            return motion == null ? 1f : motion.Path;
        }

        DrawMotion BeginDraw(string side)
        {
            var stack = GameObject.Find(side + "DeckStack");
            if (stack == null) return null;

            Transform top = null;
            foreach (Transform child in stack.transform)
            {
                if (!child.name.StartsWith(side + "Deck") || child.name.EndsWith("Count")) continue;
                if (top == null || child.position.y > top.position.y) top = child;
            }
            if (top == null) return null;

            var deck = side == "Player" ? playerDeck : rivalDeck;
            if (deck == null || deck.Count == 0) return null;
            string cardId = deck[deck.Count - 1];
            deck.RemoveAt(deck.Count - 1);
            int serial = side == "Player" ? playerSerial++ : rivalSerial++;

            var root = GameObject.Find(TableBlockoutBuilder.RootName);
            top.SetParent(root != null ? root.transform : null, true);
            top.name = side + "HandCard" + serial.ToString("00");
            var tag = top.gameObject.GetComponent<TableCardTag>();
            if (tag == null) tag = top.gameObject.AddComponent<TableCardTag>();
            tag.CardId = cardId;
            tag.Side = side;
            tag.CardType = TableCardCatalog.TypeOf(cardId);
            tag.DealtDamage = false;
            AddFace(top.gameObject, cardId);

            UpdateDeckCount(stack.transform, side, deck.Count);

            var hand = TableBlockoutLayout.Find(side + "Hand");
            float scale = TableBlockoutLayout.HandCardScale;
            float slot = HandSlotX(hand, HandCount(side) - 1, scale);
            float handY = hand.y + hand.h * 0.5f;
            var end = TableBlockoutLayout.PixelToWorld(slot, handY, 0.08f + (HandCount(side) - 1) * 0.002f);

            // Face-up cards stay readable from this view, including the rival's.
            return new DrawMotion(top, end, 0f, scale);
        }

        public bool ReturnToBottom(Transform card)
        {
            if (card == null || Busy) return false;
            var tag = card.GetComponent<TableCardTag>();
            if (tag == null || string.IsNullOrEmpty(tag.CardId)) return false;

            var deck = tag.Side == "Player" ? playerDeck : rivalDeck;
            if (deck == null) return false;
            deck.Insert(0, tag.CardId);

            var face = card.Find("Face");
            if (face != null)
            {
                if (Application.isPlaying) Object.Destroy(face.gameObject);
                else Object.DestroyImmediate(face.gameObject);
            }

            var stack = GameObject.Find(tag.Side + "DeckStack");
            if (stack == null) return false;
            int slot = NextDeckSlot(stack.transform, tag.Side);
            card.SetParent(stack.transform, true);
            card.name = tag.Side + "Deck" + slot.ToString("00");
            var zone = TableBlockoutLayout.Find(tag.Side + "Deck");
            float outward = tag.Side == "Player" ? 1f : -1f;
            float px = zone.x + zone.w * 0.5f + outward * 0f;
            float py = zone.y + zone.h * 0.5f;
            card.position = TableBlockoutLayout.PixelToWorld(px, py, 0.02f + slot * 0.0012f);
            card.rotation = Quaternion.Euler(90f, 0f, 0f);
            card.localScale = new Vector3(TableBlockoutLayout.CardWidth, TableBlockoutLayout.CardHeight, 1f);
            UpdateDeckCount(stack.transform, tag.Side, deck.Count);
            return true;
        }

        public bool DiscardFromHand(Transform card)
        {
            if (card == null || Busy) return false;
            var tag = card.GetComponent<TableCardTag>();
            if (tag == null) return false;
            var root = GameObject.Find(TableBlockoutBuilder.RootName);
            int serial = 0;
            if (root != null)
            {
                foreach (Transform child in root.transform)
                {
                    if (child.name.StartsWith(tag.Side + "DiscardCard")) serial++;
                }
            }
            card.name = tag.Side + "DiscardCard" + serial.ToString("00");
            var zone = TableBlockoutLayout.Find(tag.Side + "Discard");
            card.position = TableBlockoutLayout.PixelToWorld(zone.x + zone.w * 0.5f, zone.y + zone.h * 0.5f, 0.06f);
            card.localScale = new Vector3(TableBlockoutLayout.CardWidth, TableBlockoutLayout.CardHeight, 1f);
            return true;
        }

        static int NextDeckSlot(Transform stack, string side)
        {
            int slot = 0;
            while (stack.Find(side + "Deck" + slot.ToString("00")) != null) slot++;
            return slot;
        }

        public static string[] ShuffledDeck()
        {
            var order = (string[])TablePlayerDeck.CardIds.Clone();
            for (int i = order.Length - 1; i > 0; i--)
            {
                int j = Random.Range(0, i + 1);
                string swap = order[i];
                order[i] = order[j];
                order[j] = swap;
            }
            return order;
        }

        public static int HandCount(string side)
        {
            var root = GameObject.Find(TableBlockoutBuilder.RootName);
            if (root == null) return 0;
            int count = 0;
            foreach (Transform child in root.transform)
            {
                if (child.name.StartsWith(side + "HandCard")) count++;
            }
            return count;
        }

        public static float HandSlotX(TableBlockoutLayout.Zone hand, int index, float scale)
        {
            float cardPx = TableBlockoutLayout.CardPixelWidth * scale;
            float gap = cardPx * 0.72f;
            float center = hand.x + hand.w * 0.5f;
            // First card sits in the middle. Later cards open to both sides.
            if (index == 0) return center;
            int pair = (index + 1) / 2;
            float dir = index % 2 == 1 ? -1f : 1f;
            return center + dir * pair * gap;
        }

        static void UpdateDeckCount(Transform stack, string side, int remaining)
        {
            var count = stack.Find(side + "DeckCount");
            if (count == null) return;
            var label = count.GetComponent<TextMesh>();
            if (label != null) label.text = remaining.ToString();

            Transform top = null;
            for (int i = TableBlockoutLayout.DeckSize - 1; i >= 0; i--)
            {
                var card = stack.Find(side + "Deck" + i.ToString("00"));
                if (card != null)
                {
                    top = card;
                    break;
                }
            }
            if (top == null)
            {
                count.gameObject.SetActive(false);
                return;
            }
            var pos = top.localPosition;
            pos.y += 0.02f;
            count.localPosition = pos;
        }

        static void AddFace(GameObject card, string cardId)
        {
            var face = GameObject.CreatePrimitive(PrimitiveType.Quad);
            face.name = "Face";
            face.transform.SetParent(card.transform, false);
            // Opposite side of the back. The extra half turn keeps the face upright after the flip.
            face.transform.localRotation = Quaternion.Euler(0f, 180f, 180f);
            face.transform.localPosition = new Vector3(0f, 0f, -0.002f);
            face.transform.localScale = Vector3.one;
            var collider = face.GetComponent<Collider>();
            if (collider != null)
            {
                if (Application.isPlaying) Object.Destroy(collider);
                else Object.DestroyImmediate(collider);
            }

            var art = TableBlockoutBuilder.LoadSiteCard(cardId, TablePlayerDeck.ImageUrl(cardId));
            if (art != null) TableBlockoutBuilder.ApplyTexture(face, art);
            else TableBlockoutBuilder.ApplyColor(face, TableBlockoutLayout.CardColor);
        }

        /// <summary>
        /// Path progress: fast until halfway along the path, then a slow smooth arrival.
        /// </summary>
        public static float PathAt(float time01)
        {
            float t = Mathf.Clamp01(time01);
            if (t <= FastUntil) return 0.5f * (t / FastUntil);

            float u = (t - FastUntil) / (1f - FastUntil);
            float eased = 1f - Mathf.Pow(1f - u, 3f);
            return 0.5f + 0.5f * eased;
        }

        sealed class DrawMotion
        {
            readonly Transform card;
            readonly Vector3 start;
            readonly Vector3 end;
            readonly Quaternion startRot;
            readonly Quaternion faceUpRot;
            readonly Vector3 startScale;
            readonly Vector3 endScale;
            readonly float endYaw;
            float elapsed;

            public float Path { get; private set; }

            public DrawMotion(Transform card, Vector3 end, float endYaw, float endScale)
            {
                this.card = card;
                start = card.position;
                this.end = end;
                startRot = card.rotation;
                this.endYaw = endYaw;
                // A half turn around the table's X axis turns the back over and shows the face.
                faceUpRot = Quaternion.Euler(0f, endYaw, 0f) * Quaternion.AngleAxis(180f, Vector3.right) * startRot;
                startScale = card.localScale;
                this.endScale = new Vector3(
                    TableBlockoutLayout.CardWidth * endScale,
                    TableBlockoutLayout.CardHeight * endScale,
                    1f);
            }

            public bool Tick(float dt)
            {
                if (card == null) return true;
                elapsed += dt;
                float t = Mathf.Clamp01(elapsed / DrawSeconds);
                Path = PathAt(t);

                var pos = Vector3.Lerp(start, end, Path);
                pos.y += Mathf.Sin(Path * Mathf.PI) * 0.45f;
                card.position = pos;

                // Flip during the fast first half, finish face-up by the path midpoint.
                float flip = Mathf.Clamp01(Path / 0.5f);
                flip = flip * flip * (3f - 2f * flip);
                var flipped = Quaternion.AngleAxis(180f * flip, Vector3.right) * startRot;
                card.rotation = Quaternion.Euler(0f, endYaw * flip, 0f) * flipped;

                float settle = Mathf.Clamp01((Path - 0.5f) / 0.5f);
                settle = settle * settle * (3f - 2f * settle);
                card.localScale = Vector3.Lerp(startScale, endScale, settle);

                if (t >= 1f)
                {
                    card.position = end;
                    card.rotation = faceUpRot;
                    card.localScale = endScale;
                }
                return t >= 1f;
            }
        }
    }
}
