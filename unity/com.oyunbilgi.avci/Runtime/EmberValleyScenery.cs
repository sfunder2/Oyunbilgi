// Kor Vadisi (region "kor-vadisi"): kara kaya sivrilikleri, parlayan kor damarları, yanmış ağaçlar
// ve uzakta bir ocak kapısı. Yalnızca görsel dekor; yürünebilir dairenin içinde yüksek nesne yoktur.
using System.Collections.Generic;
using UnityEngine;
using static Oyunbilgi.Avci.SceneryKit;

namespace Oyunbilgi.Avci
{
    internal static class EmberValleyScenery
    {
        public static CemeteryMeshOwner Build(Transform root, Material lit, Material stone, Material bark, bool low, List<Vector3> spawns, int seed = 90521)
        {
            var random = new System.Random(seed);
            var b = new Batcher();
            var block = Block();
            var spire = Tapered("Bazalt sivrisi", 6, false);
            var rock = Tapered("Kül yığını", 8, false);
            var trunk = Tapered("Yanık gövde", 6, false);

            var basalt = World.Tint(lit, new Color(.075f,.058f,.06f), .35f);
            var ash = World.Tint(lit, new Color(.17f,.14f,.13f), .05f);
            var char0 = World.Tint(lit, new Color(.05f,.035f,.03f), .1f);
            var lava = World.Tint(lit, new Color(.20f,.04f,.01f), .5f);
            lava.EnableKeyword("_EMISSION"); lava.SetColor("_EmissionColor", new Color(3.2f,.85f,.08f));

            // Canavarların çıktığı kor ocakları sınırın hemen dışındadır.
            for (int i = 0; i < 10; i++)
            {
                float a = i / 10f * Mathf.PI * 2f + .2f, r = World.ArenaRadius + 1.9f + (i % 2) * 1.1f;
                var flat = new Vector3(Mathf.Cos(a) * r, 0, Mathf.Sin(a) * r);
                spawns.Add(flat + (Vector3.zero - flat).normalized * 1.3f);
                var p = AtGround(flat);
                b.Add(rock, lava, p + Vector3.up * .06f, new Vector3(1.5f, .14f, 1.3f), Quaternion.Euler(0, a * Mathf.Rad2Deg, 0));
                for (int k = 0; k < 5; k++)
                {
                    float t = k * 72f * Mathf.Deg2Rad;
                    var o = new Vector3(Mathf.Cos(t) * .95f, .18f, Mathf.Sin(t) * .85f);
                    b.Add(rock, basalt, p + o, new Vector3(.6f, Range(random, .3f, .65f), .55f), Quaternion.Euler(0, Range(random, 0, 360), 0));
                }
            }

            // Sınır taşları; her dördüncüsünde kor damarı.
            for (int i = 0; i < 76; i++)
            {
                float angle = i * Mathf.PI * 2f / 76f;
                var pos = AtGround(new Vector3(Mathf.Sin(angle) * World.ArenaRadius, 0, Mathf.Cos(angle) * World.ArenaRadius));
                var rot = Quaternion.Euler(0, angle * Mathf.Rad2Deg, 0);
                b.Add(block, stone, pos + Vector3.up * .04f, new Vector3(1.22f, .09f, .48f), rot);
                if (i % 4 == 0) b.Add(block, lava, pos + Vector3.up * .095f, new Vector3(.62f, .02f, .08f), rot);
            }
            for (int i = 0; i < 24; i++)
            {
                float angle = i * Mathf.PI * 2f / 24f;
                var pos = AtGround(new Vector3(Mathf.Sin(angle) * 3.5f, 0, Mathf.Cos(angle) * 3.5f));
                var rot = Quaternion.Euler(0, angle * Mathf.Rad2Deg, 0);
                b.Add(block, stone, pos + Vector3.up * .025f, new Vector3(.78f, .05f, .30f), rot);
                if (i % 3 == 0) b.Add(block, lava, pos + Vector3.up * .055f, new Vector3(.42f, .012f, .05f), rot);
            }

            // Uzaktaki ocak kapısı: iki dev sütun ve kızgın eşik.
            var gate = AtGround(new Vector3(0, 0, 25f));
            for (int side = -1; side <= 1; side += 2)
            {
                b.Add(spire, basalt, gate + new Vector3(side * 4f, 4f, 0), new Vector3(3.2f, 8f, 3f), Quaternion.Euler(0, side * 25f, side * 4f));
                b.Add(block, lava, gate + new Vector3(side * 2.9f, 2f, -.6f), new Vector3(.16f, 3.6f, .16f), Quaternion.Euler(0, 0, side * 5f));
            }
            b.Add(block, basalt, gate + Vector3.up * 6.4f, new Vector3(8.4f, 1f, 1.3f), Quaternion.identity);
            b.Add(block, lava, gate + Vector3.up * .08f, new Vector3(5.2f, .12f, 1.4f), Quaternion.identity);

            // Kaya sivrilikleri ve yanmış ağaçlar.
            int count = low ? 110 : 220;
            for (int i = 0; i < count; i++)
            {
                float a = Range(random, 0, Mathf.PI * 2), radius = Range(random, 22.5f, 78f);
                if (i < 24) { a = i / 24f * Mathf.PI * 2; radius = Range(random, 24, 30); }
                var flat = new Vector3(Mathf.Cos(a) * radius, 0, Mathf.Sin(a) * radius);
                if (Mathf.Abs(flat.x) < 7 && flat.z > 18 && flat.z < 33) continue;
                var p = AtGround(flat); var rot = Quaternion.Euler(0, Range(random, 0, 360), 0);
                float h = Range(random, 3.5f, 9f), width = Range(random, .9f, 2.4f);
                // Kamera tarafındaki yakın dekor kısa kalır; telefonda oyun alanını kapatmaz.
                if (radius < 45f && Vector3.Dot(flat.normalized, new Vector3(-.707f, 0, -.707f)) > .35f) { h *= .35f; width *= .7f; }
                if (i % 3 == 0)
                {
                    Local(b, trunk, char0, p, rot, new Vector3(0, h * .4f, 0), new Vector3(width * .25f, h * .8f, width * .25f));
                    for (int k = 0; k < 3; k++)
                    {
                        var branch = Quaternion.Euler(0, k * 125 + Range(random, -20, 20), 0);
                        var start = p + Vector3.up * (h * (.4f + k * .11f));
                        Beam(b, trunk, char0, start, start + branch * new Vector3(Range(random, .8f, 1.7f), Range(random, .6f, 1.3f), 0), width * .12f);
                    }
                    continue;
                }
                b.Add(spire, basalt, p + Vector3.up * (h * .46f), new Vector3(width, h, width), rot);
                b.Add(rock, ash, p + Vector3.up * .08f, new Vector3(width * 1.7f, .34f, width * 1.5f), rot);
                if (i % 7 == 1) b.Add(rock, lava, p + rot * new Vector3(width * 1.1f, .05f, 0), new Vector3(1.3f, .1f, .5f), rot);
            }

            return b.Finish(root, low, new[] { block, spire, rock, trunk });
        }
    }
}
