// Sürü düşmanları: her tür ayrı model, ayrı silüet ve ayrı davranış. Değerler iskeletin
// (Skeleton.Activate) süreye bağlı temel değerleriyle çarpılır; bölge çarpanları sonra uygulanır.
using UnityEngine;

namespace Oyunbilgi.Avci
{
    public enum EnemyBrain { Melee, Pounce, Burst, Cast, Slam }

    public sealed class EnemyDef
    {
        public string id, title, model;
        public EnemyBrain brain;
        public float hp = 1f, speed = 1f, damage = 1f, scale = 1.12f;
        public float windup = .34f, recover = .5f, reach = 1.55f;
        public float halfAngle = CombatRules.EliteHalfAngle; // uyarı alanı ile isabet alanı aynı açıyı kullanır
        public float radius = .525f;   // itişme ve gölge
        public float knock = 1f;       // geri itilme oranı
        public int essence = 1;
        public float from;             // koşunun kaçıncı saniyesinden sonra çıkar
        public float weight = 1f;      // seçilme ağırlığı
        public int cap = 99, lowCap = 99;
        public Color warn = new(1.4f, .16f, .045f, 1f);
        public bool Telegraphed => brain != EnemyBrain.Melee;
        public string region;          // yalnızca bu bölgede çıkar (null: her bölge)
        public int shots = 1;          // Cast: yelpaze halinde atılan büyü sayısı
        public Color tint = Color.white, emission = Color.black;   // ortak modeli ayıran renk
        // Hazırlığı bölünemeyen türler: oyuncu vurarak değil, kaçarak kurtulur.
        public bool Steady => brain == EnemyBrain.Slam || brain == EnemyBrain.Burst;
    }

    public static class EnemyKinds
    {
        public static readonly EnemyDef Iskelet = new()
        { id = "iskelet", title = "İskelet", model = "forge/revenant.glb", brain = EnemyBrain.Melee, weight = 10f };

        // Hızlı ve kırılgan: kısa bir hazırlıktan sonra düz bir çizgide sıçrar.
        public static readonly EnemyDef Hortlak = new()
        { id = "hortlak", title = "Hortlak", model = "forge/hortlak.glb", brain = EnemyBrain.Pounce, hp = .62f, speed = 1.5f, damage = 1f, scale = 1.22f,
          windup = .46f, recover = .8f, reach = 3.7f, halfAngle = 13f, knock = 1.25f, from = 12f, weight = 5f, cap = 9, lowCap = 6 };

        // Yaklaşınca şişer ve patlar; önce öldürülürse patlama yalnızca düşmanlara zarar verir.
        public static readonly EnemyDef KorCeset = new()
        { id = "kor-ceset", title = "Kor Ceset", model = "forge/kor-ceset.glb", brain = EnemyBrain.Burst, hp = 1f, speed = 1.08f, damage = 2.5f, scale = 1.16f,
          windup = .95f, recover = .1f, reach = 2.55f, halfAngle = 180f, radius = .62f, knock = .7f, essence = 2, from = 30f, weight = 2.4f, cap = 4, lowCap = 3 };

        // Mesafesini korur ve kaçılabilen yavaş bir büyü atar.
        public static readonly EnemyDef Cazi = new()
        { id = "cazi", title = "Cazı", model = "forge/cazi.glb", brain = EnemyBrain.Cast, hp = .95f, speed = .82f, damage = 1.5f, scale = 1.14f,
          windup = .9f, recover = 1.5f, reach = 8.5f, halfAngle = 2.6f, essence = 2, from = 50f, weight = 2.8f, cap = 4, lowCap = 3,
          warn = new Color(.35f, 1.35f, .20f, 1f) };

        // Yavaş, dayanıklı ve geniş alanlı: geriye çekilmeyi ya da arkasına geçmeyi zorlar.
        public static readonly EnemyDef Gulyabani = new()
        { id = "gulyabani", title = "Gulyabani", model = "forge/gulyabani.glb", brain = EnemyBrain.Slam, hp = 5f, speed = .66f, damage = 2.4f, scale = 1.32f,
          windup = .95f, recover = 1f, reach = 3.1f, halfAngle = 62f, radius = .95f, knock = .18f, essence = 4, from = 70f, weight = 1.5f, cap = 3, lowCap = 2 };

        // Kor Vadisi'ne özgü: hızlı yürür ve yelpaze halinde üç kor atar.
        public static readonly EnemyDef AlazCini = new()
        { id = "alaz-cini", title = "Alaz Cini", model = "forge/cazi.glb", brain = EnemyBrain.Cast, hp = .9f, speed = 1.18f, damage = 1.15f, scale = 1.02f,
          windup = .95f, recover = 1.7f, reach = 7.2f, halfAngle = 22f, essence = 3, from = 18f, weight = 3.2f, cap = 4, lowCap = 3,
          region = "kor-vadisi", shots = 3, tint = new Color(1.5f, .55f, .25f), emission = new Color(.22f, .05f, .005f),
          warn = new Color(1.1f, .24f, .02f, 1f) };

        public static readonly EnemyDef[] All = { Iskelet, Hortlak, KorCeset, Cazi, Gulyabani, AlazCini };
    }
}
