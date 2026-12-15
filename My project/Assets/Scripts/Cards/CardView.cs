using UnityEngine;
using ProjectInfinity.Table;

namespace ProjectInfinity.Cards
{
    /// <summary>3D card instance: face/back materials, zone snap, hover lift.</summary>
    [RequireComponent(typeof(BoxCollider))]
    public class CardView : MonoBehaviour
    {
        public CardData Data { get; private set; }
        public string InstanceUid { get; private set; }
        public bool FaceUp { get; private set; } = true;
        public ZoneMarker CurrentZone { get; private set; }

        MeshRenderer _faceRenderer;
        MeshRenderer _backRenderer;
        Material _faceMat;
        Material _backMat;
        Vector3 _restLocalPos;
        Quaternion _restLocalRot;
        bool _hovered;
        bool _selected;

        public static readonly int BaseColorId = Shader.PropertyToID("_BaseColor");
        public static readonly int BaseMapId = Shader.PropertyToID("_BaseMap");

        public void Bind(CardData data, bool faceUp = true, string instanceUid = null)
        {
            Data = data;
            InstanceUid = instanceUid;
            gameObject.name = data != null ? $"Card_{data.id}" : "Card";
            SetFaceUp(faceUp);

            var label = GetComponentInChildren<TextMesh>();
            if (label != null)
                label.text = faceUp && data != null ? Truncate(data.name, 18) : "";

            if (data != null && !string.IsNullOrEmpty(data.imageUrl) && faceUp)
            {
                var cached = CardImageCache.Instance.TryLoadCached(data.imageUrl);
                if (cached != null) ApplyFaceTexture(cached);
                else CardImageCache.Instance.Request(data.imageUrl, ApplyFaceTexture);
            }
            else
            {
                ApplyFaceTexture(faceUp
                    ? CardImageCache.Instance.Fallback
                    : CardImageCache.Instance.CardBack);
            }
        }

        public void SetFaceUp(bool faceUp)
        {
            FaceUp = faceUp;
            if (_faceRenderer != null) _faceRenderer.enabled = faceUp;
            if (_backRenderer != null) _backRenderer.enabled = !faceUp;
            if (!faceUp && _backMat != null)
                SetTexture(_backMat, CardImageCache.Instance.CardBack);
        }

        public void SnapToZone(ZoneMarker zone, Vector3 localOffset = default, float yawDegrees = 0f)
        {
            CurrentZone = zone;
            transform.SetParent(zone != null ? zone.transform : null, true);

            var col = zone != null ? zone.GetComponent<BoxCollider>() : null;
            float padTop = col != null ? col.center.y + col.size.y * 0.5f : 0.02f;
            var pos = localOffset;
            pos.y = CardDimensions.RestYOnPad(padTop);
            transform.localPosition = pos;
            transform.localRotation = Quaternion.Euler(0f, yawDegrees, 0f);
            transform.localScale = Vector3.one;
            _restLocalPos = transform.localPosition;
            _restLocalRot = transform.localRotation;
        }

        public void PlaceAtWorld(Vector3 worldPos, Quaternion worldRot)
        {
            CurrentZone = null;
            transform.SetParent(null, true);
            transform.position = worldPos;
            transform.rotation = worldRot;
            transform.localScale = Vector3.one;
            _restLocalPos = transform.localPosition;
            _restLocalRot = transform.localRotation;
        }

        public void SetHovered(bool hovered)
        {
            _hovered = hovered;
            ApplyLift();
        }

        public void SetSelected(bool selected)
        {
            _selected = selected;
            ApplyLift();
        }

        void ApplyLift()
        {
            float lift = 0f;
            if (_selected) lift = 0.04f;
            else if (_hovered) lift = 0.025f;
            transform.localPosition = _restLocalPos + Vector3.up * lift;
        }

        public void RememberRestPose()
        {
            _restLocalPos = transform.localPosition;
            _restLocalRot = transform.localRotation;
        }

        void ApplyFaceTexture(Texture2D tex)
        {
            if (_faceMat == null) return;
            SetTexture(_faceMat, tex != null ? tex : CardImageCache.Instance.Fallback);
        }

        public void ConfigureRenderers(MeshRenderer face, MeshRenderer back, Material faceMat, Material backMat)
        {
            _faceRenderer = face;
            _backRenderer = back;
            _faceMat = faceMat;
            _backMat = backMat;
        }

        static void SetTexture(Material mat, Texture tex)
        {
            if (mat.HasProperty(BaseMapId)) mat.SetTexture(BaseMapId, tex);
            if (mat.HasProperty("_MainTex")) mat.SetTexture("_MainTex", tex);
        }

        static string Truncate(string s, int max)
        {
            if (string.IsNullOrEmpty(s) || s.Length <= max) return s;
            return s.Substring(0, max - 1) + "…";
        }
    }
}
