// Mobile-first horde combat: locomotion never depends on the attack animation.
using System.Globalization;
using UnityEngine;
using UnityEngine.InputSystem;

namespace Oyunbilgi.Avci
{
    public class Hunter : MonoBehaviour
    {
        public float maxHp = 100, hp = 100, focus = 0, speed = 8.2f;
        public int potions = 2;
        public bool Dead { get; private set; }
        public bool Invulnerable => dashT > 0 || grace > 0;
        public float DodgeCooldown => Mathf.Max(0, dodgeCooldown);
        public float BladeDamage { get; private set; } = 22f;
        public float BladeReach { get; private set; } = 3.1f;
        public float AttackInterval { get; private set; } = .52f;
        public int StormRank { get; private set; }

        static readonly string[] Combo = { "Dualwield_Melee_Attack_Slice", "Dualwield_Melee_Attack_Chop", "Dualwield_Melee_Attack_Stab" };
        AvciGame game; Anim anim; OrbitCamera cam;
        int combo;
        float attackCooldown, hitT = -1, aimT, dashT, dodgeCooldown, grace, dodgeBuffer, manualBuffer, stormT;
        Vector3 aim, dashDir;
        Vector2 webMove;
        float webMoveExpires;

        public void Init(AvciGame g, GameObject model, OrbitCamera c)
        {
            game = g; anim = new Anim(model); cam = c;
            // Temporary silhouette change to the CC0 rig, not a replacement character asset.
            model.transform.localScale = new Vector3(.80f, 1.12f, .82f);
            anim.Loop("Idle", 1f, .05f);
        }

        void Update()
        {
            if (game == null || game.Paused || Dead) return;
            float dt = Time.deltaTime;
            Vector2 input = ReadMove();
            if (game.Paused) return;
            var direction = cam.Flat(input);
            float magnitude = Mathf.Clamp01(direction.magnitude);
            grace -= dt; dodgeCooldown -= dt; attackCooldown -= dt; aimT -= dt;
            dodgeBuffer = Mathf.Max(0, dodgeBuffer - dt); manualBuffer = Mathf.Max(0, manualBuffer - dt);
            if (dodgeBuffer > 0 && dodgeCooldown <= 0 && dashT <= 0) StartDash(direction);
            if (dashT > 0)
            {
                dashT -= dt;
                Move(dashDir * 16f * dt);
                if (dashT <= 0) grace = Mathf.Max(grace, .12f);
                return;
            }

            // Always respond immediately, including during swing windup and recovery.
            if (magnitude > .02f) Move(direction.normalized * speed * magnitude * dt);
            anim.Loop(magnitude > .03f ? "Running_A" : "Idle", magnitude > .03f ? 1.35f : 1f, .065f);
            if (hitT >= 0)
            {
                hitT -= dt;
                if (hitT <= 0)
                {
                    hitT = -1;
                    game.PlayerStrike(transform.position, aim, combo == 3 ? 1.45f : 1f, BladeReach, combo);
                }
            }
            if (attackCooldown <= 0 && hitT < 0)
            {
                var target = game.PickTarget(transform.position, Vector3.zero, BladeReach - .20f);
                // Never auto-swing at empty space. Manual attacks remain possible.
                if (target || manualBuffer > 0) StartAttack(target, direction);
            }
            if (aimT > 0) Face(aim, dt, 34f);
            else if (magnitude > .02f) Face(direction, dt, 30f);

            if (StormRank > 0 && (stormT -= dt) <= 0)
            {
                stormT = Mathf.Max(1.5f, 4.4f - .38f * StormRank);
                game.Storm(transform.position, 15f + 12f * StormRank, 3.7f + .22f * StormRank);
            }
        }

        void StartAttack(Skeleton target, Vector3 direction)
        {
            aim = target ? target.transform.position - transform.position : direction;
            aim.y = 0;
            if (aim.sqrMagnitude < .001f) aim = transform.forward;
            aim.Normalize();
            combo = combo % 3 + 1;
            float duration = Mathf.Max(.18f, AttackInterval * .84f);
            hitT = duration * .32f; aimT = duration * .72f;
            attackCooldown = AttackInterval; manualBuffer = 0;
            // Anim masks the attack to the spine; running legs continue underneath.
            anim.Upper(Combo[combo - 1], anim.Length(Combo[combo - 1]) / duration);
            game.Sound("swing");
        }

        void StartDash(Vector3 direction)
        {
            dashDir = direction.sqrMagnitude > .01f ? direction.normalized : transform.forward;
            transform.rotation = Quaternion.LookRotation(dashDir);
            anim.StopUpper(); hitT = -1; aimT = 0;
            dashT = .24f; dodgeCooldown = .95f; dodgeBuffer = 0;
            anim.Once("Dodge_Forward", 1.65f, .04f);
            game.Sound("roll");
        }

        public void Upgrade(int option)
        {
            if (option == 0) { BladeDamage += 7f; BladeReach = Mathf.Min(5.4f, BladeReach + .32f); }
            else if (option == 1)
            {
                if (AttackInterval <= .2201f && speed >= 10.499f) { maxHp += 5f; hp += 5f; }
                else { AttackInterval = Mathf.Max(.22f, AttackInterval * .85f); speed = Mathf.Min(10.5f, speed + .28f); }
            }
            else if (option == 2) { StormRank++; stormT = 0; }
        }

        public void Cast() { anim.Upper("Spellcast_Shoot", 2.1f); }
        public void Cheer() { anim.StopUpper(); anim.Once("Cheer"); }

        void Drink()
        {
            if (potions <= 0 || hp >= maxHp || Dead || game.Paused) return;
            potions--; hp = Mathf.Min(maxHp, hp + 40); game.Sound("potion");
        }

        public void Hurt(float dmg, Vector3 from)
        {
            if (Dead || Invulnerable || game.Paused) return;
            hp = Mathf.Max(0, hp - dmg); grace = .38f;
            game.OnPlayerHurt(dmg);
            // No stagger or input interruption when surrounded.
            if (hp <= 0f) { Dead = true; ClearInput(); anim.StopUpper(); anim.Once("Death_A"); game.OnPlayerDied(); }
        }

        void Face(Vector3 dir, float dt, float k)
        {
            if (dir.sqrMagnitude > .001f) transform.rotation = Quaternion.Slerp(transform.rotation, Quaternion.LookRotation(dir), 1f - Mathf.Exp(-k * dt));
        }

        void Move(Vector3 delta)
        {
            var p = transform.position + delta;
            var flat = Vector2.ClampMagnitude(new Vector2(p.x, p.z), World.ArenaRadius);
            transform.position = new Vector3(flat.x, World.Height(flat.x, flat.y), flat.y);
        }

        public void ClearInput()
        {
            webMove = Vector2.zero; webMoveExpires = 0; manualBuffer = dodgeBuffer = 0;
        }

        public void HtmlAction(string a)
        {
            if (a == "input-reset") { ClearInput(); return; }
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
                    webMoveExpires = Time.unscaledTime + .35f;
                }
                return;
            }
            switch (a)
            {
                case "iksir": Drink(); break;
                case "saldir": manualBuffer = .25f; break;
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
                if (kb.jKey.wasPressedThisFrame) manualBuffer = .25f;
                if (kb.hKey.wasPressedThisFrame) Drink();
                if (kb.fKey.wasPressedThisFrame) game.TryBilgiVurusu();
            }
#if UNITY_EDITOR
            if (Mouse.current != null && Mouse.current.leftButton.wasPressedThisFrame) manualBuffer = .25f;
#endif
            return Vector2.ClampMagnitude(move, 1);
        }
    }
}
