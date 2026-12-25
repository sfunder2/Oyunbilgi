// Zemin çeşitliliği: döşeme tekrarını kıran yumuşak lekeler, kar yığıntıları ve kor çatlakları.
// Tek birleşik köşe-renkli ağ; çarpıştırıcı, gölge ve oynanış etkisi yok.
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Rendering;

namespace Oyunbilgi.Avci
{
    internal static class GroundDetail
    {
        const int Segments = 12;

        public static void Build(Transform root, Material vertex, RegionDef region, bool low)
        {
            if (!vertex) return;
            var random = new System.Random(region.seed + 17);
            var v = new List<Vector3>(); var c = new List<Color>(); var t = new List<int>();
            float Next(float a, float b) => Mathf.Lerp(a, b, (float)random.NextDouble());
            Vector3 On(float x, float z) => new(x, World.SurfaceHeight(x, z) + .012f, z);

            // Merkezi noktası renkli, kenarı saydam, düzensiz bir leke.
            void Patch(float x, float z, float radius, Color color)
            {
                int start = v.Count; v.Add(On(x, z)); c.Add(color);
                var mid = color; mid.a *= .7f; var clear = color; clear.a = 0f;
                float turn = Next(0f, 6.28f), squash = Next(.55f, 1f);
                for (int i = 0; i < Segments; i++)
                {
                    float a = i * Mathf.PI * 2f / Segments, r = radius * Next(.7f, 1.25f);
                    var d = new Vector2(Mathf.Cos(a) * r, Mathf.Sin(a) * r * squash);
                    var w = new Vector2(d.x * Mathf.Cos(turn) - d.y * Mathf.Sin(turn), d.x * Mathf.Sin(turn) + d.y * Mathf.Cos(turn));
                    v.Add(On(x + w.x * .55f, z + w.y * .55f)); c.Add(mid);
                    v.Add(On(x + w.x, z + w.y)); c.Add(clear);
                }
                for (int i = 0; i < Segments; i++)
                {
                    int m0 = start + 1 + i * 2, o0 = m0 + 1, m1 = start + 1 + (i + 1) % Segments * 2, o1 = m1 + 1;
                    t.AddRange(new[] { start, m1, m0, m0, m1, o1, m0, o1, o0 });
                }
            }

            // Zikzak çizgi: aynı noktalar üstünde geniş soluk hale ve ince parlak çekirdek.
            void Strip(Vector2 from, Vector2 to, float width, Color color)
            {
                var side = new Vector2(from.y - to.y, to.x - from.x).normalized * width;
                int s = v.Count;
                v.Add(On(from.x - side.x, from.y - side.y)); v.Add(On(from.x + side.x, from.y + side.y));
                v.Add(On(to.x + side.x, to.y + side.y)); v.Add(On(to.x - side.x, to.y - side.y));
                for (int k = 0; k < 4; k++) c.Add(color);
                t.AddRange(new[] { s, s + 1, s + 2, s, s + 2, s + 3 });
            }
            void Crack(Vector2 from)
            {
                float heading = Next(0f, 6.28f);
                for (int step = 0; step < 7; step++)
                {
                    heading += Next(-.9f, .9f);
                    var to = from + new Vector2(Mathf.Cos(heading), Mathf.Sin(heading)) * Next(.5f, 1f);
                    float taper = 1f - step / 8f;
                    Strip(from, to, .20f * taper, new Color(1f, .28f, .02f, .30f));
                    Strip(from, to, .045f * taper, new Color(1.9f, .85f, .16f, .95f));
                    from = to;
                }
            }

            Color a1, a2;
            switch (region.scenery)
            {
                case RegionScenery.FrozenForest: a1 = new Color(.92f, .95f, 1f, .20f); a2 = new Color(.16f, .30f, .48f, .34f); break;
                case RegionScenery.EmberValley: a1 = new Color(.02f, .015f, .012f, .62f); a2 = new Color(.42f, .10f, .03f, .34f); break;
                default: a1 = new Color(.035f, .028f, .022f, .55f); a2 = new Color(.09f, .17f, .07f, .40f); break;
            }
            int count = low ? 90 : 170;
            for (int i = 0; i < count; i++)
            {
                float a = Next(0f, 6.28f), r = Mathf.Sqrt(Next(0f, 1f)) * 30f;
                Patch(Mathf.Cos(a) * r, Mathf.Sin(a) * r, Next(.7f, 3.1f), i % 2 == 0 ? a1 : a2);
            }
            if (region.scenery == RegionScenery.EmberValley)
                for (int i = 0; i < (low ? 22 : 38); i++)
                {
                    float a = Next(0f, 6.28f), r = Mathf.Sqrt(Next(.04f, 1f)) * 27f;
                    Crack(new Vector2(Mathf.Cos(a), Mathf.Sin(a)) * r);
                }

            var mesh = new Mesh { name = "Zemin ayrıntıları", indexFormat = IndexFormat.UInt32 };
            mesh.SetVertices(v); mesh.SetColors(c); mesh.SetTriangles(t, 0); mesh.RecalculateBounds();
            var go = new GameObject("Zemin ayrıntıları");
            go.transform.SetParent(root, false);
            var owner = go.AddComponent<CemeteryMeshOwner>(); owner.Own(mesh);
            // Savaş uyarılarından ve temas gölgelerinden önce çizilir.
            var material = new Material(vertex) { renderQueue = (int)RenderQueue.Transparent + 1 }; owner.Own(material);
            go.AddComponent<MeshFilter>().sharedMesh = mesh;
            var draw = go.AddComponent<MeshRenderer>();
            draw.sharedMaterial = material; draw.shadowCastingMode = ShadowCastingMode.Off; draw.receiveShadows = false;
        }
    }
}
