// Düşman türleri: seçim, havuz, arka planda model yükleme, düşman büyüsü ve patlama alanları.
using System.Collections.Generic;
using System.Threading.Tasks;
using UnityEngine;

namespace Oyunbilgi.Avci
{
    public partial class AvciGame
    {
        readonly Dictionary<EnemyDef, Stack<Skeleton>> pooled = new();
        readonly HashSet<EnemyDef> readyKinds = new() { EnemyKinds.Iskelet }, met = new();
        sealed class Shot { public GameObject go; public Vector3 dir; public float damage, life; public bool ember; }
        readonly List<Shot> shots = new();
        readonly Stack<GameObject> shotPool = new();
        Material toxicMaterial, emberShotMaterial;
        const float ShotSpeed = 7.6f, ShotRadius = .75f;
        const int ShotCap = 12;

        // Koşu iskeletle hemen başlar; diğer modeller sırayla iner. Biri yüklenemezse yalnızca o tür çıkmaz.
        async Task LoadKinds()
        {
            foreach (var kind in EnemyKinds.All)
            {
                if (readyKinds.Contains(kind) || (kind.region != null && kind.region != Region.id)) continue;
                try { if (await models.Preload(kind.model)) readyKinds.Add(kind); }
                catch (System.Exception e) { Debug.LogWarning("Düşman türü atlandı: " + kind.id + " " + e.Message); }
                if (over) return;
            }
        }

        EnemyDef PickKind()
        {
            float total = 0;
            foreach (var k in EnemyKinds.All) total += Weight(k);
            float roll = Random.value * total;
            foreach (var k in EnemyKinds.All) { float w = Weight(k); if (w > 0 && (roll -= w) <= 0) return k; }
            return EnemyKinds.Iskelet;
        }

        float Weight(EnemyDef k)
        {
            if (!readyKinds.Contains(k) || elapsed < k.from || (k.region != null && k.region != Region.id)) return 0;
            int live = 0, cap = low ? k.lowCap : k.cap;
            foreach (var e in enemies) if (e && !e.elite && !e.Champion && !e.Dead && e.Def == k) live++;
            return live < cap ? k.weight : 0;
        }

        Skeleton TakePooled(EnemyDef k) => pooled.TryGetValue(k, out var s) && s.Count > 0 ? s.Pop() : null;

        void ReturnPooled(Skeleton s)
        {
            if (!pooled.TryGetValue(s.Def, out var stack)) pooled.Add(s.Def, stack = new Stack<Skeleton>());
            stack.Push(s);
        }

        void Meet(EnemyDef k) { if (met.Add(k) && k != EnemyKinds.Iskelet) bridge.Event("dusman", k.id); }

        public void EnemyShot(Vector3 from, Vector3 dir, float damage, bool ember = false)
        {
            if (shots.Count >= ShotCap) return;
            GameObject go;
            if (shotPool.Count > 0) go = shotPool.Pop();
            else
            {
                go = new GameObject("Cazı büyüsü"); go.transform.SetParent(transform, false);
                go.AddComponent<MeshFilter>().sharedMesh = soulMesh;
                var r = go.AddComponent<MeshRenderer>();
                r.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off; r.receiveShadows = false;
            }
            if (ember && !emberShotMaterial)
            {
                emberShotMaterial = new Material(toxicMaterial);
                emberShotMaterial.EnableKeyword("_EMISSION");
                emberShotMaterial.SetColor("_BaseColor", new Color(1f, .35f, .05f));
                emberShotMaterial.SetColor("_EmissionColor", new Color(3.5f, 1f, .08f));
            }
            go.GetComponent<MeshRenderer>().sharedMaterial = ember ? emberShotMaterial : toxicMaterial;
            go.transform.position = from + Vector3.up * 1.05f;
            go.transform.rotation = Quaternion.LookRotation(dir);
            go.transform.localScale = new Vector3(.24f, .24f, .48f);
            go.SetActive(true);
            shots.Add(new Shot { go = go, dir = dir, damage = damage, life = 2.2f, ember = ember });
            Sound("roll");
        }

        void UpdateShots(float dt)
        {
            for (int i = shots.Count - 1; i >= 0; i--)
            {
                var s = shots[i]; var t = s.go.transform;
                s.life -= dt; t.position += s.dir * ShotSpeed * dt; t.Rotate(0, 0, 420f * dt);
                var d = Hunter.transform.position - t.position; d.y = 0;
                bool hit = d.sqrMagnitude < ShotRadius * ShotRadius;
                if (hit) { Hunter.Hurt(s.damage, t.position); presentation.Shock(t.position, 1.1f, s.ember ? new Color(1f, .45f, .08f) : new Color(.4f, 1f, .25f)); }
                if (!hit && s.life > 0) continue;
                s.go.SetActive(false); shotPool.Push(s.go); shots.RemoveAt(i);
            }
        }

        public void EmberBlast(Vector3 p, float radius, float damage, bool hurtsPlayer, Skeleton source)
        {
            var ember = new Color(1f, .40f, .08f);
            presentation.Shock(p, radius, ember); Emit(sparks, p + Vector3.up * .8f, low ? 24 : 46);
            cam.Shake(.35f); Sound("agir");
            if (hurtsPlayer && !Hunter.Dead)
            {
                var d = Hunter.transform.position - p; d.y = 0;
                if (d.sqrMagnitude <= radius * radius) Hunter.Hurt(damage, p);
            }
            float splash = 24f + damage * 1.4f;
            foreach (var e in enemies)
            {
                if (!e || e == source || !e.Targetable || (e.transform.position - p).sqrMagnitude > radius * radius) continue;
                e.Hit(splash, p); e.Burn(6f, 2f);
            }
        }

        public void SlamEffect(Vector3 p)
        {
            presentation.Shock(p, 2.2f, new Color(1f, .62f, .30f)); Emit(sparks, p + Vector3.up * .15f, 14);
            cam.Shake(.45f); Sound("agir");
        }
    }
}
