using UnityEngine;

namespace ProjectInfinity.Table
{
    /// <summary>Builds the approved table blockout when the scene starts.</summary>
    public class TableBlockoutBootstrap : MonoBehaviour
    {
        void Awake()
        {
            TableBlockoutBuilder.Build();
            var cam = GetComponent<TableBlockoutCamera>();
            if (cam == null) cam = gameObject.AddComponent<TableBlockoutCamera>();
            cam.Frame();
            if (GetComponent<TableDrawController>() == null)
                gameObject.AddComponent<TableDrawController>();
            if (GetComponent<TablePlayController>() == null)
                gameObject.AddComponent<TablePlayController>();
            if (GetComponent<TableInspectController>() == null)
                gameObject.AddComponent<TableInspectController>();
            if (GetComponent<TableMatchPhase>() == null)
                gameObject.AddComponent<TableMatchPhase>();
            GetComponent<TableDrawController>().ResetMatch();
            GetComponent<TablePlayController>().ResetMatch();
            GetComponent<TableInspectController>().Hide();
            GetComponent<TableMatchPhase>().ResetMatch();
        }
    }
}
