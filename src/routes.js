'use strict';
// Günlük 3 soru ve takım düellosu için HTTP uçları.
const { AuthError } = require('./auth');
const { DomainError } = require('./errors');

function mountRoutes(app, { auth, daily, teams, store }) {
  const bearer = (req) => (req.get('authorization') || '').replace(/^Bearer\s+/i, '');

  /** Oturum açmış kullanıcıyı verir; hataları JSON olarak döner. */
  const route = (fn, { authed = true } = {}) => (req, res) => {
    try {
      const user = authed ? auth.userFromToken(bearer(req)) : null;
      if (authed && !user) return res.status(401).json({ error: 'Oturum bulunamadı.' });
      const out = fn(req, user && user.username);
      store.save();
      res.json(out);
    } catch (e) {
      if (e instanceof AuthError || e instanceof DomainError) return res.status(400).json({ error: e.message });
      console.error(e);
      res.status(500).json({ error: 'Beklenmeyen bir hata oluştu.' });
    }
  };

  // ----- Günlük 3 soru -----
  app.get('/api/daily', route((req, me) => daily.status(me)));
  app.post('/api/daily/start', route((req, me) => daily.start(me)));
  app.post('/api/daily/answer', route((req, me) => daily.answer(me, req.body.choice, Number.isInteger(req.body.number) ? req.body.number : undefined)));
  app.get('/api/daily/leaderboard', route((req) => daily.leaderboard(req.query.period === 'week' ? 'week' : 'today'), { authed: false }));

  // ----- Takımlar ve düellolar -----
  app.get('/api/teams/mine', route((req, me) => teams.view(me)));
  app.get('/api/teams/leaderboard', route(() => teams.leaderboard(), { authed: false }));
  app.post('/api/teams', route((req, me) => teams.create(me, req.body.name)));
  app.post('/api/teams/join', route((req, me) => teams.join(me, req.body.code)));
  app.post('/api/teams/leave', route((req, me) => teams.leave(me)));
  app.post('/api/duels', route((req, me) => (teams.challenge(me, req.body.opponentCode), teams.view(me))));
  app.post('/api/duels/:id/accept', route((req, me) => (teams.accept(me, req.params.id), teams.view(me))));
  app.post('/api/duels/:id/decline', route((req, me) => (teams.decline(me, req.params.id), teams.view(me))));
  app.post('/api/duels/:id/cancel', route((req, me) => (teams.cancel(me, req.params.id), teams.view(me))));
}

module.exports = { mountRoutes };
