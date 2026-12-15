using UnityEngine;
using UnityEngine.EventSystems;
using UnityEngine.InputSystem;

namespace ProjectInfinity.Cards
{
    /// <summary>Mouse hover / click select for CardView colliders (new Input System).</summary>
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

            var mouse = Mouse.current;
            if (mouse == null) return;

            // Don't steal clicks from MatchHud / other UI.
            if (EventSystem.current != null && EventSystem.current.IsPointerOverGameObject())
            {
                ClearHover();
                return;
            }

            Vector2 screen = mouse.position.ReadValue();
            var ray = eventCamera.ScreenPointToRay(screen);
            CardView hitCard = null;
            if (Physics.Raycast(ray, out var hit, 100f))
                hitCard = hit.collider.GetComponentInParent<CardView>();

            if (hitCard != _hovered)
            {
                if (_hovered != null && _hovered != _selected) _hovered.SetHovered(false);
                _hovered = hitCard;
                if (_hovered != null) _hovered.SetHovered(true);
            }

            if (mouse.leftButton.wasPressedThisFrame)
            {
                if (_selected != null && _selected != hitCard)
                    _selected.SetSelected(false);

                _selected = hitCard;
                if (_selected != null)
                    _selected.SetSelected(true);
            }
        }

        void ClearHover()
        {
            if (_hovered != null && _hovered != _selected)
                _hovered.SetHovered(false);
            _hovered = null;
        }
    }
}
