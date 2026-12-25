using UnityEngine;

namespace Oyunbilgi.Avci
{
    /// <summary>Reusable horde enemy. EnemyDef picks the behaviour: melee, pounce, burst, cast or slam.
    /// Contact-timed attacks, smooth reaction and readable telegraphs are shared.</summary>
    public class Skeleton : MonoBehaviour
    {
        public float hp, maxHp, speed, damage, windup, recover, reach;
        public bool elite; // final regional boss only
        public bool Champion { get; private set; }
        public EnemyDef Def { get; private set; } = EnemyKinds.Iskelet;
        public int Generation { get; private set; }
        public bool Dead => state == State.Dead;
        public bool Targetable => game != null && state != State.Spawn && !Dead;
        public bool WindingUp => state == State.Windup;
        public bool Chasing => state == State.Chase;
        // Set by BossBrain while an area pattern is being cast: no chase and no melee windup.
        public bool Held;
        // Presentation and hit predicate use precisely the same sector dimensions.
        public float AttackRadius => reach + .25f;
        public float AttackHalfAngle => elite ? CombatRules.EliteHalfAngle : Def.halfAngle;
        public float WindupProgress => Mathf.Clamp01(1f - t / Mathf.Max(.01f,windup));
        public bool Telegraphed => elite || Def.Telegraphed;
        public Color WarnColor => elite ? EnemyKinds.Iskelet.warn : Def.warn;
        public float Radius => elite ? .95f : Champion ? .85f : Def.radius;
        public int Essence => elite ? 12 : Champion ? 7 : Def.essence;
        bool Steady => elite || Champion || Def.Steady;
        enum State { Spawn, Chase, Windup, Leap, Recover, Dead }
        State state = State.Spawn;
        float t;
        Anim anim;
        HitTint hitTint;
        AvciGame game;
        Vector3 pushVelocity, leapDir;
        bool leapHit, burst;
        // Suikastçı zehri ve ateş elementi: yenilenir, üst üste binmez; tikler saldırıyı bölmez ve itmez.
        float poisonT, poisonDps, poisonTick, burnT, burnDps, burnTick;
        float slowT, slowBy, frozenT;
        [System.NonSerialized] public float bladeCooldown; // dönen bıçakların aynı düşmana vuruş aralığı
        public bool Poisoned => poisonT > 0;
        public bool Burning => burnT > 0;
        public bool Frozen => frozenT > 0;

        public void Init(AvciGame g, GameObject model, bool isElite, EnemyDef def = null, bool champion = false)
        {
            game = g; anim = new Anim(model); elite = isElite; Champion = champion; Def = def ?? EnemyKinds.Iskelet;
            model.transform.localScale = Vector3.one * (isElite ? 1.55f : Champion ? 1.47f : Def.scale);
            hitTint = new HitTint(model);
        }

        public void Activate(float elapsed)
        {
            gameObject.SetActive(true); Generation++;
            pushVelocity = Vector3.zero; hitTint.Clear(); anim.Reset(); Held = false;
            poisonT = poisonDps = poisonTick = 0;
            burnT = burnDps = burnTick = slowT = slowBy = frozenT = bladeCooldown = 0;
            leapHit = burst = false;
            state = State.Spawn; t = elite ? .65f : .12f;
            float pressure = Mathf.Clamp01(elapsed / AvciGame.RunSeconds);
            maxHp = hp = elite ? 420f : (26f + pressure * 42f) * Def.hp;
            damage = elite ? 18f : (6f + 3f * pressure) * Def.damage;
            speed = elite ? 4.25f : (3.8f + pressure * 1.2f + Random.Range(-.35f,.35f)) * Def.speed;
            windup = elite ? .68f : Def.windup;
            if (Champion)
            {
                maxHp = hp = 145f + pressure * 110f;
                speed = 3.4f + pressure * .65f; damage = 13f + pressure * 5f;
                windup = .88f;
            }
            recover = elite ? .65f : Def.recover;
            reach = elite ? 2.6f : Def.reach;
            anim.Loop("Running_C", 1.2f, .035f);
        }

        void Update()
        {
            if (game == null) return;
            hitTint.Tick(Time.unscaledDeltaTime);
            if (game.Paused) return;
            float dt = Time.deltaTime;
            anim.TickImpact(dt);
            if (bladeCooldown > 0) bladeCooldown -= dt;
            if (poisonT > 0 && Targetable) Tick(ref poisonT, ref poisonDps, ref poisonTick, new Color(.45f, 1f, .35f), dt);
            if (burnT > 0 && Targetable) Tick(ref burnT, ref burnDps, ref burnTick, new Color(1f, .42f, .10f), dt);
            // Exponential decay integrates exactly across different frame rates. Reactions
            // affect only this target, never the player's input or world clock.
            if (pushVelocity.sqrMagnitude > .001f)
            {
                transform.position = Ground(transform.position + CombatRules.RecoilDisplacement(pushVelocity,dt));
                pushVelocity *= CombatRules.RecoilDecay(dt);
            }
            if (slowT > 0 && (slowT -= dt) <= 0 && !Dead) { slowBy = 0; if (frozenT <= 0) hitTint.Status(null); }
            if (frozenT > 0 && !Dead)
            {
                frozenT -= dt;
                if (frozenT > 0) return;
                anim.Freeze(false); hitTint.Status(slowT > 0 ? FrostTint : null);
            }
            t -= dt;
            var p = transform.position;
            var toP = game.Hunter.transform.position - p; toP.y = 0;
            float dist = toP.magnitude;
            switch (state)
            {
                case State.Spawn: if (t <= 0) state = State.Chase; break;
                case State.Chase:
                    if (Held) { Face(toP, dt, 4f); break; }
                    Face(toP, dt, 15f);
                    if (!elite && Def.brain == EnemyBrain.Cast) { CastChase(p, toP, dist, dt); break; }
                    if (dist > reach * .88f) Walk(p, toP.normalized, dt);
                    else BeginWindup(elite || Def.brain == EnemyBrain.Slam ? "2H_Melee_Attack_Chop" : "1H_Melee_Attack_Chop");
                    break;
                case State.Windup:
                    // Lock telegraphed facing once the warning is nearly full so a dodge is meaningful.
                    if (!Telegraphed || t > .23f) Face(toP, dt, elite ? 5f : 8f);
                    if (t <= 0) Strike(p, toP);
                    break;
                case State.Leap:
                    transform.position = Ground(p + leapDir * LeapSpeed * dt);
                    if (!leapHit && dist < 1.3f) { leapHit = true; game.Hunter.Hurt(damage, p); }
                    if (t <= 0) { state = State.Recover; t = recover; anim.Loop("Walking_D_Skeletons", .8f, .1f); }
                    break;
                case State.Recover: if (t <= 0) state = State.Chase; break;
                case State.Dead:
                    if (t <= 0) game.Recycle(this);
                    return;
            }
        }

        const float LeapSpeed = 14.5f;
        static readonly Color FrostTint = new(.35f, .75f, 1f);

        void Walk(Vector3 p, Vector3 dir, float dt)
        {
            float move = speed * (1f - slowBy);
            transform.position = Ground(p + (dir * move + game.Separation(this)) * dt);
            anim.Loop("Running_C", (elite ? 1.05f : 1.25f) * (1f - slowBy), .055f);
        }

        void BeginWindup(string clip)
        {
            state = State.Windup; t = windup;
            anim.StopUpper();
            anim.Once(clip, anim.Length(clip) * .58f / windup, .05f);
            if (Telegraphed) game.Telegraph(this);
        }

        // Cazı: menzile girer, oyuncu yaklaşırsa geri çekilir, arada büyü atar.
        void CastChase(Vector3 p, Vector3 toP, float dist, float dt)
        {
            if (dist > reach * .92f) { Walk(p, toP.normalized, dt); return; }
            if (dist < 4.2f && new Vector2(p.x, p.z).magnitude < World.ArenaRadius - 1f) { Walk(p, -toP.normalized, dt); if (t > -1.2f) return; }
            BeginWindup("1H_Melee_Attack_Chop");
        }

        void Strike(Vector3 p, Vector3 toP)
        {
            var brain = elite ? EnemyBrain.Melee : Def.brain;
            switch (brain)
            {
                case EnemyBrain.Pounce:
                    leapDir = transform.forward; leapHit = false;
                    state = State.Leap; t = reach / LeapSpeed; return;
                case EnemyBrain.Burst:
                    burst = true; game.EmberBlast(p, AttackRadius, damage, true, this); Die(); return;
                case EnemyBrain.Cast:
                    for (int i = 0; i < Def.shots; i++)
                    {
                        var aim = Quaternion.Euler(0, (i - (Def.shots - 1) * .5f) * 18f, 0) * transform.forward;
                        game.EnemyShot(p + aim * .5f, aim, damage, Def.shots > 1);
                    }
                    break;
                default:
                    if (CombatRules.InSector(transform.forward, toP, AttackRadius, AttackHalfAngle))
                        game.Hunter.Hurt(damage, transform.position);
                    if (brain == EnemyBrain.Slam) game.SlamEffect(p + transform.forward * 1.6f);
                    break;
            }
            state = State.Recover; t = recover;
        }

        public void Cast(string clip, float duration)
        {
            anim.StopUpper();
            anim.Once(clip, anim.Length(clip) / Mathf.Max(.2f, duration), .06f);
        }

        public void Hit(float dmg, Vector3 from, bool heavy = false)
        {
            if (!Targetable) return;
            hp = Mathf.Max(0, hp - dmg);
            var away = transform.position - from; away.y = 0;
            bool stable = elite || Champion;
            float knock = stable ? 1f : Def.knock;
            float impulse = stable ? 1.3f : (heavy ? 11.5f : 8.4f) * knock;
            pushVelocity = Vector3.ClampMagnitude(pushVelocity + away.normalized * impulse, stable ? 2f : (heavy ? 13f : 9.8f) * knock);
            hitTint.Pulse(new Color(1f,.68f,.36f),game.ReducedMotion);
            if (hp <= 0) { Die(); return; }
            // Elite, slam and fuse windups cannot be stunlocked; ordinary attacks can be interrupted.
            // Hit_A is only layered on the spine; enemy legs and chase remain responsive.
            if (!Steady && state != State.Leap)
            {
                if (state == State.Windup) { state = State.Recover; t = .15f; anim.Loop("Walking_D_Skeletons", .55f, .045f); }
                anim.Upper("Hit_A", heavy ? 1.45f : 2.2f);
                if (heavy && !game.ReducedMotion) anim.HoldImpact(.045f);
            }
        }

        public void Poison(float dps, float seconds)
        {
            if (!Targetable) return;
            poisonDps = Mathf.Max(poisonDps, dps); poisonT = Mathf.Max(poisonT, seconds);
        }

        public void Burn(float dps, float seconds)
        {
            if (!Targetable) return;
            burnDps = Mathf.Max(burnDps, dps); burnT = Mathf.Max(burnT, seconds);
        }

        // Boss yalnızca yarı oranda yavaşlar ve donmaz.
        public void Chill(float slow, float seconds, float freeze)
        {
            if (!Targetable) return;
            slowBy = Mathf.Max(slowBy, (elite || Champion) ? slow * .5f : slow); slowT = Mathf.Max(slowT, seconds);
            hitTint.Status(FrostTint);
            if (freeze <= 0 || elite || Champion || Def.Steady || state == State.Leap || Frozen) return;
            frozenT = freeze; anim.StopUpper(); anim.Freeze(true);
            if (state == State.Windup) { state = State.Recover; t = .1f; }
        }

        void Tick(ref float left, ref float dps, ref float tick, Color color, float dt)
        {
            float step = Mathf.Min(dt, left);
            left -= step; tick += step;
            if (tick < .5f && left > 0) return;
            float amount = Mathf.Min(hp, dps * tick);
            tick = 0;
            if (left <= 0) dps = 0;
            hp -= amount;
            hitTint.Pulse(color, game.ReducedMotion);
            if (hp <= 0) Die();
        }

        void Die()
        {
            if (Dead) return;
            hp = 0; poisonT = burnT = slowT = slowBy = frozenT = 0; anim.Freeze(false);
            state = State.Dead; t = burst ? .02f : .64f; anim.StopUpper(); anim.Once("Death_C_Skeletons", 2.6f, .035f);
            game.Killed(this);
            // Vurularak ölen Kor Ceset de patlar, ama yalnızca çevresindeki düşmanlara zarar verir.
            if (!elite && Def.brain == EnemyBrain.Burst && !burst) { burst = true; game.EmberBlast(transform.position, AttackRadius, damage, false, this); }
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
