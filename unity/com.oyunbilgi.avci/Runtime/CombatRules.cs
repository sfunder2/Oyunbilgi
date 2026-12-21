using UnityEngine;

namespace Oyunbilgi.Avci
{
    // Shared by the damage predicates and their visible sectors.
    public static class CombatRules
    {
        public const float EliteHalfAngle = 72f;
        public static float BladeHalfAngle(int combo) => combo == 3 ? 120f : 87f;
        public static bool InSector(Vector3 forward, Vector3 offset, float radius, float halfAngle)
        {
            forward.y = 0; offset.y = 0;
            return offset.sqrMagnitude <= radius * radius &&
                Vector3.Angle(forward, offset) <= halfAngle;
        }
        // Exact integration of v(t)=v0 exp(-12t), independent of frame rate.
        public static float RecoilDecay(float dt) => Mathf.Exp(-12f * Mathf.Max(0,dt));
        public static Vector3 RecoilDisplacement(Vector3 velocity, float dt)
            => velocity * ((1f - RecoilDecay(dt)) / 12f);
    }
}
