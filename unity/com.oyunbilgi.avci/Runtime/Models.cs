// Forge original animated glTF assets; published earlier models are not changed.
using System.Collections.Generic;
using System.Threading.Tasks;
using GLTFast;
using UnityEngine;

namespace Oyunbilgi.Avci
{
    public class Models
    {
        readonly Dictionary<string, GltfImport> cache = new();
        readonly Material litTemplate;
        readonly string baseUrl;

        public Models(string baseUrl, Material litTemplate)
        {
            this.baseUrl = baseUrl.EndsWith("/") ? baseUrl : baseUrl + "/";
            this.litTemplate = litTemplate;
        }

        public async Task<bool> Preload(params string[] names)
        {
            foreach (var n in names)
            {
                if (cache.ContainsKey(n)) continue;
                var gltf = new GltfImport(materialGenerator: new LitMaterialGenerator(litTemplate));
                var settings = new ImportSettings { AnimationMethod = AnimationMethod.Legacy, GenerateMipMaps = true, AnisotropicFilterLevel = 2 };
                bool ok = await gltf.Load(baseUrl + n, settings);
                if (!ok) { Debug.LogError("Model yüklenemedi: " + baseUrl + n); return false; }
                cache[n] = gltf;
            }
            return true;
        }

        /// <summary>Modelin bir kopyasını oluşturur. hide: gizlenecek düğümler (ör. kullanılmayan silahlar).</summary>
        public async Task<GameObject> Spawn(string name, Transform parent, params string[] hide)
        {
            var root = new GameObject(name.Substring(name.LastIndexOf('/') + 1).Replace(".glb", ""));
            root.transform.SetParent(parent, false);
            var gltf = cache[name];
            await gltf.InstantiateMainSceneAsync(root.transform);
            foreach (var r in root.GetComponentsInChildren<Renderer>(true))
            {
                r.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.On;
                if (r is SkinnedMeshRenderer s) s.updateWhenOffscreen = false;
                foreach (var h in hide) if (r.name == h) r.gameObject.SetActive(false);
                // Hidden variants still exist in the rig. Hunter activates only its equipped meshes.
                if (GearNode(r) != null) r.enabled = false;
            }
            return root;
        }

        public static string GearNode(Renderer renderer)
        {
            // glTFast may split multi-material meshes into child primitives.
            // Search the named attachment's ancestry, not the renderer name alone.
            for (var t = renderer.transform; t; t = t.parent)
                if (t.name.StartsWith("weapon_") || t.name.StartsWith("armor_") || t.name.StartsWith("charm_")) return t.name;
            return null;
        }
    }

    /// <summary>Legacy Animation bileşeni için küçük yardımcı: yumuşak geçiş, tek seferlik oynatma.</summary>
    public class Anim
    {
        readonly Animation a;
        string cur, upper;
        AnimationState held; float holdLeft, heldSpeed;
        readonly Transform spine;
        public Anim(GameObject go)
        {
            a = go.GetComponentInChildren<Animation>();
            if (a) foreach (var t in a.GetComponentsInChildren<Transform>(true))
                if (t.name == "spine") { spine = t; break; }
        }
        public bool Has(string n) => a && a[n] != null;
        public float Length(string n) => Has(n) ? a[n].length : 0.6f;

        public void Loop(string n, float speed = 1f, float fade = 0.15f)
        {
            if (!Has(n)) return;
            var s = a[n]; s.wrapMode = WrapMode.Loop; s.speed = speed;
            if (cur == n && a.IsPlaying(n)) return;
            a.CrossFade(n, fade, PlayMode.StopSameLayer); cur = n;
        }

        public void Upper(string n, float speed)
        {
            if (!Has(n)) return;
            StopUpper();
            if (!spine) { Once(n, speed, .04f); return; }
            var s = a[n];
            if (s.layer != 1) { s.AddMixingTransform(spine, true); s.layer = 1; }
            s.wrapMode = WrapMode.Once; s.speed = speed; s.time = 0f;
            a.CrossFade(n, .035f, PlayMode.StopSameLayer); upper = n;
        }

        // Buz: poz olduğu gibi kalır, bileşen açılınca kaldığı yerden sürer.
        public void Freeze(bool on) { if (a) a.enabled = !on; }

        // Contact pause affects only the upper-body animation. World time, input,
        // locomotion and collision stay live. Repeated hits do not stack indefinitely.
        public void HoldImpact(float seconds)
        {
            if (!a || upper == null || !a.IsPlaying(upper)) return;
            if (held != null) { holdLeft = Mathf.Max(holdLeft, seconds); return; }
            held = a[upper]; heldSpeed = held.speed;
            holdLeft = Mathf.Clamp(seconds, 0f, .065f); held.speed = 0f;
        }
        public void TickImpact(float dt)
        {
            if (held == null) return;
            holdLeft -= Mathf.Max(0f, dt);
            if (holdLeft <= 0f) EndImpact();
        }
        void EndImpact()
        {
            if (held != null) held.speed = heldSpeed;
            held = null; holdLeft = 0f;
        }

        public void Reset()
        {
            EndImpact(); Freeze(false);
            if (a) a.Stop();
            cur = upper = null;
        }

        public void StopUpper()
        {
            EndImpact();
            if (a && upper != null) a.Stop(upper);
            upper = null;
        }

        public void Once(string n, float speed = 1f, float fade = 0.08f)
        {
            if (!Has(n)) return;
            var s = a[n]; s.layer = 0; s.wrapMode = WrapMode.ClampForever; s.speed = speed; s.time = 0f;
            a.CrossFade(n, fade, PlayMode.StopSameLayer); cur = n;
        }
    }
}
