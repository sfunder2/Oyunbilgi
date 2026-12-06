'use strict';
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { weekKey, normalizeUser } = require('./ranking');

const USERNAME_RE = /^[\p{L}\p{N}_.-]{3,20}$/u;

class AuthError extends Error {}

function createAuth(store, now = Date.now) {
  const key = (name) => name.toLocaleLowerCase('tr');

  function issueToken(username) {
    const token = crypto.randomBytes(24).toString('hex');
    store.data.tokens[token] = {username, expiresAt:now()+7*86400000};
    store.save();
    return token;
  }

  function register(username, password) {
    username = String(username || '').trim();
    password = String(password || '');
    if (!USERNAME_RE.test(username)) {
      throw new AuthError('Kullanıcı adı 3-20 karakter olmalı (harf, rakam, _ . -).');
    }
    if (Buffer.byteLength(password,'utf8') > 72) throw new AuthError('Şifre en fazla 72 bayt olabilir.');
    if (password.length < 6) throw new AuthError('Şifre en az 6 karakter olmalı.');
    if (Object.hasOwn(store.data.users,key(username))) throw new AuthError('Bu kullanıcı adı alınmış.');
    store.data.users[key(username)] = {
      username,
      passwordHash: bcrypt.hashSync(password, 10),
      createdAt: new Date().toISOString(),
      stats: { matches: 0, wins: 0, points: 0, correct: 0, answered: 0, elo: 1000, weeklyPoints: 0, weekKey: weekKey(new Date(now())) },
    };
    return { username, token: issueToken(username) };
  }

  function login(username, password) {
    const user = getUser(String(username || '').trim());
    if (!user || !bcrypt.compareSync(String(password || ''), user.passwordHash)) {
      throw new AuthError('Kullanıcı adı veya şifre hatalı.');
    }
    return { username: user.username, token: issueToken(user.username) };
  }

  function userFromToken(token) {
    if(typeof token!=='string'||!/^[a-f0-9]{48}$/.test(token))return null;
    const entry=store.data.tokens[token];
    const name=typeof entry==='string'?entry:entry&&entry.expiresAt>now()?entry.username:null;
    const user = name ? store.data.users[key(name)] : null;
    return user ? normalizeUser(user, new Date(now())) : null;
  }

  function logout(token) {
    if (store.data.tokens[token]) {
      delete store.data.tokens[token];
      store.save();
    }
  }

  function getUser(username) {
    const user = Object.hasOwn(store.data.users,key(username))?store.data.users[key(username)]:null;
    return user ? normalizeUser(user, new Date(now())) : null;
  }

  return { register, login, logout, userFromToken, getUser };
}

module.exports = { createAuth, AuthError };
