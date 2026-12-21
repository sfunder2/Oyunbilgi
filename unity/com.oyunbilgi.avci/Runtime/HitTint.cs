using System.Collections.Generic;
using UnityEngine;

namespace Oyunbilgi.Avci
{
    // Renderer property blocks keep all shared imported materials unchanged. Clearing only the
    // touched slots is essential on pooled enemies; no new material is created for a hit.
    public sealed class HitTint
    {
        struct Slot { public Renderer renderer; public int index; public Color baseColor, emission; }
        readonly List<Slot> slots = new();
        readonly MaterialPropertyBlock block = new();
        static readonly int BaseColor = Shader.PropertyToID("_BaseColor");
        static readonly int Emission = Shader.PropertyToID("_EmissionColor");
        float remaining;
        public HitTint(GameObject model)
        {
            foreach(var r in model.GetComponentsInChildren<Renderer>(true))
            {
                var materials = r.sharedMaterials;
                for(int i=0;i<materials.Length;i++)
                {
                    var m=materials[i];
                    if(!m || !m.HasProperty(BaseColor) || !m.HasProperty(Emission)) continue;
                    slots.Add(new Slot { renderer=r,index=i,baseColor=m.GetColor(BaseColor),emission=m.GetColor(Emission) });
                }
            }
        }
        public void Pulse(Color color, bool reducedMotion)
        {
            if(reducedMotion) return;
            remaining=.10f;
            foreach(var s in slots)
            {
                if(!s.renderer || !s.renderer.enabled) continue;
                block.Clear();
                block.SetColor(BaseColor,Color.Lerp(s.baseColor,color,.35f));
                block.SetColor(Emission,s.emission+color*.5f);
                s.renderer.SetPropertyBlock(block,s.index);
            }
        }
        public void Tick(float dt)
        {
            if(remaining<=0) return;
            remaining-=dt;
            if(remaining<=0) Clear();
        }
        public void Clear()
        {
            remaining=0;
            foreach(var s in slots) if(s.renderer) s.renderer.SetPropertyBlock(null,s.index);
        }
    }
}
