# Arena V2 deployment

This branch ports Arena changes onto main without replacing daily challenges, teams, invitations, jokers or the video-game question bank. Existing Elo is canonical. Turnournaments use 4/8/16 player elimination brackets; a tied match is replayed. No automated production deployment was performed by this PR.

Render: verify the service attached to oyun.oyunradari.com tracks main, enable auto-deploy and deploy the merged commit. Check /api/version for release arena-main-v2 and RENDER_GIT_COMMIT. HTML and script/style assets revalidate; assets have a release query string. The badge is visible even before login.

Optional SQLite requires Node 22.13+ and persistent disk; existing JSON is still default and needs explicit migration. No live PostgreSQL or external AI configured. PWA needs HTTPS and a network connection.
