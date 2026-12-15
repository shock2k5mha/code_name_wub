using UnityEngine;

namespace ProjectInfinity.Cards
{
    /// <summary>Mouse hover / click select for CardView colliders.</summary>
    public class CardInput : MonoBehaviour
    {
        public Camera eventCamera;
        CardView _hovered;
        CardView _selected;

        public CardView Selected => _selected;

        void Awake()
        {
            if (eventCamera == null) eventCamera = Camera.main;
        }

        void Update()
        {
            if (eventCamera == null) eventCamera = Camera.main;
            if (eventCamera == null) return;

            var ray = eventCamera.ScreenPointToRay(Input.mousePosition);
            CardView hitCard = null;
            if (Physics.Raycast(ray, out var hit, 100f))
                hitCard = hit.collider.GetComponentInParent<CardView>();

            if (hitCard != _hovered)
            {
                if (_hovered != null && _hovered != _selected) _hovered.SetHovered(false);
                _hovered = hitCard;
                if (_hovered != null) _hovered.SetHovered(true);
            }

            if (Input.GetMouseButtonDown(0))
            {
                if (_selected != null && _selected != hitCard)
                    _selected.SetSelected(false);

                _selected = hitCard;
                if (_selected != null)
                    _selected.SetSelected(true);
            }
        }
    }
}
