// Bölge dünyası: kodla kurulan orman açıklığı. Zemin, bölge dekoru (RegionDef.scenery), merkez ışığı,
// ay ışığı, sis, gökyüzü ve son işlem efektleri (bloom, ACES ton eşleme, renk ayarı, vinyet).
// Renk ve atmosfer değerleri RegionDef'ten gelir; varsayılan bölge Albastı'nın Mezarlığı'dır.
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
        public static float FireBase = 5.5f, FireFlicker = 2.5f;
        public static RegionDef Region { get; private set; } = Regions.Cemetery;
        const float GroundSpan = 200f, GroundTile = 11f;
        // Kahramanı ve çevresini zeminden ayıran, oyuncuyu izleyen yumuşak ışık (AvciGame taşır).
        public static Light HeroLight;
        static float[] groundHeights;
        static int groundResolution;

        // Interpolate the exact triangles used to render the ground; prevents floating or
        // buried shadow/telegraph vertices and avoids thousands of noise evaluations per frame.
        public static float SurfaceHeight(float x, float z)
        {
            if (groundHeights == null || groundResolution <= 0) return Height(x,z);
            int n = groundResolution;
            float gx = Mathf.Clamp((x/GroundSpan+.5f)*n,0,n);
            float gz = Mathf.Clamp((z/GroundSpan+.5f)*n,0,n);
            int ix = Mathf.Min(n-1, Mathf.FloorToInt(gx)), iz = Mathf.Min(n-1, Mathf.FloorToInt(gz));
            float u = gx-ix, v = gz-iz;
            int i = iz*(n+1)+ix;
            float a = groundHeights[i], b = groundHeights[i+1];
            float c = groundHeights[i+n+1], d = groundHeights[i+n+2];
            return u+v <= 1f ? a+(b-a)*u+(c-a)*v : d+(c-d)*(1f-u)+(b-d)*(1f-v);
        }

        public static float Height(float x, float z)
        {
            float d = Mathf.Sqrt(x * x + z * z);
            float hills = (Mathf.PerlinNoise(x * 0.045f + 7f, z * 0.045f + 3f) - 0.4f) * 7f + (Mathf.PerlinNoise(x * 0.12f, z * 0.12f) - 0.5f) * 1.2f;
            float k = Mathf.SmoothStep(0f, 1f, (d - ArenaRadius) / 22f);
            return Mathf.Lerp((Mathf.PerlinNoise(x * 0.2f, z * 0.2f) - 0.5f) * 0.25f, hills + k * 4f, k);
        }

        public static void Build(Transform root, Material lit, Material particle, Material sky, bool low,
            Material ground = null, Material stone = null, Material bark = null, RegionDef region = null)
        {
            Region = region ??= Regions.Cemetery;
            Graves.Clear();
            var local = new GameObject("Bölge malzemeleri").AddComponent<CemeteryMeshOwner>();
            local.transform.SetParent(root, false);
            Atmosphere(root, sky, low, region, local);
            Ground(root, lit, Surface(ground, region.groundTint, local), low);
            // Keep fallback materials for older generated scenes. Setup supplies the new PBR assets.
            bool ownStone = !stone, ownBark = !bark;
            if (ownStone) stone = Tint(lit, new Color(.38f,.39f,.42f), .15f);
            if (ownBark) bark = Tint(lit, new Color(.24f,.17f,.12f));
            if (ownStone) local.Own(stone); if (ownBark) local.Own(bark);
            stone = Surface(stone, region.stoneTint, local); bark = Surface(bark, region.barkTint, local);
            switch (region.scenery)
            {
                case RegionScenery.FrozenForest: FrozenForestScenery.Build(root, lit, stone, bark, low, Graves, region.seed); break;
                case RegionScenery.EmberValley: EmberValleyScenery.Build(root, lit, stone, bark, low, Graves, region.seed); break;
                default: CemeteryScenery.Build(root, lit, stone, bark, low, Graves, region.seed); break;
            }
            Campfire(root, lit, particle, low, region, local);
            if (region.snowfall) Snowfall(root, particle, low, region.motes);
            else Motes(root, particle, low, region.motes);
        }

        // Region colour is multiplied over the shared editor PBR material; white keeps the asset itself.
        static Material Surface(Material source, Color tint, CemeteryMeshOwner owner)
        {
            if (!source || tint == Color.white) return source;
            var m = new Material(source);
            m.SetColor("_BaseColor", tint);
            owner.Own(m);
            return m;
        }

        static void Atmosphere(Transform root, Material sky, bool low, RegionDef region, CemeteryMeshOwner owner)
        {
            if (sky && sky.HasProperty("_SkyTint"))
            {
                // Per-region copy: the editor skybox asset is never modified at runtime.
                sky = new Material(sky); owner.Own(sky);
                sky.SetColor("_SkyTint", region.skyTint); sky.SetColor("_GroundColor", region.skyGround);
                sky.SetFloat("_Exposure", region.skyExposure);
            }
            RenderSettings.skybox = sky;
            RenderSettings.ambientMode = AmbientMode.Trilight;
            RenderSettings.ambientSkyColor = region.ambientSky;
            RenderSettings.ambientEquatorColor = region.ambientEquator;
            RenderSettings.ambientGroundColor = region.ambientGround;
            RenderSettings.fog = true;
            RenderSettings.fogMode = FogMode.ExponentialSquared;
            RenderSettings.fogColor = region.fog;
            RenderSettings.fogDensity = region.fogDensity;

            var moon = new GameObject("Ay").AddComponent<Light>();
            moon.transform.SetParent(root);
            moon.type = LightType.Directional;
            moon.color = region.sun;
            moon.intensity = region.sunIntensity;
            moon.shadows = low ? LightShadows.None : LightShadows.Soft;
            moon.shadowStrength = 0.85f;
            moon.transform.rotation = Quaternion.Euler(region.sunEuler);
            RenderSettings.sun = moon;

            // Kameranın karşısından gelen soğuk kenar ışığı: koyu düşmanların silüetini zeminden ayırır.
            var rim = new GameObject("Kenar ışığı").AddComponent<Light>();
            rim.transform.SetParent(root);
            rim.type = LightType.Directional; rim.color = region.rim; rim.intensity = region.rimIntensity;
            rim.shadows = LightShadows.None; rim.transform.rotation = Quaternion.Euler(32f, 215f, 0f);
            HeroLight = new GameObject("Avcı ışığı").AddComponent<Light>();
            HeroLight.transform.SetParent(root);
            HeroLight.type = LightType.Point; HeroLight.color = region.heroLight; HeroLight.range = 11f;
            HeroLight.intensity = region.heroLightIntensity; HeroLight.shadows = LightShadows.None;

            // Metal yüzeyler yansıtacak bir şey olmadan simsiyah kalır; sahne kodla kurulduğu için pişmiş yansıma yoktur.
            var reflection = SkyReflection(region); owner.Own(reflection);
            RenderSettings.defaultReflectionMode = DefaultReflectionMode.Custom;
            RenderSettings.customReflectionTexture = reflection;
            RenderSettings.reflectionIntensity = 1f;

            var vol = new GameObject("Son işlem").AddComponent<Volume>();
            vol.transform.SetParent(root);
            vol.isGlobal = true;
            var p = ScriptableObject.CreateInstance<VolumeProfile>();
            var tm = p.Add<Tonemapping>(true); tm.mode.Override(TonemappingMode.ACES);
            var bl = p.Add<Bloom>(true); bl.intensity.Override(low ? region.bloom * .8f : region.bloom * 1.15f); bl.threshold.Override(1.05f); bl.scatter.Override(0.58f);
            var ca = p.Add<ColorAdjustments>(true); ca.postExposure.Override(region.exposure); ca.contrast.Override(region.contrast + 4f); ca.saturation.Override(region.saturation);
            var wb = p.Add<WhiteBalance>(true); wb.temperature.Override(region.temperature);
            var vg = p.Add<Vignette>(true); vg.intensity.Override(0.31f); vg.smoothness.Override(0.45f);
            vol.profile = p;
            owner.Own(p);
        }

        // Küçük, elle kurulmuş gökyüzü küresi: üstte ay ışığı, ufukta sis, altta zemin rengi.
        static Cubemap SkyReflection(RegionDef region)
        {
            const int s = 32;
            var cube = new Cubemap(s, TextureFormat.RGBA32, true) { name = "Bölge yansıması" };
            var toMoon = -(Quaternion.Euler(region.sunEuler) * Vector3.forward);
            var px = new Color[s * s];
            for (int f = 0; f < 6; f++)
            {
                for (int y = 0; y < s; y++) for (int x = 0; x < s; x++)
                    {
                        float a = 2f * (x + .5f) / s - 1f, b = 1f - 2f * (y + .5f) / s;
                        var d = (CubemapFace)f switch
                        {
                            CubemapFace.PositiveX => new Vector3(1, b, -a), CubemapFace.NegativeX => new Vector3(-1, b, a),
                            CubemapFace.PositiveY => new Vector3(a, 1, -b), CubemapFace.NegativeY => new Vector3(a, -1, b),
                            CubemapFace.PositiveZ => new Vector3(a, b, 1), _ => new Vector3(-a, b, -1),
                        };
                        d.Normalize();
                        var c = d.y > 0 ? Color.Lerp(region.ambientEquator, region.ambientSky, Mathf.Sqrt(d.y)) : Color.Lerp(region.ambientEquator, region.ambientGround, Mathf.Sqrt(-d.y));
                        c += region.sun * (Mathf.Pow(Mathf.Clamp01(Vector3.Dot(d, toMoon)), 14f) * .8f);
                        c.a = 1f; px[y * s + x] = c;
                    }
                cube.SetPixels(px, (CubemapFace)f);
            }
            cube.Apply(true);
            return cube;
        }

        static void Ground(Transform root, Material lit, Material ground, bool low)
        {
            int n = low ? 120 : 160; const float size = GroundSpan;
            groundResolution = n; groundHeights = new float[(n + 1) * (n + 1)];
            var v = new Vector3[(n + 1) * (n + 1)]; var uv = new Vector2[v.Length]; var t = new int[n * n * 6];
            for (int z = 0, i = 0; z <= n; z++)
                for (int x = 0; x <= n; x++, i++)
                {
                    float px = (x / (float)n - 0.5f) * size, pz = (z / (float)n - 0.5f) * size;
                    groundHeights[i] = Height(px, pz);
                    v[i] = new Vector3(px, groundHeights[i], pz); uv[i] = new Vector2(px, pz) / GroundTile;
                }
            for (int z = 0, k = 0; z < n; z++)
                for (int x = 0; x < n; x++)
                {
                    int i = z * (n + 1) + x;
                    t[k++] = i; t[k++] = i + n + 1; t[k++] = i + 1; t[k++] = i + 1; t[k++] = i + n + 1; t[k++] = i + n + 2;
                }
            var m = new Mesh { indexFormat = IndexFormat.UInt32, vertices = v, uv = uv, triangles = t };
            m.RecalculateNormals(); m.RecalculateTangents(); m.RecalculateBounds();
            var go = new GameObject("Zemin");
            go.transform.SetParent(root);
            go.AddComponent<MeshFilter>().sharedMesh = m;
            var mr = go.AddComponent<MeshRenderer>();
            var owner = go.AddComponent<CemeteryMeshOwner>();
            owner.Own(m);
            if (ground) mr.sharedMaterial = ground;
            else
            {
                var mat = new Material(lit);
                var texture = GrassTexture();
                mat.SetTexture("_BaseMap", texture);
                mat.SetFloat("_Smoothness", 0.05f);
                mr.sharedMaterial = mat;
                owner.Own(mat); owner.Own(texture);
            }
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
        static Mesh cyl, sphere;

        // Region hearth: a campfire in the cemetery, a cold ayaz brazier in the frozen forest.
        static void Campfire(Transform root, Material lit, Material particle, bool low, RegionDef region, CemeteryMeshOwner owner)
        {
            cyl ??= prim(PrimitiveType.Cylinder);
            var t = new GameObject("Kamp ateşi").transform; t.SetParent(root); t.position = new Vector3(-4f, Height(-4f, 18.2f), 18.2f);
            var wood = Tint(lit, region.snowfall ? new Color(0.30f, 0.27f, 0.25f) : new Color(0.22f, 0.14f, 0.09f)); owner.Own(wood);
            for (int i = 0; i < 5; i++)
                Part(t, cyl, wood, new Vector3(0, 0.15f, 0), new Vector3(0.12f, 0.55f, 0.12f), Quaternion.Euler(70f, i * 72f, 0));
            var ember = new Material(lit); ember.EnableKeyword("_EMISSION"); ember.SetColor("_BaseColor", Color.black); ember.SetColor("_EmissionColor", region.hearthEmission); owner.Own(ember);
            Part(t, sphere ??= prim(PrimitiveType.Sphere), ember, new Vector3(0, 0.08f, 0), new Vector3(0.6f, 0.15f, 0.6f), Quaternion.identity);

            var l = new GameObject("Ateş ışığı").AddComponent<Light>();
            l.transform.SetParent(t, false); l.transform.localPosition = new Vector3(0, 1.1f, 0);
            l.type = LightType.Point; l.color = region.hearthLight; l.range = 16f; l.intensity = region.hearthIntensity;
            l.shadows = low ? LightShadows.None : LightShadows.Soft;
            Fire = l; FireBase = region.hearthIntensity; FireFlicker = region.hearthFlicker;

            var flames = Particles(t, region.snowfall ? "Ayaz alevi" : "Alev", particle, region.hearthFlame, low ? 30 : 60);
            var main = flames.main; main.startLifetime = 0.8f; main.startSpeed = 1.2f; main.startSize = new ParticleSystem.MinMaxCurve(0.25f, 0.6f); main.gravityModifier = -0.15f;
            var sh = flames.shape; sh.shapeType = ParticleSystemShapeType.Circle; sh.radius = 0.25f; sh.rotation = new Vector3(-90, 0, 0);
            var sz = flames.sizeOverLifetime; sz.enabled = true; sz.size = new ParticleSystem.MinMaxCurve(1f, AnimationCurve.Linear(0, 1, 1, 0));
            var em = flames.emission; em.rateOverTime = low ? 25 : 50;
            flames.Play();
        }

        static void Motes(Transform root, Material particle, bool low, Color color)
        {
            var ps = Particles(root, "Ateş böcekleri", particle, color, low ? 40 : 120);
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

        // Slow, drifting snowfall over the play area; bounded particle count for mobile.
        static void Snowfall(Transform root, Material particle, bool low, Color color)
        {
            var ps = Particles(root, "Kar yağışı", particle, color, low ? 160 : 420);
            ps.transform.position = new Vector3(0, 9f, 0);
            var main = ps.main; main.startLifetime = 9f; main.startSpeed = 0f; main.gravityModifier = .045f;
            main.startSize = new ParticleSystem.MinMaxCurve(0.05f, 0.11f);
            var sh = ps.shape; sh.shapeType = ParticleSystemShapeType.Box; sh.scale = new Vector3(46, .5f, 46);
            var em = ps.emission; em.rateOverTime = low ? 18 : 46;
            var noise = ps.noise; noise.enabled = true; noise.strength = .55f; noise.frequency = .22f;
            var col = ps.colorOverLifetime; col.enabled = true;
            var g = new Gradient(); g.SetKeys(new[] { new GradientColorKey(Color.white, 0), new GradientColorKey(Color.white, 1) }, new[] { new GradientAlphaKey(0, 0), new GradientAlphaKey(.85f, .15f), new GradientAlphaKey(.85f, .8f), new GradientAlphaKey(0, 1) });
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
