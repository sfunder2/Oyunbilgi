// Bölge ve bölge sonu canavarı bağlantıları. AvciGame.cs'te yalnızca birkaç çağrı noktası var;
// bölge seçimi, düşman görünümü, boss betiği ve köprü olayları bu dosyada tutulur.
using System.Collections.Generic;
using UnityEngine;

namespace Oyunbilgi.Avci
{
    public partial class AvciGame
    {
        [Tooltip("Editörde oynatılan bölge (mezarlik, donmus-orman). Web derlemesinde adres satırındaki ?bolge= kullanılır.")]
        public string editorRegion = Regions.DefaultId;

        public RegionDef Region { get; private set; } = Regions.Cemetery;
        readonly Dictionary<Material, Material> enemySkins = new(), bossSkins = new(), championSkins = new();
        readonly Dictionary<EnemyDef, Dictionary<Material, Material>> kindSkins = new();
        static readonly int BaseColorId = Shader.PropertyToID("_BaseColor");
        static readonly int EmissionId = Shader.PropertyToID("_EmissionColor");

        [System.Serializable]
        struct RegionInfo { public string id, title, subtitle, boss, bossEpithet; public bool scripted; }

        void PickRegion()
        {
            string id = Application.platform == RuntimePlatform.WebGLPlayer ? Regions.IdFromUrl(Application.absoluteURL) : editorRegion;
            Region = Regions.Find(id);
        }

        void SendRegion()
        {
            var b = Region.boss;
            bridge.Event("bolge", JsonUtility.ToJson(new RegionInfo
            {
                id = Region.id, title = Region.title, subtitle = Region.subtitle,
                boss = b.title, bossEpithet = b.epithet, scripted = b.Scripted
            }));
        }

        // Region enemies reuse the Forge rigs with a region skin: one cached material clone per
        // source material, shared by every pooled enemy. HitTint then reads the skinned colours.
        void InitEnemy(Skeleton sk, GameObject model, bool elite, EnemyDef kind, bool champion = false)
        {
            var boss = Region.boss;
            if (elite) Skin(model, bossSkins, boss.tint, boss.emission);
            else if (champion) Skin(model, championSkins, new Color(1.35f, .91f, .48f), new Color(.25f, .095f, .015f));
            else if (kind != null && kind.tint != Color.white)
            {
                if (!kindSkins.TryGetValue(kind, out var cache)) kindSkins.Add(kind, cache = new Dictionary<Material, Material>());
                Skin(model, cache, kind.tint, kind.emission);
            }
            else Skin(model, enemySkins, Region.enemyTint, Region.enemyEmission);
            sk.Init(this, model, elite, kind, champion);
            if (elite && boss.Scripted) model.transform.localScale = Vector3.one * boss.scale;
        }

        void Skin(GameObject model, Dictionary<Material, Material> cache, Color tint, Color emission)
        {
            if (tint == Color.white && emission == Color.black) return;
            foreach (var r in model.GetComponentsInChildren<Renderer>(true))
            {
                var materials = r.sharedMaterials; bool changed = false;
                for (int i = 0; i < materials.Length; i++)
                {
                    var source = materials[i];
                    if (!source || !source.HasProperty(BaseColorId)) continue;
                    if (!cache.TryGetValue(source, out var skin))
                    {
                        skin = new Material(source) { name = source.name + " / " + Region.id };
                        skin.SetColor(BaseColorId, source.GetColor(BaseColorId) * tint);
                        if (skin.HasProperty(EmissionId))
                        {
                            skin.EnableKeyword("_EMISSION");
                            skin.SetColor(EmissionId, source.GetColor(EmissionId) + emission);
                        }
                        cache.Add(source, skin);
                    }
                    materials[i] = skin; changed = true;
                }
                if (changed) r.sharedMaterials = materials;
            }
        }

        // Called right after Skeleton.Activate: region pressure and the scripted boss.
        void ApplyRegion(Skeleton sk)
        {
            if (sk.elite)
            {
                var boss = Region.boss;
                if (!boss.Scripted) return; // legacy elite keeps its tuned values
                sk.maxHp = sk.hp = boss.hp; sk.damage = boss.damage; sk.speed = boss.speed;
                var brain = sk.GetComponent<BossBrain>();
                if (!brain) brain = sk.gameObject.AddComponent<BossBrain>();
                brain.enabled = true; brain.Init(this, sk, boss);
                return;
            }
            sk.maxHp = sk.hp = sk.maxHp * Region.enemyHp;
            sk.damage *= Region.enemyDamage;
            sk.speed *= Region.enemySpeed;
        }

        public void BossTelegraph(BossDef boss, string title)
        {
            Sound("telegraph");
            bridge.Event("boss-yetenek", title);
        }

        public void BossPhase(BossBrain brain, BossDef boss, int phase)
        {
            bridge.Event("boss-faz", phase.ToString());
            presentation.Shock(brain.transform.position, 4.5f, boss.attackColor);
            cam.Shake(.5f); Sound("elite-down");
            int adds = Mathf.Min(boss.phaseTwoAdds, Mathf.Max(0, liveCap - enemies.Count));
            for (int i = 0; i < adds; i++) { spawnPending++; _ = SpawnOne(false); }
        }

        public void BossBlast(Vector3 center, float inner, float outer)
        {
            var color = Region.boss.attackColor;
            presentation.Shock(center, outer, color);
            Emit(burst, center + Vector3.up * .4f, inner > 0f ? 40 : Mathf.RoundToInt(10 + outer * 5));
            cam.Shake(outer > 3f ? .4f : .18f);
            Sound("crit");
        }
    }
}
