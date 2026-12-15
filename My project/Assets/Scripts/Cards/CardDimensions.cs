using UnityEngine;
using ProjectInfinity.Table;

namespace ProjectInfinity.Cards
{
    /// <summary>World-space card size matching PlayTable3D Character/Deck/Discard pads.</summary>
    public static class CardDimensions
    {
        // Matches PlayTable3DBuilder stage-band math for a side depth of ~1.6455:
        // stageH = 0.58 * sideDepth, charH = stageH * 7/16, charW = charH * 5/7.
        public const float Width = 0.298f;
        public const float Height = 0.417f; // depth on the table (card long edge)
        public const float Thickness = 0.004f;
        public const float Aspect = PlayTable3DBuilder.CardAspect;

        public static Vector3 MeshScale => new(Width, Thickness, Height);

        /// <summary>Lift so the card underside clears a pad top.</summary>
        public static float RestYOnPad(float padTopY = 0.02f) => padTopY + Thickness * 0.5f + 0.001f;
    }
}
