using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Rendering;

namespace Oyunbilgi.Avci
{
    // One reusable vertex-colour mesh for grounding, attack readability and short-lived
    // presentation. No per-impact GameObjects, material clones, colliders or global hit-stop.
    public sealed class CombatPresentation : MonoBehaviour
    {
        const int LowEffects = 16, HighEffects = 32;
        const int Segments = 20;
        enum EffectType { Slash, Impact, Dash, Shock, Bolt, Death }
        struct Effect
        {
            public EffectType type;
            public Vector3 pos, dir;
            public Color color;
            public float radius, age, duration;
            public int combo;
        }
        readonly List<Effect> effects = new(HighEffects);
        readonly List<Vector3> verts = new(14000);
        readonly List<Color> colors = new(14000);
        readonly List<int> tris = new(21000);
        Mesh mesh;
        MeshRenderer draw;
        bool low;
        public bool ReducedMotion { get; set; }
        public void Init(Material material, bool small)
        {
            low = small;
            mesh = new Mesh { name = "Savaş efektleri / birleşik dinamik ağ" };
            mesh.MarkDynamic();
            gameObject.AddComponent<MeshFilter>().sharedMesh = mesh;
            draw = gameObject.AddComponent<MeshRenderer>();
            draw.sharedMaterial = material;
            draw.shadowCastingMode = ShadowCastingMode.Off;
            draw.receiveShadows = false;
            draw.enabled = false;
        }
        void OnDestroy() { if (mesh) { if (Application.isPlaying) Destroy(mesh); else DestroyImmediate(mesh); } }
        static Color Alpha(Color c, float a) { c.a = Mathf.Clamp01(a); return c; }
        static Color Bright(Color c, float v) => new Color(c.r * v, c.g * v, c.b * v, c.a);
        static Vector3 Direction(Vector3 v) { v.y = 0; return v.sqrMagnitude > .0001f ? v.normalized : Vector3.forward; }
        static Vector3 Floor(Vector3 p, float lift = .055f) => new Vector3(p.x, World.SurfaceHeight(p.x, p.z) + lift, p.z);
        static Vector3 Polar(Vector3 p, Vector3 fwd, float angle, float radius)
            => p + Quaternion.AngleAxis(angle, Vector3.up) * fwd * radius;
        void Add(Effect e)
        {
            int cap = low ? LowEffects : HighEffects;
            if (effects.Count >= cap)
            {
                // Preserve the player's slash and dash over secondary hit sparks.
                int index = effects.FindIndex(x => x.type == EffectType.Impact);
                if (index < 0 && e.type == EffectType.Impact) return;
                effects.RemoveAt(index >= 0 ? index : 0);
            }
            effects.Add(e);
        }
        public void Slash(Vector3 p, Vector3 direction, float reach, int combo, string weapon)
        {
            Color c = AvciGame.ElementColor(weapon, weapon == "dawn" ? new Color(1f,.62f,.12f) : weapon == "void" ? new Color(.65f,.28f,1f) :
                weapon == "ember" ? new Color(1f,.38f,.10f) : new Color(.97f,.77f,.42f));
            Add(new Effect { type = EffectType.Slash, pos = p, dir = Direction(direction),
                color = c, radius = reach, combo = combo, duration = CombatRules.IsHeavy(combo) ? .27f : .19f });
        }
        public void Impact(Vector3 p, Vector3 direction, bool heavy, bool soul = false)
        {
            if (ReducedMotion) return;
            Add(new Effect { type = EffectType.Impact, pos = p + Vector3.up * .8f, dir = Direction(direction),
                color = soul ? new Color(.24f,.8f,1f) : new Color(1f,.68f,.26f),
                combo = heavy ? 3 : 1, duration = heavy ? .25f : .18f });
        }
        public void Dash(Vector3 p, Vector3 direction)
        {
            if (ReducedMotion) return;
            Add(new Effect { type = EffectType.Dash, pos = p, dir = Direction(direction),
                color = new Color(.35f,.78f,1f), radius = 3.84f, duration = .29f });
        }
        public void Shock(Vector3 p, float radius, Color c)
        {
            if (ReducedMotion) return;
            Add(new Effect { type = EffectType.Shock, pos = p, dir = Vector3.forward, radius = radius,
                color = c, duration = .34f });
        }

        // Düşman yok olurken zeminde sönen iz ve yukarı savrulan ruh parçaları.
        public void Death(Vector3 p, float radius, Color c)
        {
            if (ReducedMotion) return;
            Add(new Effect { type = EffectType.Death, pos = p, dir = Vector3.forward, radius = radius, color = c, duration = .55f });
        }

        // Ortası parlak, kenarı saydam zemin diski.
        void Glow(Vector3 p, float radius, Color c)
        {
            int count = low ? 6 : 16;
            var clear = Alpha(c, 0);
            for (int i = 0; i < count; i++)
            {
                float a = i * 360f/count, b = (i+1)*360f/count;
                Triangle(Floor(p,.09f), c, Floor(Polar(p,Vector3.forward,a,radius),.09f), clear, Floor(Polar(p,Vector3.forward,b,radius),.09f), clear);
            }
        }

        void DeathMesh(Effect e, float t)
        {
            float fade = 1f - t;
            Glow(e.pos, e.radius * (1.2f + t), Alpha(Bright(e.color,1.6f), fade * .6f));
            int count = low ? 5 : 9;
            for (int i = 0; i < count; i++)
            {
                var side = Quaternion.AngleAxis(i*137.5f,Vector3.up) * Vector3.forward * e.radius * (.3f + (i%3)*.35f);
                var foot = e.pos + side * (1f + t) + Vector3.up * (.2f + t * (1.3f + (i%4)*.4f));
                Streak(foot, foot + Vector3.up * (.5f * fade + .08f), .06f * fade + .012f, Alpha(Bright(e.color,2.4f), fade));
            }
        }

        // Zincir şimşek ve kor yağmuru: iki nokta arasında kırık, sönen bir çizgi. dir burada varış noktasıdır.
        public void Bolt(Vector3 from, Vector3 to, Color c, float width = .085f)
        {
            Add(new Effect { type = EffectType.Bolt, pos = from, dir = to, radius = width, color = c, duration = .24f });
        }

        // Triangles retain their per-vertex alpha: soft contact shadows and emissive edges
        // are part of the same geometry batch. Terrain projection matches the actual arena.
        void Triangle(Vector3 a, Color ca, Vector3 b, Color cb, Vector3 c, Color cc)
        {
            int n = verts.Count;
            verts.Add(a); verts.Add(b); verts.Add(c);
            colors.Add(ca); colors.Add(cb); colors.Add(cc);
            tris.Add(n); tris.Add(n+1); tris.Add(n+2);
        }
        void Quad(Vector3 a, Vector3 b, Vector3 c, Vector3 d, Color ca, Color cb, Color cc, Color cd)
        {
            int n = verts.Count;
            verts.Add(a); verts.Add(b); verts.Add(c); verts.Add(d);
            colors.Add(ca); colors.Add(cb); colors.Add(cc); colors.Add(cd);
            tris.Add(n); tris.Add(n+1); tris.Add(n+2);
            tris.Add(n); tris.Add(n+2); tris.Add(n+3);
        }

        void Shadow(Vector3 p, float radius, float alpha)
        {
            int count = low ? 10 : 16;
            var dark = new Color(.008f,.012f,.018f,alpha);
            var mid = Alpha(dark, alpha * .75f); var clear = Alpha(dark, 0);
            p = Floor(p, .022f);
            for (int i = 0; i < count; i++)
            {
                float a = i * 360f/count, b = (i+1)*360f/count;
                var m0 = Floor(Polar(p, Vector3.forward, a, radius*.47f), .022f);
                var m1 = Floor(Polar(p, Vector3.forward, b, radius*.47f), .022f);
                var o0 = Floor(Polar(p, Vector3.forward, a, radius), .022f);
                var o1 = Floor(Polar(p, Vector3.forward, b, radius), .022f);
                Triangle(p, dark, m0, mid, m1, mid);
                Quad(m0,m1,o1,o0,mid,mid,clear,clear);
            }
        }

        void ChampionMark(Skeleton s)
        {
            // Permanent gold outline, not a danger zone. Drawn in the shared mesh.
            var p = s.transform.position; var c = new Color(1f,.64f,.16f,.80f);
            float radius = s.Radius + .20f;
            for (int i=0;i<20;i++)
            {
                float a = i * 18f, b = (i+1)*18f;
                Quad(Floor(Polar(p,Vector3.forward,a,radius-.045f),.05f),
                    Floor(Polar(p,Vector3.forward,a,radius+.045f),.05f),
                    Floor(Polar(p,Vector3.forward,b,radius+.045f),.05f),
                    Floor(Polar(p,Vector3.forward,b,radius-.045f),.05f),c,c,c,c);
            }
        }

        void Warning(Skeleton s)
        {
            float radius = s.AttackRadius, half = s.AttackHalfAngle, progress = s.WindupProgress;
            var p = Floor(s.transform.position, .065f);
            var fwd = s.transform.forward;
            var c = s.WarnColor;
            var border = Alpha(c, .9f);
            // Entire dangerous sector is visible from windup start; the inner fill grows
            // toward the exact hit boundary. No flashing red full-screen overlay.
            for (int i = 0; i < Segments; i++)
            {
                float a = Mathf.Lerp(-half,half,i/(float)Segments), b = Mathf.Lerp(-half,half,(i+1)/(float)Segments);
                var outerA = Floor(Polar(p,fwd,a,radius), .07f);
                var outerB = Floor(Polar(p,fwd,b,radius), .07f);
                var innerA = Floor(Polar(p,fwd,a,radius-.075f), .07f);
                var innerB = Floor(Polar(p,fwd,b,radius-.075f), .07f);
                var faint = Alpha(c,.16f);
                Triangle(p,faint,outerA,faint,outerB,faint);
                Quad(innerA,outerA,outerB,innerB,border,border,border,border);
                var fillA = Floor(Polar(p,fwd,a,radius*progress), .08f);
                var fillB = Floor(Polar(p,fwd,b,radius*progress), .08f);
                var fill = Alpha(c,.30f);
                Triangle(Floor(p,.08f),fill,fillA,fill,fillB,fill);
            }
            // Radial edges explicitly expose the escape direction.
            for (int edge = 0; edge < (half > 179f ? 0 : 2); edge++)
            {
                float a = edge == 0 ? -half : half;
                var e = Floor(Polar(p,fwd,a,radius), .085f);
                var v = Quaternion.AngleAxis(90,Vector3.up)*Direction(e-p)*.045f;
                Quad(p-v,p+v,e+v,e-v,border,border,border,border);
            }
        }

        void SlashMesh(Effect e, float t)
        {
            float half = CombatRules.BladeHalfAngle(e.combo);
            float life = 1f-t;
            float sweep = ReducedMotion ? 1f : Mathf.Clamp01(.30f+t*2.9f);
            int n = low ? 16 : 24;
            for (int pass = 0; pass < (low ? 1 : 2); pass++)
            {
                float side = CombatRules.MirrorSwing(e.combo) ? -1 : 1;
                if (pass == 1) side *= -1;
                float r = e.radius * (pass == 0 ? .94f : .68f);
                float height = pass == 0 ? .85f : 1.18f;
                for(int i=0;i<n;i++)
                {
                    float u0 = i/(float)n*sweep, u1 = (i+1)/(float)n*sweep;
                    float a = Mathf.Lerp(-half,half,u0)*side, b = Mathf.Lerp(-half,half,u1)*side;
                    float w0 = (.16f + .58f*Mathf.Sin(u0*Mathf.PI))*(pass == 0 ? 1 : .55f);
                    float w1 = (.16f + .58f*Mathf.Sin(u1*Mathf.PI))*(pass == 0 ? 1 : .55f);
                    Vector3 c0 = Polar(e.pos,e.dir,a,r) + Vector3.up*(height + .25f*Mathf.Sin(a*Mathf.Deg2Rad));
                    Vector3 c1 = Polar(e.pos,e.dir,b,r) + Vector3.up*(height + .25f*Mathf.Sin(b*Mathf.Deg2Rad));
                    var d0 = Direction(c0-e.pos); var d1 = Direction(c1-e.pos);
                    Color hot = Alpha(Bright(e.color,ReducedMotion ? 1.05f : 2.6f),life*.85f);
                    Color soft = Alpha(e.color,0);
                    Quad(c0-d0*w0,c0,c1,c1-d1*w1,soft,hot,hot,soft);
                    Quad(c0,c0+d0*w0*.23f,c1+d1*w1*.23f,c1,hot,soft,soft,hot);
                }
            }
        }

        void Streak(Vector3 a, Vector3 b, float width, Color c)
        {
            Vector3 side = Vector3.Cross(b-a, new Vector3(.5f,1,.5f)).normalized*width;
            if(side.sqrMagnitude < .000001f) side = Vector3.right*width;
            var clear = Alpha(c,0);
            Quad(a-side,a+side,b+side*.1f,b-side*.1f,clear,c,c,clear);
        }
        void ImpactMesh(Effect e, float t)
        {
            int count = low ? 5 : 9;
            float force = CombatRules.IsHeavy(e.combo) ? 1.45f : .85f;
            // Darbe anında kısa bir ışık patlaması.
            if (t < .5f) Glow(new Vector3(e.pos.x, 0, e.pos.z), .95f * force, Alpha(Bright(e.color,1.9f), (.5f - t) * .9f));
            for(int i=0;i<count;i++)
            {
                float angle = i*137.5f;
                Vector3 direction = Quaternion.AngleAxis(angle,Vector3.up)*e.dir + Vector3.up*(.30f+(i%3)*.48f);
                direction.Normalize();
                var tip = e.pos+direction*(.18f + t*1.9f)*force;
                var tail = tip-direction*(.20f+(1-t)*.42f)*force;
                Streak(tail,tip,.052f*(1-t)+.015f,Alpha(Bright(e.color,2.15f),1f-t));
            }
        }
        void BoltMesh(Effect e, float t)
        {
            int n = low ? 5 : 8;
            var hot = Alpha(Bright(e.color, 2.8f), 1f - t);
            var last = e.pos;
            float jag = Mathf.Min(.42f, (e.dir - e.pos).magnitude * .09f);
            for (int i = 1; i <= n; i++)
            {
                float u = i / (float)n;
                var p = Vector3.Lerp(e.pos, e.dir, u);
                if (i < n) p += new Vector3(Mathf.Sin(i * 12.9f + e.pos.x), Mathf.Sin(i * 7.7f + e.pos.z) * .5f, Mathf.Cos(i * 9.3f + e.pos.x)) * jag;
                var side = Vector3.Cross(p - last, new Vector3(.5f, 1, .5f)).normalized * e.radius * (1f - t * .6f);
                Quad(last - side, last + side, p + side, p - side, hot, hot, hot, hot);
                last = p;
            }
        }
        void DashMesh(Effect e, float t)
        {
            for(int i=0;i<3;i++)
            {
                float offset = (i-1)*.31f;
                Vector3 right = Quaternion.AngleAxis(90,Vector3.up)*e.dir;
                var a = Floor(e.pos + right*offset + e.dir*e.radius*Mathf.Max(0,t-.55f), .15f);
                var b = Floor(e.pos + right*offset + e.dir*e.radius*Mathf.Min(1,t*1.65f), .15f);
                Streak(a,b,.09f,Alpha(e.color,(1-t)*.68f));
            }
        }
        void ShockMesh(Effect e,float t)
        {
            float radius = Mathf.Max(.15f,e.radius*t);
            int n = low ? 20 : 32;
            for(int i=0;i<n;i++)
            {
                float a = i*360f/n, b = (i+1)*360f/n;
                Color c = Alpha(Bright(e.color,1.8f),(1-t)*.8f), soft = Alpha(c,0);
                var oa=Floor(Polar(e.pos,e.dir,a,radius),.18f); var ob=Floor(Polar(e.pos,e.dir,b,radius),.18f);
                var ia=Floor(Polar(e.pos,e.dir,a,Mathf.Max(0,radius-.55f)),.10f);
                var ib=Floor(Polar(e.pos,e.dir,b,Mathf.Max(0,radius-.55f)),.10f);
                Quad(ia,oa,ob,ib,soft,c,c,soft);
            }
        }

        // Telefonda gerçek zamanlı gölge kapalı: temas gölgesi güneşten uzağa hafifçe kaydırılır.
        static Vector3 sunSide => Direction(Quaternion.Euler(World.Region.sunEuler) * Vector3.forward);

        public void RenderFrame(Hunter hunter, List<Skeleton> enemies, float dt)
        {
            if (!mesh || !draw || !hunter) return;
            verts.Clear(); colors.Clear(); tris.Clear();
            if (!hunter.Dead) Shadow(hunter.transform.position + sunSide * .24f,.94f,.70f);
            foreach(var e in enemies)
                if(e && !e.Dead) { Shadow(e.transform.position + sunSide * (e.Radius * .35f),e.Radius*1.36f,.56f); if(e.Champion) ChampionMark(e); }
            foreach(var e in enemies) if(e && e.WindingUp && e.Telegraphed) Warning(e);
            for(int i=effects.Count-1;i>=0;i--)
            {
                var e=effects[i]; e.age+=dt;
                if(e.age>=e.duration || (ReducedMotion && e.type != EffectType.Slash && e.type != EffectType.Bolt)) { effects.RemoveAt(i); continue; }
                effects[i]=e;
                float t=e.age/e.duration;
                switch(e.type)
                {
                    case EffectType.Slash: SlashMesh(e,t); break;
                    case EffectType.Impact: ImpactMesh(e,t); break;
                    case EffectType.Dash: DashMesh(e,t); break;
                    case EffectType.Shock: ShockMesh(e,t); break;
                    case EffectType.Bolt: BoltMesh(e,t); break;
                    case EffectType.Death: DeathMesh(e,t); break;
                }
            }
            mesh.Clear(false);
            mesh.SetVertices(verts); mesh.SetColors(colors); mesh.SetTriangles(tris,0,false);
            mesh.bounds = new Bounds(Vector3.zero,new Vector3(80,16,80));
            draw.enabled = verts.Count > 0;
        }
    }
}
