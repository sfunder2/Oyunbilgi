// Bölge verisi: atmosfer, ışık, renk, düşman ayarı ve bölge sonu canavarı tek yerde tanımlanır.
// World ve sahne üreticileri yalnızca bu veriyi okur; yeni bölge eklemek yeni bir RegionDef ve
// bir sahne üreticisi demektir. Oynanış kuralları (arena yarıçapı, koşu süresi) ortak kalır.
using UnityEngine;

namespace Oyunbilgi.Avci
{
    public enum RegionScenery { Cemetery, FrozenForest, EmberValley }

    public sealed class BossDef
    {
        public string id, title, epithet;
        public float hp = 420f, damage = 18f, speed = 4.25f, scale = 1.43f;
        public Color tint = Color.white, emission = Color.black;
        public Color attackColor = new(.45f,.85f,1f);
        // Saldırı deseni betikleri. Boş dizi: eski elit davranışı (yalnızca yakın dövüş).
        public BossPattern[] patterns = new BossPattern[0];
        // Can bu oranın altına inince ikinci faz başlar (öfke, yardımcı çağırma, desen sıklaşır).
        public float phaseTwoAt = .5f;
        public int phaseTwoAdds;
        public bool Scripted => patterns.Length > 0;
    }

    public enum BossPatternKind { SpikeField, FrostNova, DoubleRing }

    public sealed class BossPattern
    {
        public BossPatternKind kind;
        public string title;
        public float windup = 1.1f, damage = 16f, radius = 1.6f, cooldown = 6f;
        public int count = 3;          // SpikeField: daire sayısı
        public int phase = 1;          // Bu fazdan itibaren kullanılır
    }

    public sealed class RegionDef
    {
        public string id, title, subtitle;
        public RegionScenery scenery;
        public int seed;
        // Atmosfer
        public Color ambientSky, ambientEquator, ambientGround, fog;
        public float fogDensity;
        public Color sun; public float sunIntensity; public Vector3 sunEuler;
        public Color rim = new(.55f,.70f,1f), heroLight = new(1f,.84f,.64f); public float rimIntensity = .85f, heroLightIntensity = 16f;
        public Color skyTint, skyGround; public float skyExposure;
        public float exposure, contrast, saturation, temperature, bloom;
        // Yüzeyler (editördeki PBR dokuları bu renklerle çarpılır; beyaz = değişmez)
        public Color groundTint = Color.white, stoneTint = Color.white, barkTint = Color.white;
        // Merkezdeki ışık kaynağı (kamp ateşi ya da ayaz ocağı) ve havadaki parçacıklar
        public Color hearthLight, hearthEmission, hearthFlame;
        public float hearthIntensity = 5.5f, hearthFlicker = 2.5f;
        public Color motes; public bool snowfall;
        // Bölge düşmanları
        public Color enemyTint = Color.white, enemyEmission = Color.black;
        public float enemyHp = 1f, enemyDamage = 1f, enemySpeed = 1f;
        public BossDef boss;
    }

    public static class Regions
    {
        public const string DefaultId = "mezarlik";

        public static readonly RegionDef Cemetery = new()
        {
            id = "mezarlik", title = "Lanetli Mezarlık", subtitle = "Albastı'nın mezar taşları arasında gece hücumu",
            scenery = RegionScenery.Cemetery, seed = 42075,
            ambientSky = new Color(.46f,.54f,.70f), ambientEquator = new Color(.35f,.38f,.45f), ambientGround = new Color(.17f,.155f,.14f),
            fog = new Color(.14f,.17f,.23f), fogDensity = .022f,
            sun = new Color(.78f,.85f,1f), sunIntensity = 1.9f, sunEuler = new Vector3(48f,-65f,0f),
            skyTint = new Color(.35f,.42f,.7f), skyGround = new Color(.08f,.09f,.12f), skyExposure = .55f,
            exposure = .30f, contrast = 17f, saturation = -3f, temperature = -8f, bloom = .65f,
            hearthLight = new Color(1f,.55f,.22f), hearthEmission = new Color(4f,1.2f,.2f), hearthFlame = new Color(3.5f,1.3f,.3f),
            motes = new Color(.6f,1.8f,2.2f),
            groundTint = new Color(.80f,.79f,.78f),
            enemyTint = new Color(1.35f,1.32f,1.28f), enemyEmission = new Color(.035f,.032f,.03f),
            boss = new BossDef
            {
                id = "gece-muhafizi", title = "Gece Muhafızı", epithet = "Mezarlığın bekçisi",
                hp = 510f, damage = 18f, speed = 4.1f, scale = 1.65f,
                tint = new Color(1.12f,.78f,.63f), emission = new Color(.18f,.035f,.015f),
                attackColor = new Color(1f,.36f,.12f), phaseTwoAt = .5f, phaseTwoAdds = 3,
                patterns = new[]
                {
                    new BossPattern { kind = BossPatternKind.SpikeField, title = "Mezar Mühürleri", windup = 1.25f, damage = 14f, radius = 1.5f, cooldown = 6.5f, count = 3 },
                    new BossPattern { kind = BossPatternKind.FrostNova, title = "Kül Dalgası", windup = 1.45f, damage = 20f, radius = 4.8f, cooldown = 8.5f },
                    new BossPattern { kind = BossPatternKind.DoubleRing, title = "Kıyamet Çemberi", windup = 1.4f, damage = 20f, radius = 4f, cooldown = 9f, phase = 2 },
                }
            }
        };

        // Özgün bölge: karla örtülü çam ormanı, buz kristalleri ve balbal taşları.
        // Bölge sonu canavarı Kırağan, buzdan dikenler ve ayaz halkalarıyla alan kontrolü yapar.
        public static readonly RegionDef FrozenForest = new()
        {
            id = "donmus-orman", title = "Donmuş Orman", subtitle = "Balbal taşlarının arasında Ayaz Bekçisi uyanıyor",
            scenery = RegionScenery.FrozenForest, seed = 77113,
            ambientSky = new Color(.52f,.62f,.78f), ambientEquator = new Color(.34f,.40f,.50f), ambientGround = new Color(.20f,.22f,.27f),
            fog = new Color(.55f,.63f,.74f), fogDensity = .028f,
            sun = new Color(.86f,.92f,1f), sunIntensity = 1.45f, sunEuler = new Vector3(36f,-120f,0f),
            skyTint = new Color(.55f,.68f,.9f), skyGround = new Color(.32f,.36f,.42f), skyExposure = .85f,
            exposure = .06f, contrast = 14f, saturation = -18f, temperature = -6f, bloom = .55f,
            groundTint = new Color(.55f,.57f,.60f), stoneTint = new Color(.92f,1.0f,1.12f), barkTint = new Color(.85f,.82f,.80f),
            hearthLight = new Color(.45f,.80f,1f), hearthEmission = new Color(.6f,2.4f,4f), hearthFlame = new Color(.9f,2.6f,3.8f),
            heroLight = new Color(.86f,.92f,1f), heroLightIntensity = 9f, hearthIntensity = 4.2f, hearthFlicker = 1.2f,
            motes = new Color(1.3f,1.4f,1.6f), snowfall = true,
            enemyTint = new Color(1.25f,1.32f,1.45f), enemyEmission = new Color(.04f,.06f,.085f),
            enemyHp = 1.12f, enemyDamage = 1.05f, enemySpeed = .94f,
            boss = new BossDef
            {
                id = "kiragan", title = "Kırağan", epithet = "Ayaz Bekçisi",
                hp = 640f, damage = 20f, speed = 3.9f, scale = 1.72f,
                tint = new Color(.62f,.82f,1.05f), emission = new Color(.10f,.45f,.85f),
                phaseTwoAt = .5f, phaseTwoAdds = 4,
                patterns = new[]
                {
                    new BossPattern { kind = BossPatternKind.SpikeField, title = "Buz Dikenleri", windup = 1.15f, damage = 15f, radius = 1.55f, cooldown = 5.5f, count = 4 },
                    new BossPattern { kind = BossPatternKind.FrostNova, title = "Ayaz Halkası", windup = 1.45f, damage = 22f, radius = 5.2f, cooldown = 8f },
                    new BossPattern { kind = BossPatternKind.DoubleRing, title = "Çifte Ayaz", windup = 1.3f, damage = 20f, radius = 4.6f, cooldown = 9f, phase = 2 },
                    new BossPattern { kind = BossPatternKind.SpikeField, title = "Kırağı Fırtınası", windup = .95f, damage = 15f, radius = 1.4f, cooldown = 6.5f, count = 8, phase = 2 },
                }
            }
        };

        // Özgün bölge: kara kaya sivrilikleri, lav çatlakları ve yanmış ağaçlar.
        // Bölge sonu canavarı Alazhan, lav dikenleri ve genişleyen kor halkalarıyla saldırır.
        public static readonly RegionDef EmberValley = new()
        {
            id = "kor-vadisi", title = "Kor Vadisi", subtitle = "Sönmeyen ocakların bekçisi Alazhan uyanıyor",
            scenery = RegionScenery.EmberValley, seed = 90521,
            ambientSky = new Color(.50f,.36f,.34f), ambientEquator = new Color(.40f,.26f,.22f), ambientGround = new Color(.20f,.10f,.07f),
            fog = new Color(.22f,.09f,.06f), fogDensity = .024f,
            sun = new Color(1f,.72f,.52f), sunIntensity = 1.7f, sunEuler = new Vector3(40f,-30f,0f),
            rim = new Color(.62f,.62f,.95f),
            skyTint = new Color(.7f,.3f,.2f), skyGround = new Color(.14f,.05f,.03f), skyExposure = .5f,
            exposure = .22f, contrast = 15f, saturation = 4f, temperature = 10f, bloom = .80f,
            groundTint = new Color(.46f,.34f,.30f), stoneTint = new Color(.52f,.40f,.38f), barkTint = new Color(.40f,.30f,.28f),
            hearthLight = new Color(1f,.38f,.08f), hearthEmission = new Color(5f,1.3f,.1f), hearthFlame = new Color(4f,1.2f,.15f),
            hearthIntensity = 7f, hearthFlicker = 3.2f,
            motes = new Color(3f,.9f,.15f),
            enemyTint = new Color(1.35f,1.30f,1.30f), enemyEmission = new Color(.035f,.028f,.03f),
            enemyHp = 1.2f, enemyDamage = 1.1f, enemySpeed = 1f,
            boss = new BossDef
            {
                id = "alazhan", title = "Alazhan", epithet = "Ocak Bekçisi",
                hp = 760f, damage = 22f, speed = 4f, scale = 1.78f,
                tint = new Color(1.25f,.55f,.35f), emission = new Color(.30f,.06f,.01f),
                attackColor = new Color(1f,.45f,.06f), phaseTwoAt = .5f, phaseTwoAdds = 4,
                patterns = new[]
                {
                    new BossPattern { kind = BossPatternKind.SpikeField, title = "Lav Dikenleri", windup = 1.15f, damage = 16f, radius = 1.6f, cooldown = 5.5f, count = 5 },
                    new BossPattern { kind = BossPatternKind.DoubleRing, title = "Kor Çemberi", windup = 1.35f, damage = 21f, radius = 4.4f, cooldown = 8.5f },
                    new BossPattern { kind = BossPatternKind.FrostNova, title = "Alaz Patlaması", windup = 1.45f, damage = 24f, radius = 5.4f, cooldown = 9f, phase = 2 },
                }
            }
        };

        public static readonly RegionDef[] All = { Cemetery, FrozenForest, EmberValley };

        public static RegionDef Find(string id)
        {
            foreach (var r in All) if (r.id == id) return r;
            return Cemetery;
        }

        // Sayfa bölgeyi adres satırında verir: /avci-forge.html?bolge=donmus-orman
        // Yalnızca katalogdaki kimlikler kabul edilir; diğer her şey varsayılan bölgedir.
        public static string IdFromUrl(string url)
        {
            if (string.IsNullOrEmpty(url)) return DefaultId;
            int q = url.IndexOf('?'); if (q < 0) return DefaultId;
            int hash = url.IndexOf('#', q); string query = hash < 0 ? url.Substring(q + 1) : url.Substring(q + 1, hash - q - 1);
            foreach (var pair in query.Split('&'))
            {
                if (!pair.StartsWith("bolge=")) continue;
                var value = pair.Substring(6);
                foreach (var r in All) if (r.id == value) return value;
            }
            return DefaultId;
        }
    }
}
