// Boss çerçevesi: faz, telegraf ve saldırı deseni betikleri. Bölge sonu canavarının yakın dövüşü
// Skeleton'da kalır; bu bileşen onun üstüne alan saldırıları ekler. Her saldırı önce zeminde
// okunabilir bir halka olarak görünür, dolum bitince yalnızca o an alanın içindeki oyuncuya vurur.
// Atılma (dokunulmazlık) ve duraklatma Hunter.Hurt içinde zaten dikkate alınır.
using System.Collections.Generic;
using UnityEngine;

namespace Oyunbilgi.Avci
{
    public sealed class BossBrain : MonoBehaviour
    {
        const float GlobalGap = 2.1f;     // iki desen arasındaki en kısa süre
        const float FirstDelay = 2.6f;    // ortaya çıktıktan sonra ilk desen
        const float PhaseTwoWindup = .88f;
        const int MaxZones = 10;

        sealed class Zone
        {
            public Vector3 center;
            public float inner, outer, appearAt, resolveAt, damage;
            public bool resolved;
            public LineRenderer edge, fill, hole;
        }

        AvciGame game;
        Skeleton body;
        BossDef def;
        public int Phase { get; private set; } = 1;
        float clock, nextPattern, castEnds = -1f;
        readonly float[] ready = new float[8];
        readonly List<Zone> zones = new();
        readonly Stack<LineRenderer> rings = new();
        static readonly Color Strike = new(.98f, .98f, 1f, 1f);

        public void Init(AvciGame g, Skeleton s, BossDef boss)
        {
            game = g; body = s; def = boss;
            Phase = 1; clock = 0f; nextPattern = FirstDelay; castEnds = -1f;
            for (int i = 0; i < ready.Length; i++) ready[i] = 0f;
        }

        public bool Casting => castEnds >= 0f;

        // Shared hit predicate: the same numbers draw the rings and decide the damage.
        public static bool InZone(Vector3 center, float inner, float outer, Vector3 p)
        {
            var d = p - center; d.y = 0; float m = d.magnitude;
            return m <= outer && m >= inner;
        }

        void Update()
        {
            if (game == null || body == null) return;
            if (body.Dead) { Clear(); body.Held = false; enabled = false; return; }
            if (game.Paused) return;
            float dt = Time.deltaTime; clock += dt;

            if (Phase == 1 && body.hp <= body.maxHp * def.phaseTwoAt)
            {
                Phase = 2;
                body.speed *= 1.15f;
                game.BossPhase(this, def, Phase);
                nextPattern = Mathf.Min(nextPattern, clock + 1.2f);
            }

            UpdateZones();
            if (Casting && clock >= castEnds && zones.Count == 0) { castEnds = -1f; body.Held = false; nextPattern = clock + GlobalGap; }
            if (!Casting && clock >= nextPattern && body.Chasing) Begin();
        }

        void Begin()
        {
            int pick = -1; float oldest = float.PositiveInfinity;
            for (int i = 0; i < def.patterns.Length && i < ready.Length; i++)
            {
                var p = def.patterns[i];
                if (p.phase > Phase || ready[i] > clock) continue;
                // Prefer the pattern that has waited longest so the fight rotates its mechanics.
                if (ready[i] < oldest) { oldest = ready[i]; pick = i; }
            }
            if (pick < 0) { nextPattern = clock + .5f; return; }
            var pattern = def.patterns[pick];
            ready[pick] = clock + pattern.cooldown;
            float windup = pattern.windup * (Phase >= 2 ? PhaseTwoWindup : 1f);
            var boss = body.transform.position;
            var player = game.Hunter.transform.position;
            float last = windup;
            switch (pattern.kind)
            {
                case BossPatternKind.SpikeField:
                    Add(player, 0f, pattern.radius, 0f, windup, pattern.damage);
                    for (int i = 1; i < pattern.count; i++)
                    {
                        // Phase 2: a closed ring around the player with one gap; phase 1: scattered.
                        float a = pattern.count >= 6 ? i / (float)(pattern.count - 1) * Mathf.PI * 2f : Random.Range(0f, Mathf.PI * 2f);
                        float r = pattern.count >= 6 ? pattern.radius * 2.15f : Random.Range(2.4f, 4.6f);
                        if (pattern.count >= 6 && i == 1) continue; // the escape gap
                        Add(player + new Vector3(Mathf.Cos(a) * r, 0, Mathf.Sin(a) * r), 0f, pattern.radius, 0f, windup + (pattern.count >= 6 ? 0f : i * .12f), pattern.damage);
                        last = Mathf.Max(last, windup + (pattern.count >= 6 ? 0f : i * .12f));
                    }
                    break;
                case BossPatternKind.FrostNova:
                    Add(boss, 0f, pattern.radius, 0f, windup, pattern.damage);
                    break;
                case BossPatternKind.DoubleRing:
                    // Inner nova first, then the outer ring: step out, then step back in.
                    Add(boss, 0f, pattern.radius, 0f, windup, pattern.damage);
                    Add(boss, pattern.radius, pattern.radius + 4.2f, windup * .55f, windup + .85f, pattern.damage);
                    last = windup + .85f;
                    break;
            }
            body.Held = true;
            body.Cast("Taunt", Mathf.Min(1.2f, windup));
            castEnds = clock + last;
            game.BossTelegraph(def, pattern.title);
        }

        void Add(Vector3 center, float inner, float outer, float appear, float resolve, float damage)
        {
            if (zones.Count >= MaxZones) return;
            center.x = Mathf.Clamp(center.x, -World.ArenaRadius, World.ArenaRadius);
            center.z = Mathf.Clamp(center.z, -World.ArenaRadius, World.ArenaRadius);
            zones.Add(new Zone
            {
                center = center, inner = inner, outer = outer, damage = damage,
                appearAt = clock + appear, resolveAt = clock + resolve,
                edge = Ring(), fill = Ring(), hole = inner > 0f ? Ring() : null
            });
        }

        void UpdateZones()
        {
            for (int i = zones.Count - 1; i >= 0; i--)
            {
                var z = zones[i];
                float span = Mathf.Max(.05f, z.resolveAt - z.appearAt);
                float progress = Mathf.Clamp01((clock - z.appearAt) / span);
                var warn = def.attackColor; warn.a = .9f;
                var color = Color.Lerp(warn, Strike, progress * progress);
                if (clock < z.appearAt) color.a *= .35f;
                game.DrawRing(z.edge, z.center, z.outer, color);
                if (z.hole) game.DrawRing(z.hole, z.center, z.inner, color);
                // The inner ring grows from the safe edge toward the danger edge as the strike nears.
                float r = Mathf.Lerp(z.inner, z.outer, progress);
                if (r > .08f) game.DrawRing(z.fill, z.center, r, new Color(color.r, color.g, color.b, .55f)); else z.fill.enabled = false;
                if (clock < z.resolveAt) continue;
                if (!z.resolved)
                {
                    z.resolved = true;
                    var hunter = game.Hunter;
                    if (hunter && !hunter.Dead && InZone(z.center, z.inner, z.outer, hunter.transform.position))
                        hunter.Hurt(z.damage, z.center);
                    game.BossBlast(z.center, z.inner, z.outer);
                }
                Release(z); zones.RemoveAt(i);
            }
        }

        LineRenderer Ring()
        {
            var line = rings.Count > 0 ? rings.Pop() : game.MakeIndicator("Boss telegrafı", .09f);
            line.enabled = false;
            return line;
        }

        void Release(Zone z)
        {
            foreach (var line in new[] { z.edge, z.fill, z.hole })
                if (line) { line.enabled = false; rings.Push(line); }
        }

        void Clear()
        {
            foreach (var z in zones) Release(z);
            zones.Clear(); castEnds = -1f;
        }

        void OnDestroy()
        {
            foreach (var z in zones) foreach (var line in new[] { z.edge, z.fill, z.hole }) if (line) Destroy(line.gameObject);
            while (rings.Count > 0) { var line = rings.Pop(); if (line) Destroy(line.gameObject); }
        }
    }
}
