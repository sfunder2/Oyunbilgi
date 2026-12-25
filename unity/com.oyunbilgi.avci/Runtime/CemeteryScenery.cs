// Original geometry for Albastı'nın Mezarlığı (region "mezarlik"). Pure visual dressing: no colliders,
// enemy spawn changes, or gameplay state. Batching and primitives live in SceneryKit.
using System.Collections.Generic;
using UnityEngine;
using static Oyunbilgi.Avci.SceneryKit;
using UnityEngine.Rendering;

namespace Oyunbilgi.Avci
{
    internal static class CemeteryScenery
    {
        public static CemeteryMeshOwner Build(Transform root, Material lit, Material stone, Material bark, bool low, List<Vector3> graves, int seed = 42075)
        {
            var random = new System.Random(seed);
            var b = new Batcher();
            var block = Block();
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
            var bone = World.Tint(lit, new Color(.66f,.60f,.47f), .22f);
            var wax = World.Tint(lit, new Color(.78f,.70f,.52f), .30f);
            var flame = World.Tint(lit, new Color(1f,.55f,.16f));
            flame.EnableKeyword("_EMISSION"); flame.SetColor("_EmissionColor", new Color(5.2f,2.1f,.45f));
            var grassA = World.Tint(lit, new Color(.20f,.30f,.12f));
            var grassB = World.Tint(lit, new Color(.33f,.37f,.17f));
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

            Dressing(b, random, trunk, rock, block, bone, flame, wax, grassA, grassB, low);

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
                // Kamera tarafındaki (ekranın altı) yakın ağaçlar kısa kalır; telefonda oyun alanını ve düğmeleri kapatmasın.
                if (radius < 45f && Vector3.Dot(flat.normalized, new Vector3(-.707f, 0, -.707f)) > .35f) { h *= .4f; width *= .6f; }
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
            var owner=b.Finish(root,low,new[]{block,head,roundHead,trunk,crown,rock},"Mezarlık çevresi");
            // The shared content materials live in the editor-created assets, the generated tints
            // are scene-local and released with their owning GameObject.
            foreach(var mat in leaf) owner.Own(mat);
            owner.Own(dark); owner.Own(moss); owner.Own(ember);
            owner.Own(bone); owner.Own(wax); owner.Own(flame); owner.Own(grassA); owner.Own(grassB);
            return owner;
        }

        // Ankle-high detail inside the arena: grass tufts, scattered bones and candle clusters by the rim.
        // Nothing here blocks movement or hides a ground warning.
        private static void Dressing(Batcher b, System.Random random, Mesh trunk, Mesh rock, Mesh block,
            Material bone, Material flame, Material wax, Material grassA, Material grassB, bool low)
        {
            int tufts = low ? 70 : 150;
            for (int i = 0; i < tufts; i++)
            {
                float a = Range(random,0,Mathf.PI*2), r = 4.2f + Mathf.Sqrt((float)random.NextDouble()) * 14.5f;
                var p = AtGround(new Vector3(Mathf.Cos(a)*r,0,Mathf.Sin(a)*r));
                for (int k = 0; k < 5; k++)
                {
                    float h = Range(random,.16f,.36f);
                    var lean = Quaternion.Euler(Range(random,-30,30),Range(random,0,360),Range(random,-30,30));
                    b.Add(trunk, (i+k)%3==0 ? grassB : grassA, p + lean*new Vector3(0,h*.45f,0) + new Vector3(Range(random,-.12f,.12f),0,Range(random,-.12f,.12f)),
                        new Vector3(.055f,h,.055f), lean);
                }
            }
            for (int i = 0; i < 16; i++)
            {
                float a = i*2.4f, r = 5.5f + (i*1.7f)%10.5f;
                var p = AtGround(new Vector3(Mathf.Cos(a)*r,0,Mathf.Sin(a)*r));
                for (int k = 0; k < 3; k++)
                {
                    var q = Quaternion.Euler(0,Range(random,0,360),90f);
                    var at = p + new Vector3(Range(random,-.4f,.4f),.05f,Range(random,-.4f,.4f));
                    b.Add(trunk,bone,at,new Vector3(.075f,Range(random,.32f,.55f),.075f),q);
                }
                if (i%3==0)
                {
                    b.Add(rock,bone,p+Vector3.up*.12f,new Vector3(.30f,.27f,.33f),Quaternion.Euler(0,a*50f,0));
                    for (int k=0;k<4;k++)
                        b.Add(trunk,bone,p+new Vector3(.42f+k*.11f,.10f,.12f),new Vector3(.045f,.34f,.045f),Quaternion.Euler(28f,0,18f));
                }
            }
            for (int i = 0; i < 12; i++)
            {
                float a = i/12f*Mathf.PI*2f + .33f, r = World.ArenaRadius - .75f;
                for (int k = 0; k < 3; k++)
                {
                    float h = .20f + .13f*((i+k)%3);
                    var p = AtGround(new Vector3(Mathf.Cos(a+k*.021f)*(r+k*.16f),0,Mathf.Sin(a+k*.021f)*(r+k*.16f)));
                    b.Add(block,wax,p+Vector3.up*h*.5f,new Vector3(.12f,h,.12f),Quaternion.Euler(0,k*31,0));
                    b.Add(trunk,flame,p+Vector3.up*(h+.08f),new Vector3(.085f,.17f,.085f),Quaternion.identity);
                }
            }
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
    }
}
