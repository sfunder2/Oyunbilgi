// Koşu içi gelişim: her seviyede 3 rastgele yetenek ve 1 rastgele silah elementi sunulur, biri seçilir.
// Metinler sayfadadır (public/avci-arpg/upgrade-ui.mjs); kimlikler ve üst sınırlar burada belirlenir.
using System;
using System.Collections.Generic;

namespace Oyunbilgi.Avci
{
    public sealed class UpgradeDef
    {
        public readonly string id; public readonly int max;
        public UpgradeDef(string id, int max) { this.id = id; this.max = max; }
    }

    [Serializable] public sealed class UpgradeOption { public string id, kind; public int rank, max; }
    [Serializable] public sealed class UpgradeOffer { public int level; public UpgradeOption[] options; }

    public sealed class RunUpgrades
    {
        public const int SkillChoices = 3;

        public static readonly UpgradeDef[] Skills =
        {
            new("keskin", 8), new("hiz", 6), new("firtina", 5), new("can", 5), new("zirh", 4), new("kritik", 5),
            new("bicak", 5), new("kor-yagmuru", 5), new("nefes", 4), new("miknatis", 3), new("odak", 3),
        };
        public static readonly UpgradeDef[] Elements = { new("ates", 3), new("buz", 3), new("yildirim", 3), new("kan", 3) };
        // Bütün elementler dolunca dördüncü kart boş kalmaz.
        public static readonly UpgradeDef Whetstone = new("bileme", 99);

        readonly Dictionary<string, int> ranks = new();
        public string LastElement { get; private set; } = "";
        public int Rank(string id) => ranks.TryGetValue(id, out int r) ? r : 0;

        // İlk seviye boyunca hızlı bir ödül gelir, sonra her seviye bir öncekinden 10 ruh pahalıdır.
        // Eski eğri 5 + 3·(seviye-1) idi: üç dakikalık koşuda yaklaşık iki kat fazla seviye veriyordu.
        public static int EssenceFor(int level) => 12 + (level - 1) * 10;

        /// <summary>roll(n) 0..n-1 arasında bir sayı verir. Dolmuş yetenekler ve aynı kart iki kez sunulmaz.</summary>
        public UpgradeOffer Offer(int level, Func<int, int> roll)
        {
            var pool = new List<UpgradeDef>();
            foreach (var s in Skills) if (Rank(s.id) < s.max) pool.Add(s);
            var options = new List<UpgradeOption>();
            for (int i = 0; i < SkillChoices && pool.Count > 0; i++)
            {
                int k = roll(pool.Count);
                options.Add(Option(pool[k], "yetenek")); pool.RemoveAt(k);
            }
            var elements = new List<UpgradeDef>();
            foreach (var e in Elements) if (Rank(e.id) < e.max) elements.Add(e);
            options.Add(Option(elements.Count > 0 ? elements[roll(elements.Count)] : Whetstone, "element"));
            return new UpgradeOffer { level = level, options = options.ToArray() };
        }

        UpgradeOption Option(UpgradeDef d, string kind) => new() { id = d.id, kind = kind, rank = Rank(d.id), max = d.max };

        public int Take(UpgradeOption o)
        {
            int r = Rank(o.id) + 1; ranks[o.id] = r;
            if (o.kind == "element" && o.id != Whetstone.id) LastElement = o.id;
            return r;
        }
    }
}
