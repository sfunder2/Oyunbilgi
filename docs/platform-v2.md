# Oyunbilgi Arena V2

First increment: presets, profiles, category coaching, XP, consent-based friendships, rating, installable web manifest and security fixes. Preserve classic mode and existing statistics. Further milestones: PostgreSQL migration, distributed rooms, AI provider integration with human-reviewed questions, tournaments with brackets, and territory rules. Do not treat rule-based coaching as generative AI. PWA requires HTTPS and a connection for live matches. No production secrets or paid service provisioned.

## Persistence
Set DATA_FILE to an absolute path ending in .sqlite on Node 22.13+ for SQLite snapshot storage. Use a mounted persistent disk; a free ephemeral Render filesystem still loses data. Existing JSON remains the default and is not automatically migrated. SQLite is single-process snapshot storage, not a distributed relational backend.

## Modes
Classic, Sprint, Marathon and Conquest (Bilgi İmparatorluğu). Conquest awards one territory per question to the team with the higher fraction of correct answers; equal fractions award neither team. Territory count determines the winner. This is an initial strategy mode, not a graphical world map.

## Known limits
No hosted AI, tournament brackets, external database provisioning or native mobile apps. The coaching feature is deterministic. Existing legacy sessions remain compatible. CI must pass before merging.
