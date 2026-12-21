// Original geometry for Donmuş Orman (region "donmus-orman"): snow-laden firs, pale dead birches,
// ice crystal clusters, a ring of carved balbal stones and the frozen Ayaz Gate in the distance.
// Pure visual dressing: nothing tall inside the walkable circle, no colliders, no gameplay state.
using System.Collections.Generic;
using UnityEngine;
using static Oyunbilgi.Avci.SceneryKit;

namespace Oyunbilgi.Avci
{
    internal static class FrozenForestScenery
    {
        public static CemeteryMeshOwner Build(Transform root, Material lit, Material stone, Material bark, bool low, List<Vector3> spawns, int seed = 77113)
        {
            var random = new System.Random(seed);
            var b = new Batcher();
            var block = Block();
            var shard = Shard();
            var dome = Extrude("Balbal başı", new[] {
                new Vector2(-.5f,-.5f), new Vector2(.5f,-.5f), new Vector2(.5f,.12f), new Vector2(.4f,.34f),
                new Vector2(.2f,.48f), new Vector2(-.2f,.48f), new Vector2(-.4f,.34f), new Vector2(-.5f,.12f) });
            var trunk = Tapered("Eğri gövde", 7, false);
            var crown = Tapered("Karlı çam tepesi", 9, true);
            var rock = Tapered("Kar yığını", 8, false);

            var snow = World.Tint(lit, new Color(.86f,.90f,.96f), .32f);
            var ice = World.Tint(lit, new Color(.52f,.76f,.95f), .88f);
            ice.EnableKeyword("_EMISSION"); ice.SetColor("_EmissionColor", new Color(.05f,.20f,.34f));
            var deepIce = World.Tint(lit, new Color(.30f,.52f,.78f), .92f);
            deepIce.EnableKeyword("_EMISSION"); deepIce.SetColor("_EmissionColor", new Color(.10f,.38f,.70f));
            var birch = World.Tint(lit, new Color(.74f,.72f,.68f), .12f);
            var dark = World.Tint(lit, new Color(.10f,.11f,.13f));
            var needles = new[] {
                World.Tint(lit, new Color(.07f,.16f,.14f)),
                World.Tint(lit, new Color(.09f,.19f,.17f)),
            };

            // Ice crystal clusters stand just beyond the boundary and mark where the frost-bound
            // revenants claw their way out. Inward spawn points stay inside the playable circle.
            for (int i = 0; i < 10; i++)
            {
                float a = i / 10f * Mathf.PI * 2f + .35f, r = World.ArenaRadius + 1.9f + (i % 2) * 1.1f;
                var flat = new Vector3(Mathf.Cos(a) * r, 0, Mathf.Sin(a) * r);
                spawns.Add(flat + (Vector3.zero - flat).normalized * 1.3f);
                var p = AtGround(flat);
                int shards = 3 + i % 3;
                for (int k = 0; k < shards; k++)
                {
                    float h = Range(random, .9f, 2.4f) * (k == 0 ? 1.25f : 1f);
                    var lean = Quaternion.Euler(Range(random, -24, 24), Range(random, 0, 360), Range(random, -24, 24));
                    var offset = new Vector3(Range(random, -.55f, .55f), 0, Range(random, -.55f, .55f));
                    b.Add(shard, k == 0 ? deepIce : ice, p + offset + lean * Vector3.up * (h * .42f), new Vector3(h * .28f, h, h * .28f), lean);
                }
                b.Add(rock, snow, p + Vector3.up * .08f, new Vector3(1.7f, .32f, 1.5f), Quaternion.Euler(0, a * Mathf.Rad2Deg, 0));
            }

            // Frost-crusted boundary rim and a flush ritual ring around the ayaz hearth.
            for (int i = 0; i < 76; i++)
            {
                float angle = i * Mathf.PI * 2f / 76f;
                var pos = AtGround(new Vector3(Mathf.Sin(angle) * World.ArenaRadius, 0, Mathf.Cos(angle) * World.ArenaRadius));
                var rot = Quaternion.Euler(0, angle * Mathf.Rad2Deg, 0);
                b.Add(block, i % 5 == 0 ? ice : stone, pos + Vector3.up * .04f, new Vector3(1.22f, .09f, .48f), rot);
                if (i % 2 == 0) b.Add(block, snow, pos + Vector3.up * .095f, new Vector3(.95f, .03f, .36f), rot);
            }
            for (int i = 0; i < 24; i++)
            {
                float angle = i * Mathf.PI * 2f / 24f;
                var pos = AtGround(new Vector3(Mathf.Sin(angle) * 3.5f, 0, Mathf.Cos(angle) * 3.5f));
                b.Add(block, i % 3 == 0 ? ice : stone, pos + Vector3.up * .025f,
                    new Vector3(.78f, .05f, .30f), Quaternion.Euler(0, angle * Mathf.Rad2Deg, 0));
            }

            // Frozen puddles: nearly flush, glossy, readable from the isometric camera.
            for (int i = 0; i < 5; i++)
            {
                float a = .9f + i * 1.31f, r = 7f + (i % 3) * 2.4f;
                var p = AtGround(new Vector3(Mathf.Cos(a) * r, 0, Mathf.Sin(a) * r));
                var rot = Quaternion.Euler(0, Range(random, 0, 360), 0);
                b.Add(block, ice, p + Vector3.up * .018f, new Vector3(Range(random, 1.6f, 2.6f), .03f, Range(random, 1.1f, 1.8f)), rot);
            }

            // Carved balbal stones face the arena in an outer arc (original simplified figures).
            for (int i = 0; i < 9; i++)
            {
                float a = Mathf.PI * (1.15f + i * .085f) + (i > 4 ? Mathf.PI * .55f : 0f);
                float r = 20.2f + (i % 2) * .9f;
                var p = AtGround(new Vector3(Mathf.Cos(a) * r, 0, Mathf.Sin(a) * r));
                var face = Quaternion.LookRotation(-new Vector3(p.x, 0, p.z).normalized) * Quaternion.Euler(0, Range(random, -8, 8), Range(random, -4, 4));
                float h = Range(random, 1.25f, 1.7f);
                Local(b, block, stone, p, face, new Vector3(0, h * .5f, 0), new Vector3(.62f, h, .38f));
                Local(b, dome, stone, p, face, new Vector3(0, h + .26f, 0), new Vector3(.52f, .52f, .36f));
                Local(b, block, dark, p, face, new Vector3(-.12f, h + .3f, .185f), new Vector3(.08f, .05f, .02f));
                Local(b, block, dark, p, face, new Vector3(.12f, h + .3f, .185f), new Vector3(.08f, .05f, .02f));
                // Folded arms and a cup held at the chest: shallow relief bands on the front face.
                Local(b, block, stone, p, face, new Vector3(0, h * .7f, .2f), new Vector3(.5f, .09f, .04f));
                Local(b, block, stone, p, face, new Vector3(.08f, h * .62f, .21f), new Vector3(.14f, .16f, .05f));
                Local(b, block, dark, p, face, new Vector3(0, h * .35f, .2f), new Vector3(.46f, .04f, .03f));
                Local(b, dome, snow, p, face, new Vector3(0, h + .5f, 0), new Vector3(.48f, .14f, .34f));
                Local(b, rock, snow, p, face, new Vector3(0, .1f, 0), new Vector3(1.1f, .28f, .85f));
            }

            AyazGate(b, block, shard, stone, snow, ice, deepIce);

            // Snow-laden forest: dark fir tiers capped with snow, and pale dead birches.
            int trees = low ? 112 : 236;
            for (int i = 0; i < trees; i++)
            {
                float a = Range(random, 0, Mathf.PI * 2), radius = Range(random, 23f, 82f);
                if (i < 24) { a = i / 24f * Mathf.PI * 2; radius = Range(random, 25, 30); }
                var flat = new Vector3(Mathf.Cos(a) * radius, 0, Mathf.Sin(a) * radius);
                if (Mathf.Abs(flat.x) < 7 && flat.z > 18 && flat.z < 33) continue; // keep the gate readable
                var p = AtGround(flat); var rot = Quaternion.Euler(0, Range(random, 0, 360), 0);
                float h = Range(random, 6.5f, 12f), width = Range(random, .24f, .42f);
                if (i % 6 == 0)
                {
                    Local(b, trunk, birch, p, rot, new Vector3(0, h * .4f, 0), new Vector3(width * .8f, h * .82f, width * .8f));
                    for (int k = 0; k < 3; k++)
                    {
                        var branchRot = Quaternion.Euler(0, k * 120 + Range(random, -20, 20), 0);
                        var start = p + Vector3.up * (h * (.45f + k * .09f));
                        var end = start + branchRot * new Vector3(Range(random, 1f, 2f), Range(random, .8f, 1.4f), 0);
                        Beam(b, trunk, birch, start, end, width * .4f);
                        Beam(b, trunk, snow, start + Vector3.up * .05f, end + Vector3.up * .05f, width * .2f);
                    }
                    continue;
                }
                Local(b, trunk, bark, p, rot, new Vector3(0, h * .3f, 0), new Vector3(width, h * .6f, width));
                for (int k = 0; k < 4; k++)
                {
                    float w = h * (.27f - k * .048f), y = h * (.30f + k * .16f);
                    Local(b, crown, needles[(i + k) % needles.Length], p, rot, new Vector3(.1f * k, y, 0),
                        new Vector3(w, h * .3f, w), Quaternion.Euler(0, k * 33, 0));
                    // Snow sits on the upper half of each tier, slightly smaller so the green rim shows.
                    Local(b, crown, snow, p, rot, new Vector3(.1f * k + .02f, y + h * .07f, 0),
                        new Vector3(w * .8f, h * .19f, w * .8f), Quaternion.Euler(0, k * 33 + 14, 0));
                }
                b.Add(rock, snow, p + Vector3.up * .06f, new Vector3(width * 5f, .3f, width * 4.4f), rot);
            }

            // Wind-shaped drifts and half-buried stones outside the walkable circle.
            int drifts = low ? 46 : 92;
            for (int i = 0; i < drifts; i++)
            {
                float a = Range(random, 0, Mathf.PI * 2), radius = Range(random, 18.8f, 56f);
                var p = AtGround(new Vector3(Mathf.Sin(a) * radius, 0, Mathf.Cos(a) * radius));
                float s = Range(random, .3f, 1.4f);
                bool stoneUnder = i % 3 == 0;
                b.Add(rock, stoneUnder ? stone : snow, p + Vector3.up * s * .15f, new Vector3(s * 1.8f, s * .5f, s * 1.2f), Quaternion.Euler(0, Range(random, 0, 360), 8));
                if (stoneUnder) b.Add(rock, snow, p + Vector3.up * s * .32f, new Vector3(s * 1.4f, s * .22f, s * .95f), Quaternion.Euler(0, Range(random, 0, 360), 0));
            }

            // Snow-dusted flagstone path toward the gate. Flush, never blocking movement.
            for (int j = 0; j < 9; j++)
            {
                float z = 3.2f + j * 1.3f;
                for (int i = -1; i <= 1; i++)
                {
                    if (random.NextDouble() < .3) continue;
                    var p = AtGround(new Vector3(i * .84f + Range(random, -.11f, .11f), 0, z + Range(random, -.18f, .18f)));
                    b.Add(block, (i + j) % 4 == 0 ? snow : stone, p + Vector3.up * .012f, new Vector3(.75f, .065f, .9f), Quaternion.Euler(0, Range(random, -12, 12), 0));
                }
            }

            var owner = b.Finish(root, low, new[] { block, shard, dome, trunk, crown, rock }, "Donmuş Orman çevresi");
            foreach (var m in needles) owner.Own(m);
            owner.Own(snow); owner.Own(ice); owner.Own(deepIce); owner.Own(birch); owner.Own(dark);
            return owner;
        }

        // A trilithon of weathered stone wrapped in ice, with icicles hanging from the lintel.
        private static void AyazGate(Batcher b, Mesh block, Mesh shard, Material stone, Material snow, Material ice, Material deepIce)
        {
            var p = AtGround(new Vector3(0, 0, 23.5f));
            var rot = Quaternion.Euler(0, 180f, 0);
            for (int side = -1; side <= 1; side += 2)
            {
                float x = side * 2.2f;
                Local(b, block, stone, p, rot, new Vector3(x, .25f, 0), new Vector3(1.6f, .5f, 1.5f));
                Local(b, block, stone, p, rot, new Vector3(x, 2.4f, 0), new Vector3(1.05f, 3.9f, 1.0f), Quaternion.Euler(0, 0, side * 1.5f));
                // Ice crystals grow up around each pillar's base.
                for (int k = 0; k < 5; k++)
                {
                    float h = .9f + k * .32f;
                    var lean = Quaternion.Euler(-12f + k * 6f, k * 72f, side * (14f + k * 4f));
                    Local(b, shard, k % 2 == 0 ? ice : deepIce, p, rot, new Vector3(x + side * (.75f + .1f * k), h * .4f, -.6f + k * .3f),
                        new Vector3(h * .3f, h, h * .3f), lean);
                }
                Local(b, block, snow, p, rot, new Vector3(x, .55f, 0), new Vector3(1.75f, .14f, 1.6f));
            }
            Local(b, block, stone, p, rot, new Vector3(0, 4.62f, 0), new Vector3(6.2f, .7f, 1.25f));
            Local(b, block, snow, p, rot, new Vector3(0, 5.04f, 0), new Vector3(6.0f, .18f, 1.1f));
            for (int i = 0; i < 11; i++)
            {
                float x = -2.6f + i * .52f, h = .35f + ((i * 37) % 5) * .12f;
                Local(b, shard, i % 3 == 0 ? deepIce : ice, p, rot, new Vector3(x, 4.27f - h * .5f, .35f - (i % 2) * .7f),
                    new Vector3(h * .22f, h, h * .22f), Quaternion.Euler(180f, i * 29f, 0));
            }
            // A deep-blue crystal heart set into the lintel faces the arena.
            Local(b, shard, deepIce, p, rot, new Vector3(0, 4.62f, .66f), new Vector3(.34f, .62f, .34f), Quaternion.Euler(0, 0, 90f));
        }

        // Hexagonal crystal: straight prism body and a faceted tip; flat-shaded via duplicated rings.
        private static Mesh Shard()
        {
            var v = new List<Vector3>(); var uv = new List<Vector2>(); var t = new List<int>();
            const int sides = 6;
            float[] ys = { -.5f, .22f, .5f };
            float[] rs = { .5f, .44f, 0f };
            for (int band = 0; band < 2; band++)
                for (int i = 0; i < sides; i++)
                {
                    float a0 = i / (float)sides * Mathf.PI * 2f, a1 = (i + 1) / (float)sides * Mathf.PI * 2f;
                    int k = v.Count;
                    v.Add(new Vector3(Mathf.Cos(a0) * rs[band], ys[band], Mathf.Sin(a0) * rs[band]));
                    v.Add(new Vector3(Mathf.Cos(a1) * rs[band], ys[band], Mathf.Sin(a1) * rs[band]));
                    v.Add(new Vector3(Mathf.Cos(a1) * rs[band + 1], ys[band + 1], Mathf.Sin(a1) * rs[band + 1]));
                    v.Add(new Vector3(Mathf.Cos(a0) * rs[band + 1], ys[band + 1], Mathf.Sin(a0) * rs[band + 1]));
                    uv.Add(new Vector2(0, band * .5f)); uv.Add(new Vector2(1, band * .5f));
                    uv.Add(new Vector2(1, band * .5f + .5f)); uv.Add(new Vector2(0, band * .5f + .5f));
                    t.AddRange(new[] { k, k + 2, k + 1, k, k + 3, k + 2 });
                }
            int c = v.Count; v.Add(new Vector3(0, -.5f, 0)); uv.Add(new Vector2(.5f, 0));
            for (int i = 0; i < sides; i++)
            {
                float a0 = i / (float)sides * Mathf.PI * 2f, a1 = (i + 1) / (float)sides * Mathf.PI * 2f;
                int k = v.Count;
                v.Add(new Vector3(Mathf.Cos(a0) * .5f, -.5f, Mathf.Sin(a0) * .5f)); uv.Add(Vector2.zero);
                v.Add(new Vector3(Mathf.Cos(a1) * .5f, -.5f, Mathf.Sin(a1) * .5f)); uv.Add(Vector2.right);
                t.AddRange(new[] { c, k, k + 1 });
            }
            return Make("Buz kristali", v, uv, t);
        }
    }
}
