using UnityEngine;

namespace Oyunbilgi.Avci
{
    /// <summary>Reusable horde enemy; contact-timed attacks, smooth reaction and readable elite telegraphs.</summary>
    public class Skeleton : MonoBehaviour
    {
        public float hp, maxHp, speed, damage, windup, recover, reach;
        public bool elite;
        public int Generation { get; private set; }
        public bool Dead => state == State.Dead;
        public bool Targetable => game != null && state != State.Spawn && !Dead;
        public bool WindingUp => state == State.Windup;
        public bool Chasing => state == State.Chase;
        // Set by BossBrain while an area pattern is being cast: no chase and no melee windup.
        public bool Held;
        // Presentation and hit predicate use precisely the same sector dimensions.
        public float AttackRadius => reach + .25f;
        public float AttackHalfAngle => CombatRules.EliteHalfAngle;
        public float WindupProgress => Mathf.Clamp01(1f - t / Mathf.Max(.01f,windup));
        enum State { Spawn, Chase, Windup, Recover, Dead }
        State state = State.Spawn;
        float t;
        Anim anim;
        HitTint hitTint;
        AvciGame game;
        Vector3 pushVelocity;
        // Suikastçı zehri: yenilenir, üst üste binmez; tikler saldırıyı bölmez ve itmez.
        float poisonT, poisonDps, poisonTick;
        public bool Poisoned => poisonT > 0;

        public void Init(AvciGame g, GameObject model, bool isElite)
        {
            game = g; anim = new Anim(model); elite = isElite;
            model.transform.localScale = Vector3.one * (isElite ? 1.43f : 1.04f);
            hitTint = new HitTint(model);
        }

        public void Activate(float elapsed)
        {
            gameObject.SetActive(true); Generation++;
            pushVelocity = Vector3.zero; hitTint.Clear(); anim.Reset(); Held = false;
            poisonT = poisonDps = poisonTick = 0;
            state = State.Spawn; t = elite ? .65f : .12f;
            float pressure = Mathf.Clamp01(elapsed / AvciGame.RunSeconds);
            maxHp = hp = elite ? 420f : 26f + pressure * 42f;
            damage = elite ? 18f : 6f + 3f * pressure;
            speed = elite ? 4.25f : 3.8f + pressure * 1.2f + Random.Range(-.35f,.35f);
            windup = elite ? .68f : .34f;
            recover = elite ? .65f : .50f;
            reach = elite ? 2.6f : 1.55f;
            anim.Loop("Running_C", 1.2f, .035f);
        }

        void Update()
        {
            if (game == null) return;
            hitTint.Tick(Time.unscaledDeltaTime);
            if (game.Paused) return;
            float dt = Time.deltaTime; t -= dt;
            if (poisonT > 0 && Targetable) TickPoison(dt);
            // Exponential decay integrates exactly across different frame rates. Reactions
            // affect only this target, never the player's input or world clock.
            if (pushVelocity.sqrMagnitude > .001f)
            {
                transform.position = Ground(transform.position + CombatRules.RecoilDisplacement(pushVelocity,dt));
                pushVelocity *= CombatRules.RecoilDecay(dt);
            }
            var p = transform.position;
            var toP = game.Hunter.transform.position - p; toP.y = 0;
            float dist = toP.magnitude;
            switch (state)
            {
                case State.Spawn: if (t <= 0) state = State.Chase; break;
                case State.Chase:
                    if (Held) { Face(toP, dt, 4f); break; }
                    Face(toP, dt, 15f);
                    if (dist > reach * .88f)
                    {
                        transform.position = Ground(p + (toP.normalized * speed + game.Separation(this)) * dt);
                        anim.Loop("Running_C", elite ? 1.05f : 1.25f, .055f);
                    }
                    else
                    {
                        state = State.Windup; t = windup;
                        anim.StopUpper();
                        string clip = elite ? "2H_Melee_Attack_Chop" : "1H_Melee_Attack_Chop";
                        anim.Once(clip, anim.Length(clip) * .58f / windup, .05f);
                        if (elite) game.Telegraph(this);
                    }
                    break;
                case State.Windup:
                    // Lock elite facing once the warning is nearly full so a dodge is meaningful.
                    if (!elite || t > .23f) Face(toP, dt, elite ? 5f : 8f);
                    if (t <= 0)
                    {
                        if (CombatRules.InSector(transform.forward, toP, AttackRadius, AttackHalfAngle))
                            game.Hunter.Hurt(damage, transform.position);
                        state = State.Recover; t = recover;
                    }
                    break;
                case State.Recover: if (t <= 0) state = State.Chase; break;
                case State.Dead:
                    if (t <= 0) game.Recycle(this);
                    return;
            }
        }

        public void Cast(string clip, float duration)
        {
            anim.StopUpper();
            anim.Once(clip, anim.Length(clip) / Mathf.Max(.2f, duration), .06f);
        }

        public void Hit(float dmg, Vector3 from)
        {
            if (!Targetable) return;
            hp = Mathf.Max(0, hp - dmg);
            var away = transform.position - from; away.y = 0;
            pushVelocity = Vector3.ClampMagnitude(pushVelocity + away.normalized * (elite ? 1.3f : 7.8f), elite ? 2f : 9.2f);
            hitTint.Pulse(new Color(1f,.68f,.36f),game.ReducedMotion);
            if (hp <= 0) { Die(); return; }
            // Elite attacks cannot be stunlocked; ordinary attacks can be interrupted.
            // Hit_A is only layered on the spine; enemy legs and chase remain responsive.
            if (!elite)
            {
                if (state == State.Windup) { state = State.Recover; t = .15f; anim.Loop("Walking_D_Skeletons", .55f, .045f); }
                anim.Upper("Hit_A", 2.2f);
            }
        }

        public void Poison(float dps, float seconds)
        {
            if (!Targetable) return;
            poisonDps = Mathf.Max(poisonDps, dps); poisonT = Mathf.Max(poisonT, seconds);
        }

        void TickPoison(float dt)
        {
            float step = Mathf.Min(dt, poisonT);
            poisonT -= step; poisonTick += step;
            if (poisonTick < .5f && poisonT > 0) return;
            float damage = Mathf.Min(hp, poisonDps * poisonTick);
            poisonTick = 0;
            if (poisonT <= 0) poisonDps = 0;
            hp -= damage;
            hitTint.Pulse(new Color(.45f, 1f, .35f), game.ReducedMotion);
            if (hp <= 0) Die();
        }

        void Die()
        {
            hp = 0; poisonT = 0;
            state = State.Dead; t = .64f; anim.StopUpper(); anim.Once("Death_C_Skeletons", 2.6f, .035f); game.Killed(this);
        }

        void Face(Vector3 dir, float dt, float speedK)
        {
            if (dir.sqrMagnitude > .001f) transform.rotation = Quaternion.Slerp(transform.rotation, Quaternion.LookRotation(dir), 1f - Mathf.Exp(-speedK * dt));
        }

        static Vector3 Ground(Vector3 p)
        {
            var flat = Vector2.ClampMagnitude(new Vector2(p.x, p.z), World.ArenaRadius);
            return new Vector3(flat.x, World.SurfaceHeight(flat.x, flat.y), flat.y);
        }
    }
}
