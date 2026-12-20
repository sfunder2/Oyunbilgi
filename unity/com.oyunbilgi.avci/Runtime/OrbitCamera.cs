using UnityEngine;

namespace Oyunbilgi.Avci
{
    /// <summary>Üçüncü şahıs kamera: oyuncunun arkasında, fare ya da dokunmayla döner, darbede sarsılır.</summary>
    public class OrbitCamera : MonoBehaviour
    {
        public Transform target;
        public float yaw = 180f, pitch = 16f, distance = 6f;
        float shake;

        public void Shake(float amount) => shake = Mathf.Max(shake, amount);

        public void Rotate(Vector2 delta)
        {
            yaw += delta.x; pitch = Mathf.Clamp(pitch - delta.y, -5f, 55f);
        }

        void LateUpdate()
        {
            if (!target) return;
            var rot = Quaternion.Euler(pitch, yaw, 0);
            var focus = target.position + Vector3.up * 1.5f;
            var pos = focus - rot * Vector3.forward * distance;
            float ground = World.Height(pos.x, pos.z) + 0.4f;
            if (pos.y < ground) pos.y = ground;
            transform.position = Vector3.Lerp(transform.position, pos, 1f - Mathf.Exp(-14f * Time.unscaledDeltaTime));
            transform.rotation = Quaternion.LookRotation(focus - transform.position);
            if (shake > 0f)
            {
                transform.position += Random.insideUnitSphere * shake * 0.25f;
                shake = Mathf.MoveTowards(shake, 0f, Time.unscaledDeltaTime * 3f);
            }
        }

        public Vector3 Flat(Vector2 input)
        {
            var f = Quaternion.Euler(0, yaw, 0);
            return f * new Vector3(input.x, 0, input.y);
        }
    }
}
