using GLTFast;
using GLTFast.Logging;
using GLTFast.Materials;
using GLTFast.Schema;
using UnityEngine;
using Material = UnityEngine.Material;

namespace Oyunbilgi.Avci
{
    /// <summary>glTF malzemelerini kendi URP Lit kopyamızla oluşturur. Böylece web derlemesinde glTFast'in
    /// Shader Graph gölgelendiricileri gerekmez ve pembe (eksik gölgelendirici) model riski kalmaz.</summary>
    public class LitMaterialGenerator : IMaterialGenerator
    {
        readonly UnityEngine.Material template;
        public LitMaterialGenerator(UnityEngine.Material template) { this.template = template; }

        public UnityEngine.Material GetDefaultMaterial(bool pointsSupport = false) => new UnityEngine.Material(template);

        public UnityEngine.Material GenerateMaterial(MaterialBase gltfMaterial, IGltfReadable gltf, bool pointsSupport = false)
        {
            var m = new UnityEngine.Material(template) { name = gltfMaterial.name };
            var pbr = gltfMaterial.PbrMetallicRoughness;
            if (pbr != null)
            {
                m.SetColor("_BaseColor", pbr.BaseColor);
                var info = pbr.BaseColorTexture;
                if (info != null && info.index >= 0) m.SetTexture("_BaseMap", gltf.GetTexture(info.index));
            }
            // Pişirilmiş yüzey ayrıntısı. Şablon _NORMALMAP varyantını taşımıyorsa (eski sahne) harita atlanır.
            var normal = gltfMaterial.NormalTexture;
            if (template.IsKeywordEnabled("_NORMALMAP"))
            {
                var map = normal != null && normal.index >= 0 ? gltf.GetTexture(normal.index) : null;
                if (map) { m.SetTexture("_BumpMap", map); m.SetFloat("_BumpScale", 1.15f); }
                else m.SetTexture("_BumpMap", null); // boş yuva düz normal verir
            }
            // Forge material names are authored together with the GLBs. Preserve
            // their distinct metal/leather/cloth response instead of flattening all to matte.
            m.SetFloat("_Smoothness", 0.25f);
            switch (m.name)
            {
                case "forge_dark": Surface(m, .45f, .36f); break;
                case "forge_steel": Surface(m, .72f, .47f); break;
                case "forge_edge": Surface(m, .77f, .57f); break;
                case "forge_bronze": Surface(m, .66f, .44f); break;
                case "forge_bone": Surface(m, 0f, .24f); break;
                case "forge_leather": Surface(m, 0, .11f); break;
                case "forge_cloth": Surface(m, .02f, .08f); m.SetFloat("_Cull", 0); break;
                case "forge_black": Surface(m, .05f, .12f); break;
                case "forge_flesh": Surface(m, 0, .30f); break;
                case "forge_horn": Surface(m, 0, .34f); break;
                case "forge_fur": Surface(m, 0, .05f); break;
                case "forge_char": Surface(m, .05f, .20f); break;
                case "forge_garment": case "forge_wood": Surface(m, 0, .12f); break;
                case "forge_toxic": Surface(m, 0, .5f); Glow(m, new Color(.30f,1.7f,.16f)); break;
                case "forge_soul": Surface(m, .25f, .62f); Glow(m, new Color(.05f,.65f,.7f)); break;
                case "forge_ember": Surface(m, .55f, .72f); Glow(m, new Color(.8f,.13f,.02f)); break;
                case "forge_void": Surface(m, .62f, .69f); Glow(m, new Color(.19f,.06f,.60f)); break;
            }
            return m;
        }

        static void Surface(Material m, float metallic, float smoothness)
        { m.SetFloat("_Metallic", metallic); m.SetFloat("_Smoothness", smoothness); }
        static void Glow(Material m, Color color)
        { m.EnableKeyword("_EMISSION"); m.SetColor("_EmissionColor", color); }

        public void SetLogger(ICodeLogger logger) { }
    }
}
