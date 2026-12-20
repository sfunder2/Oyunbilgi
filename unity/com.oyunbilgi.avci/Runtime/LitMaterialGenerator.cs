using GLTFast;
using GLTFast.Logging;
using GLTFast.Materials;
using GLTFast.Schema;
using UnityEngine;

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
            m.SetFloat("_Smoothness", 0.25f);
            return m;
        }

        public void SetLogger(ICodeLogger logger) { }
    }
}
