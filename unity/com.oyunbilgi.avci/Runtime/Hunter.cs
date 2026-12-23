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
        float bladeDamage = 22f, bladeReach = 3.1f;
        public readonly GearLoadout Gear = new GearLoadout();
        public float BladeDamage => bladeDamage + Gear.weapon.damage;
        public float BladeReach => bladeReach + Gear.weapon.reach;
        public float SpiritBonus => Gear.charm.spirit;
        public float StormRadiusBonus => Gear.charm.radius;
        Renderer[] gearRenderers;
        GameObject body;
        HitTint hitTint;
        public float AttackInterval { get; private set; } = .52f;
        public int StormRank { get; private set; }
        // Sınıf: birincil saldırı, kaçınma ve gelen hasar buradan yönetilir (PlayerClasses.cs).
        public PlayerClass Kit { get; private set; } = PlayerClass.Create(PlayerClasses.Default);
        public float mana, maxMana;

        AvciGame game; Anim anim; OrbitCamera cam;
        int combo, strikeGeneration; Skeleton strikeTarget;
        float attackCooldown, hitT = -1, aimT, dashT, dodgeCooldown, grace, dodgeBuffer, manualBuffer, stormT;
        Vector3 aim, dashDir;
        Vector2 webMove;
        float webMoveExpires;

        public void Init(AvciGame g, GameObject model, OrbitCamera c)
        {
            game = g; cam = c;
            Dress(model);
        }

        // Sınıf modelini takar; önceki model silinir. Klipler ve ekipman düğümleri her modelde aynı adlıdır.
        public void Dress(GameObject model)
        {
            if (body && body != model) Destroy(body);
            body = model; anim = new Anim(model);
            model.transform.localScale = Vector3.one * 1.22f;
            gearRenderers = model.GetComponentsInChildren<Renderer>(true);
            hitTint = new HitTint(model);
            RefreshGearVisuals();
            anim.Loop("Idle", 1f, .05f);
        }

        // Yalnızca koşu başlamadan çağrılır: temel değerleri sınıftan yeniden kurar, ekipmanı korur.
        public void SetClass(ClassDef def)
        {
            if (def == null) return;
            Kit = PlayerClass.Create(def);
            maxHp = def.maxHp + Gear.armor.health; hp = maxHp;
            speed = def.speed; bladeDamage = def.damage; bladeReach = def.reach;
            AttackInterval = def.interval;
            maxMana = mana = def.maxMana;
            combo = 0; attackCooldown = 0; hitT = -1; dodgeCooldown = 0; strikeTarget = null;
        }

        public string Clip(string[] names)
        {
            if (names == null || names.Length == 0) return "";
            if (anim != null) foreach (var n in names) if (anim.Has(n)) return n;
            return names[names.Length - 1];
        }
        public void PlayUpper(string clip, float speed) => anim?.Upper(clip, speed);
        public void ImpactPose(bool heavy) { if (!game.ReducedMotion) anim?.HoldImpact(heavy ? .055f : .024f); }
        public void PlayOnce(string clip, float speed) => anim?.Once(clip, speed, .04f);
        public bool SpendMana(float cost)
        {
            if (mana + .001f < cost) return false;
            mana -= cost; return true;
        }

        void Update()
        {
            if (game == null) return;
            hitTint?.Tick(Time.unscaledDeltaTime);
            if (game.Paused || Dead) return;
            float dt = Time.deltaTime;
            anim.TickImpact(dt);
            Vector2 input = ReadMove();
            if (game.Paused) return;
            var direction = cam.Flat(input);
            float magnitude = Mathf.Clamp01(direction.magnitude);
            grace -= dt; dodgeCooldown -= dt; attackCooldown -= dt; aimT -= dt;
            dodgeBuffer = Mathf.Max(0, dodgeBuffer - dt); manualBuffer = Mathf.Max(0, manualBuffer - dt);
            if (maxMana > 0) mana = Mathf.Min(maxMana, mana + Kit.Def.manaRegen * dt);
            if (regen > 0) hp = Mathf.Min(maxHp, hp + regen * dt);
            Kit.Tick(this, dt);
            if (dodgeBuffer > 0 && dodgeCooldown <= 0 && dashT <= 0)
            {
                dodgeBuffer = 0;
                if (Kit.Evade(this, game, direction)) dodgeCooldown = Kit.Def.evadeCooldown;
                if (dashT > 0) return;
            }
            if (dashT > 0)
            {
                float dashStep = Mathf.Min(dashT, dt);
                dashT -= dashStep;
                Move(dashDir * 16f * dashStep);
                if (dashT <= 0) grace = Mathf.Max(grace, .12f);
                return;
            }

            // Always respond immediately, including during swing windup and recovery.
            if (magnitude > .02f) Move(direction.normalized * speed * Kit.MoveScale * magnitude * dt);
            // Use the authored walk cycle at small stick deflections; no movement smoothing
            // or turn-in-place delay is applied to input itself.
            string gait = magnitude > .57f ? "Running_A" : magnitude > .03f ? "Walking_A" : "Idle";
            float gaitSpeed = gait == "Running_A" ? Mathf.Lerp(.95f,1.35f,magnitude) :
                gait == "Walking_A" ? Mathf.Lerp(.5f,1.15f,magnitude/.57f) : 1f;
            anim.Loop(gait, gaitSpeed, .075f);
            if (hitT >= 0)
            {
                hitT -= dt;
                if (hitT <= 0)
                {
                    hitT = -1;
                    Kit.Strike(this, game, aim, combo, strikeTarget && strikeTarget.Targetable && strikeTarget.Generation == strikeGeneration ? strikeTarget : null);
                }
            }
            if (attackCooldown <= 0 && hitT < 0)
            {
                float range = Kit.TargetRange(this);
                var target = manualBuffer > 0 && magnitude > .12f
                    ? game.PickTarget(transform.position, direction, range)
                    : game.PickTarget(transform.position, Vector3.zero, range);
                // Never auto-swing at empty space. Manual attacks remain possible.
                if (target || manualBuffer > 0) StartAttack(target, direction);
            }
            if (aimT > 0) Face(aim, dt, 34f);
            else if (magnitude > .02f) Face(direction, dt, 30f);

            if (StormRank > 0 && (stormT -= dt) <= 0)
            {
                stormT = Mathf.Max(1.5f, 4.4f - .38f * StormRank);
                game.Storm(transform.position, 15f + 12f * StormRank + SpiritBonus, 3.7f + .22f * StormRank + StormRadiusBonus);
            }
        }

        void StartAttack(Skeleton target, Vector3 direction)
        {
            aim = target ? target.transform.position - transform.position : direction;
            aim.y = 0;
            if (aim.sqrMagnitude < .001f) aim = transform.forward;
            aim.Normalize();
            strikeTarget = target; strikeGeneration = target ? target.Generation : 0;
            combo = combo % 3 + 1;
            float duration = Mathf.Max(.18f, AttackInterval * .84f);
            hitT = duration * .32f; aimT = duration * .72f;
            attackCooldown = AttackInterval; manualBuffer = 0;
            // Anim masks the attack to the spine; running legs continue underneath.
            string clip = Clip(Kit.Def.combo[combo - 1]);
            anim.Upper(clip, anim.Length(clip) / duration);
            game.Sound("swing");
        }

        // Bekleme süresini sınıf verir (ClassDef.evadeCooldown).
        public void Dash(Vector3 direction)
        {
            dashDir = direction.sqrMagnitude > .01f ? direction.normalized : transform.forward;
            transform.rotation = Quaternion.LookRotation(dashDir);
            anim.StopUpper(); hitT = -1; aimT = 0;
            dashT = .24f; dodgeBuffer = 0;
            anim.Once("Dodge_Forward", 1.65f, .04f);
            game.DashEffect(transform.position, dashDir);
            game.Sound("roll");
        }

        // Anında yer değiştirme (gölge adımı, ışınlanma); arena sınırı ve zemin yüksekliği korunur.
        public void Teleport(Vector3 destination, Vector3 face, float iframes)
        {
            anim.StopUpper(); hitT = -1; aimT = 0;
            var delta = destination - transform.position; delta.y = 0;
            Move(delta);
            face.y = 0;
            if (face.sqrMagnitude > .001f) transform.rotation = Quaternion.LookRotation(face);
            grace = Mathf.Max(grace, iframes);
        }

        // Koşu içi yetenekler. Kimlikler ve üst sınırlar RunUpgrades'tedir.
        float critChance, stoneSkin, regen, focusGain = 1f;
        public const float LuckyCrit = 1.8f;
        public float PickupRadius { get; private set; } = 4f;
        public bool RollCrit() => critChance > 0 && Random.value < critChance;
        public void GainFocus(float amount) => focus = Mathf.Min(100f, focus + amount * focusGain);

        public void Upgrade(string id)
        {
            switch (id)
            {
                case "keskin": bladeDamage += 7f; bladeReach = Mathf.Min(5.4f, bladeReach + .32f); break;
                case "hiz": AttackInterval = Mathf.Max(.22f, AttackInterval * .87f); speed = Mathf.Min(10.5f, speed + .28f); break;
                case "firtina": StormRank++; stormT = 0; break;
                case "can": maxHp += 22f; hp += 22f; break;
                case "zirh": stoneSkin += .07f; break;
                case "kritik": critChance += .08f; break;
                case "nefes": regen += .7f; break;
                case "miknatis": PickupRadius += 2f; break;
                case "odak": focusGain += .35f; break;
                case "bileme": bladeDamage += 4f; break;
            }
        }

        public void Equip(GearItem item)
        {
            if (item == null) return;
            float oldHealth = Gear.armor.health;
            Gear.Equip(item);
            float change = Gear.armor.health - oldHealth;
            maxHp += change; hp = Mathf.Clamp(hp + Mathf.Max(0,change), 0, maxHp);
            RefreshGearVisuals();
        }

        void RefreshGearVisuals()
        {
            if (gearRenderers == null) return;
            foreach (var r in gearRenderers)
            {
                if (!r) continue;
                var n = Models.GearNode(r);
                if (n == null) continue;
                if (n.StartsWith("weapon_")) r.enabled = n.StartsWith(Gear.weapon.visual);
                else if (n.StartsWith("armor_")) r.enabled = Gear.armor.visual.Length > 0 && n.StartsWith(Gear.armor.visual);
                else if (n.StartsWith("charm_")) r.enabled = Gear.charm.visual.Length > 0 && n.StartsWith(Gear.charm.visual);
            }
        }

        public void Cast() { hitT = -1; aimT = 0; attackCooldown = Mathf.Max(attackCooldown, .42f); anim.Upper("Spellcast_Shoot", 1.65f); }
        public void Cheer() { anim.StopUpper(); anim.Once("Cheer"); }

        void Drink()
        {
            if (potions <= 0 || hp >= maxHp || Dead || game.Paused) return;
            potions--; hp = Mathf.Min(maxHp, hp + 40); game.Sound("potion");
        }

        public void Hurt(float dmg, Vector3 from)
        {
            if (Dead || Invulnerable || game.Paused) return;
            float applied = dmg * (1f - Gear.armor.defense) * (1f - stoneSkin);
            applied = Kit.Incoming(this, game, applied, from);
            hp = Mathf.Max(0, hp - applied); grace = .38f;
            hitTint?.Pulse(new Color(1f,.32f,.20f), game.ReducedMotion);
            game.OnPlayerHurt(applied);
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
            transform.position = new Vector3(flat.x, World.SurfaceHeight(flat.x, flat.y), flat.y);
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
