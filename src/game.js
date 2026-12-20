'use strict';
const { buildRounds } = require('./questions');
const { answerPoints, teamScore } = require('./scoring');
const { shuffle } = require('./questions');
const { bossState, resolveHit } = require('./arena-progression');

const DEFAULTS = {
  quickStartMs: 3000, // hızlı eşleşmede oda dolduktan sonra başlama gecikmesi
  rounds: 5,
  questionsPerRound: 3,
  questionMs: 15000,
  revealMs: 3000,
  roundBreakMs: 4000,
};

const JOKER_TYPES = ['fifty', 'time', 'skip'];
const { SKILLS, CLASSES, CLASS_BONUS, classMatches } = require('./hero');
const EXTRA_TIME_MS = 5000; // süre jokeri: soruya eklenen süre (herkes için)
const SKIP_POINTS = 50; // pas jokeri: soruyu cevaplamadan garanti puan

const TEAM_NAMES = { A: 'Kırmızı Takım', B: 'Mavi Takım' };

// Özel (asimetrik) oda: takım başına en fazla bu kadar oyuncu. Örn. "3v300".
const MAX_CUSTOM_TEAM = 300;
const CUSTOM_RE = /^(\d{1,4})v(\d{1,4})$/;

/**
 * mode: 'solo', 'royale', takım başına oyuncu sayısı (1-5) ya da özel oda "AvB"
 * (Kırmızı takımda A, Mavi takımda B kişi; her biri 1-MAX_CUSTOM_TEAM).
 * "3v3" gibi 5'e kadar eşit özel odalar sıradan 3vs3 odasıyla aynıdır.
 */
function parseMode(mode) {
  if (mode === 'royale') return { solo: false, teamSize: 1, royale: true };
  if (mode === 'solo') return { solo: true, teamSize: 1 };
  if (typeof mode === 'string' && CUSTOM_RE.test(mode.trim().toLowerCase())) {
    const [, x, y] = CUSTOM_RE.exec(mode.trim().toLowerCase());
    const a = Number(x), b = Number(y);
    if (a < 1 || b < 1 || a > MAX_CUSTOM_TEAM || b > MAX_CUSTOM_TEAM) return null;
    if (a === b && a <= 5) return { solo: false, teamSize: a };
    return { solo: false, teamSize: Math.max(a, b), teamSizes: { A: a, B: b }, custom: `${a}v${b}` };
  }
  const n = Number(mode);
  if (Number.isInteger(n) && n >= 1 && n <= 5) return { solo: false, teamSize: n };
  return null;
}

function modeLabel(mode) {
  if (mode === 'royale') return 'Battle Royale';
  if (mode === 'solo') return 'Tek Başına';
  const custom = typeof mode === 'string' && CUSTOM_RE.exec(mode);
  return custom ? `${custom[1]}vs${custom[2]}` : `${mode}vs${mode}`;
}

function freshJokers() {
  return { fifty: true, time: true, skip: true };
}

class Room {
  /**
   * @param {object} o
   * @param {string} o.code
   * @param {string|number} o.mode
   * @param {string} o.host
   * @param {(event:string, payload:any)=>void} o.emit odaya yayın
   * @param {(summary:object)=>void} [o.onFinish]
   * @param {object} [o.config]
   * @param {()=>number} [o.rand]
   */
  constructor({ code, mode, host, emit, onFinish, config, rand, quick }) {
    const parsed = parseMode(mode);
    if (!parsed) throw new Error('Geçersiz oyun modu.');
    this.code = code;
    this.mode = parsed.royale ? 'royale' : parsed.solo ? 'solo' : parsed.custom || parsed.teamSize;
    // Özel odada iki takımın kapasitesi farklı olabilir. Puan zaten üye ortalaması, kalabalık taraf avantajlı olmaz.
    this.teamSizes = parsed.teamSizes || null;
    this.royale = !!parsed.royale;
    this.asked = 0;
    this.solo = parsed.solo;
    this.teamSize = parsed.teamSize;
    this.host = host;
    this.quick = !!quick; // hızlı eşleşmeyle açılan oda: dolunca otomatik başlar
    this.emit = emit;
    this.onFinish = onFinish || (() => {});
    this.config = { ...DEFAULTS, ...config };
    if(this.royale)this.config.variant='royale';
    this.boss = this.config.variant === 'boss' ? bossState(900, 0, 0, this.config.bossId) : null;
    // Macera savaşı: tek düşman, doğru cevaplar hasar verir. Sunucu canı tutar.
    this.enemy = this.config.variant === 'campaign' && this.config.enemy ? { ...this.config.enemy, damage: 0, impact: null } : null;
    this.rand = rand || Math.random;
    this.status = 'lobby'; // lobby | playing | finished
    this.players = new Map(); // username -> { username, team, points, correct, connected }
    this.territories={A:0,B:0};
    this.conquestBoard=require('./conquest-map').create();
    this.conquestLast=null;
    this.conquestLog=[];
    this.chat = []; // son mesajlar, odaya sonradan girene gösterilir
    this.timer = null;
    this.current = null;
  }

  get bossHP() { return this.boss?.hp ?? null; }

  get teamIds() {
    return this.royale ? Array.from({length: 10}, (_,i)=>'P'+i) : this.solo ? ['A'] : ['A', 'B'];
  }

  membersOf(team) {
    return [...this.players.values()].filter((p) => p.team === team);
  }

  /** Takımın kapasitesi (özel odada takıma göre değişir). */
  sizeOf(team) {
    return this.teamSizes?.[team] ?? this.teamSize;
  }

  get asymmetric() {
    return !!this.teamSizes && this.teamSizes.A !== this.teamSizes.B;
  }

  get capacity() {
    return this.royale ? 10 : this.solo ? 1 : this.teamSizes ? this.teamSizes.A + this.teamSizes.B : this.teamSize * 2;
  }

  // ---------- Lobi ----------

  join(username, team) {
    if (this.players.has(username)) {
      const p = this.players.get(username);
      p.connected = true;
      return p;
    }
    if (this.status !== 'lobby') throw new Error('Oyun başlamış, katılamazsın.');
    if (this.players.size >= this.capacity) throw new Error('Oda dolu.');
    let chosen = team && this.teamIds.includes(team) && this.membersOf(team).length < this.sizeOf(team) ? team : null;
    if (!chosen) {
      // Doluluk oranı en düşük takıma yerleş: 1v5 odasında ilk gelen tek kişilik tarafı hemen doldurmaz.
      const fill = (t) => this.membersOf(t).length / this.sizeOf(t);
      chosen = this.teamIds
        .filter((t) => this.membersOf(t).length < this.sizeOf(t))
        .sort((a, b) => fill(a) - fill(b) || this.sizeOf(b) - this.sizeOf(a))[0];
    }
    const p = { username, team: chosen, points: 0, correct: 0, connected: true, lives: 2, eliminated: false, jokers: freshJokers(), categories:{} };
    this.players.set(username, p);
    return p;
  }

  switchTeam(username, team) {
    const p = this.players.get(username);
    if (!p || this.status !== 'lobby' || this.solo || this.royale) return false;
    if (!this.teamIds.includes(team) || p.team === team) return false;
    if (this.membersOf(team).length >= this.sizeOf(team)) throw new Error('Bu takım dolu.');
    p.team = team;
    return true;
  }

  /** Oyuncu ayrılır. Odada kimse kalmazsa true döner (oda kapatılmalı). */
  leave(username) {
    const p = this.players.get(username);
    if (!p) return this.players.size === 0;
    if (this.status === 'lobby' || this.status === 'finished') {
      this.players.delete(username);
      if (this.host === username && this.players.size) this.host = this.players.keys().next().value;
    } else {
      p.connected = false;
      if (this.current) this.maybeEndQuestionEarly();
    }
    const anyoneHere = [...this.players.values()].some((x) => x.connected);
    if (!anyoneHere) this.stop();
    return !anyoneHere;
  }

  /**
   * Bağlantısı kopan oyuncu. Oyun sürerken yerini ve zamanlayıcıları korur ki aynı oyuncu
   * yeniden bağlanınca kaldığı yerden devam edebilsin. Bağlı kimse kalmadıysa true döner.
   */
  disconnect(username) {
    const p = this.players.get(username);
    if (!p || this.status !== 'playing') return this.leave(username);
    p.connected = false;
    if (this.current) this.maybeEndQuestionEarly();
    return ![...this.players.values()].some((x) => x.connected);
  }

  get full() {
    return this.players.size >= this.capacity;
  }

  canStart() {
    if (this.status !== 'lobby') return false;
    return this.royale ? this.players.size >= 2 : this.teamIds.every((t) => this.membersOf(t).length >= 1);
  }

  // ---------- Oyun akışı ----------

  start(username) {
    if (username !== this.host) throw new Error('Oyunu yalnızca oda sahibi başlatabilir.');
    if (!this.canStart()) {
      throw new Error(this.solo ? 'Oyun başlatılamıyor.' : 'Her takımda en az bir oyuncu olmalı.');
    }
    this.status = 'playing';
    // Boss Rush'ta kuşanılan yetenekler maç başına bir kez kullanılır. Kart odaya girerken sunucuda doğrulandı.
    for (const p of this.players.values()) {
      const skills = this.config.variant === 'boss' ? (p.card?.hero?.skills || []).filter((id) => Object.hasOwn(SKILLS, id)) : [];
      p.skills = Object.fromEntries(skills.map((id) => [id, true]));
      p.armed = {};
    }
    // Macera sahnesinde düşmanın karşısında oyuncunun sınıf figürü durur. Sınıf seçilmediyse figür yok.
    if (this.enemy) {
      const heroClass = [...this.players.values()][0]?.card?.hero?.class;
      this.enemy = { ...this.enemy, hero: Object.hasOwn(CLASSES, heroClass) ? heroClass : null };
    }
    for (const p of this.players.values()) p.jokers = this.royale || this.config.variant==='boss' ? {fifty:false,time:false,skip:false} : freshJokers();
    this.rounds = this.config.topic ? require('./radar-topics').rounds(require('./questions').BANK,this.config.topic,shuffle,require('./questions').makeQuestion,this.rand) : buildRounds(this.config.rounds, this.config.questionsPerRound, this.rand, this.config.variant, this.config.theme);
    if (!this.rounds.length) { this.status='lobby'; throw Error('Yeterli soru bulunamadı.'); }
    const duel = require('./duel');
    this.duelMax = duel.applies({ solo: this.solo, royale: this.royale, variant: this.config.variant, teams: this.teamIds.length })
      ? duel.maxHP(this.rounds.reduce((n, r) => n + r.questions.length, 0)) : null;
    this.roundIndex = 0;
    this.questionIndex = 0;
    this.emit('game:start', { rounds: this.rounds.length, questionsPerRound: this.rounds[0].questions.length, variant:this.config.variant||'classic' });
    const introMs=this.solo?0:(this.config.introMs??1800);
    if(introMs>0){this.emit('game:intro',{teams:this.state().teams,mode:this.mode,ms:introMs});this.timer=setTimeout(()=>{if(this.status==='playing')this.askQuestion();},introMs);}else this.askQuestion();
  }

  askQuestion() {
    const round = this.rounds[this.roundIndex];
    const q = round.questions[this.questionIndex];
    this.asked++;
    const startedAt = Date.now();
    this.current = { q, startedAt, endsAt: startedAt + this.config.questionMs, answers: new Map(), hidden: new Map() };
    if(this.config.variant==='conquest'){
      const map=require('./conquest-map');
      const attacking=this.solo?'A':this.asked%2?'A':'B';
      const legal=map.legal(this.conquestBoard,attacking);
      this.current.attackTeam=attacking;
      this.current.legalTargets=legal;
      this.current.target=legal[(this.asked-1)%Math.max(1,legal.length)]??null;
      this.current.targetLocked=false;
    }
    this.emit('game:question', this.questionPayload());
    this.timer = setTimeout(() => this.endQuestion(), this.config.questionMs);
  }

  conquestState(){
    const map=require('./conquest-map'),cur=this.current;
    return {...map.snapshot(this.conquestBoard,cur?.target??null,this.conquestLast),attackTeam:cur?.attackTeam??null,neighbors:Object.fromEntries(this.conquestBoard.map(t=>[t.id,map.neighbors(t.id)])),legalTargets:cur&&!cur.targetLocked&&!cur.answers.size&&Date.now()<cur.endsAt?cur.legalTargets:[],locked:!cur||cur.targetLocked||cur.answers.size>0,log:this.conquestLog.slice(-8),strength:{A:map.strength(this.conquestBoard,'A'),B:map.strength(this.conquestBoard,'B')}};
  }
  chooseTerritory(username,id,questionId){
    const cur=this.current,p=this.players.get(username);
    if(this.config.variant!=='conquest'||!cur||!p||p.team!==cur.attackTeam||cur.targetLocked||cur.answers.size||Date.now()>=cur.endsAt||questionId!==`${this.roundIndex}:${this.questionIndex}`||!Number.isInteger(id)||!cur.legalTargets.includes(id))throw Error('Bu bölge şu anda seçilemez.');
    cur.target=id;cur.targetLocked=true;
    this.emit('game:conquest',this.conquestState());
    return {accepted:true};
  }

  questionPayload() {
    const { q, startedAt } = this.current;
    return {
      questionId: `${this.roundIndex}:${this.questionIndex}`,
      round: this.roundIndex + 1,
      roundCount: this.rounds.length,
      question: this.questionIndex + 1,
      perRound: this.rounds[this.roundIndex].questions.length,
      category: q.category,
      text: q.text,
      options: q.options,
      ...(q.image ? { image: q.image } : {}),
      ...(q.audio ? { audio: q.audio } : {}),
      variant: this.config.variant || 'classic',
      ...(this.config.variant==='conquest'?{conquest:this.conquestState()}:{}),
      bossHP: this.bossHP,
      ...(this.boss ? { boss: { ...this.boss, damage: 0, impact: null } } : {}),
      ...(this.enemy ? { enemy: { ...this.enemy, damage: 0, impact: null } } : {}),
      eliminated: [...this.players.values()].filter(p=>p.eliminated).map(p=>p.username),
      ...(this.royale?{royaleScores:this.scores()}:{}),
      ...(this.duelMax ? { duel: this.duelState(true) } : {}),
      durationMs: this.current.endsAt - startedAt,
      remainingMs: Math.max(0, this.current.endsAt - Date.now()),
      answered: [...this.current.answers.keys()],
    };
  }

  answer(username, choice, questionId) {
    if(questionId!==undefined && questionId!==`${this.roundIndex}:${this.questionIndex}`)return null;
    const p = this.players.get(username);
    if (!p || p.eliminated || !this.current || this.current.answers.has(username)) return null;
    if(Date.now()>=this.current.endsAt)return null;
    if (!Number.isInteger(choice) || choice < 0 || choice >= this.current.q.options.length) return null;
    const elapsed = Date.now() - this.current.startedAt;
    const correct = choice === this.current.q.answer;
    const points = answerPoints(correct, elapsed, this.config.questionMs);
    const firstAnswer=this.current.answers.size===0;
    this.current.answers.set(username, { choice, correct, points });
    if(firstAnswer&&this.config.variant==='conquest')this.emit('game:conquest',this.conquestState());
    this.emit('game:answered', { username });
    this.maybeEndQuestionEarly();
    return { correct, points };
  }

  /** Joker kullanımı. Her oyuncu her jokeri maç başına bir kez kullanabilir. */
  useJoker(username, type) {
    const p = this.players.get(username);
    if (!JOKER_TYPES.includes(type)) throw new Error('Geçersiz joker.');
    if (!p || p.eliminated || !this.current || this.current.answers.has(username)) throw new Error('Şu an joker kullanamazsın.');
    if(Date.now()>=this.current.endsAt)throw Error('Süre doldu.');
    if (!p.jokers[type]) throw new Error('Bu jokeri zaten kullandın.');
    const cur = this.current;
    let result = {};
    if (type === 'fifty') {
      const wrong = cur.q.options.map((_, i) => i).filter((i) => i !== cur.q.answer);
      const hidden = shuffle(wrong, this.rand).slice(0, Math.max(0, Math.min(2, wrong.length - 1))).sort(); // iki şıklı soruda elenecek şık yok
      cur.hidden.set(username, hidden);
      result = { hidden };
    } else if (type === 'time') {
      this.extendTime(username);
    } else {
      cur.answers.set(username, { choice: null, correct: false, points: SKIP_POINTS, skipped: true });
      this.emit('game:answered', { username });
      result = { points: SKIP_POINTS };
    }
    p.jokers[type] = false;
    this.emit('game:joker', { username, type });
    if (type === 'skip') this.maybeEndQuestionEarly();
    return result;
  }

  /** Süreyi herkes için uzatır (süre jokeri ve Zaman Bükücü). */
  extendTime(username) {
    const cur = this.current;
    cur.endsAt += EXTRA_TIME_MS;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.endQuestion(), Math.max(0, cur.endsAt - Date.now()));
    this.emit('game:extended', { by: username, remainingMs: cur.endsAt - Date.now(), durationMs: cur.endsAt - cur.startedAt });
  }

  /** Kahraman yeteneği. Yalnızca Boss Rush'ta, cevap vermeden önce ve maç başına bir kez. */
  useSkill(username, type) {
    const p = this.players.get(username);
    if (!Object.hasOwn(SKILLS, type)) throw new Error('Geçersiz yetenek.');
    if (!this.boss || !p || p.eliminated || !this.current || this.current.answers.has(username)) throw new Error('Şu an yetenek kullanamazsın.');
    if (Date.now() >= this.current.endsAt) throw Error('Süre doldu.');
    if (!p.skills?.[type]) throw new Error('Bu yetenek kuşanılmamış ya da kullanıldı.');
    p.skills[type] = false;
    if (type === 'time') this.extendTime(username);
    else p.armed[type] = true;
    this.emit('game:skill', { username, type });
    return { type, armed: Object.keys(p.armed) };
  }

  /** Macera düşmanı: doğru cevap hasar (sınıf bonusu dahil), yanlış cevap karşı saldırı. Puanı değiştirmez. */
  enemyHit(p, a, q) {
    if (!a?.correct) { this.enemy = { ...this.enemy, damage: 0, impact: 'counter' }; return; }
    const mult = classMatches(p.card?.hero?.class, q.category) ? CLASS_BONUS : 1;
    const damage = Math.min(this.enemy.hp, Math.round(a.points * mult));
    this.enemy = { ...this.enemy, hp: this.enemy.hp - damage, damage, impact: mult > 1 ? 'empowered' : 'strike' };
  }

  /** Boss hasarı: sınıf bonusu ve hazır yetenekler yalnızca hasarı değiştirir, oyuncunun puanını değil. */
  bossHit(p, a, q) {
    const armed = p.armed || {};
    if (!a?.correct) {
      if (armed.guard) {
        delete armed.guard;
        this.boss = { ...this.boss, damage: 0, impact: 'guard' };
        return;
      }
      this.boss = resolveHit(this.boss, a);
      return;
    }
    let mult = classMatches(p.card?.hero?.class, q.category) ? CLASS_BONUS : 1;
    if (armed.crit) { mult *= 1.5; delete armed.crit; }
    const hit = { ...a, points: Math.round(a.points * mult) };
    if (armed.pierce) {
      delete armed.pierce;
      const open = { ...this.boss, shield: this.boss.shield ? { ...this.boss.shield, active: false } : null, marked: false, armored: false };
      this.boss = { ...resolveHit(open, hit), impact: 'pierce' };
      return;
    }
    this.boss = resolveHit(this.boss, hit);
    if (mult > 1 && !this.boss.impact && this.boss.damage) this.boss.impact = 'empowered';
  }

  maybeEndQuestionEarly() {
    const active = [...this.players.values()].filter((p) => p.connected && !p.eliminated);
    if (active.length && active.every((p) => this.current.answers.has(p.username))) this.endQuestion();
  }

  endQuestion() {
    if (!this.current) return;
    clearTimeout(this.timer);
    const { q, answers, target, attackTeam } = this.current;
    this.current = null;
    const before = this.duelMax ? require('./duel').snapshotScores(this.scores()) : null;
    const results = [];
    for (const p of this.players.values()) {
      if (p.eliminated) continue;
      const a = answers.get(p.username);
      if(this.royale && !a?.correct){p.lives--;p.eliminated=p.lives<=0;}
      if (this.boss) this.bossHit(p, a, q);
      if (this.enemy) this.enemyHit(p, a, q);
      const c=p.categories[q.category] ||= {correct:0,total:0};c.total++;if(a?.correct)c.correct++;
      if (a) {
        p.points += a.points;
        if (a.correct) p.correct += 1;
      }
      results.push({ username: p.username, team: p.team, choice: a ? a.choice : null, correct: !!(a && a.correct), skipped: !!(a && a.skipped), points: a ? a.points : 0 });
    }
    if(this.config.variant==='conquest'){
      const map=require('./conquest-map'),id=target;
      const rate=team=>{const members=this.membersOf(team);return members.filter(m=>answers.get(m.username)?.correct).length/Math.max(1,members.length);};
      const defender=attackTeam==='A'?'B':'A',previous=this.conquestBoard[id]?.owner??null;
      const captured=rate(attackTeam)>rate(defender)&&map.transfer(this.conquestBoard,id,attackTeam);
      for(const team of ['A','B'])this.territories[team]=this.conquestBoard.filter(t=>t.owner===team).length;
      this.conquestLast={id,owner:captured?attackTeam:null,previous,attackTeam,defended:!captured&&previous!==null};
      if(id!=null)this.conquestLog.push({...this.conquestLast,name:this.conquestBoard[id].name});
    }
    this.emit('game:reveal', { answer: q.answer, results, scores: this.scores(), ...(this.config.variant==='conquest'?{conquest:this.conquestState()}:{}), bossHP: this.bossHP, ...(this.boss ? { boss: this.boss } : {}), ...(this.enemy ? { enemy: this.enemy } : {}), ...(this.duelMax ? { duel: this.duelState(false, before) } : {}), eliminated:[...this.players.values()].filter(p=>p.eliminated).map(p=>p.username) });
    if((this.royale && [...this.players.values()].filter(p=>!p.eliminated).length<=1)||(this.config.variant==='boss' && this.bossHP===0)||(this.enemy && this.enemy.hp===0)){this.timer=setTimeout(()=>this.finish(),this.config.revealMs);return;}

    const lastInRound = this.questionIndex + 1 >= this.rounds[this.roundIndex].questions.length;
    const lastRound = this.roundIndex + 1 >= this.rounds.length;
    this.timer = setTimeout(() => {
      if (!lastInRound) {
        this.questionIndex += 1;
        this.askQuestion();
      } else if (lastRound) {
        this.finish();
      } else {
        const next = this.rounds[this.roundIndex + 1];
        this.emit('game:roundEnd', { round: this.roundIndex + 1, nextCategory: next.category, scores: this.scores(), breakMs: this.config.roundBreakMs });
        this.timer = setTimeout(() => {
          this.roundIndex += 1;
          this.questionIndex = 0;
          this.askQuestion();
        }, this.config.roundBreakMs);
      }
    }, this.config.revealMs);
  }

  /** Düello can barları. fresh=true ise bu soruda verilen hasar 0 gösterilir. */
  duelState(fresh, before) {
    if (!this.duelMax) return null;
    const duel = require('./duel');
    const scores = this.scores();
    return duel.state(scores, this.duelMax, fresh ? duel.snapshotScores(scores) : before || {});
  }

  scores() {
    return this.teamIds.filter(id=>!this.royale||this.membersOf(id).length).map((id) => {
      const members = this.membersOf(id);
      return {
        id,
        name: this.royale ? members[0].username : this.solo ? 'Sen' : TEAM_NAMES[id],
        score: teamScore(members.map((m) => m.points)),
        ...(this.config.variant==='conquest'?{territories:this.territories[id],territoryPower:require('./conquest-map').strength(this.conquestBoard,id)}:{}),
        members: members.map((m) => ({ username: m.username, points: m.points, correct: m.correct, categories:m.categories, avatar:m.card?.avatar??null, ...(m.card?.cosmetics&&Object.keys(m.card.cosmetics).length?{look:m.card.cosmetics}:{}), ...(this.royale?{lives:m.lives,eliminated:m.eliminated}:{}) })),
      };
    });
  }

  finish() {
    this.status = 'finished';
    const scores = this.scores();
    let winner = null;
    if(this.royale){const alive=scores.filter(t=>!t.members[0].eliminated);const ranked=alive.slice().sort((a,b)=>b.members[0].lives-a.members[0].lives||b.score-a.score||b.members[0].correct-a.members[0].correct);winner=!ranked.length||ranked.length>1&&ranked[0].members[0].lives===ranked[1].members[0].lives&&ranked[0].score===ranked[1].score&&ranked[0].members[0].correct===ranked[1].members[0].correct?'draw':ranked[0].id;}
    else if (!this.solo) {
      const [a, b] = scores;
      const x=this.config.variant==='conquest'?a.territoryPower:a.score,y=this.config.variant==='conquest'?b.territoryPower:b.score;
      winner=x===y?'draw':x>y?a.id:b.id;
    }
    const totalQuestions = this.asked;
    const summary = {
      code: this.code,
      mode: this.mode,
      ...(this.teamSizes ? { teamSizes: { ...this.teamSizes }, asymmetric: this.asymmetric } : {}),
      variant:this.config.variant||'classic',
      ...(this.config.topic?{topic:this.config.topic}:{}),
      ...(this.tournament?{tournamentId:this.tournament.id}:{}),
      finishedAt: new Date().toISOString(),
      winner,
      ...(this.config.variant==='boss'?{bossDefeated:this.bossHP===0,bossHP:this.bossHP,bossId:this.config.bossId||'flame'}:{}),
      ...(this.enemy ? { enemyDefeated: this.enemy.hp === 0, enemy: { name: this.enemy.name, hp: this.enemy.hp, maxHP: this.enemy.maxHP } } : {}),
      ...(this.config.campaign ? { campaign: { ...this.config.campaign } } : {}),
      totalQuestions,
      ...(this.config.variant==='conquest'?{conquest:this.conquestState()}:{}),
      ...(this.duelMax ? { duel: require('./duel').state(scores, this.duelMax, require('./duel').snapshotScores(scores)) } : {}),
      teams: scores,
    };
    this.onFinish(summary); // istatistikleri işler ve özete ELO bilgisini ekler
    this.emit('game:end', summary);
  }

  stop() {
    clearTimeout(this.timer);
    this.timer = null;
    this.current = null;
  }

  // ---------- Durum ----------

  state() {
    return {
      code: this.code,
      mode: this.mode,
      modeLabel: modeLabel(this.mode),
      variant: this.config.variant || 'classic',
      topic:this.config.topic||null,
      host: this.host,
      status: this.status,
      teamSize: this.teamSize,
      teamSizes: this.teamSizes ? { ...this.teamSizes } : null,
      asymmetric: this.asymmetric,
      canStart: this.canStart(),
      quick: this.quick,
      capacity: this.capacity,
      players: this.players.size,
      teams: this.teamIds.filter(id=>!this.royale||this.membersOf(id).length).map((id) => ({
        id,
        name: this.royale ? this.membersOf(id)[0].username : this.solo ? 'Sen' : TEAM_NAMES[id],
        size: this.sizeOf(id),
        members: this.membersOf(id).map((m) => ({ username: m.username, connected: m.connected, card:m.card||{} })),
      })),
    };
  }

  summary() {
    return { code: this.code, quick: this.quick, mode: this.mode, modeLabel: modeLabel(this.mode), asymmetric: this.asymmetric, variant:this.config.variant||'classic', host: this.host, players: this.players.size, capacity: this.capacity };
  }
}

const REACTIONS = ['👏', '😂', '🔥', '😮', '💪', '😢'];

module.exports = { Room, REACTIONS, JOKER_TYPES, EXTRA_TIME_MS, SKIP_POINTS, parseMode, modeLabel, DEFAULTS, TEAM_NAMES, MAX_CUSTOM_TEAM };
