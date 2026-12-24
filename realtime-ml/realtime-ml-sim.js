/* Real-time ML series: the simulation.
   Payments are generated, a real logistic regression is trained and scored, and
   the wires the learner has connected decide which parts of the system work.
   on("app>api") must return true when that wire is connected. */
class RealtimeSim {
  constructor(step, on) {
    this.k = step; this.on = on;
    this.t = 0; this.regime = 'A'; this.poison = 0;
    this.fraud = []; this.legit = []; this.ghost = [];     // rolling outcomes
    this.queue = []; this.labelled = [];                    // labels in transit, labels received
    this.monFraud = []; this.alert = false;
    this.saved = 0; this.updates = 0; this.held = 0; this.version = 0; this.job = 0; this.rest = 0;
    this.line = []; this.log = [];
    const past = Array.from({ length: 900 }, () => this.make('A'));
    this.basic = RealtimeSim.train(past, false);            // trained without the live feature
    this.full = RealtimeSim.train(past, true);              // trained with it
    this.reg = null; this.api = null; this.learner = null; this.free = null;
    for (let i = 0; i < 260; i++) this.tick(true);
    this.queue.forEach(q => (q.due -= this.t));
    this.t = 0; this.log = [];
    const start = this.stats();
    this.line = [{ t: 0, v: start.caught, b: start.blocked, g: start.ghost }];
  }
  static gauss() { return Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random()); }
  // x = [1, amount, abroad, new device, payments in the last minute]
  make(regime) {
    const g = RealtimeSim.gauss, r = Math.random, bit = p => (r() < p ? 1 : 0);
    if (r() > 0.12) return { y: 0, x: [1, g() * 0.8, bit(0.05), bit(0.06), g() * 0.5] };
    if (regime === 'B') return { y: 1, x: [1, -0.4 + g() * 0.6, bit(0.06), bit(0.96), 0.9 + g() * 0.6] };
    return r() < 0.62
      ? { y: 1, x: [1, 2.3 + g() * 0.7, bit(0.75), bit(0.08), g() * 0.5] }   // one big payment
      : { y: 1, x: [1, -0.3 + g() * 0.6, bit(0.05), bit(0.08), 4 + g() * 0.8] }; // a burst of small ones
  }
  static p(w, x, live) {
    let z = w[0]; for (let i = 1; i < 4; i++) z += w[i] * x[i];
    if (live) z += w[4] * x[4];
    return 1 / (1 + Math.exp(-z));
  }
  static nudge(w, x, y, rate, live) {
    const e = (y - RealtimeSim.p(w, x, live)) * (y ? 3 : 1) * rate;
    for (let i = 0; i < (live ? 5 : 4); i++) w[i] += e * x[i];
  }
  static train(rows, live) {
    const w = [0, 0, 0, 0, 0];
    for (let pass = 0; pass < 40; pass++) for (const r of rows) RealtimeSim.nudge(w, r.x, r.y, 0.03, live);
    return w;
  }
  say(text) { this.log.unshift({ t: this.t, text }); this.log.length = Math.min(this.log.length, 4); }
  score(w, rows, live) {
    let c = 0, f = 0, b = 0, l = 0;
    for (const r of rows) { const hit = RealtimeSim.p(w, r.x, live) > 0.5; if (r.truth) { f++; c += hit; } else { l++; b += hit; } }
    return (f ? c / f : 1) - 2 * (l ? b / l : 0);
  }
  release(w, gated, what) {
    if (gated) {
      if (!this.on('guard>registry')) return false;
      const test = this.labelled.slice(-220);
      if (test.length > 60 && this.score(w, test, this.serve) < this.score(this.reg || w, test, this.serve) - 0.04) {
        this.held++; this.say(`Gate held back a worse ${what}`); return false;
      }
    }
    this.reg = w.slice(); this.version++; return true;
  }
  tick(quiet) {
    const { k, on } = this; this.t++;
    const fed = k >= 4 && on('app>stream') && on('stream>feat') && on('feat>store');
    const liveTrain = fed && on('store>train');
    this.serve = fed && on('store>api');
    // Which model does the API hold?
    const trained = on('data>train');
    if (k <= 5) {
      const file = trained && on('train>model') ? (liveTrain ? this.full : this.basic) : null;
      this.batch = k === 1 && on('model>batch') ? file : null;
      this.api = k >= 2 && on('model>api') ? file : null;
    } else {
      if (!this.reg && trained && (on('train>registry') || (on('train>guard') && on('guard>registry')) || k === 8)) {
        this.reg = this.full.slice(); this.version = 1;
      }
      if (this.reg && on('registry>api')) this.api = this.reg;
      this.frozen = this.frozen || this.full.slice();
    }
    // A payment arrives
    const pay = this.make(this.regime), live = k >= 2 && on('app>api') && !!this.api;
    const w = live ? this.api : this.batch;
    pay.truth = pay.y;
    pay.flag = w ? RealtimeSim.p(w, pay.x, this.serve) > 0.5 : false;
    pay.scored = !!w; pay.live = live;
    const keep = (a, v, n) => { a.push(v); if (a.length > n) a.shift(); };
    keep(pay.y ? this.fraud : this.legit, pay.flag ? 1 : 0, pay.y ? 45 : 120);
    // Comparison line: steps 6 and 7 show a model that never changes, step 8 a learner with no gate
    if (k === 8 ? !pay.y : pay.y && k >= 6) {
      const other = (k === 8 && this.free) || this.frozen;
      keep(this.ghost, RealtimeSim.p(other, pay.x, this.serve) > 0.5 ? 1 : 0, k === 8 ? 120 : 45);
    }
    if (k >= 3 && on('app>stream') && on('stream>data')) this.saved++;
    this.last = pay;
    // Its true label arrives later
    if (k >= 5 && on('labels>stream')) {
      if (this.poison > 0) pay.y = 1 - pay.y;
      this.queue.push({ due: this.t + 75, pay });
    }
    if (this.poison > 0 && --this.poison === 0 && !quiet) this.say('Bad labels stopped');
    while (this.queue.length && this.queue[0].due <= this.t) this.label(this.queue.shift().pay, quiet);
    this.retrain(quiet, liveTrain);
    if (k >= 7 && this.t % 50 === 0 && this.learner && !quiet) this.publish();
    if (!quiet && this.t % 10 === 0) {
      const s = this.stats(); keep(this.line, { t: this.t, v: s.caught, b: s.blocked, g: s.ghost }, 130);
    }
    return pay;
  }
  label(pay, quiet) {
    const { k, on } = this;
    this.labelled.push(pay); if (this.labelled.length > 400) this.labelled.shift();
    if (on('stream>monitor') && on('api>stream')) {
      if (pay.y) { this.monFraud.push(pay.flag ? 1 : 0); if (this.monFraud.length > 24) this.monFraud.shift(); }
      const seen = this.monRecall();
      const bad = seen !== null && seen < 0.7;
      if (bad && !this.alert && !quiet) this.say('Monitor raised an alert');
      this.alert = bad || (this.alert && seen !== null && seen < 0.8);
    } else { this.monFraud = []; this.alert = false; }
    if (k >= 7 && on('stream>learner') && this.reg && !quiet) {
      this.learner = this.learner || this.reg.slice(); this.free = this.free || this.reg.slice();
      RealtimeSim.nudge(this.learner, pay.x, pay.y, 0.12, this.serve);
      RealtimeSim.nudge(this.free, pay.x, pay.y, 0.12, this.serve);
      this.updates++;
    }
  }
  monRecall() { return this.monFraud.length < 12 ? null : this.monFraud.reduce((a, b) => a + b, 0) / this.monFraud.length; }
  publish() {
    const { k, on } = this;
    if (k === 7 && on('learner>registry')) this.release(this.learner, false);
    if (k === 8 && on('learner>guard') && on('guard>registry') && !this.release(this.learner, true, 'update')) this.learner = this.reg.slice();
  }
  retrain(quiet, liveTrain) {
    const { on } = this;
    if (this.k < 6 || quiet) return;
    if (this.rest > 0) this.rest--;
    if (!this.job && !this.rest && this.alert && on('monitor>sched') && on('sched>train')) { this.job = 110; this.say('Retraining started'); }
    if (this.job && --this.job === 0) {
      this.rest = 200;
      if (!on('stream>data') || !on('data>train')) return this.say('Retraining failed: no fresh data');
      const w = RealtimeSim.train(this.labelled.slice(-220), liveTrain);
      const gated = this.k === 8;
      if (!on(gated ? 'train>guard' : 'train>registry')) return this.say('New model has nowhere to go');
      if (this.release(w, gated, 'model')) {
        this.say(`Version ${this.version} released`); this.monFraud = [];
        if (this.learner) this.learner = this.reg.slice();
      }
    }
  }
  rewire() { this.fraud = this.fraud.slice(-3); this.legit = this.legit.slice(-30); }
  drift() { this.regime = this.regime === 'A' ? 'B' : 'A'; this.say('Fraudsters changed tactics'); }
  attack() { this.poison = 250; this.say('Bad labels are arriving'); }
  stats() {
    const pc = a => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
    return { caught: pc(this.fraud), blocked: pc(this.legit), ghost: this.k >= 6 && this.ghost.length ? pc(this.ghost) : null };
  }
}
if (typeof module !== 'undefined') module.exports = RealtimeSim;
