// Gölge Avcısı · Albastı'nın Mezarlığı (Unity denemesi).
// Avcı, kamp ateşinin çevresinde mezarlardan çıkan iskelet dalgalarına karşı savaşır.
// Odak dolunca Bilgi Vuruşu bir soru açar: soru, cevap kontrolü ve XP sitedeki sunucudadır.
using System.Collections;
using System.Collections.Generic;
using System.Globalization;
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
        public bool Paused => quizOpen || paused || loading;

        readonly List<Skeleton> enemies = new();
        Models models; OrbitCamera cam; Bridge bridge;
        ParticleSystem sparks, souls, burst;
        Material particle;
        bool quizOpen, paused, loading = true, over;
        int wave, kills, toSpawn;
        float spawnT, hudT, hitstop, startTime;
        bool low;

        async void Start()
        {
            Application.targetFrameRate = 60;
            low = Application.isMobilePlatform || SystemInfo.systemMemorySize < 3000;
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
            cam.target = h.transform; cam.yaw = 0f;
            camGo.transform.position = h.transform.position + new Vector3(0, 3, -6);

            loading = false; startTime = Time.time;
            bridge.Ready();
            NextWave();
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

        void Update()
        {
            if (loading || over) return;
            if (World.Fire) World.Fire.intensity = 5.5f + Mathf.PerlinNoise(Time.time * 6f, 0f) * 2.5f;
            if (hitstop > 0f && !quizOpen && !paused)
            {
                hitstop -= Time.unscaledDeltaTime;
                Time.timeScale = hitstop > 0f ? 0.08f : 1f;
            }
            if (!Paused)
            {
                if (toSpawn > 0 && (spawnT -= Time.deltaTime) <= 0f) { _ = SpawnOne(wave % 3 == 0 && toSpawn == 1); toSpawn--; spawnT = 1.1f; }
                else if (toSpawn == 0 && enemies.TrueForAll(e => !e || e.Dead) && spawnT > -99f) { spawnT = -100f; StartCoroutine(WaveCleared()); }
            }
            if ((hudT -= Time.unscaledDeltaTime) <= 0f) { hudT = 0.1f; SendHud(); }
        }

        IEnumerator WaveCleared()
        {
            Hunter.Cheer();
            bridge.Event("dalga", wave.ToString());
            Sound("wave");
            yield return new WaitForSeconds(2.5f);
            enemies.RemoveAll(e => !e);
            NextWave();
        }

        void NextWave()
        {
            wave++; toSpawn = 2 + wave; spawnT = 0.8f;
            if (wave % 2 == 0) Hunter.potions = Mathf.Min(5, Hunter.potions + 1);
        }

        async Task SpawnOne(bool elite)
        {
            var spots = World.Graves;
            var far = spots[Random.Range(0, spots.Count)];
            for (int i = 0; i < 4; i++) { var s = spots[Random.Range(0, spots.Count)]; if ((s - Hunter.transform.position).sqrMagnitude > (far - Hunter.transform.position).sqrMagnitude) far = s; }
            var go = new GameObject(elite ? "İskelet savaşçı" : "İskelet");
            go.transform.position = new Vector3(far.x, World.Height(far.x, far.z), far.z);
            go.transform.rotation = Quaternion.LookRotation(-far.normalized);
            var sk = go.AddComponent<Skeleton>();
            enemies.Add(sk);
            var model = await models.Spawn(elite ? "iskelet-savasci.glb" : "iskelet.glb", go.transform);
            sk.Init(this, model, elite);
            if (elite) bridge.Event("elit", "");
        }

        // ---- Savaş ----
        public Skeleton Nearest(Vector3 p, float range)
        {
            Skeleton best = null; float bd = range * range;
            foreach (var e in enemies) { if (!e || e.Dead) continue; float d = (e.transform.position - p).sqrMagnitude; if (d < bd) { bd = d; best = e; } }
            return best;
        }

        public Vector3 Separation(Skeleton me)
        {
            var push = Vector3.zero;
            foreach (var e in enemies)
            {
                if (!e || e == me || e.Dead) continue;
                var d = me.transform.position - e.transform.position; d.y = 0; float m = d.magnitude;
                if (m < 1.2f && m > 0.001f) push += d / m * (1.2f - m) * 3f;
            }
            return push;
        }

        public void PlayerStrike(Vector3 pos, Vector3 fwd, float mult, float reach)
        {
            bool any = false;
            foreach (var e in enemies.ToArray())
            {
                if (!e || e.Dead) continue;
                var d = e.transform.position - pos; d.y = 0;
                if (d.magnitude > reach + (e.elite ? 0.4f : 0f) || Vector3.Angle(fwd, d) > 75f) continue;
                float dmg = (14f + Random.Range(0f, 5f)) * mult;
                e.Hit(dmg, pos); any = true;
                Emit(sparks, e.transform.position + Vector3.up * 1.1f, 14);
                bridge.Event("hasar", Mathf.RoundToInt(dmg).ToString(CultureInfo.InvariantCulture));
            }
            if (any) { Hunter.focus = Mathf.Min(100f, Hunter.focus + 9f * mult); hitstop = 0.05f; cam.Shake(mult > 1f ? 0.5f : 0.25f); Sound("hit"); }
        }

        public void Telegraph(Skeleton s) => Sound("telegraph");

        public void Killed(Skeleton s)
        {
            kills++;
            Emit(souls, s.transform.position + Vector3.up, s.elite ? 40 : 18);
            if (s.elite) { Hunter.hp = Mathf.Min(Hunter.maxHp, Hunter.hp + 25); bridge.Event("elit-yenildi", ""); }
        }

        public void OnPlayerHurt(float dmg) { cam.Shake(0.6f); Sound("hurt"); bridge.Event("yara", Mathf.RoundToInt(dmg).ToString()); }

        public void OnPlayerDied()
        {
            over = true;
            SendHud();
            bridge.Event("bitti", $"{{\"wave\":{wave},\"kills\":{kills},\"seconds\":{Mathf.RoundToInt(Time.time - startTime)}}}");
        }

        // ---- Bilgi Vuruşu ----
        public void TryBilgiVurusu()
        {
            if (Paused || over || Hunter.Dead) return;
            if (Hunter.focus < 100f) { bridge.Event("odak-az", ""); return; }
            quizOpen = true; Time.timeScale = 0f;
            if (!Hunter.TouchMode) Cursor.lockState = CursorLockMode.None;
            bridge.Ask(wave % 3 == 0 ? "boss" : "savas");
        }

        void OnQuiz(bool correct, float speed)
        {
            if (!quizOpen) return;
            quizOpen = false; Time.timeScale = 1f;
            Hunter.focus = 0f;
            if (!correct) { Sound("fail"); return; }
            Hunter.Cast();
            StartCoroutine(Shockwave(60f + 50f * speed));
        }

        IEnumerator Shockwave(float dmg)
        {
            yield return new WaitForSeconds(0.35f);
            var p = Hunter.transform.position;
            Emit(burst, p + Vector3.up * 0.5f, 120);
            cam.Shake(1f); Sound("crit");
            foreach (var e in enemies.ToArray())
                if (e && !e.Dead && (e.transform.position - p).magnitude < 7f) e.Hit(dmg, p);
        }

        void OnHtml(string a)
        {
            switch (a)
            {
                case "bilgi": TryBilgiVurusu(); break;
                case "durdur": if (!quizOpen) { paused = true; Time.timeScale = 0f; } break;
                case "devam": if (!quizOpen) { paused = false; Time.timeScale = 1f; } break;
                case "yeniden": Time.timeScale = 1f; SceneManager.LoadScene(SceneManager.GetActiveScene().buildIndex); break;
                default: Hunter?.HtmlAction(a); break;
            }
        }

        void SendHud()
        {
            if (Hunter == null) return;
            int alive = toSpawn; foreach (var e in enemies) if (e && !e.Dead) alive++;
            bridge.Hud($"{{\"hp\":{Mathf.CeilToInt(Hunter.hp)},\"maxHp\":{Mathf.RoundToInt(Hunter.maxHp)},\"focus\":{Mathf.FloorToInt(Hunter.focus)},\"potions\":{Hunter.potions},\"wave\":{wave},\"kills\":{kills},\"left\":{alive}}}");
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
