using UnityEngine;

namespace ProjectInfinity.Table
{
    /// <summary>
    /// Builds a 3D play table matching the approved 2D wireframe proportions.
    /// Board aspect is 48:35 (width:depth) — ~2× the original 24:35 width.
    /// Character height is 7/16 of Stage; Deck/Discard match Character card size (5:7).
    /// Zone roots stay unscaled; mesh children carry size so nesting never warps pads.
    /// </summary>
    public static class PlayTable3DBuilder
    {
        public const float BoardAspect = 48f / 35f;
        public const float BoardDepth = 3.5f;
        public const float BoardWidth = BoardDepth * BoardAspect; // 4.8
        public const float TableThickness = 0.08f;
        public const float PadThickness = 0.02f;
        public const float CardAspect = 5f / 7f; // width / height (depth on table)

        const float SideXMin = 0.04f;
        const float SideXMax = 0.96f;
        const float PlayerYMin = 0.02f;
        const float PlayerYMax = 0.49f;
        const float RivalYMin = 0.51f;
        const float RivalYMax = 0.98f;

        const float CardPoolYMin = 0.62f;
        const float StageYMax = 0.58f;

        public static GameObject Build(Transform parent = null)
        {
            var root = new GameObject("PlayTable3D");
            if (parent != null)
                root.transform.SetParent(parent, false);
            root.transform.position = Vector3.zero;

            CreateTableSurface(root.transform);
            BuildSide(root.transform, "PlayerSide", isLocal: true,
                SideXMin, PlayerYMin, SideXMax, PlayerYMax, rotate180: false);
            BuildSide(root.transform, "RivalSide", isLocal: false,
                SideXMin, RivalYMin, SideXMax, RivalYMax, rotate180: true);
            return root;
        }

        static void CreateTableSurface(Transform parent)
        {
            var surface = CreatePadVisual(parent, "TableSurface",
                new Vector3(0f, -TableThickness * 0.5f, 0f),
                new Vector3(BoardWidth, TableThickness, BoardDepth),
                new Color(0.09f, 0.10f, 0.11f, 1f),
                addRim: false, showLabel: false);

            // Full-table collider on the surface itself
            var box = surface.GetComponent<BoxCollider>();
            if (box == null) box = surface.AddComponent<BoxCollider>();
        }

        static void BuildSide(Transform parent, string name, bool isLocal,
            float xMin, float yMin, float xMax, float yMax, bool rotate180)
        {
            var side = new GameObject(name);
            side.transform.SetParent(parent, false);

            float cx = (xMin + xMax) * 0.5f;
            float cy = (yMin + yMax) * 0.5f;
            float sw = (xMax - xMin) * BoardWidth;
            float sd = (yMax - yMin) * BoardDepth;

            side.transform.position = BoardToWorld(cx, cy, 0f);
            if (rotate180)
                side.transform.localRotation = Quaternion.Euler(0f, 180f, 0f);

            // Card Pool — continuous band across full side width
            float poolH = (1f - CardPoolYMin) * sd;
            float poolZ = ((CardPoolYMin + 1f) * 0.5f - 0.5f) * sd;
            CreateZone(side.transform, "CardPool", isLocal,
                new Vector3(0f, 0f, poolZ),
                new Vector3(sw * 0.98f, PadThickness, poolH * 0.92f),
                new Color(0.15f, 0.16f, 0.18f, 1f),
                showLabel: false);

            // Stage band metrics (match approved 2D: stage occupies y 0..0.58 of side)
            float stageH = StageYMax * sd;
            float charH = stageH * (7f / 16f);
            float charW = charH * CardAspect;
            float pad = Mathf.Max(sw * 0.015f, 0.02f);

            // Stage spans left→deck column (Character sits on top of Stage, far left)
            float stageW = sw - charW - pad * 3f;
            float stageZ = (StageYMax * 0.5f - 0.5f) * sd;
            float stageLeft = -sw * 0.5f + pad;
            float stageX = stageLeft + stageW * 0.5f;

            CreateZone(side.transform, "Stage", isLocal,
                new Vector3(stageX, 0f, stageZ),
                new Vector3(stageW, PadThickness, stageH * 0.96f),
                new Color(0.13f, 0.14f, 0.16f, 1f),
                showLabel: false);

            // Character — unscaled sibling; inset inside Stage (not flush with rim)
            float inset = Mathf.Max(pad * 0.75f, 0.03f);
            float charX = stageLeft + inset + charW * 0.5f;
            CreateZone(side.transform, "Character", isLocal,
                new Vector3(charX, PadThickness * 0.75f, stageZ),
                new Vector3(charW, PadThickness * 1.1f, charH),
                new Color(0.22f, 0.23f, 0.26f, 1f),
                showLabel: false);

            // Deck / Discard — same world size as Character, right column beside Stage
            float colX = sw * 0.5f - pad - charW * 0.5f;
            float gap = Mathf.Max(sd * 0.015f, 0.02f);
            float discardZ = stageZ + (charH * 0.5f + gap * 0.5f);
            float deckZ = stageZ - (charH * 0.5f + gap * 0.5f);

            CreateZone(side.transform, "Discard", isLocal,
                new Vector3(colX, PadThickness * 0.5f, discardZ),
                new Vector3(charW, PadThickness * 0.9f, charH),
                new Color(0.22f, 0.23f, 0.26f, 1f),
                showLabel: false);

            CreateZone(side.transform, "Deck", isLocal,
                new Vector3(colX, PadThickness * 0.5f, deckZ),
                new Vector3(charW, PadThickness * 0.9f, charH),
                new Color(0.22f, 0.23f, 0.26f, 1f),
                showLabel: false);
        }

        /// <summary>
        /// Unscaled zone root + BoxCollider in true world size + scaled mesh child.
        /// </summary>
        static GameObject CreateZone(Transform parent, string zoneName, bool isLocal,
            Vector3 localPos, Vector3 size, Color color, bool showLabel)
        {
            var zone = new GameObject(zoneName);
            zone.transform.SetParent(parent, false);
            zone.transform.localPosition = localPos;
            zone.transform.localRotation = Quaternion.identity;
            zone.transform.localScale = Vector3.one;

            var marker = zone.AddComponent<ZoneMarker>();
            marker.zoneName = zoneName;
            marker.isLocalPlayer = isLocal;

            var col = zone.AddComponent<BoxCollider>();
            col.size = size;
            col.center = new Vector3(0f, size.y * 0.5f, 0f);

            CreatePadVisual(zone.transform, "Mesh",
                new Vector3(0f, size.y * 0.5f, 0f),
                size,
                color,
                addRim: true,
                showLabel: showLabel);

            return zone;
        }

        static GameObject CreatePadVisual(Transform parent, string name,
            Vector3 localPos, Vector3 size, Color color, bool addRim, bool showLabel)
        {
            var mesh = GameObject.CreatePrimitive(PrimitiveType.Cube);
            mesh.name = name;
            mesh.transform.SetParent(parent, false);
            mesh.transform.localPosition = localPos;
            mesh.transform.localRotation = Quaternion.identity;
            mesh.transform.localScale = size;

            // Collider lives on the zone root; strip the primitive's collider
            var mc = mesh.GetComponent<Collider>();
            if (mc != null) Object.DestroyImmediate(mc);

            mesh.GetComponent<Renderer>().sharedMaterial = MakeMaterial(color);

            if (addRim)
                AddRim(mesh.transform);

            if (showLabel)
                AddWorldLabel(mesh.transform, parent.name.ToUpperInvariant(), size);

            return mesh;
        }

        static void AddRim(Transform padMesh)
        {
            float edge = 0.035f;
            float lift = 0.51f;
            var rimColor = new Color(0.88f, 0.88f, 0.90f, 1f);

            CreateRimEdge(padMesh, "RimN", new Vector3(0f, lift, 0.5f - edge * 0.5f), new Vector3(1f, 0.05f, edge), rimColor);
            CreateRimEdge(padMesh, "RimS", new Vector3(0f, lift, -0.5f + edge * 0.5f), new Vector3(1f, 0.05f, edge), rimColor);
            CreateRimEdge(padMesh, "RimE", new Vector3(0.5f - edge * 0.5f, lift, 0f), new Vector3(edge, 0.05f, 1f - edge * 2f), rimColor);
            CreateRimEdge(padMesh, "RimW", new Vector3(-0.5f + edge * 0.5f, lift, 0f), new Vector3(edge, 0.05f, 1f - edge * 2f), rimColor);
        }

        static void CreateRimEdge(Transform parent, string name, Vector3 localPos, Vector3 localScale, Color color)
        {
            var edge = GameObject.CreatePrimitive(PrimitiveType.Cube);
            edge.name = name;
            edge.transform.SetParent(parent, false);
            edge.transform.localPosition = localPos;
            edge.transform.localScale = localScale;
            Object.DestroyImmediate(edge.GetComponent<Collider>());
            edge.GetComponent<Renderer>().sharedMaterial = MakeMaterial(color);
        }

        static void AddWorldLabel(Transform padMesh, string text, Vector3 size)
        {
            var labelGo = new GameObject("Label");
            labelGo.transform.SetParent(padMesh, false);
            labelGo.transform.localPosition = new Vector3(0.42f, 0.62f, -0.38f);
            labelGo.transform.localRotation = Quaternion.Euler(90f, 0f, 0f);
            labelGo.transform.localScale = new Vector3(
                0.1f / Mathf.Max(size.x, 0.0001f),
                0.1f / Mathf.Max(size.z, 0.0001f),
                0.1f / Mathf.Max(size.y, 0.0001f));

            var tm = labelGo.AddComponent<TextMesh>();
            tm.text = text;
            tm.fontSize = 48;
            tm.anchor = TextAnchor.LowerRight;
            tm.alignment = TextAlignment.Right;
            tm.color = new Color(0.92f, 0.92f, 0.94f, 1f);
            tm.characterSize = 0.12f;
        }

        static Vector3 BoardToWorld(float u, float v, float y)
        {
            float x = (u - 0.5f) * BoardWidth;
            float z = (v - 0.5f) * BoardDepth;
            return new Vector3(x, y, z);
        }

        static Material MakeMaterial(Color color)
        {
            var shader = Shader.Find("Universal Render Pipeline/Lit")
                ?? Shader.Find("URP/Lit")
                ?? Shader.Find("Standard")
                ?? Shader.Find("Sprites/Default");
            var mat = new Material(shader);
            if (mat.HasProperty("_BaseColor"))
                mat.SetColor("_BaseColor", color);
            if (mat.HasProperty("_Color"))
                mat.SetColor("_Color", color);
            if (mat.HasProperty("_Metallic"))
                mat.SetFloat("_Metallic", 0f);
            if (mat.HasProperty("_Smoothness"))
                mat.SetFloat("_Smoothness", 0.18f);
            return mat;
        }
    }
}
