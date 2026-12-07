'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { io: connect } = require('socket.io-client');
const { createApp } = require('../src/app');
const { Store } = require('../src/store');

test('32 oyunculu turnuva beş turu tamamlar, beraberliği tekrar oynatır ve şampiyonu saklar', { timeout: 45000 }, async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'arena-cup-'));
  const dataFile = path.join(directory, 'db.json');
  const { server, io, rooms } = createApp({
    dataFile,
    gameConfig: { rounds: 1, questionsPerRound: 1, quickStartMs: 40, introMs: 0, questionMs: 7000, revealMs: 10 },
  });
  const players = new Map();
  try {
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const origin = 'http://127.0.0.1:' + server.address().port;

    async function request(endpoint, data, token) {
      const response = await fetch(origin + endpoint, {
        method: data ? 'POST' : 'GET',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
        body: data ? JSON.stringify(data) : undefined,
      });
      const result = await response.json();
      assert.equal(response.status, 200, JSON.stringify(result));
      return result;
    }

    for (let index = 0; index < 32; index++) {
      const name = 'kup' + index;
      const { token } = await request('/api/register', { username: name, password: 'arena-turnuva' });
      const socket = connect(origin, { auth: { token }, transports: ['websocket'], forceNew: true });
      players.set(name, { token, socket });
      await once(socket, 'connect', { signal: AbortSignal.timeout(4000) });
    }

    const owner = players.get('kup0').token;
    const cup = await request('/api/tournaments', { name: 'Arena Kupası', size: 32 }, owner);
    for (const { token } of [...players.values()].slice(1)) await request('/api/tournaments/join', { id: cup.id }, token);

    async function play(match, tie = false) {
      const sockets = match.players.map(name => players.get(name).socket);
      const signal = AbortSignal.timeout(8000);
      const prompt = Promise.all(sockets.map(socket => once(socket, 'game:question', { signal })));
      const ending = Promise.all(sockets.map(socket => once(socket, 'game:end', { signal })));
      // Handle rejections even if an earlier socket assertion fails.
      prompt.catch(() => {});
      ending.catch(() => {});
      const roomCodes = await Promise.all(sockets.map(socket => socket.timeout(4000).emitWithAck('tournament:play', { id: cup.id })));
      assert.ok(roomCodes.every(reply => reply.ok && reply.code === roomCodes[0].code));
      const [[question]] = await prompt;
      assert.equal(question.answer, undefined);
      const room = rooms.get(roomCodes[0].code);
      const correct = room.current.q.answer;
      const wrong = (correct + 1) % question.options.length;
      const responses = await Promise.all(sockets.map((socket, index) => socket.timeout(4000).emitWithAck('game:answer', {
        choice: index || tie ? wrong : correct, questionId: question.questionId,
      })));
      assert.ok(responses.every(reply => reply.ok));
      const [[summary]] = await ending;
      assert.equal(summary.tournamentId, cup.id);
      const winningTeam = summary.teams.find(team => team.id === summary.winner);
      if (tie) assert.equal(summary.winner, 'draw');
      else assert.equal(winningTeam?.members[0].username, match.players[0]);
    }

    async function snapshot() { return (await request('/api/tournaments', null, owner)).find(entry => entry.id === cup.id); }
    const first = (await snapshot()).rounds[0][0];
    await play(first, true);
    assert.equal((await snapshot()).rounds[0][0].winner, null);
    for (let size = 16; size >= 1; size /= 2) {
      const round = (await snapshot()).rounds.at(-1);
      assert.equal(round.length, size);
      await Promise.all(round.map(match => play(match)));
    }
    const finished = await snapshot();
    assert.equal(finished.status, 'finished');
    assert.equal(finished.champion, 'kup0');
    assert.equal(finished.rounds.flat().filter(match => match.winner).length, 31);
    assert.equal(new Store(dataFile).data.tournaments[0].champion, 'kup0');
  } finally {
    for (const { socket } of players.values()) socket.disconnect();
    for (const room of rooms.values()) room.stop();
    await new Promise(resolve => io.close(resolve));
    await fs.rm(directory, { recursive: true, force: true });
  }
});
