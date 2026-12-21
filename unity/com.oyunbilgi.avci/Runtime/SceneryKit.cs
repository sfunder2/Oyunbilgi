// Shared procedural scenery kit for every region: cell-batched static meshes and the small
// set of original primitive profiles (cut blocks, tapered trunks/crowns/rocks). Pure visual
// dressing: no colliders or gameplay state. Chunked meshes keep mobile WebGL draw calls bounded.
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Rendering;

namespace Oyunbilgi.Avci
{
    internal static class SceneryKit
    {
        private const float CellSize = 16f;
        private const int MaxVertices = 60000; // 16-bit index compatibility, even on dense chunks.

        private sealed class Chunk
        {
            public readonly List<CombineInstance> Parts = new();
            public int Vertices;
        }

        internal sealed class Batcher
        {
            private readonly Dictionary<(Material, int, int), List<Chunk>> cells = new();
            public void Add(Mesh mesh, Material material, Vector3 position, Vector3 scale, Quaternion rotation)
            {
                var key = (material, Mathf.FloorToInt(position.x / CellSize), Mathf.FloorToInt(position.z / CellSize));
                if (!cells.TryGetValue(key, out var chunks)) cells.Add(key, chunks = new List<Chunk>());
                if (chunks.Count == 0 || chunks[chunks.Count - 1].Vertices + mesh.vertexCount > MaxVertices)
                    chunks.Add(new Chunk());
                var chunk = chunks[chunks.Count - 1];
                chunk.Parts.Add(new CombineInstance { mesh = mesh, transform = Matrix4x4.TRS(position, rotation, scale) });
                chunk.Vertices += mesh.vertexCount;
            }

            public CemeteryMeshOwner Finish(Transform root, bool low, Mesh[] prototypes, string label = "Bölge çevresi")
            {
                var group = new GameObject(label).transform;
                group.SetParent(root, false);
                var owner = group.gameObject.AddComponent<CemeteryMeshOwner>();
                foreach (var source in prototypes) owner.Own(source);
                var shadowRange = low ? 0 : 3;
                foreach (var cell in cells)
                {
                    var (material, x, z) = cell.Key;
                    // Keep the chunks local to their own centers, preserving precise bounds/culling.
                    var origin = new Vector3((x + 0.5f) * CellSize, 0, (z + 0.5f) * CellSize);
                    foreach (var chunk in cell.Value)
                    {
                        for (int i = 0; i < chunk.Parts.Count; i++)
                        {
                            var part = chunk.Parts[i];
                            part.transform = Matrix4x4.Translate(-origin) * part.transform;
                            chunk.Parts[i] = part;
                        }
                        var mesh = new Mesh { name = label + " hücresi", indexFormat = IndexFormat.UInt16 };
                        mesh.CombineMeshes(chunk.Parts.ToArray(), true, true);
                        mesh.RecalculateBounds();
                        var go = new GameObject("Çevre hücresi");
                        go.transform.SetParent(group, false);
                        go.transform.localPosition = origin;
                        go.AddComponent<MeshFilter>().sharedMesh = mesh;
                        var renderer = go.AddComponent<MeshRenderer>();
                        renderer.sharedMaterial = material;
                        renderer.shadowCastingMode = !low && Mathf.Abs(x) <= shadowRange && Mathf.Abs(z) <= shadowRange
                            ? ShadowCastingMode.On : ShadowCastingMode.Off;
                        renderer.receiveShadows = !low;
                        owner.Own(mesh);
                        mesh.UploadMeshData(true);
                    }
                }
                return owner;
            }
        }

        internal static Vector3 AtGround(Vector3 p) => new(p.x, World.Height(p.x,p.z),p.z);
        internal static float Range(System.Random r,float a,float b) => Mathf.Lerp(a,b,(float)r.NextDouble());
        internal static void Local(Batcher b,Mesh m,Material mat,Vector3 origin,Quaternion rotation,Vector3 pos,Vector3 scale,Quaternion? extra=null)
            => b.Add(m,mat,origin+rotation*pos,scale,rotation*(extra??Quaternion.identity));

        internal static void Beam(Batcher b,Mesh m,Material mat,Vector3 start,Vector3 end,float width)
        {
            var d=end-start;
            b.Add(m,mat,(start+end)*.5f,new Vector3(width,d.magnitude,width),Quaternion.FromToRotation(Vector3.up,d.normalized));
        }

        // Convex profile with UVs on both faces and the individual stone edges.
        internal static Mesh Extrude(string name, Vector2[] shape)
        {
            var v=new List<Vector3>(); var uv=new List<Vector2>(); var t=new List<int>();
            for(int face=0;face<2;face++)
            {
                int start=v.Count; float z=face==0?.5f:-.5f;
                foreach(var p in shape) { v.Add(new Vector3(p.x,p.y,z)); uv.Add(p+Vector2.one*.5f); }
                for(int j=1;j<shape.Length-1;j++)
                {
                    t.Add(start); t.Add(start+(face==0?j:j+1)); t.Add(start+(face==0?j+1:j));
                }
            }
            for(int i=0;i<shape.Length;i++)
            {
                int j=(i+1)%shape.Length,k=v.Count;
                v.Add(new Vector3(shape[i].x,shape[i].y,-.5f)); v.Add(new Vector3(shape[j].x,shape[j].y,-.5f));
                v.Add(new Vector3(shape[j].x,shape[j].y,.5f)); v.Add(new Vector3(shape[i].x,shape[i].y,.5f));
                uv.Add(Vector2.zero); uv.Add(Vector2.right); uv.Add(Vector2.one); uv.Add(Vector2.up);
                t.AddRange(new[]{k,k+1,k+2,k,k+2,k+3});
            }
            return Make(name,v,uv,t);
        }

        // UV seam is duplicated; rings give the fir and trunk more natural silhouettes.
        internal static Mesh Tapered(string name,int sides,bool foliage)
        {
            var vertices=new List<Vector3>(); var uv=new List<Vector2>(); var tris=new List<int>();
            float[] rings=foliage?new[]{1f,.70f,.34f,.045f}:new[]{.56f,.49f,.32f,.16f};
            for(int r=0;r<rings.Length;r++)
            {
                float f=r/(float)(rings.Length-1);
                for(int i=0;i<=sides;i++)
                {
                    float a=(i%sides)/(float)sides*Mathf.PI*2, wobble=1f+.13f*Mathf.Sin(a*3+r*.72f);
                    float rad=rings[r]*.5f*wobble;
                    float y=f-.5f;
                    if(foliage&&r==0) y+=.065f*Mathf.Cos(a*4);
                    vertices.Add(new Vector3(Mathf.Cos(a)*rad+.10f*f,y,Mathf.Sin(a)*rad+.06f*f));
                    uv.Add(new Vector2(i/(float)sides,f));
                }
            }
            for(int r=0;r<rings.Length-1;r++)
                for(int i=0;i<sides;i++)
                {
                    int a=r*(sides+1)+i,b=a+1,c=a+sides+1,d=c+1;
                    tris.AddRange(new[]{a,c,b,b,c,d});
                }
            // Cap the bottom and tip; reuse rim normals to stay lightweight.
            int bottom=vertices.Count; vertices.Add(new Vector3(0,-.5f,0)); uv.Add(new Vector2(.5f,0));
            int top=vertices.Count; vertices.Add(new Vector3(.10f,.5f,.06f)); uv.Add(new Vector2(.5f,1));
            int last=(rings.Length-1)*(sides+1);
            for(int i=0;i<sides;i++) tris.AddRange(new[]{bottom,i,i+1,top,last+i+1,last+i});
            return Make(name,vertices,uv,tris);
        }

        internal static Mesh Make(string name,List<Vector3> v,List<Vector2> uv,List<int> t)
        {
            var mesh=new Mesh { name=name };
            mesh.SetVertices(v); mesh.SetUVs(0,uv); mesh.SetTriangles(t,0);
            mesh.RecalculateNormals(); mesh.RecalculateTangents(); mesh.RecalculateBounds();
            return mesh;
        }

        // Common octagonal cut-stone block, used by every region's walls, rims and monuments.
        internal static Mesh Block() => Extrude("Yontulmuş blok", new[] {
            new Vector2(-.42f,-.5f), new Vector2(.42f,-.5f), new Vector2(.5f,-.42f), new Vector2(.5f,.42f),
            new Vector2(.42f,.5f), new Vector2(-.42f,.5f), new Vector2(-.5f,.42f), new Vector2(-.5f,-.42f) });
    }
}
