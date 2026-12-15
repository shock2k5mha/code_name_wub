using UnityEngine;
using ProjectInfinity.Table;

namespace ProjectInfinity.Game
{
    /// <summary>
    /// Perspective camera 45° above the table, looking at board center from the local player's side.
    /// </summary>
    public class MatchTableCamera : MonoBehaviour
    {
        public Transform tableRoot;
        public Camera targetCamera;
        [Tooltip("Elevation above the table plane in degrees.")]
        public float elevationDegrees = 45f;
        [Tooltip("Horizontal field of view.")]
        public float fieldOfView = 32f;
        [Tooltip("Extra padding around the board when framing (1 = tight).")]
        public float framingPadding = 0.95f;
        public Vector3 lookAtOffset = new Vector3(0f, 0f, -0.15f);

        void Start()
        {
            Frame();
        }

        [ContextMenu("Frame Table")]
        public void Frame()
        {
            if (targetCamera == null) targetCamera = Camera.main;
            if (targetCamera == null) return;

            if (tableRoot == null)
            {
                var t = GameObject.Find("PlayTable3D");
                if (t != null) tableRoot = t.transform;
            }

            Vector3 lookAt = tableRoot != null ? tableRoot.position : Vector3.zero;
            lookAt += lookAtOffset;

            float boardDiag = Mathf.Sqrt(
                PlayTable3DBuilder.BoardWidth * PlayTable3DBuilder.BoardWidth +
                PlayTable3DBuilder.BoardDepth * PlayTable3DBuilder.BoardDepth);
            float halfExtent = boardDiag * 0.5f * framingPadding;

            float fovRad = fieldOfView * Mathf.Deg2Rad;
            float distance = halfExtent / Mathf.Tan(fovRad * 0.5f);
            // Slight pull-back so HUD doesn't cover the near hand
            distance *= 1.05f;

            float elev = elevationDegrees * Mathf.Deg2Rad;
            // From player side (−Z), raised and looking toward table center
            Vector3 offset = new Vector3(
                0f,
                Mathf.Sin(elev) * distance,
                -Mathf.Cos(elev) * distance);

            targetCamera.orthographic = false;
            targetCamera.fieldOfView = fieldOfView;
            targetCamera.nearClipPlane = 0.05f;
            targetCamera.farClipPlane = 50f;
            targetCamera.transform.position = lookAt + offset;
            targetCamera.transform.rotation = Quaternion.LookRotation(lookAt - (lookAt + offset), Vector3.up);
        }
    }
}
