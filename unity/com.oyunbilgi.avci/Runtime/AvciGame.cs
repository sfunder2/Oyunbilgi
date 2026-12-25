// Gölge Avcısı — continuous isometric horde survival.
// Avcı, kamp ateşinin çevresinde mezarlardan çıkan iskelet dalgalarına karşı savaşır.
// Odak dolunca Bilgi Vuruşu bir soru açar: soru, cevap kontrolü ve XP sitedeki sunucudadır.
using System.Collections;
using System.Collections.Generic;
using System.Threading.Tasks;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.Universal;
using UnityEngine.SceneManagement;

namespace Oyunbilgi.Avci
{
    public partial class AvciGame : MonoBehaviour
    {
        [Header("Editörde sahne kurulumu doldurur")]
        public Material litTemplate;
        public Material particleTemplate;
        public Material combatTemplate;
        [Tooltip("Normal haritalı karakter malzemesi. Boşsa litTemplate kullanılır.")]
        public Material characterTemplate;
        public Material snowGroundTemplate;
        public Material groundTemplate, stoneTemplate, barkTemplate;
        public Material skybox;
        [Tooltip("Editörde modellerin klasörü (file://...). Web derlemesinde sitenin /avci/models/ yolu kullanılır.")]
        public string editorModelUrl = "";

        public Hunter Hunter { get; private set; }
        public bool Paused => quizOpen || upgradeOpen || lootOpen || paused || loading || over;
        public const float RunSeconds = 180f;
        const float BossAt = 150f;
        const int DropCap = 75;

        readonly List<Skeleton> enemies = new();
        readonly List<SoulDrop> drops = new();
        readonly List<LootDrop> loot = new();
        sealed class LootDrop { public GameObject go; public GearItem item; public Vector3 floor; }
        GearItem offeredGear;
        int offerSerial;
        bool lootOpen;
        Material rareLoot, epicLoot, legendaryLoot;
        readonly Stack<GameObject> dropPool = new();
        readonly List<SpiritBolt> bolts = new();
        readonly Stack<GameObject> boltPool = new();
        // Ruh kıvılcımı (suikastçı, otomatik) ve büyü mermisi (büyücü, birincil saldırı) aynı havuzu kullanır.
        sealed class SpiritBolt { public GameObject go; public Skeleton target; public int generation; public Vector3 dir; public float damage, nova, life, speed, focus; public bool spell; }
        float boltT;
        sealed class SoulDrop { public GameObject go; public int value; }
        Mesh soulMesh;
        Material soulMaterial, arcaneMaterial;
        LineRenderer stormRing; float stormUntil;
        Models models; OrbitCamera cam; Bridge bridge;
        ParticleSystem sparks, souls, burst;
        LineRenderer playerRing, targetRing;
        CombatPresentation presentation;
        public bool ReducedMotion => cam && cam.ReducedMotion;
        Material particle;
        bool quizOpen, upgradeOpen, paused, loading = true, over, started, buildFailed, bossSpawned, bossDefeated;
        int wave = 1, kills, spawnPending, championsSpawned, championsDefeated, level = 1, essence, nextEssence = RunUpgrades.EssenceFor(1);
        int dressing; bool startQueued; // sınıf modeli inerken "başla" bekletilir
        float spawnT, hudT, elapsed;
        int liveCap;
        bool low;

        async void Start()
        {
            Time.timeScale = 1f;
            Application.targetFrameRate = 60;
            low = Application.isMobilePlatform || Screen.width < 980 || SystemInfo.systemMemorySize < 3000;
            liveCap = low ? 28 : 46;
            bridge = new GameObject(Bridge.ObjectName).AddComponent<Bridge>();
            bridge.QuizDone += OnQuiz;
            bridge.HtmlAction += OnHtml;
            Quality();

            particle = new Material(particleTemplate);
            particle.SetTexture("_BaseMap", SoftDot());
            PickRegion();
            World.Build(transform, litTemplate, particle, skybox, low, Region.snowfall && snowGroundTemplate ? snowGroundTemplate : groundTemplate, stoneTemplate, barkTemplate, Region);
            GroundDetail.Build(transform, combatTemplate, Region, low);
            sparks = Fx("Kıvılcım", new Color(4f, 2.2f, 0.8f), 0.35f, 7f, 0.08f);
            souls = Fx("Ruh", new Color(0.5f, 2.5f, 3.5f), 1.2f, 2f, 0.18f);
            burst = Fx("Bilgi", new Color(4f, 3.2f, 1.2f), 0.8f, 12f, 0.2f);

            var camGo = new GameObject("Kamera"); camGo.tag = "MainCamera";
            var c = camGo.AddComponent<Camera>(); c.fieldOfView = 55f; c.nearClipPlane = 0.1f; c.farClipPlane = 160f;
            camGo.AddComponent<AudioListener>();
            var data = camGo.AddComponent<UniversalAdditionalCameraData>();
            data.renderPostProcessing = true;
            data.antialiasing = low ? AntialiasingMode.FastApproximateAntialiasing : AntialiasingMode.SubpixelMorphologicalAntiAliasing;
            cam = camGo.AddComponent<OrbitCamera>();
            if (!combatTemplate) { loading = false; buildFailed = true; bridge.Event("hata", "Savaş malzemesi eksik; Unity sahnesini yeniden kur."); return; }
            var fx = new GameObject("Savaş sunumu"); fx.transform.SetParent(transform, false);
            presentation = fx.AddComponent<CombatPresentation>(); presentation.Init(combatTemplate, low);

            string url = Application.platform == RuntimePlatform.WebGLPlayer ? Origin() + "/avci/models/" : editorModelUrl;
            models = new Models(url, characterTemplate ? characterTemplate : litTemplate);
            if (!await models.Preload(PlayerClasses.Default.model, EnemyKinds.Iskelet.model, "forge/guardian.glb")) { bridge.Event("hata", "Modeller yüklenemedi."); return; }

            var h = new GameObject("Avcı");
            h.transform.position = new Vector3(0, World.SurfaceHeight(0, -4), -4);
            var model = await models.Spawn(PlayerClasses.Default.model, h.transform);
            Hunter = h.AddComponent<Hunter>();
            Hunter.Init(this, model, cam);
            cam.target = h.transform;
            playerRing = MakeIndicator("Avcı halkası", .045f);
            targetRing = MakeIndicator("Hedef halkası", .07f);
            stormRing = MakeIndicator("Ruh fırtınası", .22f);
            soulMaterial = World.Tint(litTemplate, new Color(.30f,.95f,1f), .7f);
            soulMaterial.EnableKeyword("_EMISSION");
            soulMaterial.SetColor("_EmissionColor", new Color(.13f, 1.1f, 1.4f));
            soulMesh = new Mesh { name = "Ruh cevheri" };
            soulMesh.vertices = new[] { Vector3.up, Vector3.down, Vector3.right, Vector3.forward, Vector3.left, Vector3.back };
            soulMesh.triangles = new[] { 0,3,2,0,4,3,0,5,4,0,2,5,1,2,3,1,3,4,1,4,5,1,5,2 };
            soulMesh.RecalculateNormals(); soulMesh.RecalculateBounds();
            arcaneMaterial = LootMaterial(new Color(.62f,.42f,1f));
            toxicMaterial = LootMaterial(new Color(.32f,1f,.18f));
            bladeMaterial = LootMaterial(new Color(.55f,.85f,1f));
            rareLoot = LootMaterial(new Color(.19f,.60f,.98f));
            epicLoot = LootMaterial(new Color(.60f,.25f,1f));
            legendaryLoot = LootMaterial(new Color(1f,.55f,.08f));

            loading = false;
            if (Application.platform == RuntimePlatform.WebGLPlayer)
            {
                paused = true; Time.timeScale = 0f;
            }
            else BeginMission();
            bridge.Event("surum", "horde-forge-1");
            SendRegion();
            bridge.Event("combat-revision", "9.2");
            // Yeni özellik, protokol aynı kalır: eski sayfa bu olayı yok sayar ve varsayılan sınıfla oynar.
            bridge.Event("siniflar", PlayerClasses.Ids());
            bridge.Ready();
            SendHud(); SendGear();
            _ = LoadKinds();
        }

        static string Origin()
        {
            var u = Application.absoluteURL; int i = u.IndexOf("://");
            if (i < 0) return ""; int j = u.IndexOf('/', i + 3);
            return j < 0 ? u : u.Substring(0, j);
        }

        void Quality()
        {
            if (GraphicsSettings.currentRenderPipeline is UniversalRenderPipelineAsset urp)
            {
                urp.renderScale = low ? 0.8f : 1f;
                urp.shadowDistance = low ? 25f : 45f;
                urp.msaaSampleCount = 1;
            }
        }

        void BeginMission()
        {
            if (started || over || buildFailed) return;
            if (dressing > 0) { startQueued = true; bridge.Event("hazirlaniyor", ""); return; }
            started = true; paused = false; Time.timeScale = 1f;
            Hunter.ClearInput(); spawnT = 0;
            bridge.Event("dalga", "1"); SendHud();
        }

        void Update()
        {
            if (loading || over || buildFailed) return;
            if (World.Fire) World.Fire.intensity = World.FireBase + Mathf.PerlinNoise(Time.time * 6f, 0f) * World.FireFlicker;
            if (started && !Paused)
            {
                float dt = Time.deltaTime;
                elapsed += dt;
                int phase = Mathf.Min(6, 1 + Mathf.FloorToInt(elapsed / 30f));
                if (phase != wave)
                {
                    wave = phase; bridge.Event("dalga", wave.ToString());
                    Hunter.potions = Mathf.Min(4, Hunter.potions + 1);
                }
                if (!bossSpawned && elapsed >= BossAt)
                {
                    bossSpawned = true; spawnPending++; _ = SpawnOne(true);
                }
                int live = spawnPending;
                foreach (var e in enemies) if (e && !e.Dead) live++;
                // Pressure ramps continuously, without waiting for an empty field.
                int target = Mathf.Min(liveCap, 9 + wave * 5);
                if (championsSpawned < ChampionTimes.Length && elapsed >= ChampionTimes[championsSpawned] && live < liveCap && spawnPending < 2)
                {
                    championsSpawned++; spawnPending++; live++; _ = SpawnOne(false, true);
                }
                if ((spawnT -= dt) <= 0 && live < target && spawnPending < 2)
                {
                    spawnT = Mathf.Lerp(.36f, .17f, Mathf.Clamp01(elapsed / RunSeconds));
                    spawnPending++; _ = SpawnOne(false);
                }
                UpdateBolts(dt);
                UpdateShots(dt);
                UpdateSkills(dt);
                UpdateDrops(dt);
                UpdateLoot(dt);
                if (!Paused && essence >= nextEssence) OpenUpgrade();
                if (elapsed >= RunSeconds && bossDefeated && !Paused) Finish(true);
            }
            if ((hudT -= Time.unscaledDeltaTime) <= 0f) { hudT = .1f; SendHud(); }
        }

        static readonly float[] ChampionTimes = { 42f, 87f, 126f };

        async Task SpawnOne(bool elite, bool champion = false)
        {
            GameObject go = null;
            try
            {
                // Spread spawns around the player; avoid instant damage on spawn and
                // use the open arena rather than spawning every enemy in one grave.
                var player = Hunter.transform.position;
                Vector3 near = player;
                float best = -1;
                for (int i = 0; i < 14; i++)
                {
                    var dir = Random.insideUnitCircle.normalized * Random.Range(9.5f, 14f);
                    var flat = Vector2.ClampMagnitude(new Vector2(player.x + dir.x, player.z + dir.y), World.ArenaRadius - .6f);
                    var candidate = new Vector3(flat.x, World.SurfaceHeight(flat.x, flat.y), flat.y);
                    float score = Mathf.Min(11.5f, Vector3.Distance(player, candidate));
                    if (score > best) { best = score; near = candidate; }
                }
                Skeleton sk;
                var kind = elite ? null : champion ? EnemyKinds.Gulyabani : PickKind();
                sk = elite || champion ? null : TakePooled(kind);
                if (sk) go = sk.gameObject;
                else
                {
                    go = new GameObject(elite ? Region.boss.title : champion ? "Güneş Muhafızı" : kind.title);
                    go.transform.SetParent(transform, false);
                    go.transform.position = near;
                    sk = go.AddComponent<Skeleton>();
                    var model = await models.Spawn(elite || champion ? "forge/guardian.glb" : kind.model, go.transform);
                    if (over || buildFailed || !go) { if (go) Destroy(go); return; }
                    InitEnemy(sk, model, elite, kind, champion);
                }
                go.transform.position = near;
                var facing = player - near; facing.y = 0;
                if (facing.sqrMagnitude > .001f) go.transform.rotation = Quaternion.LookRotation(facing);
                enemies.Add(sk); sk.Activate(elapsed); ApplyRegion(sk);
                Emit(souls, near + Vector3.up * .5f, elite ? 24 : 4);
                if (elite) bridge.Event("elit", "");
                else if (champion) bridge.Event("sampiyon", "Güneş Muhafızı");
                else Meet(kind);
            }
            catch (System.Exception e)
            {
                if (go) Destroy(go);
                buildFailed = true; paused = true; Time.timeScale = 0;
                Hunter.ClearInput(); Debug.LogException(e); bridge.Event("hata", "Düşman modeli yüklenemedi. Sayfayı yeniden aç.");
            }
            finally { spawnPending--; }
        }

        public void Recycle(Skeleton s)
        {
            enemies.Remove(s);
            if (s.elite || s.Champion) { Destroy(s.gameObject); return; }
            s.gameObject.SetActive(false); ReturnPooled(s);
        }

        // An independent ranged attack makes kiting useful even between melee swings.
        void UpdateBolts(float dt)
        {
            if (Hunter.Kit.Def.autoBolts && (boltT -= dt) <= 0 && bolts.Count < 5)
            {
                var target = PickTarget(Hunter.transform.position, Vector3.zero, 9f);
                if (target)
                {
                    bolts.Add(new SpiritBolt { go = BoltObject(soulMaterial, new Vector3(.13f,.13f,.45f)), target = target, generation = target.Generation,
                        damage = 11f + Hunter.StormRank * 4f + Hunter.SpiritBonus, speed = 18f, life = 3f, focus = 2f });
                    boltT = Mathf.Max(.65f, 1.45f - Hunter.StormRank * .12f);
                }
            }
            for (int i = bolts.Count - 1; i >= 0; i--)
            {
                var bolt = bolts[i]; var t = bolt.go.transform; var e = bolt.target;
                bolt.life -= dt;
                bool valid = e && e.Targetable && e.Generation == bolt.generation;
                if (!valid && bolt.spell && bolt.life > 0)
                {
                    // Hedefsiz veya hedefi ölmüş büyü düz gider; yolundaki ilk düşmana çarpar.
                    t.position += bolt.dir * bolt.speed * dt;
                    var hit = PickTarget(t.position, Vector3.zero, .9f);
                    if (!hit) continue;
                    bolt.target = e = hit; bolt.generation = hit.Generation; valid = true;
                }
                if (valid)
                {
                    var target = e.transform.position + Vector3.up * .8f;
                    var dir = target - t.position;
                    if (dir.sqrMagnitude > .001f) { t.rotation = Quaternion.LookRotation(dir); bolt.dir = dir.normalized; }
                    t.position = Vector3.MoveTowards(t.position, target, bolt.speed * dt);
                    if ((t.position - target).sqrMagnitude > .22f * .22f) { if (bolt.life > 0) continue; bolt.go.SetActive(false); boltPool.Push(bolt.go); bolts.RemoveAt(i); continue; }
                    bool lucky = bolt.spell && Hunter.RollCrit();
                    float damage = Mathf.Min(e.hp, bolt.damage * (lucky ? Hunter.LuckyCrit : 1f));
                    e.Hit(damage, Hunter.transform.position);
                    if (bolt.spell) ApplyElements(e, damage);
                    Emit(sparks, target, 5); presentation.Impact(e.transform.position, target - Hunter.transform.position, bolt.nova > 0, true); HitFeedback(target + Vector3.up * .5f, damage, bolt.nova > 0 || lucky);
                    Hunter.GainFocus(bolt.focus);
                    if (bolt.nova > 0) Burst(e.transform.position, bolt.damage * .7f, bolt.nova, Hunter.Kit.Def.special, e);
                }
                bolt.go.SetActive(false); boltPool.Push(bolt.go); bolts.RemoveAt(i);
            }
        }

        GameObject BoltObject(Material material, Vector3 scale)
        {
            GameObject go;
            if (boltPool.Count > 0) go = boltPool.Pop();
            else
            {
                go = new GameObject("Ruh kıvılcımı"); go.transform.SetParent(transform, false);
                go.AddComponent<MeshFilter>().sharedMesh = soulMesh;
                var r = go.AddComponent<MeshRenderer>();
                r.shadowCastingMode = ShadowCastingMode.Off; r.receiveShadows = false;
            }
            go.GetComponent<MeshRenderer>().sharedMaterial = material;
            go.transform.position = Hunter.transform.position + Vector3.up * 1.1f;
            go.transform.localScale = scale;
            go.SetActive(true);
            return go;
        }

        // Büyücünün birincil saldırısı. Hedef yoksa nişan yönünde düz gider ve menzil sonunda söner.
        public void FireBolt(Vector3 from, Vector3 aim, Skeleton target, float damage, float nova, float range)
        {
            if (bolts.Count >= 12) return;
            const float speed = 22f;
            var go = BoltObject(arcaneMaterial, nova > 0 ? new Vector3(.26f,.26f,.55f) : new Vector3(.16f,.16f,.5f));
            go.transform.position = from + Vector3.up * 1.2f;
            aim.y = 0; if (aim.sqrMagnitude < .001f) aim = Hunter.transform.forward;
            go.transform.rotation = Quaternion.LookRotation(aim);
            bolts.Add(new SpiritBolt { go = go, target = target, generation = target ? target.Generation : 0, dir = aim.normalized,
                damage = damage, nova = nova, speed = speed, life = range / speed, focus = 5f, spell = true });
        }

        Material LootMaterial(Color color)
        {
            var m = World.Tint(litTemplate, color, .68f);
            m.EnableKeyword("_EMISSION"); m.SetColor("_EmissionColor", color * 1.8f);
            return m;
        }

        void DropGear(Vector3 p, GearItem item)
        {
            if (item == null) return;
            var go = new GameObject("Ganimet: " + item.title);
            go.transform.SetParent(transform, false);
            go.AddComponent<MeshFilter>().sharedMesh = soulMesh;
            var r = go.AddComponent<MeshRenderer>();
            r.sharedMaterial = item.rarity == "legendary" ? legendaryLoot : item.rarity == "epic" ? epicLoot : rareLoot;
            r.shadowCastingMode = ShadowCastingMode.Off; r.receiveShadows = false;
            go.transform.position = p + Vector3.up * .62f;
            go.transform.localScale = new Vector3(.32f, .48f, .32f);
            loot.Add(new LootDrop { go = go, item = item, floor = p });
            var ring = MakeIndicator("Ganimet ışığı", .095f);
            ring.transform.SetParent(go.transform, true);
            DrawRing(ring, p, .82f, ForgeGear.Glow(item));
            bridge.Event("ganimet-dustu", item.title);
            if (item.rarity == "legendary") { presentation.Shock(p, 1.8f, ForgeGear.Glow(item)); Sound("elite-down"); }
        }

        void UpdateLoot(float dt)
        {
            if (Paused) return;
            var target = Hunter.transform.position;
            for (int i = loot.Count - 1; i >= 0; i--)
            {
                var d = loot[i]; var t = d.go.transform;
                t.position = d.floor + Vector3.up * (.58f + .10f * Mathf.Sin(elapsed * 4f));
                t.Rotate(0, 85f * dt, 0);
                if ((d.floor-target).sqrMagnitude > 2.0f * 2.0f) continue;
                loot.RemoveAt(i); Destroy(d.go);
                offeredGear = d.item; lootOpen = true; offerSerial++;
                Hunter.ClearInput(); Time.timeScale = 0f;
                bridge.Event("ganimet", JsonUtility.ToJson(new GearOffer(Hunter.Gear.InSlot(d.item.slot), d.item, offerSerial)));
#if UNITY_EDITOR
                ChooseGear(offerSerial, true);
#endif
                // Only one offer can open per frame. Other drops remain on the ground.
                return;
            }
        }

        void ChooseGear(int serial, bool equip)
        {
            if (!lootOpen || offeredGear == null || serial != offerSerial || over) return;
            if (equip) { Hunter.Equip(offeredGear); Sound("wave"); }
            offeredGear = null; lootOpen = false; Time.timeScale = 1f; Hunter.ClearInput();
            SendGear(); SendHud(); bridge.Event("ganimet-onay", equip ? "1" : "0");
        }

        void SendGear() => bridge.Event("ekipman", JsonUtility.ToJson(Hunter.Gear));

        // Pickups are bounded and reused; missed essence is never lost merely because the cap is reached.
        void DropEssence(Vector3 p, int value)
        {
            if (drops.Count >= DropCap)
            {
                SoulDrop nearest = drops[0]; float dist = float.PositiveInfinity;
                foreach (var d in drops)
                {
                    float n = (d.go.transform.position - p).sqrMagnitude;
                    if (n < dist) { nearest = d; dist = n; }
                }
                nearest.value += value; nearest.go.transform.localScale = Vector3.one * .28f;
                return;
            }
            GameObject go;
            if (dropPool.Count > 0) go = dropPool.Pop();
            else
            {
                go = new GameObject("Ruh cevheri"); go.transform.SetParent(transform, false);
                go.AddComponent<MeshFilter>().sharedMesh = soulMesh;
                var r = go.AddComponent<MeshRenderer>(); r.sharedMaterial = soulMaterial;
                r.shadowCastingMode = ShadowCastingMode.Off; r.receiveShadows = false;
            }
            go.transform.position = p + Vector3.up * .32f;
            go.transform.localScale = Vector3.one * (value > 1 ? .28f : .19f); go.SetActive(true);
            drops.Add(new SoulDrop { go = go, value = value });
        }

        void UpdateDrops(float dt)
        {
            var target = Hunter.transform.position + Vector3.up * .35f;
            for (int i = drops.Count - 1; i >= 0; i--)
            {
                var d = drops[i]; var t = d.go.transform;
                float dist = (t.position - target).sqrMagnitude;
                if (dist < Hunter.PickupRadius * Hunter.PickupRadius) t.position = Vector3.MoveTowards(t.position, target, 14f * dt);
                t.Rotate(0, 110f * dt, 0);
                if ((t.position - target).sqrMagnitude > .65f * .65f) continue;
                essence += d.value; d.go.SetActive(false); dropPool.Push(d.go); drops.RemoveAt(i);
            }
        }

        // ---- Savaş ----
        // Choose the nearest eligible enemy; optional direction biases manual targeting.
        public Skeleton PickTarget(Vector3 p, Vector3 preferred, float range)
        {
            Skeleton best = null; float bestScore = float.PositiveInfinity;
            bool directed = preferred.sqrMagnitude > .05f;
            foreach (var e in enemies)
            {
                if (!e || !e.Targetable) continue;
                var delta = e.transform.position - p; delta.y = 0;
                float d = delta.magnitude;
                if (d > range) continue;
                float dot = directed && d > .01f ? Vector3.Dot(preferred.normalized, delta.normalized) : 1f;
                if (directed && dot < -.20f) continue;
                float score = d + (1f - dot) * 2.1f;
                if (score < bestScore) { bestScore = score; best = e; }
            }
            return best;
        }

        public Vector3 Separation(Skeleton me)
        {
            var push = Vector3.zero;
            foreach (var e in enemies)
            {
                if (!e || e == me || !e.Targetable) continue;
                var d = me.transform.position - e.transform.position; d.y = 0; float sq = d.sqrMagnitude;
                float gap = me.Radius + e.Radius;
                if (sq < gap * gap && sq > .00001f) { float m = Mathf.Sqrt(sq); push += d / m * (gap - m) * 4f; }
            }
            return Vector3.ClampMagnitude(push, 3.8f);
        }

        public void PlayerStrike(Vector3 pos, Vector3 fwd, float mult, float reach, int combo)
        {
            bool heavy = CombatRules.IsHeavy(combo), any = false, anyCrit = false; int visibleHits = 0;
            presentation.Slash(pos, fwd, reach, combo, Upgrades.LastElement.Length > 0 ? Upgrades.LastElement : Hunter.Gear.weapon.id);
            foreach (var e in enemies)
            {
                if (!e || !e.Targetable) continue;
                var d = e.transform.position - pos; d.y = 0;
                if (!CombatRules.InSector(fwd, d, reach + e.Radius - EnemyKinds.Iskelet.radius, CombatRules.BladeHalfAngle(combo))) continue;
                float crit = Hunter.Kit.CritMultiplier(Hunter, e, pos);
                bool lucky = Hunter.RollCrit(); if (lucky) crit *= Hunter.LuckyCrit;
                float damage = Mathf.Min(e.hp, (Hunter.BladeDamage + Random.Range(0f, 4f)) * mult * crit);
                bool strong = heavy || crit > 1f;
                e.Hit(damage, pos, strong); any = true;
                Hunter.Kit.OnHit(Hunter, e); ApplyElements(e, damage);
                anyCrit |= crit > 1f;
                Emit(sparks, e.transform.position + Vector3.up * 1.1f, strong ? 12 : 6);
                if (visibleHits++ < 8)
                {
                    presentation.Impact(e.transform.position, d, strong);
                    HitFeedback(e.transform.position + Vector3.up * 1.6f, damage, strong);
                }
            }
            if (any)
            {
                Hunter.GainFocus(7f * mult);
                bool forceful = heavy || anyCrit;
                Hunter.ImpactPose(forceful);
                cam.Impact(fwd, forceful ? .56f : .25f);
                if (forceful) presentation.Shock(pos + fwd.normalized * Mathf.Min(reach * .6f, 2.2f), Mathf.Min(1.5f, reach * .45f), new Color(1f,.62f,.20f));
                Sound(forceful ? "agir" : "hit");
                bridge.Event("kombo", (combo > 3 ? combo - 3 : combo).ToString());
                if (anyCrit) bridge.Event("kritik", "");
            }
        }

        void HitFeedback(Vector3 world, float damage, bool heavy)
        {
            var p = cam.Viewport(world);
            if (p.z <= 0 || p.x < 0 || p.x > 1 || p.y < 0 || p.y > 1) return;
            bridge.Event("hasar", System.FormattableString.Invariant(
                $"{{\"x\":{p.x:0.###},\"y\":{p.y:0.###},\"amount\":{Mathf.RoundToInt(damage)},\"heavy\":{(heavy ? "true" : "false")}}}"));
        }

        public void Telegraph(Skeleton s) => Sound("telegraph");
        public void DashEffect(Vector3 p, Vector3 direction) => presentation.Dash(p, direction);

        public void Killed(Skeleton s)
        {
            kills++;
            presentation.Death(s.transform.position, s.Radius, Region.scenery == RegionScenery.EmberValley ? new Color(1f,.45f,.10f) : new Color(.28f,.85f,1f));
            DropEssence(s.transform.position, s.Essence);
            DropGear(s.transform.position, ForgeGear.DropAt(kills));
            Emit(souls, s.transform.position + Vector3.up, s.elite ? 28 : 6);
            if (s.Champion)
            {
                championsDefeated++;
                DropGear(s.transform.position, ForgeGear.ChampionDrop(championsDefeated));
                bridge.Event("sampiyon-yenildi", championsDefeated.ToString());
                presentation.Shock(s.transform.position, 2.4f, new Color(1f,.66f,.18f));
            }
            if (s.elite) { bossDefeated = true; Hunter.hp = Mathf.Min(Hunter.maxHp, Hunter.hp + 25); bridge.Event("elit-yenildi", ""); presentation.Shock(s.transform.position, 3.5f, new Color(1f,.54f,.18f)); Sound("elite-down"); }
            else Sound("kill");
        }

        public void OnPlayerHurt(float dmg) { cam.Shake(.65f); Sound("hurt"); bridge.Event("yara", Mathf.RoundToInt(dmg).ToString()); }

        public void OnPlayerDied() => Finish(false);

        void Finish(bool success)
        {
            if (over) return;
            over = true; Time.timeScale = 1f; Hunter.ClearInput();
            SendHud();
            bridge.Event("bitti", $"{{\"wave\":{wave},\"kills\":{kills},\"level\":{level},\"seconds\":{Mathf.RoundToInt(elapsed)},\"success\":{(success ? "true" : "false")},\"cls\":\"{Hunter.Kit.Def.id}\"}}");
        }

        // ---- Bilgi Vuruşu ----
        public void TryBilgiVurusu()
        {
            if (Paused || over || Hunter.Dead) return;
            if (Hunter.focus < 100f) { bridge.Event("odak-az", ""); return; }
            quizOpen = true; Hunter.ClearInput(); Time.timeScale = 0f;
            bridge.Ask(bossSpawned && !bossDefeated ? "boss" : "savas");
        }

        void OnQuiz(bool correct, float speed)
        {
            if (!quizOpen || over) return;
            quizOpen = false; Time.timeScale = 1f;
            Hunter.focus = 0f;
            if (!correct) { Sound("fail"); return; }
            Hunter.Cast();
            StartCoroutine(Shockwave(60f + 50f * speed));
        }

        IEnumerator Shockwave(float dmg)
        {
            yield return new WaitForSeconds(0.35f);
            if (over || Hunter.Dead) yield break;
            var p = Hunter.transform.position;
            Emit(burst, p + Vector3.up * 0.5f, 120);
            presentation.Shock(p, 7f, new Color(1f,.72f,.24f));
            cam.Shake(.65f); Sound("crit");
            foreach (var e in enemies)
                if (e && e.Targetable && (e.transform.position - p).magnitude < 7f)
                {
                    float applied = Mathf.Min(e.hp, dmg); e.Hit(applied, p);
                    HitFeedback(e.transform.position + Vector3.up * 1.6f, applied, true);
                }
        }

        // Sınıfın özel yeteneği (fırtına / deprem darbesi / buz novası): aynı alan hasarı, sınıf rengi.
        public void Storm(Vector3 p, float damage, float radius) => Burst(p, damage, radius, Hunter.Kit.Def.special);

        // Savaşçının kalkanla karşıladığı ilk darbeden sonra verdiği karşılık.
        public void Riposte(Vector3 p, float damage, float radius)
        {
            Burst(p, damage, radius, new Color(1f, .72f, .30f));
            cam.Impact(Hunter.transform.forward, .3f);
            bridge.Event("karsi-saldiri", "");
        }

        public void Burst(Vector3 p, float damage, float radius, Color color, Skeleton skip = null)
        {
            if (Paused) return;
            DrawRing(stormRing, p, radius, new Color(color.r, color.g, color.b, .95f));
            presentation.Shock(p, radius, color);
            stormUntil = Time.unscaledTime + .24f;
            Emit(burst, p + Vector3.up * .6f, 35);
            int hit = 0;
            foreach (var e in enemies)
            {
                if (!e || e == skip || !e.Targetable || (e.transform.position - p).sqrMagnitude > radius * radius) continue;
                float applied = Mathf.Min(e.hp, damage);
                e.Hit(applied, p); if (hit++ < 8) HitFeedback(e.transform.position + Vector3.up * 1.2f, applied, false);
            }
            if (hit > 0) Sound("crit");
        }

        void OnHtml(string a)
        {
            if (a.StartsWith("ganimet|"))
            {
                var parts = a.Split('|');
                if (parts.Length == 3 && int.TryParse(parts[1], out int serial) && (parts[2] == "equip" || parts[2] == "leave"))
                    ChooseGear(serial, parts[2] == "equip");
                return;
            }
            if (a.StartsWith("sinif|"))
            {
                // Sınıf yalnızca koşu başlamadan değişir; bilinmeyen kimlik yok sayılır.
                var def = PlayerClasses.Find(a.Substring(6));
                if (def != null && Hunter && !started && !over)
                {
                    Hunter.SetClass(def); _ = DressHero(def);
                    bridge.Event("sinif", def.id); SendHud();
                }
                return;
            }
            if (a.StartsWith("gelisim|"))
            {
                if (int.TryParse(a.Substring(8), out int option)) ChooseUpgrade(option);
                return;
            }
            switch (a)
            {
                case "basla": BeginMission(); break;
                case "bilgi": TryBilgiVurusu(); break;
                case "durdur": if (!quizOpen && !upgradeOpen && !lootOpen && started && !over) { Hunter.ClearInput(); paused = true; Time.timeScale = 0f; } break;
                case "devam": if (!quizOpen && !upgradeOpen && !lootOpen && started && !over) { paused = false; Time.timeScale = 1f; } break;
                case "az-hareket": if (cam) cam.ReducedMotion = true; if (presentation) presentation.ReducedMotion = true; break;
                case "yeniden": Time.timeScale = 1f; SceneManager.LoadScene(SceneManager.GetActiveScene().buildIndex); break;
                default: Hunter?.HtmlAction(a); break;
            }
        }

        // Seçilen sınıfın modeli yalnızca seçilince iner. İnmezse koşu mevcut modelle sürer.
        async Task DressHero(ClassDef def)
        {
            dressing++;
            GameObject model = null;
            try
            {
                if (await models.Preload(def.model) && Hunter && Hunter.Kit.Def == def)
                    model = await models.Spawn(def.model, Hunter.transform);
                if (model && Hunter.Kit.Def == def) { Hunter.Dress(model); model = null; }
            }
            catch (System.Exception e) { Debug.LogWarning("Sınıf modeli yüklenemedi: " + def.id + " " + e.Message); }
            finally
            {
                if (model) Destroy(model);
                if (--dressing == 0 && startQueued) { startQueued = false; BeginMission(); }
            }
        }

        void SendHud()
        {
            if (Hunter == null) return;
            int alive = spawnPending, bossHp = 0, bossMax = 0;
            foreach (var e in enemies)
            {
                if (!e || e.Dead) continue;
                alive++;
                if (e.elite) { bossHp = Mathf.CeilToInt(e.hp); bossMax = Mathf.CeilToInt(e.maxHp); }
            }
            bridge.Hud(System.FormattableString.Invariant($"{{\"hp\":{Mathf.CeilToInt(Hunter.hp)},\"maxHp\":{Mathf.RoundToInt(Hunter.maxHp)},\"focus\":{Mathf.FloorToInt(Hunter.focus)},\"potions\":{Hunter.potions},\"wave\":{wave},\"kills\":{kills},\"left\":{alive},\"level\":{level},\"essence\":{essence},\"nextEssence\":{nextEssence},\"seconds\":{Mathf.FloorToInt(elapsed)},\"duration\":{RunSeconds},\"bossHp\":{bossHp},\"bossMax\":{bossMax},\"bossDefeated\":{(bossDefeated ? "true" : "false")},\"dodge\":{Hunter.DodgeCooldown:0.##},\"mana\":{Mathf.FloorToInt(Hunter.mana)},\"maxMana\":{Mathf.RoundToInt(Hunter.maxMana)},\"cls\":\"{Hunter.Kit.Def.id}\"}}"));
        }

        // Lightweight, reusable world-space indicators. No physics colliders or per-hit GameObjects.
        public LineRenderer MakeIndicator(string label, float width)
        {
            var go = new GameObject(label); go.transform.SetParent(transform, false);
            var line = go.AddComponent<LineRenderer>();
            line.sharedMaterial = particleTemplate; line.useWorldSpace = true;
            line.widthMultiplier = width; line.positionCount = 32;
            line.numCapVertices = 2; line.shadowCastingMode = ShadowCastingMode.Off;
            line.receiveShadows = false; line.enabled = false;
            return line;
        }

        public void DrawRing(LineRenderer line, Vector3 center, float radius, Color color)
        {
            if (!line) return;
            line.loop = true; line.startColor = line.endColor = color; line.enabled = true;
            for (int i = 0; i < line.positionCount; i++)
            {
                float angle = i / (float)line.positionCount * Mathf.PI * 2f;
                float x = center.x + Mathf.Cos(angle) * radius, z = center.z + Mathf.Sin(angle) * radius;
                line.SetPosition(i, new Vector3(x, World.SurfaceHeight(x, z) + .07f, z));
            }
        }

        void LateUpdate()
        {
            if (loading || !Hunter) return;
            if (World.HeroLight) World.HeroLight.transform.position = Hunter.transform.position + new Vector3(-1.6f, 4.2f, -1.6f);
            if (presentation) presentation.RenderFrame(Hunter, enemies, Time.unscaledDeltaTime);
            if (stormRing && Time.unscaledTime >= stormUntil) stormRing.enabled = false;
            if (over || Hunter.Dead)
            {
                playerRing.enabled = false; targetRing.enabled = false; return;
            }
            var ring = Hunter.Kit.Def.ring;
            DrawRing(playerRing, Hunter.transform.position, .62f, new Color(ring.r, ring.g, ring.b, .65f));
            var target = PickTarget(Hunter.transform.position, Vector3.zero, Hunter.Kit.TargetRange(Hunter) + .2f);
            if (target) DrawRing(targetRing, target.transform.position, target.elite ? .85f : .55f, new Color(1f,.64f,.26f,.75f));
            else targetRing.enabled = false;
        }

        // Ses sayfada çalınır (Web Audio): Unity ses dosyası taşımaz.
        public void Sound(string name) => bridge.Event("ses", name);

        // ---- Efektler ----
        ParticleSystem Fx(string name, Color color, float life, float speed, float size)
        {
            var ps = World.Particles(transform, name, particle, color, 400);
            var main = ps.main; main.startLifetime = new ParticleSystem.MinMaxCurve(life * 0.5f, life); main.startSpeed = new ParticleSystem.MinMaxCurve(speed * 0.4f, speed);
            main.startSize = new ParticleSystem.MinMaxCurve(size * 0.5f, size); main.gravityModifier = name == "Ruh" ? -0.3f : 0.6f;
            var sh = ps.shape; sh.shapeType = ParticleSystemShapeType.Sphere; sh.radius = 0.2f;
            var sz = ps.sizeOverLifetime; sz.enabled = true; sz.size = new ParticleSystem.MinMaxCurve(1f, AnimationCurve.Linear(0, 1, 1, 0));
            ps.Play();
            return ps;
        }

        static void Emit(ParticleSystem ps, Vector3 at, int count)
        {
            ps.transform.position = at; ps.Emit(count);
        }

        static Texture2D SoftDot()
        {
            const int s = 64; var t = new Texture2D(s, s, TextureFormat.RGBA32, false) { wrapMode = TextureWrapMode.Clamp };
            var px = new Color[s * s];
            for (int y = 0; y < s; y++) for (int x = 0; x < s; x++)
                {
                    float d = Vector2.Distance(new Vector2(x, y), new Vector2(s / 2f, s / 2f)) / (s / 2f);
                    float a = Mathf.Clamp01(1f - d); a *= a;
                    px[y * s + x] = new Color(1, 1, 1, a);
                }
            t.SetPixels(px); t.Apply();
            return t;
        }
    }
}
