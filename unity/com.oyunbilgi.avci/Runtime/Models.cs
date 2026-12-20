// glTF karakterleri (KayKit, CC0) çalışma anında yükler ve kopyalar.
// Modeller sitede public/avci/models altında durur; Three.js sürümü de aynı dosyaları kullanabilir.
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
                var settings = new ImportSettings { AnimationMethod = AnimationMethod.Legacy };
                bool ok = await gltf.Load(baseUrl + n, settings);
                if (!ok) { Debug.LogError("Model yüklenemedi: " + baseUrl + n); return false; }
                cache[n] = gltf;
            }
            return true;
        }

        /// <summary>Modelin bir kopyasını oluşturur. hide: gizlenecek düğümler (ör. kullanılmayan silahlar).</summary>
        public async Task<GameObject> Spawn(string name, Transform parent, params string[] hide)
        {
            var root = new GameObject(name.Replace(".glb", ""));
            root.transform.SetParent(parent, false);
            var gltf = cache[name];
            await gltf.InstantiateMainSceneAsync(root.transform);
            foreach (var r in root.GetComponentsInChildren<Renderer>(true))
            {
                r.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.On;
                if (r is SkinnedMeshRenderer s) s.updateWhenOffscreen = false;
                foreach (var h in hide) if (r.name == h) r.gameObject.SetActive(false);
            }
            return root;
        }
    }

    /// <summary>Legacy Animation bileşeni için küçük yardımcı: yumuşak geçiş, tek seferlik oynatma.</summary>
    public class Anim
    {
        readonly Animation a;
        string cur;
        public Anim(GameObject go) { a = go.GetComponentInChildren<Animation>(); }
        public bool Has(string n) => a && a[n] != null;
        public float Length(string n) => Has(n) ? a[n].length : 0.6f;

        public void Loop(string n, float speed = 1f, float fade = 0.15f)
        {
            if (!Has(n)) return;
            var s = a[n]; s.wrapMode = WrapMode.Loop; s.speed = speed;
            if (cur == n) return;
            a.CrossFade(n, fade); cur = n;
        }

        public void Once(string n, float speed = 1f, float fade = 0.08f)
        {
            if (!Has(n)) return;
            var s = a[n]; s.wrapMode = WrapMode.ClampForever; s.speed = speed; s.time = 0f;
            a.CrossFade(n, fade); cur = n;
        }
    }
}
