// Albastı'nın Mezarlığı: kodla kurulan orman açıklığı. Zemin, ağaçlar, kayalar, mezar taşları, kamp ateşi,
// ay ışığı, sis, gökyüzü ve son işlem efektleri (bloom, ACES ton eşleme, renk ayarı, vinyet).
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.Universal;

namespace Oyunbilgi.Avci
{
    public static class World
    {
        public const float ArenaRadius = 17f;
        public static readonly List<Vector3> Graves = new();
        public static Light Fire;

        public static float Height(float x, float z)
        {
            float d = Mathf.Sqrt(x * x + z * z);
            float hills = (Mathf.PerlinNoise(x * 0.045f + 7f, z * 0.045f + 3f) - 0.4f) * 7f + (Mathf.PerlinNoise(x * 0.12f, z * 0.12f) - 0.5f) * 1.2f;
            float k = Mathf.SmoothStep(0f, 1f, (d - ArenaRadius) / 22f);
            return Mathf.Lerp((Mathf.PerlinNoise(x * 0.2f, z * 0.2f) - 0.5f) * 0.25f, hills + k * 4f, k);
        }

        public static void Build(Transform root, Material lit, Material particle, Material sky, bool low)
        {
            Graves.Clear();
            Atmosphere(root, sky, low);
            Ground(root, lit);
            var rnd = new System.Random(42);
            var bark = Tint(lit, new Color(0.24f, 0.17f, 0.12f));
            var leaves = new[] { Tint(lit, new Color(0.10f, 0.24f, 0.17f)), Tint(lit, new Color(0.13f, 0.29f, 0.19f)), Tint(lit, new Color(0.08f, 0.20f, 0.16f)) };
            var stone = Tint(lit, new Color(0.38f, 0.39f, 0.42f), 0.15f);
            var moss = Tint(lit, new Color(0.30f, 0.34f, 0.30f), 0.1f);
            var cone = ConeMesh(9);
            int trees = low ? 160 : 380;
            for (int i = 0; i < trees; i++)
            {
                float a = (float)rnd.NextDouble() * Mathf.PI * 2f;
                float r = ArenaRadius + 4f + Mathf.Pow((float)rnd.NextDouble(), 0.7f) * 70f;
                Tree(root, new Vector3(Mathf.Cos(a) * r, 0, Mathf.Sin(a) * r), 0.8f + (float)rnd.NextDouble() * 0.9f, bark, leaves[i % 3], cone, rnd);
            }
            for (int i = 0; i < 70; i++)
            {
                float a = (float)rnd.NextDouble() * Mathf.PI * 2f, r = 6f + (float)rnd.NextDouble() * 60f;
                Rock(root, new Vector3(Mathf.Cos(a) * r, 0, Mathf.Sin(a) * r), 0.3f + (float)rnd.NextDouble() * 1.3f, i % 2 == 0 ? stone : moss, rnd);
            }
            // Mezar taşları: iskeletler buradan çıkar.
            for (int i = 0; i < 12; i++)
            {
                float a = i / 12f * Mathf.PI * 2f + 0.2f, r = ArenaRadius - 2.5f + (i % 2) * 1.5f;
                var p = new Vector3(Mathf.Cos(a) * r, 0, Mathf.Sin(a) * r);
                Grave(root, p, stone, moss, rnd);
                Graves.Add(p + (Vector3.zero - p).normalized * 1.3f);
            }
            Campfire(root, lit, particle, low);
            Motes(root, particle, low);
        }

        static void Atmosphere(Transform root, Material sky, bool low)
        {
            RenderSettings.skybox = sky;
            RenderSettings.ambientMode = AmbientMode.Trilight;
            RenderSettings.ambientSkyColor = new Color(0.30f, 0.36f, 0.55f);
            RenderSettings.ambientEquatorColor = new Color(0.22f, 0.22f, 0.30f);
            RenderSettings.ambientGroundColor = new Color(0.08f, 0.08f, 0.07f);
            RenderSettings.fog = true;
            RenderSettings.fogMode = FogMode.ExponentialSquared;
            RenderSettings.fogColor = new Color(0.16f, 0.18f, 0.27f);
            RenderSettings.fogDensity = 0.022f;

            var moon = new GameObject("Ay").AddComponent<Light>();
            moon.transform.SetParent(root);
            moon.type = LightType.Directional;
            moon.color = new Color(0.62f, 0.72f, 1f);
            moon.intensity = 1.1f;
            moon.shadows = low ? LightShadows.None : LightShadows.Soft;
            moon.shadowStrength = 0.85f;
            moon.transform.rotation = Quaternion.Euler(38f, -35f, 0f);
            RenderSettings.sun = moon;

            var vol = new GameObject("Son işlem").AddComponent<Volume>();
            vol.transform.SetParent(root);
            vol.isGlobal = true;
            var p = ScriptableObject.CreateInstance<VolumeProfile>();
            var tm = p.Add<Tonemapping>(true); tm.mode.Override(TonemappingMode.ACES);
            var bl = p.Add<Bloom>(true); bl.intensity.Override(low ? 0.6f : 1.0f); bl.threshold.Override(0.85f); bl.scatter.Override(0.72f);
            var ca = p.Add<ColorAdjustments>(true); ca.postExposure.Override(0.35f); ca.contrast.Override(14f); ca.saturation.Override(8f);
            var wb = p.Add<WhiteBalance>(true); wb.temperature.Override(-8f);
            var vg = p.Add<Vignette>(true); vg.intensity.Override(0.32f); vg.smoothness.Override(0.45f);
            vol.profile = p;
        }

        static void Ground(Transform root, Material lit)
        {
            const int n = 120; const float size = 200f;
            var v = new Vector3[(n + 1) * (n + 1)]; var uv = new Vector2[v.Length]; var t = new int[n * n * 6];
            for (int z = 0, i = 0; z <= n; z++)
                for (int x = 0; x <= n; x++, i++)
                {
                    float px = (x / (float)n - 0.5f) * size, pz = (z / (float)n - 0.5f) * size;
                    v[i] = new Vector3(px, Height(px, pz), pz); uv[i] = new Vector2(px, pz) / 6f;
                }
            for (int z = 0, k = 0; z < n; z++)
                for (int x = 0; x < n; x++)
                {
                    int i = z * (n + 1) + x;
                    t[k++] = i; t[k++] = i + n + 1; t[k++] = i + 1; t[k++] = i + 1; t[k++] = i + n + 1; t[k++] = i + n + 2;
                }
            var m = new Mesh { indexFormat = IndexFormat.UInt32, vertices = v, uv = uv, triangles = t };
            m.RecalculateNormals(); m.RecalculateBounds();
            var go = new GameObject("Zemin");
            go.transform.SetParent(root);
            go.AddComponent<MeshFilter>().sharedMesh = m;
            var mr = go.AddComponent<MeshRenderer>();
            var mat = new Material(lit);
            mat.SetTexture("_BaseMap", GrassTexture());
            mat.SetFloat("_Smoothness", 0.05f);
            mr.sharedMaterial = mat;
            mr.receiveShadows = true;
        }

        static Texture2D GrassTexture()
        {
            const int s = 256;
            var tex = new Texture2D(s, s, TextureFormat.RGBA32, true) { wrapMode = TextureWrapMode.Repeat, filterMode = FilterMode.Trilinear, anisoLevel = 4 };
            var px = new Color[s * s];
            var a = new Color(0.16f, 0.23f, 0.13f); var b = new Color(0.27f, 0.31f, 0.16f); var dirt = new Color(0.25f, 0.20f, 0.14f);
            for (int y = 0; y < s; y++)
                for (int x = 0; x < s; x++)
                {
                    float n1 = TileNoise(x, y, s, 8f), n2 = TileNoise(x, y, s, 32f), n3 = TileNoise(x + 99, y + 17, s, 4f);
                    var c = Color.Lerp(a, b, n1 * 0.7f + n2 * 0.3f);
                    c = Color.Lerp(c, dirt, Mathf.SmoothStep(0.62f, 0.8f, n3) * 0.7f);
                    px[y * s + x] = c * (0.85f + n2 * 0.3f);
                }
            tex.SetPixels(px); tex.Apply(true);
            return tex;
        }

        static float TileNoise(int x, int y, int s, float f)
        {
            // Kenarları eşleşen gürültü: döşendiğinde dikiş görünmez.
            float u = x / (float)s, v = y / (float)s;
            float a = Mathf.PerlinNoise(u * f, v * f), b = Mathf.PerlinNoise((u - 1) * f, v * f);
            float c = Mathf.PerlinNoise(u * f, (v - 1) * f), d = Mathf.PerlinNoise((u - 1) * f, (v - 1) * f);
            return Mathf.Lerp(Mathf.Lerp(a, b, u), Mathf.Lerp(c, d, u), v);
        }

        public static Material Tint(Material lit, Color c, float smooth = 0.1f)
        {
            var m = new Material(lit) { enableInstancing = true };
            m.SetColor("_BaseColor", c); m.SetFloat("_Smoothness", smooth);
            return m;
        }

        static Mesh ConeMesh(int seg)
        {
            var v = new List<Vector3> { new(0, 1, 0) }; var t = new List<int>();
            for (int i = 0; i < seg; i++) { float a = i / (float)seg * Mathf.PI * 2f; v.Add(new Vector3(Mathf.Cos(a), 0, Mathf.Sin(a))); }
            v.Add(Vector3.zero);
            for (int i = 0; i < seg; i++) { int a = 1 + i, b = 1 + (i + 1) % seg; t.AddRange(new[] { 0, b, a, seg + 1, a, b }); }
            // Düz gölgeli görünüm için üçgenleri ayır.
            var fv = new Vector3[t.Count]; var ft = new int[t.Count];
            for (int i = 0; i < t.Count; i++) { fv[i] = v[t[i]]; ft[i] = i; }
            var m = new Mesh { vertices = fv, triangles = ft }; m.RecalculateNormals(); m.RecalculateBounds();
            return m;
        }

        static GameObject Part(Transform parent, Mesh mesh, Material mat, Vector3 pos, Vector3 scale, Quaternion rot)
        {
            var go = new GameObject("p");
            go.transform.SetParent(parent, false);
            go.transform.localPosition = pos; go.transform.localScale = scale; go.transform.localRotation = rot;
            go.AddComponent<MeshFilter>().sharedMesh = mesh;
            go.AddComponent<MeshRenderer>().sharedMaterial = mat;
            return go;
        }

        static Mesh prim(PrimitiveType t)
        {
            // CreatePrimitive çarpıştırıcı da ekler; WebGL'de fizik sınıfları ayıklandığı için hata verir.
            // Yalnızca ağ gerektiği için Unity'nin yerleşik ağını doğrudan yükle.
            return Resources.GetBuiltinResource<Mesh>(t + ".fbx");
        }
        static Mesh cyl, cube, sphere;

        static void Tree(Transform root, Vector3 p, float s, Material bark, Material leaf, Mesh cone, System.Random rnd)
        {
            cyl ??= prim(PrimitiveType.Cylinder);
            var t = new GameObject("Ağaç").transform; t.SetParent(root);
            t.position = new Vector3(p.x, Height(p.x, p.z) - 0.2f, p.z);
            t.rotation = Quaternion.Euler(0, (float)rnd.NextDouble() * 360f, 0);
            Part(t, cyl, bark, new Vector3(0, 1.2f * s, 0), new Vector3(0.35f * s, 1.2f * s, 0.35f * s), Quaternion.identity);
            for (int i = 0; i < 4; i++)
            {
                float w = (2.6f - i * 0.55f) * s, y = (1.7f + i * 1.25f) * s;
                Part(t, cone, leaf, new Vector3(0, y, 0), new Vector3(w, 2.2f * s, w), Quaternion.Euler(0, i * 37f, 0));
            }
        }

        static void Rock(Transform root, Vector3 p, float s, Material mat, System.Random rnd)
        {
            sphere ??= prim(PrimitiveType.Sphere);
            var go = Part(root, sphere, mat, new Vector3(p.x, Height(p.x, p.z) - s * 0.2f, p.z),
                new Vector3(s * (1f + (float)rnd.NextDouble()), s * (0.5f + (float)rnd.NextDouble() * 0.5f), s * (1f + (float)rnd.NextDouble())),
                Quaternion.Euler((float)rnd.NextDouble() * 20f, (float)rnd.NextDouble() * 360f, 0));
            go.name = "Kaya";
        }

        static void Grave(Transform root, Vector3 p, Material stone, Material moss, System.Random rnd)
        {
            cube ??= prim(PrimitiveType.Cube);
            var t = new GameObject("Mezar").transform; t.SetParent(root);
            t.position = new Vector3(p.x, Height(p.x, p.z), p.z);
            t.rotation = Quaternion.LookRotation(-p.normalized) * Quaternion.Euler((float)rnd.NextDouble() * 10f - 5f, 0, (float)rnd.NextDouble() * 12f - 6f);
            Part(t, cube, stone, new Vector3(0, 0.6f, 0), new Vector3(0.8f, 1.2f, 0.18f), Quaternion.identity);
            Part(t, cube, moss, new Vector3(0, 0.05f, 0.6f), new Vector3(0.9f, 0.12f, 1.4f), Quaternion.identity);
        }

        static void Campfire(Transform root, Material lit, Material particle, bool low)
        {
            cyl ??= prim(PrimitiveType.Cylinder);
            var t = new GameObject("Kamp ateşi").transform; t.SetParent(root); t.position = new Vector3(0, Height(0, 0), 0);
            var wood = Tint(lit, new Color(0.22f, 0.14f, 0.09f));
            for (int i = 0; i < 5; i++)
                Part(t, cyl, wood, new Vector3(0, 0.15f, 0), new Vector3(0.12f, 0.55f, 0.12f), Quaternion.Euler(70f, i * 72f, 0));
            var ember = new Material(lit); ember.EnableKeyword("_EMISSION"); ember.SetColor("_BaseColor", Color.black); ember.SetColor("_EmissionColor", new Color(4f, 1.2f, 0.2f));
            Part(t, sphere ??= prim(PrimitiveType.Sphere), ember, new Vector3(0, 0.08f, 0), new Vector3(0.6f, 0.15f, 0.6f), Quaternion.identity);

            var l = new GameObject("Ateş ışığı").AddComponent<Light>();
            l.transform.SetParent(t, false); l.transform.localPosition = new Vector3(0, 1.1f, 0);
            l.type = LightType.Point; l.color = new Color(1f, 0.55f, 0.22f); l.range = 16f; l.intensity = 6f;
            l.shadows = low ? LightShadows.None : LightShadows.Soft;
            Fire = l;

            var flames = Particles(t, "Alev", particle, new Color(3.5f, 1.3f, 0.3f), low ? 30 : 60);
            var main = flames.main; main.startLifetime = 0.8f; main.startSpeed = 1.2f; main.startSize = new ParticleSystem.MinMaxCurve(0.25f, 0.6f); main.gravityModifier = -0.15f;
            var sh = flames.shape; sh.shapeType = ParticleSystemShapeType.Circle; sh.radius = 0.25f; sh.rotation = new Vector3(-90, 0, 0);
            var sz = flames.sizeOverLifetime; sz.enabled = true; sz.size = new ParticleSystem.MinMaxCurve(1f, AnimationCurve.Linear(0, 1, 1, 0));
            var em = flames.emission; em.rateOverTime = low ? 25 : 50;
            flames.Play();
        }

        static void Motes(Transform root, Material particle, bool low)
        {
            var ps = Particles(root, "Ateş böcekleri", particle, new Color(0.6f, 1.8f, 2.2f), low ? 40 : 120);
            ps.transform.position = new Vector3(0, 1.5f, 0);
            var main = ps.main; main.startLifetime = 6f; main.startSpeed = 0.15f; main.startSize = new ParticleSystem.MinMaxCurve(0.05f, 0.12f);
            var sh = ps.shape; sh.shapeType = ParticleSystemShapeType.Box; sh.scale = new Vector3(40, 3, 40);
            var em = ps.emission; em.rateOverTime = low ? 6 : 20;
            var noise = ps.noise; noise.enabled = true; noise.strength = 0.4f; noise.frequency = 0.3f;
            var col = ps.colorOverLifetime; col.enabled = true;
            var g = new Gradient(); g.SetKeys(new[] { new GradientColorKey(Color.white, 0), new GradientColorKey(Color.white, 1) }, new[] { new GradientAlphaKey(0, 0), new GradientAlphaKey(1, 0.3f), new GradientAlphaKey(0, 1) });
            col.color = g;
            ps.Play();
        }

        public static ParticleSystem Particles(Transform parent, string name, Material particle, Color color, int max)
        {
            var go = new GameObject(name); go.transform.SetParent(parent, false);
            var ps = go.AddComponent<ParticleSystem>();
            ps.Stop(true, ParticleSystemStopBehavior.StopEmittingAndClear);
            var main = ps.main; main.maxParticles = max; main.startColor = color; main.simulationSpace = ParticleSystemSimulationSpace.World; main.playOnAwake = false;
            var em = ps.emission; em.rateOverTime = 0;
            var r = go.GetComponent<ParticleSystemRenderer>(); r.sharedMaterial = particle;
            return ps;
        }
    }
}
