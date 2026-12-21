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
        readonly Dictionary<Mesh, Mesh> refinedHeads = new();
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
            RefineHeads(root, name == "avci.glb" ? .66f : .78f);
            foreach (var r in root.GetComponentsInChildren<Renderer>(true))
            {
                r.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.On;
                if (r is SkinnedMeshRenderer s) s.updateWhenOffscreen = false;
                foreach (var h in hide) if (r.name == h) r.gameObject.SetActive(false);
            }
            return root;
        }

        // The CC0 models have oversized heads (hero head ~47% of its total bind-pose
        // height). Reduce head geometry around the neck in bind-pose space, not
        // the animated bones. Eyes/jaw share one pivot so they stay aligned.
        // Cache one mesh per original to avoid per-enemy mesh allocations.
        void RefineHeads(GameObject root, float factor)
        {
            var parts = new List<SkinnedMeshRenderer>();
            Bounds combined = default;
            bool first = true;
            foreach (var r in root.GetComponentsInChildren<SkinnedMeshRenderer>(true))
            {
                var n = r.name;
                if (!(n.Contains("_Head") || n.EndsWith("_Eyes") || n.EndsWith("_Jaw"))) continue;
                var mesh = r.sharedMesh;
                if (!mesh || !mesh.isReadable) return; // safe existing mesh fallback
                if (first) { combined = mesh.bounds; first = false; } else combined.Encapsulate(mesh.bounds);
                parts.Add(r);
            }
            if (parts.Count == 0) return;
            var pivot = new Vector3(combined.center.x, combined.min.y, combined.center.z);
            foreach (var r in parts)
            {
                var source = r.sharedMesh;
                if (!refinedHeads.TryGetValue(source, out var refined))
                {
                    refined = Object.Instantiate(source);
                    refined.name = source.name + "_Horde";
                    var vertices = refined.vertices;
                    for (int i = 0; i < vertices.Length; i++) vertices[i] = pivot + (vertices[i] - pivot) * factor;
                    refined.vertices = vertices; refined.RecalculateBounds();
                    refinedHeads[source] = refined;
                }
                r.sharedMesh = refined;
            }
        }
    }

    /// <summary>Legacy Animation bileşeni için küçük yardımcı: yumuşak geçiş, tek seferlik oynatma.</summary>
    public class Anim
    {
        readonly Animation a;
        string cur, upper;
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
            if (cur == n) return;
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

        public void StopUpper()
        {
            if (a && upper != null) a.Stop(upper);
            upper = null;
        }

        public void Once(string n, float speed = 1f, float fade = 0.08f)
        {
            if (!Has(n)) return;
            var s = a[n]; s.wrapMode = WrapMode.ClampForever; s.speed = speed; s.time = 0f;
            a.CrossFade(n, fade, PlayMode.StopSameLayer); cur = n;
        }
    }
}
