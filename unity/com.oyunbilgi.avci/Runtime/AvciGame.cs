// Gölge Avcısı 2.0 • first mobile-first isometric mission.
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
    public class AvciGame : MonoBehaviour
    {
        [Header("Editörde sahne kurulumu doldurur")]
        public Material litTemplate;
        public Material particleTemplate;
        public Material groundTemplate, stoneTemplate, barkTemplate;
        public Material skybox;
        [Tooltip("Editörde modellerin klasörü (file://...). Web derlemesinde sitenin /avci/models/ yolu kullanılır.")]
        public string editorModelUrl = "";

        public Hunter Hunter { get; private set; }
        public bool Paused => quizOpen || paused || loading || over;
        public const int FinalWave = 3;

        readonly List<Skeleton> enemies = new();
        Models models; OrbitCamera cam; Bridge bridge;
        ParticleSystem sparks, souls, burst;
        LineRenderer playerRing, targetRing, slash;
        float slashUntil;
        Material particle;
        bool quizOpen, paused, loading = true, over, started, waveTransition, buildFailed;
        int wave, kills, toSpawn, spawnPending, seals;
        float spawnT, hudT, hitstop, startTime;
        bool low;

        async void Start()
        {
            Time.timeScale = 1f;
            Application.targetFrameRate = 60;
            low = Application.isMobilePlatform || Screen.width < 980 || SystemInfo.systemMemorySize < 3000;
            bridge = new GameObject(Bridge.ObjectName).AddComponent<Bridge>();
            bridge.QuizDone += OnQuiz;
            bridge.HtmlAction += OnHtml;
            Quality();

            particle = new Material(particleTemplate);
            particle.SetTexture("_BaseMap", SoftDot());
            World.Build(transform, litTemplate, particle, skybox, low, groundTemplate, stoneTemplate, barkTemplate);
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

            string url = Application.platform == RuntimePlatform.WebGLPlayer ? Origin() + "/avci/models/" : editorModelUrl;
            models = new Models(url, litTemplate);
            if (!await models.Preload("avci.glb", "iskelet.glb", "iskelet-savasci.glb")) { bridge.Event("hata", "Modeller yüklenemedi."); return; }

            var h = new GameObject("Avcı");
            h.transform.position = new Vector3(0, World.Height(0, -4), -4);
            var model = await models.Spawn("avci.glb", h.transform, "1H_Crossbow", "2H_Crossbow", "Throwable");
            Hunter = h.AddComponent<Hunter>();
            Hunter.Init(this, model, cam);
            cam.target = h.transform;
            playerRing = MakeIndicator("Avcı halkası", .045f);
            targetRing = MakeIndicator("Hedef halkası", .07f);
            slash = MakeIndicator("Bıçak yayı", .18f);

            loading = false;
            if (Application.platform == RuntimePlatform.WebGLPlayer)
            {
                paused = true; Time.timeScale = 0f;
            }
            else BeginMission();
            bridge.Event("surum", "isometric-arpg-1");
            bridge.Ready();
            SendHud();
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
            started = true; paused = false; Time.timeScale = 1f; startTime = Time.time;
            Hunter.ClearInput(); NextWave();
        }

        void Update()
        {
            if (loading || over || buildFailed) return;
            if (World.Fire) World.Fire.intensity = 5.5f + Mathf.PerlinNoise(Time.time * 6f, 0f) * 2.5f;
            if (hitstop > 0f && !quizOpen && !paused)
            {
                hitstop -= Time.unscaledDeltaTime;
                Time.timeScale = hitstop > 0f ? .12f : 1f;
            }
            if (started && !Paused && !waveTransition)
            {
                if (toSpawn > 0 && (spawnT -= Time.deltaTime) <= 0f)
                {
                    bool elite = wave == FinalWave && toSpawn == 1;
                    toSpawn--; spawnT = .80f; spawnPending++; _ = SpawnOne(elite);
                }
                else if (toSpawn == 0 && spawnPending == 0 && enemies.TrueForAll(e => !e || e.Dead))
                {
                    waveTransition = true; StartCoroutine(WaveCleared());
                }
            }
            if ((hudT -= Time.unscaledDeltaTime) <= 0f) { hudT = .1f; SendHud(); }
        }

        IEnumerator WaveCleared()
        {
            seals = wave; Hunter.hp = Mathf.Min(Hunter.maxHp, Hunter.hp + 12);
            Hunter.Cheer(); bridge.Event("dalga", wave.ToString()); Sound("wave"); SendHud();
            if (wave == FinalWave) { Finish(true); yield break; }
            yield return new WaitForSeconds(1.65f);
            if (over || buildFailed) yield break;
            enemies.RemoveAll(e => !e || e.Dead);
            NextWave();
        }

        void NextWave()
        {
            wave++; toSpawn = 2 + wave; spawnT = .35f; waveTransition = false;
            if (wave > 1) Hunter.potions = Mathf.Min(5, Hunter.potions + 1);
            bridge.Event("hedef", wave.ToString()); SendHud();
        }

        async Task SpawnOne(bool elite)
        {
            GameObject go = null;
            try
            {
                var spots = World.Graves;
                // Prefer nearby, visible graves so the player engages promptly; still spawn outside melee range.
                var near = spots[Random.Range(0, spots.Count)];
                float Score(Vector3 p) => Mathf.Abs(Vector3.Distance(p, Hunter.transform.position) - 7.5f);
                for (int i = 0; i < 5; i++)
                {
                    var s = spots[Random.Range(0, spots.Count)];
                    if (Score(s) < Score(near)) near = s;
                }
                go = new GameObject(elite ? "Mezarlığın Muhafızı" : "İskelet");
                go.transform.position = new Vector3(near.x, World.Height(near.x, near.z), near.z);
                go.transform.rotation = Quaternion.LookRotation(-near.normalized);
                var sk = go.AddComponent<Skeleton>(); enemies.Add(sk);
                var model = await models.Spawn(elite ? "iskelet-savasci.glb" : "iskelet.glb", go.transform);
                if (over || buildFailed || !go) { if (go) Destroy(go); return; }
                sk.Init(this, model, elite);
                if (elite) bridge.Event("elit", "");
            }
            catch (System.Exception e)
            {
                if (go) Destroy(go);
                buildFailed = true; paused = true; Time.timeScale = 0;
                Hunter.ClearInput(); Debug.LogException(e); bridge.Event("hata", "Düşman modeli yüklenemedi. Sayfayı yeniden aç.");
            }
            finally { spawnPending--; }
        }

        // ---- Savaş ----
        // Stick direction selects a nearby enemy; a neutral stick selects the closest target.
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
                var d = me.transform.position - e.transform.position; d.y = 0; float m = d.magnitude;
                if (m < 1.2f && m > 0.001f) push += d / m * (1.2f - m) * 3f;
            }
            return push;
        }

        public void PlayerStrike(Vector3 pos, Vector3 fwd, float mult, float reach, int combo)
        {
            bool heavy = combo == 3, any = false;
            DrawSlash(pos, fwd, reach, heavy);
            foreach (var e in enemies.ToArray())
            {
                if (!e || !e.Targetable) continue;
                var d = e.transform.position - pos; d.y = 0;
                if (d.magnitude > reach + (e.elite ? .4f : 0f) || Vector3.Angle(fwd, d) > 75f) continue;
                float damage = Mathf.Min(e.hp, (18f + Random.Range(0f, 5f)) * mult);
                e.Hit(damage, pos); any = true;
                Emit(sparks, e.transform.position + Vector3.up * 1.1f, heavy ? 28 : 15);
                HitFeedback(e.transform.position + Vector3.up * 1.6f, damage, heavy);
            }
            if (any)
            {
                Hunter.focus = Mathf.Min(100f, Hunter.focus + 13f * mult);
                hitstop = heavy ? .085f : .055f;
                Time.timeScale = .12f;
                cam.Shake(heavy ? .9f : .42f);
                Sound(heavy ? "agir" : "hit");
                bridge.Event("kombo", combo.ToString());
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

        public void Killed(Skeleton s)
        {
            kills++;
            Emit(souls, s.transform.position + Vector3.up, s.elite ? 40 : 18);
            if (s.elite) { Hunter.hp = Mathf.Min(Hunter.maxHp, Hunter.hp + 25); bridge.Event("elit-yenildi", ""); }
        }

        public void OnPlayerHurt(float dmg) { cam.Shake(.65f); Sound("hurt"); bridge.Event("yara", Mathf.RoundToInt(dmg).ToString()); }

        public void OnPlayerDied() => Finish(false);

        void Finish(bool success)
        {
            if (over) return;
            over = true; hitstop = 0; Time.timeScale = 1f; Hunter.ClearInput();
            SendHud();
            bridge.Event("bitti", $"{{\"wave\":{wave},\"kills\":{kills},\"seals\":{seals},\"seconds\":{Mathf.RoundToInt(Time.time - startTime)},\"success\":{(success ? "true" : "false")}}}");
        }

        // ---- Bilgi Vuruşu ----
        public void TryBilgiVurusu()
        {
            if (Paused || over || Hunter.Dead) return;
            if (Hunter.focus < 100f) { bridge.Event("odak-az", ""); return; }
            quizOpen = true; hitstop = 0; Hunter.ClearInput(); Time.timeScale = 0f;
            bridge.Ask(wave % 3 == 0 ? "boss" : "savas");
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
            cam.Shake(1f); Sound("crit");
            foreach (var e in enemies.ToArray())
                if (e && e.Targetable && (e.transform.position - p).magnitude < 7f)
                {
                    float applied = Mathf.Min(e.hp, dmg); e.Hit(applied, p);
                    HitFeedback(e.transform.position + Vector3.up * 1.6f, applied, true);
                }
        }

        void OnHtml(string a)
        {
            switch (a)
            {
                case "basla": BeginMission(); break;
                case "bilgi": TryBilgiVurusu(); break;
                case "durdur": if (!quizOpen && started && !over) { Hunter.ClearInput(); paused = true; hitstop = 0; Time.timeScale = 0f; } break;
                case "devam": if (!quizOpen && started && !over) { paused = false; Time.timeScale = 1f; } break;
                case "az-hareket": if (cam) cam.ReducedMotion = true; break;
                case "yeniden": Time.timeScale = 1f; SceneManager.LoadScene(SceneManager.GetActiveScene().buildIndex); break;
                default: Hunter?.HtmlAction(a); break;
            }
        }

        void SendHud()
        {
            if (Hunter == null) return;
            int alive = toSpawn, bossHp = 0, bossMax = 0;
            foreach (var e in enemies)
            {
                if (!e || e.Dead) continue;
                alive++;
                if (e.elite) { bossHp = Mathf.CeilToInt(e.hp); bossMax = Mathf.CeilToInt(e.maxHp); }
            }
            bridge.Hud(System.FormattableString.Invariant($"{{\"hp\":{Mathf.CeilToInt(Hunter.hp)},\"maxHp\":{Mathf.RoundToInt(Hunter.maxHp)},\"focus\":{Mathf.FloorToInt(Hunter.focus)},\"potions\":{Hunter.potions},\"wave\":{wave},\"kills\":{kills},\"left\":{alive},\"seals\":{seals},\"total\":{FinalWave},\"bossHp\":{bossHp},\"bossMax\":{bossMax},\"dodge\":{Hunter.DodgeCooldown:0.##}}}"));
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
                line.SetPosition(i, new Vector3(x, World.Height(x, z) + .07f, z));
            }
        }

        void DrawSlash(Vector3 pos, Vector3 fwd, float reach, bool heavy)
        {
            slash.loop = false; slash.widthMultiplier = heavy ? .24f : .16f;
            var color = heavy ? new Color(1f,.57f,.16f,1f) : new Color(.95f,.86f,.55f,1f);
            slash.startColor = color; slash.endColor = new Color(color.r,color.g,color.b,.12f);
            for (int i = 0; i < slash.positionCount; i++)
            {
                float a = Mathf.Lerp(-72f, 72f, i / (float)(slash.positionCount - 1));
                var dir = Quaternion.AngleAxis(a, Vector3.up) * fwd;
                slash.SetPosition(i, pos + dir * reach * .83f + Vector3.up * .95f);
            }
            slash.enabled = true; slashUntil = Time.unscaledTime + (heavy ? .22f : .14f);
        }

        void LateUpdate()
        {
            if (loading || !Hunter) return;
            if (slash && Time.unscaledTime >= slashUntil) slash.enabled = false;
            if (over || Hunter.Dead)
            {
                playerRing.enabled = false; targetRing.enabled = false; return;
            }
            DrawRing(playerRing, Hunter.transform.position, .62f, new Color(.35f,.85f,.91f,.85f));
            var target = Hunter.AttackTarget ? Hunter.AttackTarget : PickTarget(Hunter.transform.position, Vector3.zero, 3.95f);
            if (target) DrawRing(targetRing, target.transform.position, target.elite ? .85f : .55f, new Color(1f,.64f,.26f,.9f));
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
