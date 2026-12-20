using System.Globalization;
using UnityEngine;
using UnityEngine.InputSystem;

namespace Oyunbilgi.Avci
{
    /// <summary>Mobile-first isometric movement with bounded weapon lunges and buffered combos.</summary>
    public class Hunter : MonoBehaviour
    {
        public float maxHp = 100, hp = 100, focus = 0, speed = 6.4f;
        public int potions = 3;
        public bool Dead { get; private set; }
        public bool Invulnerable => rollT > 0f;
        public float DodgeCooldown => Mathf.Max(0, dodgeCooldown);
        public Skeleton AttackTarget => attackT >= 0 && attackTarget && attackTarget.Targetable ? attackTarget : null;

        static readonly string[] Combo = { "Dualwield_Melee_Attack_Slice", "Dualwield_Melee_Attack_Chop", "Dualwield_Melee_Attack_Stab" };
        const float AttackRange = 2.35f, AcquireRange = 3.95f, MaxLunge = 1.65f;
        AvciGame game; Anim anim; OrbitCamera cam;
        Skeleton attackTarget;
        int combo;
        float attackT = -1, attackLen, hitAt, lungeLeft;
        bool hitDone, queued;
        float rollT = -1, hurtT, castT, dodgeCooldown;
        float attackBuffer, dodgeBuffer;
        Vector3 rollDir;
        Vector2 webMove;
        float webMoveExpires, webHeldExpires;
        bool webHeld;

        public void Init(AvciGame g, GameObject model, OrbitCamera c)
        {
            game = g; anim = new Anim(model); cam = c; anim.Loop("Idle");
        }

        void Update()
        {
            if (game == null || game.Paused || Dead) return;
            float dt = Time.deltaTime;
            Vector2 move = ReadMove();
            if (game.Paused) return;
            if (Time.unscaledTime >= webHeldExpires) webHeld = false;
            hurtT -= dt; castT -= dt; dodgeCooldown -= dt;
            attackBuffer = Mathf.Max(0, attackBuffer - dt);
            dodgeBuffer = Mathf.Max(0, dodgeBuffer - dt);
            bool attack = attackBuffer > 0 || webHeld;
            bool roll = dodgeBuffer > 0 && dodgeCooldown <= 0;
            if (rollT > 0f)
            {
                rollT -= dt;
                Move(rollDir * 9.5f * dt);
            }
            else if (castT > 0 || hurtT > 0)
            {
                // A dodge can cancel recovery; attacks cannot silently interrupt hit/cast animations.
                if (roll) StartRoll(move);
            }
            else if (attackT >= 0f)
            {
                attackT += dt;
                if (!hitDone)
                {
                    AdvanceLunge(dt);
                    if (attackT >= hitAt)
                    {
                        hitDone = true;
                        float mult = combo == 2 ? 1.75f : 1f;
                        game.PlayerStrike(transform.position, transform.forward, mult, combo == 2 ? 2.60f : AttackRange, combo + 1);
                    }
                }
                if (attack) { queued = true; attackBuffer = 0; }
                if (roll) StartRoll(move);
                else if (attackT >= attackLen * .70f && queued) StartAttack((combo + 1) % 3, move);
                else if (attackT >= attackLen) { attackT = -1; combo = 0; }
            }
            else if (roll) StartRoll(move);
            else if (attack) StartAttack(0, move);
            else
            {
                var dir = cam.Flat(move);
                if (dir.sqrMagnitude > .012f)
                {
                    float k = Mathf.Clamp01(dir.magnitude);
                    Move(dir.normalized * speed * k * dt);
                    transform.rotation = Quaternion.Slerp(transform.rotation, Quaternion.LookRotation(dir), 1f - Mathf.Exp(-18f * dt));
                    anim.Loop(k > .60f ? "Running_A" : "Walking_A", k > .60f ? 1.05f : 1f);
                }
                else anim.Loop("Idle");
            }
        }

        void StartAttack(int i, Vector2 input)
        {
            combo = i; queued = false; hitDone = false; attackT = 0;
            attackBuffer = 0;
            var preferred = cam.Flat(input);
            attackTarget = game.PickTarget(transform.position, preferred, AcquireRange);
            if (attackTarget)
            {
                var d = attackTarget.transform.position - transform.position; d.y = 0;
                if (d.sqrMagnitude > .001f) transform.rotation = Quaternion.LookRotation(d);
            }
            else if (preferred.sqrMagnitude > .05f) transform.rotation = Quaternion.LookRotation(preferred);
            lungeLeft = MaxLunge;
            // Tune hit timing against the actual clip, and guarantee enough time for anticipation.
            float animationSpeed = i == 2 ? 1.30f : 1.65f;
            attackLen = Mathf.Max(.26f, anim.Length(Combo[i]) / animationSpeed);
            hitAt = attackLen * (i == 2 ? .48f : .38f);
            anim.Once(Combo[i], animationSpeed);
            game.Sound("swing");
        }

        void AdvanceLunge(float dt)
        {
            if (!attackTarget || !attackTarget.Targetable || lungeLeft <= 0) return;
            var d = attackTarget.transform.position - transform.position; d.y = 0;
            float dist = d.magnitude;
            if (dist < .01f || dist > AcquireRange + .4f) return;
            transform.rotation = Quaternion.Slerp(transform.rotation, Quaternion.LookRotation(d), 1f - Mathf.Exp(-25f * dt));
            // Never teleport through the enemy: close only the gap, keeping a readable melee distance.
            float step = Mathf.Min(lungeLeft, Mathf.Min(Mathf.Max(10f, MaxLunge / hitAt) * dt, Mathf.Max(0, dist - 1.75f)));
            if (step > 0) { Move(d.normalized * step); lungeLeft -= step; }
        }

        void StartRoll(Vector2 move)
        {
            var dir = cam.Flat(move);
            rollDir = dir.sqrMagnitude > .01f ? dir.normalized : transform.forward;
            transform.rotation = Quaternion.LookRotation(rollDir);
            attackT = -1; combo = 0; attackTarget = null; rollT = .42f; dodgeCooldown = 1.25f;
            hurtT = 0; castT = 0; dodgeBuffer = 0;
            anim.Once("Dodge_Forward", 1.45f);
            game.Sound("roll");
        }

        public void Cast() { castT = .65f; rollT = -1; hurtT = 0; attackT = -1; combo = 0; attackTarget = null; anim.Once("Spellcast_Shoot", 1.2f); }
        public void Cheer() { attackT = -1; anim.Once("Cheer"); }

        void Drink()
        {
            if (potions <= 0 || hp >= maxHp || Dead || game.Paused) return;
            potions--; hp = Mathf.Min(maxHp, hp + 40); game.Sound("potion");
        }

        public void Hurt(float dmg, Vector3 from)
        {
            if (Dead || Invulnerable || game.Paused) return;
            hp = Mathf.Max(0, hp - dmg); hurtT = .28f; attackT = -1; combo = 0; attackTarget = null;
            game.OnPlayerHurt(dmg);
            if (hp <= 0f) { Dead = true; ClearInput(); anim.Once("Death_A"); game.OnPlayerDied(); return; }
            anim.Once("Hit_A", 1.4f);
        }

        void Move(Vector3 d)
        {
            var p = transform.position + d;
            var flat = new Vector2(p.x, p.z);
            if (flat.magnitude > World.ArenaRadius) flat = flat.normalized * World.ArenaRadius;
            transform.position = new Vector3(flat.x, World.Height(flat.x, flat.y), flat.y);
        }

        public void ClearInput()
        {
            webMove = Vector2.zero; webMoveExpires = webHeldExpires = 0; webHeld = false; attackBuffer = dodgeBuffer = 0; queued = false;
        }

        public void HtmlAction(string a)
        {
            // Always allow a release/reset, even during a pause or question.
            if (a == "input-reset") { ClearInput(); return; }
            if (a == "saldir-bitir") { webHeld = false; return; }
            if (game == null || game.Paused || Dead) return;
            if (a.StartsWith("hareket|"))
            {
                var parts = a.Split('|');
                if (parts.Length == 3 &&
                    float.TryParse(parts[1], NumberStyles.Float, CultureInfo.InvariantCulture, out float x) &&
                    float.TryParse(parts[2], NumberStyles.Float, CultureInfo.InvariantCulture, out float y) &&
                    !float.IsNaN(x) && !float.IsNaN(y) && !float.IsInfinity(x) && !float.IsInfinity(y))
                {
                    webMove = Vector2.ClampMagnitude(new Vector2(x, y), 1f);
                    webMoveExpires = Time.unscaledTime + .35f; // lost pointer/released tab fail-safe
                }
                return;
            }
            switch (a)
            {
                case "iksir": Drink(); break;
                case "saldir": attackBuffer = .23f; break;
                case "saldir-basla": if (!webHeld) attackBuffer = .23f; webHeld = true; webHeldExpires = Time.unscaledTime + .5f; break;
                case "takla": dodgeBuffer = .18f; break;
            }
        }

        Vector2 ReadMove()
        {
            var move = Time.unscaledTime < webMoveExpires ? webMove : Vector2.zero;
            var kb = Keyboard.current;
            if (kb != null)
            {
                if (kb.wKey.isPressed || kb.upArrowKey.isPressed) move.y += 1;
                if (kb.sKey.isPressed || kb.downArrowKey.isPressed) move.y -= 1;
                if (kb.dKey.isPressed || kb.rightArrowKey.isPressed) move.x += 1;
                if (kb.aKey.isPressed || kb.leftArrowKey.isPressed) move.x -= 1;
                if (kb.spaceKey.wasPressedThisFrame) dodgeBuffer = .18f;
                if (kb.jKey.wasPressedThisFrame) attackBuffer = .23f;
                if (kb.hKey.wasPressedThisFrame) Drink();
                if (kb.fKey.wasPressedThisFrame) game.TryBilgiVurusu();
            }
#if UNITY_EDITOR
            // The browser sends pointer events through the HTML overlay; Editor play can use the mouse.
            if (Mouse.current != null && Mouse.current.leftButton.wasPressedThisFrame) attackBuffer = .23f;
#endif
            return Vector2.ClampMagnitude(move, 1);
        }
    }
}
