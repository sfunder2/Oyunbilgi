// Original geometry for Albastı'nın Mezarlığı. Pure visual dressing: no colliders,
// enemy spawn changes, or gameplay state. Chunked meshes keep mobile WebGL draw calls bounded.
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Rendering;

namespace Oyunbilgi.Avci
{
    internal static class CemeteryScenery
    {
        private const float CellSize = 16f;
        private const int MaxVertices = 60000; // 16-bit index compatibility, even on dense chunks.

        private sealed class Chunk
        {
            public readonly List<CombineInstance> Parts = new();
            public int Vertices;
        }

        private sealed class Batcher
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

            public CemeteryMeshOwner Finish(Transform root, bool low, Mesh[] prototypes)
            {
                var group = new GameObject("Mezarlık çevresi").transform;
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
                        var mesh = new Mesh { name = "Mezarlık hücresi", indexFormat = IndexFormat.UInt16 };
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

        public static CemeteryMeshOwner Build(Transform root, Material lit, Material stone, Material bark, bool low, List<Vector3> graves)
        {
            var random = new System.Random(42075);
            var b = new Batcher();
            var block = Extrude("Yontulmuş blok", new[] {
                new Vector2(-.42f,-.5f), new Vector2(.42f,-.5f), new Vector2(.5f,-.42f), new Vector2(.5f,.42f),
                new Vector2(.42f,.5f), new Vector2(-.42f,.5f), new Vector2(-.5f,.42f), new Vector2(-.5f,-.42f) });
            var head = Extrude("Sivri kemerli mezar", new[] {
                new Vector2(-.5f,-.5f), new Vector2(.5f,-.5f), new Vector2(.5f,.16f), new Vector2(.34f,.32f),
                new Vector2(0,.5f), new Vector2(-.34f,.32f), new Vector2(-.5f,.16f) });
            var roundHead = Extrude("Yuvarlak mezar", new[] {
                new Vector2(-.5f,-.5f), new Vector2(.5f,-.5f), new Vector2(.5f,.1f), new Vector2(.44f,.28f),
                new Vector2(.26f,.44f), new Vector2(0,.5f), new Vector2(-.26f,.44f), new Vector2(-.44f,.28f), new Vector2(-.5f,.1f) });
            var trunk = Tapered("Eğri gövde", 7, false);
            var crown = Tapered("Düzensiz çam tepesi", 9, true);
            var rock = Tapered("Yontulmamış kaya", 8, false);
            var leaf = new[] {
                World.Tint(lit, new Color(.11f,.22f,.17f)),
                World.Tint(lit, new Color(.14f,.26f,.20f)),
                World.Tint(lit, new Color(.15f,.20f,.17f))
            };
            var dark = World.Tint(lit, new Color(.075f,.085f,.078f));
            var moss = World.Tint(lit, new Color(.20f,.27f,.16f));
            var ember = World.Tint(lit, new Color(.52f,.29f,.12f));
            // No extra point lights: these jewel-colored lantern inserts are decorative.

            // Keep gravestones beyond the walkable boundary: a horde run needs unobstructed lanes.
            for (int i = 0; i < 12; i++)
            {
                float a = i / 12f * Mathf.PI * 2f + .2f, r = World.ArenaRadius + 1.6f + (i % 2) * 1.3f;
                var p = new Vector3(Mathf.Cos(a)*r, 0, Mathf.Sin(a)*r);
                graves.Add(p + (Vector3.zero - p).normalized * 1.3f);
                var pos = AtGround(p);
                var face = Quaternion.LookRotation(-p.normalized) * Quaternion.Euler(0, Range(random,-7,7), Range(random,-5,5));
                float h = Range(random,1.15f,1.65f);
                Local(b, block, stone, pos, face, new Vector3(0,.10f,0), new Vector3(1.0f,.22f,.65f));
                Local(b, i%2==0 ? head : roundHead, stone, pos, face, new Vector3(0,h*.5f+.2f,0), new Vector3(.86f,h,.25f));
                // Dark inset, relief and two short engraved bands on the inward-facing front.
                Local(b, i%2==0 ? head : roundHead, dark, pos, face, new Vector3(0,h*.50f+.2f,.135f), new Vector3(.63f,h*.70f,.035f));
                Local(b, block, stone, pos, face, new Vector3(0,h*.57f+.2f,.16f), new Vector3(.11f,.42f,.035f));
                Local(b, block, stone, pos, face, new Vector3(0,h*.57f+.27f,.165f), new Vector3(.38f,.10f,.035f));
                Local(b, block, stone, pos, face, new Vector3(0,h*.29f+.2f,.16f), new Vector3(.38f,.045f,.03f));
                Local(b, block, stone, pos, face, new Vector3(0,h*.23f+.2f,.16f), new Vector3(.26f,.045f,.03f));
                // Grave bed extends outward; no tall obstacle at the skeleton's inward spawn.
                Local(b, block, stone, pos, face, new Vector3(0,.04f,-.82f), new Vector3(.96f,.14f,1.35f));
                Local(b, block, moss, pos, face, new Vector3(0,.115f,-.82f), new Vector3(.75f,.035f,1.05f));
            }

            // Low broken stone rim makes the movement boundary readable even on a phone.
            // A flat concentric ritual floor marks the center without blocking characters.
            for (int i = 0; i < 76; i++)
            {
                float angle = i * Mathf.PI * 2f / 76f;
                var pos = AtGround(new Vector3(Mathf.Sin(angle) * World.ArenaRadius, 0, Mathf.Cos(angle) * World.ArenaRadius));
                b.Add(block, i % 7 == 0 ? dark : stone, pos + Vector3.up * .04f,
                    new Vector3(1.22f,.09f,.48f), Quaternion.Euler(0, angle * Mathf.Rad2Deg, 0));
            }
            for (int i = 0; i < 24; i++)
            {
                float angle = i * Mathf.PI * 2f / 24f;
                var pos = AtGround(new Vector3(Mathf.Sin(angle) * 3.5f, 0, Mathf.Cos(angle) * 3.5f));
                b.Add(block, i % 3 == 0 ? dark : stone, pos + Vector3.up * .025f,
                    new Vector3(.78f,.05f,.30f), Quaternion.Euler(0, angle * Mathf.Rad2Deg, 0));
            }

            // A ruined ceremonial gate in the distance, fully outside the playable circle.
            Gate(b, block, stone, dark, ember);
            for (int j = 0; j < 8; j++)
            {
                float a = .48f+j*.83f, r = 19.8f + (j%3)*1.7f;
                var p = AtGround(new Vector3(Mathf.Sin(a)*r,0,Mathf.Cos(a)*r));
                var q = Quaternion.Euler(0,a*Mathf.Rad2Deg,0);
                for(int k=0;k<3+(j%3);k++)
                    Local(b,block,stone,p,q,new Vector3(0,.25f+k*.39f,0),
                        new Vector3(.72f+(k==0?.25f:0),.40f,.65f));
                Local(b,block,stone,p,q,new Vector3(.44f,.15f,.24f),new Vector3(.73f,.25f,.64f),Quaternion.Euler(0,17,10));
            }

            // A varied forest silhouette: tall layered firs, twisted dead branches, root buttresses.
            int trees = low ? 112 : 244;
            for (int i = 0; i < trees; i++)
            {
                float a = Range(random,0,Mathf.PI*2), radius = Range(random,23f,82f);
                if (i < 24) { a = i / 24f * Mathf.PI*2; radius = Range(random,25,30); }
                var flat = new Vector3(Mathf.Cos(a)*radius,0,Mathf.Sin(a)*radius);
                // Keep the central arch silhouette unobstructed.
                if(Mathf.Abs(flat.x)<6 && flat.z>18 && flat.z<32) continue;
                var p = AtGround(flat); var rot = Quaternion.Euler(0,Range(random,0,360),0);
                float h = Range(random,6.0f,11f), width = Range(random,.25f,.46f);
                Local(b,trunk,bark,p,rot,new Vector3(0,h*.48f,0),new Vector3(width,h,width));
                if (i%7==0)
                {
                    for (int k=0;k<4;k++)
                    {
                        var branchRot = Quaternion.Euler(0,k*91+Range(random,-17,17),0);
                        var start = p+Vector3.up*(h*(.43f+k*.067f));
                        var end = start+branchRot*new Vector3(Range(random,1.2f,2.4f),Range(random,.7f,1.5f),0);
                        Beam(b,trunk,bark,start,end,width*.52f);
                        Beam(b,trunk,bark,end,end+branchRot*new Vector3(.4f,.85f,.35f),width*.28f);
                    }
                }
                else
                {
                    for(int k=0;k<4;k++)
                    {
                        float w = h*(.26f-k*.046f);
                        Local(b,crown,leaf[(i+k)%leaf.Length],p,rot,new Vector3(.12f*k,h*(.40f+k*.15f),0),
                            new Vector3(w,h*.35f,w),Quaternion.Euler(0,k*33,0));
                    }
                }
                if (radius<36f)
                    for(int k=0;k<3;k++)
                    {
                        var q = Quaternion.Euler(0,k*120f+a*Mathf.Rad2Deg,0);
                        Beam(b,trunk,bark,p+Vector3.up*.53f,p+q*new Vector3(.75f,.03f,0),width*.53f);
                    }
            }

            // Low rubble near the playable perimeter (tall rocks remain outside it).
            int stones = low ? 52 : 105;
            for(int i=0;i<stones;i++)
            {
                float a=Range(random,0,Mathf.PI*2), radius=Range(random,18.6f,57);
                var p=AtGround(new Vector3(Mathf.Sin(a)*radius,0,Mathf.Cos(a)*radius));
                float s=Range(random,.24f,1.25f);
                b.Add(rock, i%4==0?moss:stone,p+Vector3.up*s*.2f,new Vector3(s*1.4f,s*.65f,s),Quaternion.Euler(0,Range(random,0,360),12));
            }
            // A broken, nearly flush flagstone path toward the gate. Do not obstruct movement.
            for(int j=0;j<9;j++)
            {
                float z=3.2f+j*1.3f;
                for(int i=-1;i<=1;i++)
                {
                    if(random.NextDouble()<.24) continue;
                    var p=AtGround(new Vector3(i*.84f+Range(random,-.11f,.11f),0,z+Range(random,-.18f,.18f)));
                    b.Add(block,stone,p+Vector3.up*.012f,new Vector3(.75f,.065f,.9f),Quaternion.Euler(0,Range(random,-12,12),0));
                }
            }
            var owner=b.Finish(root,low,new[]{block,head,roundHead,trunk,crown,rock});
            // The shared content materials live in the editor-created assets, the generated tints
            // are scene-local and released with their owning GameObject.
            foreach(var mat in leaf) owner.Own(mat);
            owner.Own(dark); owner.Own(moss); owner.Own(ember);
            return owner;
        }

        private static void Gate(Batcher b, Mesh block, Material stone, Material dark, Material ember)
        {
            var p=AtGround(new Vector3(0,0,23.5f));
            var rot=Quaternion.Euler(0,180f,0);
            for(int side=-1;side<=1;side+=2)
            {
                float x=side*2.05f;
                Local(b,block,stone,p,rot,new Vector3(x,.22f,0),new Vector3(1.5f,.45f,1.5f));
                for(int j=0;j<6;j++)
                    Local(b,block,stone,p,rot,new Vector3(x,.70f+j*.5f,0),new Vector3(1.10f,.50f,1.13f));
                Local(b,block,stone,p,rot,new Vector3(x,3.62f,0),new Vector3(1.42f,.35f,1.40f));
                for(int row=0;row<4;row++)
                    for(int col=0;col<4-row;col++)
                        if((row+col+side+8)%5!=0)
                            Local(b,block,stone,p,rot,new Vector3(side*(3.04f+col*.85f),.30f+row*.53f,0),
                                new Vector3(.86f,.55f,.68f),Quaternion.Euler(0,(row%2)*4,0));
                Local(b,block,dark,p,rot,new Vector3(x,2.02f,.62f),new Vector3(.48f,.75f,.20f));
                Local(b,block,ember,p,rot,new Vector3(x,2.10f,.73f),new Vector3(.23f,.39f,.10f));
            }
            // Individual voussoirs form a deep semicircular stone arch, not a flat cutout.
            for(int i=0;i<13;i++)
            {
                float a=(i+.5f)/13f*Mathf.PI;
                var position=new Vector3(Mathf.Cos(a)*2.05f,3.62f+Mathf.Sin(a)*2.05f,0);
                Local(b,block,stone,p,rot,position,new Vector3(.78f,.57f,1.06f),Quaternion.Euler(0,0,a*Mathf.Rad2Deg));
            }
            Local(b,block,stone,p,rot,new Vector3(0,5.88f,0),new Vector3(.56f,.45f,1.12f));
        }

        private static Vector3 AtGround(Vector3 p) => new(p.x, World.Height(p.x,p.z),p.z);
        private static float Range(System.Random r,float a,float b) => Mathf.Lerp(a,b,(float)r.NextDouble());
        private static void Local(Batcher b,Mesh m,Material mat,Vector3 origin,Quaternion rotation,Vector3 pos,Vector3 scale,Quaternion? extra=null)
            => b.Add(m,mat,origin+rotation*pos,scale,rotation*(extra??Quaternion.identity));

        private static void Beam(Batcher b,Mesh m,Material mat,Vector3 start,Vector3 end,float width)
        {
            var d=end-start;
            b.Add(m,mat,(start+end)*.5f,new Vector3(width,d.magnitude,width),Quaternion.FromToRotation(Vector3.up,d.normalized));
        }

        // Convex profile with UVs on both faces and the individual stone edges.
        private static Mesh Extrude(string name, Vector2[] shape)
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
        private static Mesh Tapered(string name,int sides,bool foliage)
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

        private static Mesh Make(string name,List<Vector3> v,List<Vector2> uv,List<int> t)
        {
            var mesh=new Mesh { name=name };
            mesh.SetVertices(v); mesh.SetUVs(0,uv); mesh.SetTriangles(t,0);
            mesh.RecalculateNormals(); mesh.RecalculateTangents(); mesh.RecalculateBounds();
            return mesh;
        }
    }

}
