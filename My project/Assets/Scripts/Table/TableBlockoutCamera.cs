using UnityEngine;

namespace ProjectInfinity.Table
{
    /// <summary>Looks straight down at the board and frames it to the view.</summary>
    [ExecuteAlways]
    public class TableBlockoutCamera : MonoBehaviour
    {
        public Camera targetCamera;
        public float edgePadding = 1f;
        public float cameraHeight = 20f;

        float framedAspect = -1f;

        void OnEnable()
        {
            Frame();
        }

        void LateUpdate()
        {
            if (targetCamera == null) targetCamera = Camera.main;
            if (targetCamera == null) return;
            if (!Mathf.Approximately(framedAspect, targetCamera.aspect))
                Frame();
        }

        [ContextMenu("Frame Table")]
        public void Frame()
        {
            if (targetCamera == null) targetCamera = Camera.main;
            if (targetCamera == null) return;

            var size = TableBlockoutLayout.MatSize;
            float aspect = Mathf.Max(targetCamera.aspect, 0.01f);
            float sizeByHeight = size.y * 0.5f * edgePadding;
            float sizeByWidth = size.x * 0.5f * edgePadding / aspect;

            targetCamera.orthographic = true;
            targetCamera.orthographicSize = Mathf.Max(sizeByHeight, sizeByWidth);
            targetCamera.nearClipPlane = 0.05f;
            targetCamera.farClipPlane = cameraHeight + 10f;
            targetCamera.transform.position = new Vector3(0f, cameraHeight, 0f);
            targetCamera.transform.rotation = Quaternion.Euler(90f, 0f, 0f);
            targetCamera.backgroundColor = new Color(0.08f, 0.08f, 0.09f, 1f);
            targetCamera.clearFlags = CameraClearFlags.SolidColor;
            framedAspect = aspect;
        }
    }
}
