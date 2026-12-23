using UnityEngine;

namespace Oyunbilgi.Avci
{
    /// <summary>Fixed isometric-style orthographic framing. Movement is relative to the screen, not the hero.</summary>
    [RequireComponent(typeof(Camera))]
    public class OrbitCamera : MonoBehaviour
    {
        public Transform target;
        const float Yaw = 45f, Pitch = 52f, Distance = 28f;
        Camera view;
        Vector3 focus, lastTarget, lead;
        float shake, baseSize;
        Vector3 impulse;
        bool initialized;
        public bool ReducedMotion { get; set; }

        void Awake()
        {
            view = GetComponent<Camera>();
            view.orthographic = true;
            view.orthographicSize = 6.6f;
        }

        public void Shake(float amount) { if (!ReducedMotion) shake = Mathf.Max(shake, amount); }

        public void Impact(Vector3 direction, float amount)
        {
            if (ReducedMotion) return;
            direction.y = 0;
            impulse = Vector3.ClampMagnitude(impulse + direction.normalized * amount * .40f, .29f);
            Shake(Mathf.Min(.62f, amount * .58f));
        }

        void LateUpdate()
        {
            if (!target) return;
            if (ReducedMotion) { shake = 0; impulse = Vector3.zero; }
            var rotation = Quaternion.Euler(Pitch, Yaw, 0);
            var next = target.position + Vector3.up * .5f;
            // The arena is still legible in portrait, but landscape gives a wider tactical view.
            float desiredSize = Mathf.Max(6.4f, 4.6f / Mathf.Max(.35f, view.aspect));
            if (!initialized) { focus = next; lastTarget = target.position; baseSize = desiredSize; initialized = true; }
            // Yakın kadrajda ileriyi göstermek için hareket yönüne küçük bir öncü pay.
            var moved = target.position - lastTarget; lastTarget = target.position; moved.y = 0;
            float frame = Time.unscaledDeltaTime;
            var wanted = Time.timeScale > 0f && frame > 0f ? Vector3.ClampMagnitude(moved / frame * .14f, 1.3f) : lead;
            lead = Vector3.Lerp(lead, wanted, 1f - Mathf.Exp(-4f * frame));
            next += lead;
            float t = 1f - Mathf.Exp(-17f * Time.unscaledDeltaTime);
            focus = Vector3.Lerp(focus, next, t);
            baseSize = Mathf.Lerp(baseSize, desiredSize, t);
            view.orthographicSize = baseSize;
            var offset = ReducedMotion ? Vector3.zero : new Vector3(
                Mathf.Sin(Time.unscaledTime * 63f), Mathf.Sin(Time.unscaledTime * 79f), 0) * shake * .12f;
            transform.SetPositionAndRotation(focus - rotation * Vector3.forward * Distance + rotation * offset + impulse, rotation);
            shake = Mathf.MoveTowards(shake, 0f, Time.unscaledDeltaTime * 7f);
            impulse *= Mathf.Exp(-18f * Time.unscaledDeltaTime);
        }

        public Vector3 Flat(Vector2 input) => Quaternion.Euler(0, Yaw, 0) * new Vector3(input.x, 0, input.y);
        public Vector3 Viewport(Vector3 point) => view.WorldToViewportPoint(point);
    }
}
