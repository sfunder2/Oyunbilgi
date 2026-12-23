// Savaşçı, Suikastçı ve Büyücü: sınıf verisi (ClassDef) ve sınıfa özgü savaş davranışı (PlayerClass).
// Hunter hareket, girdi, can ve ekipmanı yönetir; birincil saldırı, kaçınma ve gelen hasar sınıfa aittir.
// Bütün değerler koşu içidir. Hesaba kalıcı bir şey yazılmaz (envanter ve yetenek ağacı ayrı işlerdir).
using UnityEngine;

namespace Oyunbilgi.Avci
{
    public sealed class ClassDef
    {
        public string id, title, weapon, evadeName, specialName;
        public string model;                // public/avci/models/ altındaki sınıf modeli
        // Temel değerler. Ekipman ve koşu içi gelişimler bunların üstüne eklenir.
        public float maxHp, speed, damage, reach, interval, evadeCooldown;
        public float armor;                 // sınıfın kendi hasar azaltması (0–1), zırh eşyasından sonra uygulanır
        public float maxMana, manaRegen;    // yalnızca büyücüde sıfırdan büyük
        public bool autoBolts;              // ruh kıvılcımları (eski Avcı davranışı) yalnızca suikastçıda
        public Color ring, special;
        // Klip adları önce sınıfa özgü adla aranır, yoksa bugünkü 11 ortak klipten biri kullanılır.
        // Sözleşme: docs/avci-siniflar.md
        public string[][] combo;
        public string[] evadeClip;
    }

    public static class PlayerClasses
    {
        public const string SavasciId = "savasci", SuikastciId = "suikastci", BuyucuId = "buyucu";

        public static readonly ClassDef Savasci = new()
        {
            id = SavasciId, model = "forge/ascendant/warrior.glb", title = "Savaşçı", weapon = "Kılıç ve kalkan",
            evadeName = "Kalkan", specialName = "Deprem Darbesi",
            maxHp = 150, speed = 7.5f, damage = 30, reach = 3.3f, interval = .66f, evadeCooldown = 2.4f,
            armor = .10f, maxMana = 0, manaRegen = 0, autoBolts = false,
            ring = new Color(1f, .55f, .18f), special = new Color(1f, .52f, .16f),
            combo = new[]
            {
                new[] { "Sword_Attack_Slash", "Dualwield_Melee_Attack_Chop" },
                new[] { "Sword_Attack_Backhand", "Dualwield_Melee_Attack_Slice" },
                new[] { "Shield_Bash", "Dualwield_Melee_Attack_Stab" },
            },
            evadeClip = new[] { "Block", "Hit_A" },
        };

        // Önceki tek sınıflı Avcı ile aynı temel değerler: sınıf seçmeyen eski sayfa aynı oyunu oynar.
        public static readonly ClassDef Suikastci = new()
        {
            id = SuikastciId, model = "forge/ascendant/hero-v2.glb", title = "Suikastçı", weapon = "Çift hançer",
            evadeName = "Gölge Adımı", specialName = "Ruh Fırtınası",
            maxHp = 100, speed = 8.2f, damage = 22, reach = 3.1f, interval = .52f, evadeCooldown = .95f,
            armor = 0, maxMana = 0, manaRegen = 0, autoBolts = true,
            ring = new Color(.40f, .95f, .70f), special = new Color(.22f, .85f, 1f),
            combo = new[]
            {
                new[] { "Dualwield_Melee_Attack_Slice" },
                new[] { "Dualwield_Melee_Attack_Chop" },
                new[] { "Dualwield_Melee_Attack_Stab" },
            },
            evadeClip = new[] { "Shadow_Step", "Dodge_Forward" },
        };

        public static readonly ClassDef Buyucu = new()
        {
            id = BuyucuId, model = "forge/ascendant/mage.glb", title = "Büyücü", weapon = "Asa",
            evadeName = "Işınlan", specialName = "Buz Novası",
            maxHp = 80, speed = 7.9f, damage = 24, reach = 3.1f, interval = .62f, evadeCooldown = .9f,
            armor = 0, maxMana = 100, manaRegen = 14, autoBolts = false,
            ring = new Color(.66f, .45f, 1f), special = new Color(.55f, .80f, 1f),
            combo = new[]
            {
                new[] { "Staff_Cast_Missile", "Spellcast_Shoot" },
                new[] { "Staff_Cast_Missile", "Spellcast_Shoot" },
                new[] { "Staff_Cast_Nova", "Spellcast_Shoot" },
            },
            evadeClip = new[] { "Teleport", "Spellcast_Shoot" },
        };

        public static readonly ClassDef[] All = { Savasci, Suikastci, Buyucu };
        public static readonly ClassDef Default = Suikastci;

        public static ClassDef Find(string id)
        {
            foreach (var c in All) if (c.id == id) return c;
            return null;
        }

        public static string Ids()
        {
            var ids = new string[All.Length];
            for (int i = 0; i < All.Length; i++) ids[i] = All[i].id;
            return string.Join(",", ids);
        }
    }

    /// <summary>Sınıfa özgü savaş davranışı. Hunter bu arayüzü çağırır; durumu kendi örneğinde tutar.</summary>
    public abstract class PlayerClass
    {
        public readonly ClassDef Def;
        protected PlayerClass(ClassDef def) { Def = def; }

        public static PlayerClass Create(ClassDef def) => def.id switch
        {
            PlayerClasses.SavasciId => new WarriorClass(def),
            PlayerClasses.BuyucuId => new MageClass(def),
            _ => new AssassinClass(def),
        };

        /// <summary>Otomatik hedef seçiminin menzili.</summary>
        public virtual float TargetRange(Hunter h) => h.BladeReach - .20f;
        /// <summary>CombatRules ve sunuma giden kombo kodu (1–3 hançer, 4–6 kılıç).</summary>
        public virtual int ComboCode(int combo) => combo;
        /// <summary>Vuruş anı. Yakın dövüş sınıfları ortak yay kontrolünü kullanır.</summary>
        public virtual void Strike(Hunter h, AvciGame g, Vector3 aim, int combo, Skeleton target)
            => g.PlayerStrike(h.transform.position, aim, CombatRules.IsHeavy(ComboCode(combo)) ? 1.45f : 1f, h.BladeReach, ComboCode(combo));
        /// <summary>Kaçınma düğmesi. false dönerse bekleme süresi başlamaz.</summary>
        public abstract bool Evade(Hunter h, AvciGame g, Vector3 direction);
        /// <summary>Tek bir düşmana vuruşun çarpanı (kritik vb.).</summary>
        public virtual float CritMultiplier(Hunter h, Skeleton e, Vector3 from) => 1f;
        public virtual void OnHit(Hunter h, Skeleton e) { }
        /// <summary>Zırh eşyasından sonra kalan hasar. Sınıf azaltabilir veya karşılık verebilir.</summary>
        public virtual float Incoming(Hunter h, AvciGame g, float damage, Vector3 from) => damage * (1f - Def.armor);
        /// <summary>Bütün sınıfların ortak çeviklik çarpanı; sınıf hız değerlerinin oranı korunur.</summary>
        public const float Agility = 1.12f;
        public virtual float MoveScale => Agility;
        public virtual void Tick(Hunter h, float dt) { }
    }

    /// <summary>Kılıç ve kalkan: geniş yay, yüksek can, kalkanla blok ve otomatik karşı saldırı.</summary>
    public sealed class WarriorClass : PlayerClass
    {
        public const float BlockSeconds = .75f, BlockTaken = .15f, RiposteMultiplier = 1.4f, RiposteRadius = 3.3f;
        float blockT; bool riposted;
        public bool Blocking => blockT > 0;
        public WarriorClass(ClassDef def) : base(def) { }

        public override int ComboCode(int combo) => combo + 3;
        public override float MoveScale => Blocking ? .5f : Agility;
        public override void Tick(Hunter h, float dt) { if (blockT > 0) blockT -= dt; }

        public override bool Evade(Hunter h, AvciGame g, Vector3 direction)
        {
            blockT = BlockSeconds; riposted = false;
            h.PlayUpper(h.Clip(Def.evadeClip), .9f);
            g.Sound("telegraph");
            return true;
        }

        public override float Incoming(Hunter h, AvciGame g, float damage, Vector3 from)
        {
            damage = base.Incoming(h, g, damage, from);
            if (!Blocking) return damage;
            if (!riposted)
            {
                riposted = true;
                g.Riposte(h.transform.position, h.BladeDamage * RiposteMultiplier, RiposteRadius);
            }
            return damage * BlockTaken;
        }
    }

    /// <summary>Çift hançer: arkadan kritik, zehir, gölge adımıyla hedefin arkasına geçme.</summary>
    public sealed class AssassinClass : PlayerClass
    {
        public const float BackstabMultiplier = 2f, StepRange = 7f, CritWindow = 1.6f;
        public const float PoisonDps = 4f, ElitePoisonDps = 6f, PoisonSeconds = 3f;
        float critT;
        public AssassinClass(ClassDef def) : base(def) { }

        public override void Tick(Hunter h, float dt) { if (critT > 0) critT -= dt; }

        public override float CritMultiplier(Hunter h, Skeleton e, Vector3 from)
        {
            var toAttacker = from - e.transform.position;
            return critT > 0 || CombatRules.IsBehind(e.transform.forward, toAttacker) ? BackstabMultiplier : 1f;
        }

        public override void OnHit(Hunter h, Skeleton e) => e.Poison(e.elite ? ElitePoisonDps : PoisonDps, PoisonSeconds);

        public override bool Evade(Hunter h, AvciGame g, Vector3 direction)
        {
            var target = g.PickTarget(h.transform.position, direction, StepRange);
            if (!target) { h.Dash(direction); return true; }
            // Hedefin sırtına geç; bir sonraki vuruş kesin kritik olur.
            var behind = target.transform.position - target.transform.forward * 1.3f;
            var from = h.transform.position;
            h.Teleport(behind, target.transform.position - behind, .30f);
            h.PlayOnce(h.Clip(Def.evadeClip), 1.9f);
            g.DashEffect(from, behind - from);
            g.Sound("roll");
            critT = CritWindow;
            return true;
        }
    }

    /// <summary>Asa: güdümlü büyü mermisi, her üçüncü atışta alan patlaması (mana), ışınlanma.</summary>
    public sealed class MageClass : PlayerClass
    {
        public const float NovaCost = 25f, NovaRadius = 2.6f, NovaMultiplier = 1.3f;
        public const float BlinkCost = 20f, BlinkDistance = 5.5f, BlinkNovaRadius = 2.2f, BlinkNovaDamage = 12f;
        public MageClass(ClassDef def) : base(def) { }

        public override float TargetRange(Hunter h) => 7f + h.BladeReach;

        public override void Strike(Hunter h, AvciGame g, Vector3 aim, int combo, Skeleton target)
        {
            bool nova = combo == 3 && h.SpendMana(NovaCost);
            float damage = h.BladeDamage * (nova ? NovaMultiplier : 1f);
            g.FireBolt(h.transform.position, aim, target, damage, nova ? NovaRadius : 0f, TargetRange(h) + 1f);
        }

        public override bool Evade(Hunter h, AvciGame g, Vector3 direction)
        {
            if (!h.SpendMana(BlinkCost)) { g.Sound("fail"); return false; }
            var dir = direction.sqrMagnitude > .01f ? direction.normalized : h.transform.forward;
            var from = h.transform.position;
            h.Teleport(from + dir * BlinkDistance, dir, .22f);
            h.PlayUpper(h.Clip(Def.evadeClip), 2.2f);
            g.Burst(from, BlinkNovaDamage + h.SpiritBonus, BlinkNovaRadius, Def.special);
            g.DashEffect(from, dir);
            g.Sound("roll");
            return true;
        }
    }
}
