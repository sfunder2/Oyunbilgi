using UnityEngine;

namespace Oyunbilgi.Avci
{
    // Shared by the damage predicates and their visible sectors.
    public static class CombatRules
    {
        public const float EliteHalfAngle = 72f;
        // Kombo kodları: 1–3 çift hançer (suikastçı), 4–6 kılıç ve kalkan (savaşçı). 3 ve 6 ağır vuruştur.
        public static float BladeHalfAngle(int combo) => combo >= 4 ? (combo == 6 ? 150f : 110f) : combo == 3 ? 120f : 87f;
        public static bool IsHeavy(int combo) => combo > 0 && combo % 3 == 0;
        public static bool MirrorSwing(int combo) => combo % 3 == 2;
        // Saldıran, hedefin baktığı yönün arkasındaki 140°'lik yaydaysa arkadan vuruş sayılır.
        public const float BackstabAngle = 110f;
        public static bool IsBehind(Vector3 targetForward, Vector3 targetToAttacker)
        {
            targetForward.y = 0; targetToAttacker.y = 0;
            if (targetForward.sqrMagnitude < .0001f || targetToAttacker.sqrMagnitude < .0001f) return false;
            return Vector3.Angle(targetForward, targetToAttacker) >= BackstabAngle;
        }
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
