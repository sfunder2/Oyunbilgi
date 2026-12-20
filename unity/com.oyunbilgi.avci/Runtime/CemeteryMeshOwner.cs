using System.Collections.Generic;
using UnityEngine;

namespace Oyunbilgi.Avci
{
    // Runtime-created combined meshes and tint materials belong to this scene, not the asset cache.
    public sealed class CemeteryMeshOwner : MonoBehaviour
    {
        private readonly List<UnityEngine.Object> owned=new();
        public void Own(UnityEngine.Object o) { if(o) owned.Add(o); }
        private void OnDestroy() { foreach(var o in owned) if(o) Destroy(o); }
    }
}
