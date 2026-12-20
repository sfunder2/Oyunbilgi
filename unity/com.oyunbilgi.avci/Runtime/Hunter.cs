using UnityEngine;
using UnityEngine.InputSystem;

namespace Oyunbilgi.Avci
{
    /// <summary>Avcı: koşu, üçlü bıçak kombosu, takla (kısa dokunulmazlık), iksir ve Bilgi Vuruşu.
    /// Klavye ve fare: WASD, sol tık, Boşluk, H, F. Dokunmatik: sol yarı joystick, sağ yarı sürükle = kamera, dokun = saldırı.</summary>
    public class Hunter : MonoBehaviour
    {
        public float maxHp = 100, hp = 100, focus = 0, speed = 6.2f;
        public int potions = 3;
        public bool Dead { get; private set; }
        public bool Invulnerable => rollT > 0f;

        static readonly string[] Combo = { "Dualwield_Melee_Attack_Slice", "Dualwield_Melee_Attack_Chop", "Dualwield_Melee_Attack_Stab" };
        AvciGame game; Anim anim; OrbitCamera cam;
        int combo; float attackT = -1, attackLen, hitAt; bool hitDone, queued;
        float rollT = -1, hurtT, castT;
        Vector3 rollDir;
        // Dokunmatik
        // Dokunmatik cihazda fare yolu hiç kullanılmaz: dokunuşlar fare tıkı gibi de gelir ve fare kilidi
        // (Cursor.lockState) dokunma olayının içinde istenince Unity WebGL "SuspendError" ile çöküyor.
        public static bool TouchMode;
        bool htmlAttack;
        int stickId = -1, lookId = -1; Vector2 stickOrigin, stickNow, lookLast, lookStart; float lookStartT;

        public void Init(AvciGame g, GameObject model, OrbitCamera c) { game = g; anim = new Anim(model); cam = c; anim.Loop("Idle"); }

        void Update()
        {
            if (game == null || game.Paused || Dead) return;
            float dt = Time.deltaTime;
            Vector2 move = ReadMove(out bool attack, out bool roll, out Vector2 look);
            cam.Rotate(look);
            if (Keyboard.current != null)
            {
                if (Keyboard.current.hKey.wasPressedThisFrame) Drink();
                if (Keyboard.current.fKey.wasPressedThisFrame) game.TryBilgiVurusu();
            }

            hurtT -= dt; castT -= dt;
            if (rollT > 0f)
            {
                rollT -= dt;
                Move(rollDir * 9f * dt);
            }
            else if (attackT >= 0f)
            {
                attackT += dt;
                if (!hitDone && attackT >= hitAt) { hitDone = true; game.PlayerStrike(transform.position, transform.forward, combo == 2 ? 1.6f : 1f, combo == 2 ? 2.6f : 2.3f); }
                if (attack) queued = true;
                if (attackT >= attackLen * 0.62f && queued) StartAttack((combo + 1) % 3);
                else if (attackT >= attackLen) { attackT = -1; combo = 0; }
                if (roll) StartRoll(move);
            }
            else if (roll) StartRoll(move);
            else if (attack) StartAttack(0);
            else if (castT <= 0f && hurtT <= 0f)
            {
                var dir = cam.Flat(move);
                if (dir.sqrMagnitude > 0.01f)
                {
                    float k = Mathf.Clamp01(dir.magnitude);
                    Move(dir.normalized * speed * k * dt);
                    transform.rotation = Quaternion.Slerp(transform.rotation, Quaternion.LookRotation(dir), 1f - Mathf.Exp(-14f * dt));
                    if (k > 0.6f) anim.Loop("Running_A", 1.05f); else anim.Loop("Walking_A");
                }
                else anim.Loop("Idle");
            }
        }

        void StartAttack(int i)
        {
            combo = i; queued = false; hitDone = false; attackT = 0f;
            var target = game.Nearest(transform.position, 4.5f);
            if (target) { var d = target.transform.position - transform.position; d.y = 0; if (d.sqrMagnitude > 0.01f) transform.rotation = Quaternion.LookRotation(d); }
            const float spd = 1.35f;
            attackLen = anim.Length(Combo[i]) / spd; hitAt = attackLen * 0.42f;
            anim.Once(Combo[i], spd);
            game.Sound("swing");
        }

        void StartRoll(Vector2 move)
        {
            var dir = cam.Flat(move);
            rollDir = dir.sqrMagnitude > 0.01f ? dir.normalized : transform.forward;
            transform.rotation = Quaternion.LookRotation(rollDir);
            attackT = -1; combo = 0; rollT = 0.5f;
            anim.Once("Dodge_Forward", 1.4f);
            game.Sound("roll");
        }

        public void Cast() { castT = 0.9f; attackT = -1; anim.Once("Spellcast_Shoot", 1.2f); }
        public void Cheer() => anim.Once("Cheer");

        void Drink()
        {
            if (potions <= 0 || hp >= maxHp) return;
            potions--; hp = Mathf.Min(maxHp, hp + 40); game.Sound("potion");
        }

        public void Hurt(float dmg, Vector3 from)
        {
            if (Dead || Invulnerable) return;
            hp -= dmg; hurtT = 0.35f; attackT = -1; combo = 0;
            game.OnPlayerHurt(dmg);
            if (hp <= 0f) { hp = 0; Dead = true; anim.Once("Death_A"); game.OnPlayerDied(); return; }
            anim.Once("Hit_A", 1.4f);
        }

        void Move(Vector3 d)
        {
            var p = transform.position + d;
            var flat = new Vector2(p.x, p.z);
            if (flat.magnitude > World.ArenaRadius) flat = flat.normalized * World.ArenaRadius;
            transform.position = new Vector3(flat.x, World.Height(flat.x, flat.y), flat.y);
        }

        public void HtmlAction(string a)
        {
            if (a == "iksir") Drink();
            else if (a == "saldir") htmlAttack = true;
            else if (a == "takla" && !Dead && rollT <= 0) StartRoll(stickId >= 0 ? (stickNow - stickOrigin) / 80f : Vector2.zero);
        }

        Vector2 ReadMove(out bool attack, out bool roll, out Vector2 look)
        {
            attack = htmlAttack; htmlAttack = false; roll = false; look = Vector2.zero;
            var m = Vector2.zero;
            var kb = Keyboard.current;
            if (kb != null)
            {
                if (kb.wKey.isPressed || kb.upArrowKey.isPressed) m.y += 1;
                if (kb.sKey.isPressed || kb.downArrowKey.isPressed) m.y -= 1;
                if (kb.dKey.isPressed || kb.rightArrowKey.isPressed) m.x += 1;
                if (kb.aKey.isPressed || kb.leftArrowKey.isPressed) m.x -= 1;
                roll |= kb.spaceKey.wasPressedThisFrame;
                attack |= kb.jKey.wasPressedThisFrame;
            }
            var mouse = Mouse.current;
            var ts = Touchscreen.current;
            if (Application.isMobilePlatform || (ts != null && ts.primaryTouch.isInProgress)) TouchMode = true;
            if (mouse != null && !TouchMode)
            {
                if (mouse.leftButton.wasPressedThisFrame)
                {
                    if (Cursor.lockState != CursorLockMode.Locked) Cursor.lockState = CursorLockMode.Locked;
                    attack = true;
                }
                if (Cursor.lockState == CursorLockMode.Locked || mouse.rightButton.isPressed) look += mouse.delta.ReadValue() * 0.12f;
            }
            if (ts != null)
            {
                foreach (var t in ts.touches)
                {
                    int id = t.touchId.ReadValue(); var pos = t.position.ReadValue(); var phase = t.phase.ReadValue();
                    if (phase == UnityEngine.InputSystem.TouchPhase.Began)
                    {
                        if (pos.x < Screen.width * 0.45f && stickId < 0) { stickId = id; stickOrigin = stickNow = pos; }
                        else if (lookId < 0) { lookId = id; lookLast = lookStart = pos; lookStartT = Time.unscaledTime; }
                    }
                    else if (phase == UnityEngine.InputSystem.TouchPhase.Moved || phase == UnityEngine.InputSystem.TouchPhase.Stationary)
                    {
                        if (id == stickId) stickNow = pos;
                        if (id == lookId) { look += (pos - lookLast) * 0.25f; lookLast = pos; }
                    }
                    else if (phase == UnityEngine.InputSystem.TouchPhase.Ended || phase == UnityEngine.InputSystem.TouchPhase.Canceled)
                    {
                        if (id == stickId) stickId = -1;
                        if (id == lookId)
                        {
                            lookId = -1;
                            if (Time.unscaledTime - lookStartT < 0.3f && (pos - lookStart).magnitude < 25f) attack = true;
                        }
                    }
                }
                if (stickId >= 0) { var v = (stickNow - stickOrigin) / (Screen.dpi > 0 ? Screen.dpi * 0.45f : 80f); m += Vector2.ClampMagnitude(v, 1f); }
            }
            return Vector2.ClampMagnitude(m, 1f);
        }
    }
}
