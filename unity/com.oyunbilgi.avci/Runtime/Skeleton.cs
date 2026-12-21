using UnityEngine;

namespace Oyunbilgi.Avci
{
    /// <summary>Reusable horde enemy; fast materialization and readable elite telegraphs.</summary>
    public class Skeleton : MonoBehaviour
    {
        public float hp, maxHp, speed, damage, windup, recover, reach;
        public bool elite;
        public int Generation { get; private set; }
        public bool Dead => state == State.Dead;
        public bool Targetable => game != null && state != State.Spawn && !Dead;
        enum State { Spawn, Chase, Windup, Recover, Dead }
        State state = State.Spawn;
        float t;
        Anim anim;
        AvciGame game;
        LineRenderer warning;

        public void Init(AvciGame g, GameObject model, bool isElite)
        {
            game = g; anim = new Anim(model); elite = isElite;
            model.transform.localScale = Vector3.one * (isElite ? 1.43f : 1.04f);
            if (elite) { warning = game.MakeIndicator("Muhafız saldırısı", .12f); warning.transform.SetParent(transform, true); }
        }

        public void Activate(float elapsed)
        {
            gameObject.SetActive(true); Generation++;
            state = State.Spawn; t = elite ? .65f : .12f;
            float pressure = Mathf.Clamp01(elapsed / AvciGame.RunSeconds);
            maxHp = hp = elite ? 420f : 26f + pressure * 42f;
            damage = elite ? 18f : 6f + 3f * pressure;
            speed = elite ? 4.25f : 3.8f + pressure * 1.2f + Random.Range(-.35f,.35f);
            windup = elite ? .68f : .34f;
            recover = elite ? .65f : .50f;
            reach = elite ? 2.6f : 1.55f;
            if (warning) warning.enabled = false;
            // No 3.57-second emergence animation for ordinary enemies.
            anim.Loop("Running_C", 1.2f, .035f);
        }

        void Update()
        {
            if (game == null || game.Paused) return;
            float dt = Time.deltaTime; t -= dt;
            var p = transform.position;
            var toP = game.Hunter.transform.position - p; toP.y = 0;
            float dist = toP.magnitude;
            switch (state)
            {
                case State.Spawn: if (t <= 0) state = State.Chase; break;
                case State.Chase:
                    Face(toP, dt, 15f);
                    if (dist > reach * .88f)
                    {
                        transform.position = Ground(p + (toP.normalized * speed + game.Separation(this)) * dt);
                        anim.Loop("Running_C", elite ? 1.05f : 1.25f, .055f);
                    }
                    else
                    {
                        state = State.Windup; t = windup;
                        string clip = elite ? "2H_Melee_Attack_Chop" : "1H_Melee_Attack_Chop";
                        // New authored enemy animations contact at 58% normalized time.
                        anim.Once(clip, anim.Length(clip) * .58f / windup, .05f);
                        if (elite) game.Telegraph(this);
                    }
                    break;
                case State.Windup:
                    Face(toP, dt, elite ? 4f : 8f);
                    if (t <= 0)
                    {
                        if (dist < reach + .25f && Vector3.Angle(transform.forward, toP) < 72f) game.Hunter.Hurt(damage, transform.position);
                        state = State.Recover; t = recover;
                    }
                    break;
                case State.Recover: if (t <= 0) state = State.Chase; break;
                case State.Dead:
                    if (t <= 0) game.Recycle(this);
                    return;
            }
            if (warning)
            {
                if (state == State.Windup) game.DrawRing(warning, transform.position, reach + .25f, new Color(1f, .19f, .11f, .9f));
                else warning.enabled = false;
            }
        }

        public void Hit(float dmg, Vector3 from)
        {
            if (!Targetable) return;
            hp = Mathf.Max(0, hp - dmg);
            var away = transform.position - from; away.y = 0;
            transform.position = Ground(transform.position + away.normalized * (elite ? .12f : .65f));
            if (hp <= 0)
            {
                if (warning) warning.enabled = false;
                state = State.Dead; t = .64f; anim.Once("Death_C_Skeletons", 2.6f, .035f); game.Killed(this);
                return;
            }
            // Only ordinary windups are interrupted; never lock the entire crowd in hit animations.
            if (!elite && state == State.Windup) { state = State.Recover; t = .15f; }
        }

        void Face(Vector3 dir, float dt, float speedK)
        {
            if (dir.sqrMagnitude > .001f) transform.rotation = Quaternion.Slerp(transform.rotation, Quaternion.LookRotation(dir), 1f - Mathf.Exp(-speedK * dt));
        }

        static Vector3 Ground(Vector3 p)
        {
            var flat = Vector2.ClampMagnitude(new Vector2(p.x, p.z), World.ArenaRadius);
            return new Vector3(flat.x, World.Height(flat.x, flat.y), flat.y);
        }
    }
}
