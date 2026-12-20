using UnityEngine;

namespace Oyunbilgi.Avci
{
    /// <summary>Mezardan çıkan iskelet: yaklaşır, saldırıdan önce kısa bir hazırlık yapar (kaçma fırsatı), vurulunca sendeler.</summary>
    public class Skeleton : MonoBehaviour
    {
        public float hp = 40, maxHp = 40, speed = 2.8f, damage = 9, windup = 0.55f, recover = 0.9f, reach = 1.9f;
        public bool elite;
        public bool Dead => state == State.Dead;
        public bool Targetable => game != null && state != State.Spawn && !Dead;
        enum State { Spawn, Chase, Windup, Recover, Hurt, Dead }
        State state = State.Spawn;
        float t;
        Anim anim;
        AvciGame game;
        LineRenderer warning;

        public void Init(AvciGame g, GameObject model, bool isElite)
        {
            game = g; anim = new Anim(model); elite = isElite;
            if (elite) { maxHp = hp = 180; damage = 16; speed = 2.65f; windup = .85f; reach = 2.5f; transform.localScale = Vector3.one * 1.45f; }
            warning = game.MakeIndicator("Saldırı uyarısı", .09f); warning.transform.SetParent(transform, true);
            anim.Once("Spawn_Ground_Skeletons", 1.2f, 0f);
            t = anim.Length("Spawn_Ground_Skeletons") / 1.2f;
        }

        void Update()
        {
            if (game == null) return;
            if (game.Paused) { if (warning) warning.enabled = false; return; }
            float dt = Time.deltaTime; t -= dt;
            var p = transform.position;
            var toP = game.Hunter.transform.position - p; toP.y = 0; float dist = toP.magnitude;
            switch (state)
            {
                case State.Spawn: if (t <= 0) state = State.Chase; break;
                case State.Chase:
                    if (game.Hunter.Dead) { anim.Loop("Taunt"); break; }
                    Face(toP, dt, 8f);
                    if (dist > reach * 0.9f)
                    {
                        var step = toP.normalized * speed * dt;
                        step += game.Separation(this) * dt;
                        transform.position = Ground(p + step);
                        anim.Loop(dist > 6f ? "Running_C" : "Walking_D_Skeletons", dist > 6f ? 1f : 1.3f);
                    }
                    else { state = State.Windup; t = windup; anim.Once(elite ? "2H_Melee_Attack_Chop" : "1H_Melee_Attack_Chop", 1f); game.Telegraph(this); }
                    break;
                case State.Windup:
                    Face(toP, dt, 3f);
                    if (t <= 0)
                    {
                        if (dist < reach + 0.4f && Vector3.Angle(transform.forward, toP) < 70f) game.Hunter.Hurt(damage, transform.position);
                        state = State.Recover; t = recover;
                    }
                    break;
                case State.Recover: if (t <= 0) state = State.Chase; break;
                case State.Hurt: if (t <= 0) state = State.Chase; break;
                case State.Dead:
                    if (t < 0) transform.position += Vector3.down * dt * 0.4f;
                    if (t < -3f) Destroy(gameObject);
                    break;
            }
            if (warning)
            {
                if (state == State.Windup) game.DrawRing(warning, transform.position, reach + .4f, new Color(1f, .21f, .13f, .9f));
                else warning.enabled = false;
            }
        }

        public void Hit(float dmg, Vector3 from)
        {
            if (!Targetable) return;
            hp -= dmg;
            var away = transform.position - from; away.y = 0;
            transform.position = Ground(transform.position + away.normalized * (elite ? 0.2f : 0.5f));
            if (hp <= 0) { hp = 0; if (warning) warning.enabled = false; state = State.Dead; t = 1.6f; anim.Once("Death_C_Skeletons"); game.Killed(this); return; }
            // Elit iskelet saldırı hazırlığındayken sendelemez.
            if (elite && state == State.Windup) return;
            state = State.Hurt; t = 0.4f; anim.Once("Hit_A", 1.3f);
        }

        void Face(Vector3 dir, float dt, float speedK)
        {
            if (dir.sqrMagnitude < 0.001f) return;
            transform.rotation = Quaternion.Slerp(transform.rotation, Quaternion.LookRotation(dir), 1f - Mathf.Exp(-speedK * dt));
        }

        static Vector3 Ground(Vector3 p)
        {
            var flat = new Vector2(p.x, p.z);
            if (flat.magnitude > World.ArenaRadius) flat = flat.normalized * World.ArenaRadius;
            return new Vector3(flat.x, World.Height(flat.x, flat.y), flat.y);
        }
    }
}
