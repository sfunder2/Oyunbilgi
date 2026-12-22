// Seviye ödülü akışı, silah elementleri, dönen bıçaklar ve kor yağmuru.
using System.Collections.Generic;
using UnityEngine;

namespace Oyunbilgi.Avci
{
    public partial class AvciGame
    {
        public readonly RunUpgrades Upgrades = new();
        UpgradeOffer offer;
        readonly List<Transform> orbit = new();
        readonly List<Skeleton> chain = new();
        Material bladeMaterial;
        float orbitAngle, meteorT = 2f;
        const float OrbitRadius = 2.35f;

        void OpenUpgrade()
        {
            if (Paused || essence < nextEssence) return;
            upgradeOpen = true; Hunter.ClearInput(); Time.timeScale = 0f;
            offer = Upgrades.Offer(level + 1, n => Random.Range(0, n));
            bridge.Event("gelisim", JsonUtility.ToJson(offer));
#if UNITY_EDITOR
            ChooseUpgrade(Random.Range(0, offer.options.Length));
#endif
        }

        void ChooseUpgrade(int option)
        {
            if (!upgradeOpen || offer == null || option < 0 || option >= offer.options.Length || essence < nextEssence || over) return;
            essence -= nextEssence; level++; nextEssence = RunUpgrades.EssenceFor(level);
            var picked = offer.options[option]; offer = null;
            int rank = Upgrades.Take(picked);
            Hunter.Upgrade(picked.id); Hunter.hp = Mathf.Min(Hunter.maxHp, Hunter.hp + 10);
            if (picked.id == "bicak") BuildOrbit(rank + 1);
            if (picked.id == "kor-yagmuru") meteorT = .4f;
            upgradeOpen = false; Time.timeScale = 1f; Hunter.ClearInput();
            presentation.Shock(Hunter.transform.position, 3f, ElementColor(picked.id, new Color(1f, .82f, .40f)));
            bridge.Event("gelisim-onay", level.ToString()); Sound("wave"); SendHud();
        }

        public static Color ElementColor(string id, Color other) => id switch
        {
            "ates" => new Color(1f, .40f, .08f),
            "buz" => new Color(.42f, .85f, 1f),
            "yildirim" => new Color(.72f, .66f, 1f),
            "kan" => new Color(1f, .14f, .20f),
            _ => other
        };

        // Oyuncunun birincil vuruşlarından sonra çağrılır; elementler birlikte çalışır.
        void ApplyElements(Skeleton e, float damage)
        {
            int kan = Upgrades.Rank("kan");
            if (kan > 0 && !Hunter.Dead) Hunter.hp = Mathf.Min(Hunter.maxHp, Hunter.hp + .45f * kan);
            if (!e || e.Dead) return;
            int ates = Upgrades.Rank("ates"), buz = Upgrades.Rank("buz"), yildirim = Upgrades.Rank("yildirim");
            if (ates > 0) e.Burn(5f + 5f * ates, 3f);
            if (buz > 0) e.Chill(.18f + .10f * buz, 1.8f, Random.value < .05f + .05f * buz ? .9f : 0f);
            if (yildirim > 0 && Random.value < .20f + .10f * yildirim) ChainLightning(e, damage * .45f, 1 + yildirim);
        }

        void ChainLightning(Skeleton from, float damage, int jumps)
        {
            chain.Clear(); chain.Add(from);
            var at = from;
            for (int j = 0; j < jumps; j++)
            {
                Skeleton next = null; float best = 4.4f * 4.4f;
                foreach (var e in enemies)
                {
                    if (!e || !e.Targetable || chain.Contains(e)) continue;
                    float d = (e.transform.position - at.transform.position).sqrMagnitude;
                    if (d < best) { best = d; next = e; }
                }
                if (!next) break;
                presentation.Bolt(at.transform.position + Vector3.up, next.transform.position + Vector3.up, new Color(.72f, .70f, 1f));
                next.Hit(damage, at.transform.position); chain.Add(next); at = next;
            }
        }

        void BuildOrbit(int count)
        {
            while (orbit.Count < count)
            {
                var go = new GameObject("Dönen bıçak"); go.transform.SetParent(transform, false);
                go.AddComponent<MeshFilter>().sharedMesh = soulMesh;
                var r = go.AddComponent<MeshRenderer>(); r.sharedMaterial = bladeMaterial;
                r.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;
                go.transform.localScale = new Vector3(.15f, .05f, .58f);
                orbit.Add(go.transform);
            }
        }

        void UpdateSkills(float dt)
        {
            int blades = Upgrades.Rank("bicak");
            if (blades > 0)
            {
                orbitAngle += 175f * dt;
                var center = Hunter.transform.position + Vector3.up * .95f;
                for (int i = 0; i < orbit.Count; i++)
                {
                    var q = Quaternion.Euler(0, orbitAngle + i * 360f / orbit.Count, 0);
                    orbit[i].SetPositionAndRotation(center + q * Vector3.forward * OrbitRadius, q * Quaternion.Euler(0, 90f, 0));
                    foreach (var e in enemies)
                    {
                        if (!e || !e.Targetable || e.bladeCooldown > 0) continue;
                        var d = e.transform.position - orbit[i].position; d.y = 0;
                        float r = .45f + e.Radius;
                        if (d.sqrMagnitude > r * r) continue;
                        e.bladeCooldown = .45f;
                        float dmg = Mathf.Min(e.hp, 8f + 5f * blades);
                        e.Hit(dmg, Hunter.transform.position); HitFeedback(e.transform.position + Vector3.up * 1.3f, dmg, false);
                    }
                }
            }
            int rain = Upgrades.Rank("kor-yagmuru");
            if (rain > 0 && (meteorT -= dt) <= 0)
            {
                meteorT = Mathf.Max(1.2f, 3.6f - .45f * rain);
                var target = RandomEnemy(10f);
                if (target)
                {
                    var p = target.transform.position; var ember = new Color(1f, .42f, .10f);
                    presentation.Bolt(p + new Vector3(-2.4f, 9f, -2.4f), p, ember, .16f);
                    Burst(p, 22f + 13f * rain, 2.1f + .12f * rain, ember);
                }
            }
        }

        Skeleton RandomEnemy(float range)
        {
            Skeleton pick = null; int seen = 0;
            foreach (var e in enemies)
            {
                if (!e || !e.Targetable || (e.transform.position - Hunter.transform.position).sqrMagnitude > range * range) continue;
                if (Random.Range(0, ++seen) == 0) pick = e;
            }
            return pick;
        }
    }
}
