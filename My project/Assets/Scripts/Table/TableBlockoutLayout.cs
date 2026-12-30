using UnityEngine;

namespace ProjectInfinity.Table
{
    /// <summary>
    /// Zone map based on Kevin's 2160x2880 draft, widened to a 16:9 board.
    /// Card reference is 180x252 px (5:7). One card width = 1 world unit.
    /// Image +Y is down; table +Z is toward the opponent.
    /// Vertical positions stay on the draft. Card Pool, Stage, and Hand grow
    /// sideways, and the outer piles move out with the wider board.
    /// </summary>
    public static class TableBlockoutLayout
    {
        public const float DraftImageWidth = 2160f;
        public const float ImageHeight = 2880f;
        public const float ViewAspect = 16f / 9f;
        public const float ImageWidth = ImageHeight * ViewAspect;
        public const float WidthExtra = ImageWidth - DraftImageWidth;
        public const float CardPixelWidth = 180f;
        public const float CardPixelHeight = 252f;
        public const float CardWidth = 1f;
        public const float CardHeight = CardPixelHeight / CardPixelWidth;
        public const float HandCardScale = 0.62f;
        public const int DeckSize = 60;

        public static readonly Color MatColor = new Color(0.176f, 0.176f, 0.176f, 1f);
        public static readonly Color LineColor = new Color(0.92f, 0.92f, 0.94f, 1f);
        public static readonly Color CardColor = new Color(0.15f, 0.78f, 0.82f, 1f);
        public static readonly Color MomentumColor = new Color(0.12f, 0.42f, 0.48f, 1f);
        public static readonly Color BackColor = new Color(0.12f, 0.14f, 0.22f, 1f);

        public struct Zone
        {
            public string name;
            public float x, y, w, h;
            public Zone(string name, float x, float y, float w, float h)
            {
                this.name = name;
                this.x = x;
                this.y = y;
                this.w = w;
                this.h = h;
            }
        }

        public static readonly Zone[] Zones =
        {
            new Zone("RivalHand", 355f, 0f, 1543f + WidthExtra, 248f),
            new Zone("RivalDeck", 129f, 479f, 186f, 259f),
            new Zone("RivalCharacter", 1939f + WidthExtra, 480f, 186f, 258f),
            // Momentum sits inward from the character, with the same gap the character already had from the stage.
            new Zone("RivalMomentum", 1939f + WidthExtra - 43f - 186f, 480f, 186f, 258f),
            new Zone("RivalStage", 359f, 271f, 1537f + WidthExtra - 229f, 682f),
            new Zone("RivalDiscard", 125f, 840f, 186f, 258f),
            new Zone("RivalCardPool", 359f, 991f, 1537f + WidthExtra, 286f),
            new Zone("PlayerCardPool", 298f, 1608f, 1537f + WidthExtra, 286f),
            new Zone("PlayerDiscard", 1883f + WidthExtra, 1787f, 186f, 258f),
            new Zone("PlayerStage", 298f + 229f, 1932f, 1537f + WidthExtra - 229f, 682f),
            new Zone("PlayerMomentum", 69f + 186f + 43f, 2147f, 186f, 258f),
            new Zone("PlayerCharacter", 69f, 2147f, 186f, 258f),
            new Zone("PlayerDeck", 1879f + WidthExtra, 2147f, 186f, 259f),
            new Zone("PlayerHand", 296f, 2637f, 1543f + WidthExtra, 243f),
        };

        public static Zone Find(string name)
        {
            foreach (var zone in Zones)
            {
                if (zone.name == name) return zone;
            }
            throw new System.ArgumentException("Unknown zone " + name);
        }

        public static Vector3 PixelToWorld(float px, float py, float y = 0f)
        {
            float x = (px - ImageWidth * 0.5f) / CardPixelWidth;
            float z = (ImageHeight * 0.5f - py) / CardPixelWidth;
            return new Vector3(x, y, z);
        }

        public static Vector3 ZoneCenter(Zone zone, float y = 0f)
        {
            return PixelToWorld(zone.x + zone.w * 0.5f, zone.y + zone.h * 0.5f, y);
        }

        public static Vector3 ZoneSize(Zone zone)
        {
            return new Vector3(zone.w / CardPixelWidth, 0.01f, zone.h / CardPixelWidth);
        }

        public static Vector2 MatSize => new Vector2(ImageWidth / CardPixelWidth, ImageHeight / CardPixelWidth);
    }
}
