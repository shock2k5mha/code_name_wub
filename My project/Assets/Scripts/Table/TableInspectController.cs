using UnityEngine;

namespace ProjectInfinity.Table
{
    /// <summary>
    /// Shows a readable enlargement of a Card Pool or Stage card.
    /// A later click closes it.
    /// </summary>
    public class TableInspectController : MonoBehaviour
    {
        const float ViewHeight = 0.46f;
        const float PreviewY = 4f;

        GameObject preview;

        public bool IsOpen => preview != null;

        public static bool CanInspect(Transform card)
        {
            if (card == null) return false;
            return card.name.Contains("PoolCard") || card.name.Contains("StageCard");
        }

        public void Show(Transform card)
        {
            Hide();
            if (!CanInspect(card)) return;

            preview = Instantiate(card.gameObject);
            preview.name = "CardInspectPreview";
            preview.transform.SetParent(null, true);
            StripColliders(preview);

            var camera = Camera.main;
            float viewHeight = camera != null ? camera.orthographicSize * 2f : 16f;
            float scale = (viewHeight * ViewHeight) / TableBlockoutLayout.CardHeight;
            preview.transform.position = new Vector3(0f, PreviewY, 0f);
            preview.transform.rotation = card.rotation;
            preview.transform.localScale = new Vector3(
                TableBlockoutLayout.CardWidth * scale,
                TableBlockoutLayout.CardHeight * scale,
                1f);
        }

        public void Hide()
        {
            if (preview == null) return;
            if (Application.isPlaying) Destroy(preview);
            else DestroyImmediate(preview);
            preview = null;
        }

        static void StripColliders(GameObject root)
        {
            foreach (var collider in root.GetComponentsInChildren<Collider>())
            {
                if (Application.isPlaying) Object.Destroy(collider);
                else Object.DestroyImmediate(collider);
            }
        }
    }
}
