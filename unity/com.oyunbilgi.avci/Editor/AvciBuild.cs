// Menü: Oyunbilgi > Avcı sahnesini kur  ve  Oyunbilgi > WebGL derle.
// Komut satırı: Unity -batchmode -quit -projectPath <proje> -executeMethod Oyunbilgi.Avci.Editor.AvciBuild.CommandLine [-avciOut <klasör>]
using System;
using System.IO;
using System.Linq;
using UnityEditor;
using UnityEditor.Build.Reporting;
using UnityEditor.PackageManager;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.Universal;

namespace Oyunbilgi.Avci.Editor
{
    public static class AvciBuild
    {
        const string Dir = "Assets/OyunbilgiAvci";
        const string ScenePath = Dir + "/Avci.unity";

        static string RepoRoot()
        {
            var info = UnityEditor.PackageManager.PackageInfo.FindForAssembly(typeof(AvciBuild).Assembly);
            // Paket deponun unity/com.oyunbilgi.avci klasöründe: iki üst klasör depo köküdür.
            return info != null ? Path.GetFullPath(Path.Combine(info.resolvedPath, "..", "..")) : null;
        }

        [MenuItem("Oyunbilgi/Avcı sahnesini kur")]
        public static void Setup()
        {
            EnsurePipeline();
            Directory.CreateDirectory(Dir);

            var lit = MakeMaterial("Lit", "Universal Render Pipeline/Lit", m => { m.enableInstancing = true; m.EnableKeyword("_EMISSION"); m.SetColor("_EmissionColor", Color.black); });
            var ground = MakeSurface("MezarlikTasZemin", "grave-ground", .16f, .9f);
            var snowGround = MakeSurface("KarZemin", "snow-ground", .30f, .7f);
            var stone = MakeSurface("EskiTas", "weathered-stone", .17f, .68f);
            var bark = MakeSurface("AgacKabugu", "ancient-bark", .08f, .80f);
            // Karakterler: normal harita ve ışıma aynı malzemede, böylece bu gölgelendirici varyantı derlemede kalır.
            var character = MakeSurface("Karakter", "weathered-stone", .25f, 1f);
            character.EnableKeyword("_EMISSION"); character.SetColor("_EmissionColor", Color.black);
            character.globalIlluminationFlags = MaterialGlobalIlluminationFlags.RealtimeEmissive;
            var particle = MakeMaterial("Parcacik", "Universal Render Pipeline/Particles/Unlit", m =>
            {
                m.SetFloat("_Surface", 1f); m.SetFloat("_Blend", 2f); // saydam, toplamalı
                m.SetFloat("_SrcBlend", (float)BlendMode.SrcAlpha); m.SetFloat("_DstBlend", (float)BlendMode.One);
                m.SetFloat("_ZWrite", 0f);
                m.EnableKeyword("_SURFACE_TYPE_TRANSPARENT"); m.EnableKeyword("_BLENDMODE_ADD");
                m.renderQueue = (int)RenderQueue.Transparent;
            });
            var combat = MakeMaterial("CombatVertex", "Oyunbilgi/CombatVertex", m => { });
            var sky = MakeMaterial("Gokyuzu", "Skybox/Procedural", m =>
            {
                m.SetFloat("_SunSize", 0.03f); m.SetFloat("_AtmosphereThickness", 0.55f);
                m.SetColor("_SkyTint", new Color(0.35f, 0.42f, 0.7f)); m.SetColor("_GroundColor", new Color(0.08f, 0.09f, 0.12f));
                m.SetFloat("_Exposure", 0.55f);
            });

            var scene = EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single);
            var go = new GameObject("Avcı Oyunu");
            var game = go.AddComponent<AvciGame>();
            game.litTemplate = lit; game.particleTemplate = particle; game.combatTemplate = combat; game.skybox = sky;
            game.characterTemplate = character; game.snowGroundTemplate = snowGround;
            game.groundTemplate = ground; game.stoneTemplate = stone; game.barkTemplate = bark;
            var repo = RepoRoot();
            if (repo != null) game.editorModelUrl = new Uri(Path.Combine(repo, "public", "avci", "models") + Path.DirectorySeparatorChar).AbsoluteUri;
            EditorSceneManager.SaveScene(scene, ScenePath);
            EditorBuildSettings.scenes = new[] { new EditorBuildSettingsScene(ScenePath, true) };

            PlayerSettings.companyName = "Oyunbilgi";
            PlayerSettings.productName = "Gölge Avcısı: Gece Hücumu - Dövme";
            PlayerSettings.colorSpace = ColorSpace.Linear;
            PlayerSettings.WebGL.compressionFormat = WebGLCompressionFormat.Brotli;
            PlayerSettings.WebGL.decompressionFallback = false;
            PlayerSettings.WebGL.nameFilesAsHashes = false;
            PlayerSettings.WebGL.dataCaching = true;
            PlayerSettings.WebGL.exceptionSupport = WebGLExceptionSupport.None;
            PlayerSettings.WebGL.memorySize = 256;
            // WebAssembly 2023 hedefi JSPI (WebAssembly.Suspending) kullanıyor; telefonda dokunma olayı içinden
            // "SuspendError: trying to suspend without WebAssembly.promising" hatasıyla çöküyor. Klasik hedef kullanılır.
            PlayerSettings.WebGL.wasm2023 = false;
            PlayerSettings.SetManagedStrippingLevel(UnityEditor.Build.NamedBuildTarget.WebGL, ManagedStrippingLevel.Medium);
            AssetDatabase.SaveAssets();
            Debug.Log("[Oyunbilgi] Avcı sahnesi kuruldu: " + ScenePath);
        }

        [MenuItem("Oyunbilgi/WebGL derle")]
        public static void BuildMenu() { Setup(); Build(null); }

        public static void CommandLine()
        {
            var args = Environment.GetCommandLineArgs();
            int i = Array.IndexOf(args, "-avciOut");
            string outDir = i >= 0 && i + 1 < args.Length ? args[i + 1] : null;
            Setup();
            CombatChecks.Run();
            var ok = Build(outDir);
            EditorApplication.Exit(ok ? 0 : 1);
        }

        public static bool Build(string outDir)
        {
            if (!File.Exists(ScenePath)) Setup();
            var repo = RepoRoot();
            outDir ??= repo != null ? Path.Combine(repo, "public", "unity", "avci-forge") : "Builds/avci-forge";
            if (repo != null)
            {
                // Protect the two published builds and their parent directories.
                var output = Path.GetFullPath(outDir).TrimEnd(Path.DirectorySeparatorChar);
                foreach (var old in new[] { "avci", "avci-arpg", "avci-horde" })
                {
                    var published = Path.GetFullPath(Path.Combine(repo, "public", "unity", old));
                    if (string.Equals(output, published, StringComparison.OrdinalIgnoreCase) ||
                        output.StartsWith(published + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase) ||
                        published.StartsWith(output + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase))
                        throw new Exception("Gece Hücumu mevcut Unity sürümlerinin üzerine derlenemez. avci-forge klasörünü kullan.");
                }
            }
            if (repo != null)
                foreach (var cls in PlayerClasses.All)
                    if (!File.Exists(Path.Combine(repo, "public", "avci", "models", cls.model)))
                        throw new Exception("9.2 sınıf varlığı eksik: " + cls.model);
            if (Directory.Exists(outDir)) Directory.Delete(outDir, true);
            var report = BuildPipeline.BuildPlayer(new BuildPlayerOptions
            {
                scenes = new[] { ScenePath },
                locationPathName = outDir,
                target = BuildTarget.WebGL,
                options = BuildOptions.None,
            });
            var s = report.summary;
            Debug.Log($"[Oyunbilgi] WebGL derlemesi: {s.result}, {s.totalSize / 1048576f:0.0} MB, {s.totalTime.TotalSeconds:0} sn -> {outDir}");
            if (s.result != BuildResult.Succeeded) return false;
            // Siteye yalnızca Build klasörü gerekir: sayfa public/avci-forge.html'dir.
            foreach (var f in new[] { "index.html" }) { var p = Path.Combine(outDir, f); if (File.Exists(p)) File.Delete(p); }
            var tpl = Path.Combine(outDir, "TemplateData"); if (Directory.Exists(tpl)) Directory.Delete(tpl, true);
            // The marker is emitted only by this successful Unity build, never by npm.
            var buildDir = Path.Combine(outDir, "Build");
            File.WriteAllText(Path.Combine(buildDir, "forge-revision.json"),
                "{\"revision\":\"9.2\",\"unity\":\"" + Application.unityVersion + "\"}");
            return true;
        }

        // Material assets reference the imported normal textures before WebGL builds, so URP retains
        // the normal-map shader variant instead of relying on a runtime keyword after stripping.
        static Material MakeSurface(string name, string texture, float smoothness, float bump)
        {
            const string art = "Packages/com.oyunbilgi.avci/Art/";
            var colorPath = art + texture + ".png";
            var normalPath = art + texture + "-normal.png";
            var color = AssetDatabase.LoadAssetAtPath<Texture2D>(colorPath);
            var normal = AssetDatabase.LoadAssetAtPath<Texture2D>(normalPath);
            if (!color || !normal || !(AssetImporter.GetAtPath(normalPath) is TextureImporter importer) ||
                importer.textureType != TextureImporterType.NormalMap)
                throw new Exception("Mezarlık PBR dokusu eksik veya normal map olarak içe aktarılmadı: " + normalPath);
            return MakeMaterial(name, "Universal Render Pipeline/Lit", m =>
            {
                m.enableInstancing = true;
                m.SetColor("_BaseColor", Color.white);
                m.SetTexture("_BaseMap", color);
                m.SetTexture("_BumpMap", normal);
                m.EnableKeyword("_NORMALMAP");
                m.SetFloat("_BumpScale", bump);
                m.SetFloat("_Metallic", 0f);
                m.SetFloat("_Smoothness", smoothness);
            });
        }

        static Material MakeMaterial(string name, string shader, Action<Material> init)
        {
            var path = $"{Dir}/{name}.mat";
            var m = AssetDatabase.LoadAssetAtPath<Material>(path);
            var sh = Shader.Find(shader);
            if (!sh) throw new Exception("Gölgelendirici bulunamadı: " + shader + " (proje URP kullanıyor mu?)");
            if (!m) { m = new Material(sh); AssetDatabase.CreateAsset(m, path); }
            m.shader = sh; init(m); EditorUtility.SetDirty(m);
            return m;
        }

        // Proje Universal 3D şablonundan açılmadıysa bir URP varlığı oluşturur.
        static void EnsurePipeline()
        {
            if (GraphicsSettings.defaultRenderPipeline is UniversalRenderPipelineAsset) return;
            Directory.CreateDirectory(Dir);
            var data = ScriptableObject.CreateInstance<UniversalRendererData>();
            AssetDatabase.CreateAsset(data, Dir + "/URP-Renderer.asset");
            var ppGuid = AssetDatabase.FindAssets("t:PostProcessData").FirstOrDefault();
            if (ppGuid != null) data.postProcessData = AssetDatabase.LoadAssetAtPath<PostProcessData>(AssetDatabase.GUIDToAssetPath(ppGuid));
            var asset = UniversalRenderPipelineAsset.Create(data);
            AssetDatabase.CreateAsset(asset, Dir + "/URP.asset");
            GraphicsSettings.defaultRenderPipeline = asset;
            for (int q = 0; q < QualitySettings.names.Length; q++) { QualitySettings.SetQualityLevel(q, false); QualitySettings.renderPipeline = asset; }
            AssetDatabase.SaveAssets();
            Debug.Log("[Oyunbilgi] URP varlığı oluşturuldu.");
        }
    }
}
