/* Real-time ML series: the board, the live panel and the pages.
   A page sets <body data-step="0"> for the overview or 1 to 8 for a lesson.
   Without data-step, everything runs in one page and the step comes from the #hash. */
(() => {
  const P = RT_PARTS, W = RT_WIRES, STEPS = RT_STEPS, N = STEPS.length;
  const single = document.body.dataset.step === undefined;
  const root = document.getElementById('rt'), calm = matchMedia('(prefers-reduced-motion:reduce)');
  const touch = matchMedia('(pointer:coarse)').matches;
  const $ = (s, el = root) => el.querySelector(s);
  const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const link = k => single ? '#' + (k ? STEPS[k - 1].slug : 'overview') : (k ? `realtime-ml-${k}-${STEPS[k - 1].slug}.html` : 'realtime-ml.html');
  const site = single ? 'https://www.interactive-ml.com/' : '/';
  let done = {}; try { done = JSON.parse(localStorage.getItem('rt-ml-done')) || {}; } catch (e) {}
  let live = null; // stops the running lesson when the page changes

  /* What is already built when step k begins */
  function before(k) {
    let parts = [], wires = [];
    STEPS.slice(0, k).forEach((s, i) => {
      parts = parts.filter(p => !s.drop.includes(p));
      wires = wires.filter(w => !(s.dropWires || []).includes(w) && w.split('>').every(p => parts.includes(p)));
      if (i < k - 1) { parts.push(...s.add); wires.push(...s.wires); }
    });
    return { parts, wires };
  }

  /* The board: places parts and draws wires. st = {parts, slots, fresh, wires:{id:'on'|'cut'}, sel, wiresLive} */
  function Board(el, st, act) {
    el.innerHTML = '<svg aria-hidden="false"></svg>';
    const svg = el.firstChild; let paths = {}, raf = 0, W0 = 0, map;
    const size = () => {
      const all = [...st.parts, ...st.slots].map(p => P[p]);
      const xs = all.map(p => p.x), ys = [...new Set(all.map(p => p.y))].sort((a, b) => a - b);
      const x0 = Math.min(...xs), x1 = Math.max(...xs), w = el.clientWidth;
      const pw = Math.min(132, w * .272), ph = w < 480 ? 62 : 78, pitch = w < 480 ? 98 : 122, top = ph / 2 + 14;
      const gap = Math.min(270, (w - pw - 16) / Math.max(1, x1 - x0)), left = (w - gap * (x1 - x0)) / 2;
      const row = y => {            // empty rows are squeezed out
        if (y >= ys[ys.length - 1]) return ys.length - 1 + (y - ys[ys.length - 1]);
        if (y <= ys[0]) return y - ys[0];
        const i = ys.findIndex(v => v > y) - 1; return i + (y - ys[i]) / (ys[i + 1] - ys[i]);
      };
      const deep = st.parts.concat(st.slots).includes('sched') ? 34 : 0;
      el.style.height = top * 2 + pitch * (ys.length - 1) + deep + 'px';
      map = { pw, ph, at: (x, y) => [left + (x - x0) * gap, top + row(y) * pitch] };
    };
    const edge = (c, to) => {       // where a line from c towards `to` leaves the box
      const dx = to[0] - c[0], dy = to[1] - c[1], hw = map.pw / 2 + 3, hh = map.ph / 2 + 3;
      const t = Math.min(hw / Math.abs(dx || 1e-6), hh / Math.abs(dy || 1e-6), 1);
      return [c[0] + dx * t, c[1] + dy * t];
    };
    const route = id => {
      const [a, b] = id.split('>').map(p => map.at(P[p].x, P[p].y));
      const mid = (W[id].via || []).map(v => map.at(...v)), pts = [a, ...mid, b];
      pts[0] = edge(a, pts[1]); const tip = edge(b, pts[pts.length - 2]);
      const f = pts[pts.length - 2], len = Math.hypot(tip[0] - f[0], tip[1] - f[1]) || 1, u = [(tip[0] - f[0]) / len, (tip[1] - f[1]) / len];
      const tail = [tip[0] - u[0] * 8, tip[1] - u[1] * 8]; pts[pts.length - 1] = tail;
      let d = `M${pts[0]}`;
      for (let i = 1; i < pts.length - 1; i++) {
        const [p, q, r] = [pts[i - 1], pts[i], pts[i + 1]];
        const cut = (m) => { const l = Math.hypot(m[0] - q[0], m[1] - q[1]) || 1, k = Math.min(18, l / 2) / l; return [q[0] + (m[0] - q[0]) * k, q[1] + (m[1] - q[1]) * k]; };
        d += `L${cut(p)}Q${q} ${cut(r)}`;
      }
      return { d: d + `L${tail}`, head: `${tip} ${tail[0] - u[1] * 6},${tail[1] + u[0] * 6} ${tail[0] + u[1] * 6},${tail[1] - u[0] * 6}` };
    };
    const draw = () => {
      if (!el.clientWidth) return;
      W0 = el.clientWidth; size(); paths = {};
      const focus = document.activeElement?.dataset?.id;
      const ids = Object.keys(st.wires);
      svg.innerHTML = ids.map(id => {
        const { d, head } = route(id), cls = st.wires[id] === 'cut' ? ' cut' : st.fresh.some(p => id.split('>').includes(p)) ? ' new' : '';
        const [a, b] = id.split('>').map(p => P[p].n);
        const hit = act && st.done ? `<path class="hit" data-id="${id}" d="${d}" tabindex="0" role="button" aria-label="${st.wires[id] === 'cut' ? 'Repair' : 'Cut'} the wire from ${a} to ${b}"/>` : '';
        return `${hit}<path class="wire${cls}" data-w="${id}" d="${d}" pointer-events="none"/><polygon class="head${cls}" points="${head}" pointer-events="none"/>`;
      }).join('') + '<g class="dots" pointer-events="none"></g><path class="wire ghost" id="pull" d="" pointer-events="none"/>';
      ids.forEach(id => { if (st.wires[id] === 'on') { const p = svg.querySelector(`[data-w="${id}"]`); paths[id] = { p, len: p.getTotalLength() }; } });
      $('.dots', svg).innerHTML = Object.keys(paths).map(() => '<circle class="dot" r="4"/>').join('');
      el.querySelectorAll('.part').forEach(n => n.remove());
      const tag = act ? 'button' : 'div';
      el.insertAdjacentHTML('beforeend', [...st.parts.map(p => [p, 0]), ...st.slots.map(p => [p, 1])].map(([p, slot]) => {
        const [x, y] = map.at(P[p].x, P[p].y);
        const cls = ['part', slot && 'slot', !slot && st.fresh.includes(p) && 'new', st.sel === p && 'sel'].filter(Boolean).join(' ');
        return `<${tag} class="${cls}" data-id="${p}" style="left:${x}px;top:${y}px;width:${map.pw}px;height:${map.ph}px"${act ? ` aria-pressed="${st.sel === p}" aria-label="${slot ? 'Add ' : ''}${P[p].n}"` : ''}><em aria-hidden="true">${P[p].e}</em>${P[p].n}</${tag}>`;
      }).join(''));
      if (focus) [...el.querySelectorAll('[data-id]')].find(n => n.dataset.id === focus)?.focus({ preventScroll: true });
      dots(0);
    };
    const dots = now => {
      const cs = svg.querySelectorAll('.dot');
      Object.values(paths).forEach(({ p, len }, i) => {
        const at = p.getPointAtLength(calm.matches ? len / 2 : (now * .07 + i * 31) % len);
        cs[i]?.setAttribute('transform', `translate(${at.x} ${at.y})`);
      });
    };
    const loop = now => { dots(now); raf = requestAnimationFrame(loop); };
    if (!calm.matches) raf = requestAnimationFrame(loop);
    const ro = new ResizeObserver(() => { if (el.clientWidth !== W0) draw(); }); ro.observe(el);
    if (act) {
      let from = null, moved = false;
      const partAt = e => document.elementFromPoint(e.clientX, e.clientY)?.closest?.('.part:not(.slot)')?.dataset.id;
      el.onclick = e => {
        if (moved) { moved = false; return; }
        const t = e.target.closest('[data-id]'); if (!t) return act.none();
        t.classList.contains('hit') ? act.wire(t.dataset.id) : act.part(t.dataset.id);
      };
      el.onkeydown = e => { if (e.target.classList.contains('hit') && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); act.wire(e.target.dataset.id); } };
      if (!touch) {
        el.onpointerdown = e => { moved = false; const p = e.target.closest('.part:not(.slot)'); if (p && e.button === 0) from = { id: p.dataset.id, x: e.clientX, y: e.clientY }; };
        el.onpointermove = e => {
          if (!from || (!moved && Math.hypot(e.clientX - from.x, e.clientY - from.y) < 8)) return;
          moved = true; const r = el.getBoundingClientRect(), a = map.at(P[from.id].x, P[from.id].y);
          $('#pull', svg).setAttribute('d', `M${a}L${e.clientX - r.left},${e.clientY - r.top}`);
        };
        el.onpointerup = e => {
          const f = from; from = null; $('#pull', svg)?.setAttribute('d', '');
          if (!f || !moved) return;
          const to = partAt(e); if (to && to !== f.id) act.join(f.id, to);
          setTimeout(() => (moved = false));
        };
        el.onpointerleave = () => { from = null; moved = false; $('#pull', svg)?.setAttribute('d', ''); };
      }
    }
    draw();
    return { draw, stop() { cancelAnimationFrame(raf); ro.disconnect(); } };
  }

  const top = k => `<header class="rt-top"><div class="in"><a href="${site}">Interactive ML</a><a href="${link(0)}">From offline to real time</a></div></header>` +
    (k ? `<nav class="rt-steps" aria-label="Lessons"><ol class="in">${STEPS.map((s, i) => `<li><a href="${link(i + 1)}" class="${done[i + 1] ? 'done' : ''}" ${i + 1 === k ? 'aria-current="page"' : ''} aria-label="Step ${i + 1}: ${s.short}"><b>${done[i + 1] ? '✓' : i + 1}</b><span>${s.short}</span></a></li>`).join('')}</ol></nav>` : '');

  function overview() {
    root.innerHTML = top(0) + `<main class="in rt-home"><div><h1>Turn an offline model into a real-time system</h1>
      <p style="margin:12px 0 20px;font-size:17px;color:var(--soft);max-width:60ch">Connect the parts yourself, one step at a time, and watch each wire change how much fraud the system stops.</p>
      <div class="evolve"><label for="rt-evolve"></label><input id="rt-evolve" type="range" min="1" max="${N}" value="1"></div>
      <div class="board"></div></div>
      <div><a class="btn main" href="${link(1)}">Start with step 1</a><ol class="lessons">${STEPS.map((s, i) => `<li><a href="${link(i + 1)}"><b>${i + 1}</b><h3>${s.title}${done[i + 1] ? ' <span class="good" aria-label="done">✓</span>' : ''}</h3><p>Adds: ${s.add.map(p => P[p].n.toLowerCase().replace('api', 'API')).join(', ')}</p></a></li>`).join('')}</ol></div></main>`;
    const st = { parts: [], slots: [], fresh: [], wires: {} }, input = $('#rt-evolve');
    const show = () => {
      const k = +input.value, b = before(k), s = STEPS[k - 1];
      st.parts = [...b.parts, ...s.add]; st.fresh = s.add; st.wires = Object.fromEntries([...b.wires, ...s.wires].map(w => [w, 'on']));
      $('.evolve label').textContent = `Step ${k} of ${N}: ${s.short}`; input.setAttribute('aria-valuetext', s.short);
    };
    show(); const board = Board($('.board'), st, null); input.oninput = () => { show(); board.draw(); };
    return () => board.stop();
  }

  function paint(src) { // small Python highlighter
    return esc(src).replace(/(&quot;&quot;&quot;[\s\S]*?&quot;&quot;&quot;|f?&quot;(?:(?!&quot;).)*&quot;)|(#.*)|\b(import|from|as|def|class|return|if|else|for|in|while|with|is|not|None|True|False|or|and|lambda|continue)\b/g,
      (m, s, c, k) => `<span class="${s ? 's' : c ? 'c' : 'k'}">${m}</span>`);
  }

  function lesson(k, saved) {
    const s = STEPS[k - 1], base = before(k), use = touch ? 'Tap' : 'Click';
    const st = { parts: [...base.parts], slots: [...s.add], fresh: s.add, wires: Object.fromEntries(base.wires.map(w => [w, 'on'])), sel: null, done: false };
    if (saved && saved.k === k) { st.parts.push(...s.add.filter(p => saved.parts.includes(p))); st.slots = s.add.filter(p => !saved.parts.includes(p)); st.wires = saved.wires; }
    const gone = [...s.drop.map(p => P[p].n.toLowerCase())];
    root.innerHTML = top(k) + `<main class="in"><div class="rt-intro"><h1>${s.title}</h1><p>${s.goal}</p></div>
      <div class="rt-bench">
        <section class="box rt-do" aria-label="Build"><div class="trayw"><h3>New parts</h3><div class="tray"></div></div>
          <div><h3>Connections to make</h3><ul class="tasks"></ul></div>
          <div class="row"><button class="btn" id="rt-hint">Show me the next one</button><button class="btn" id="rt-reset">Start this step again</button></div></section>
        <div class="say" role="status"></div>
        <section class="board" aria-label="System board"></section>
        <section class="box rt-live" aria-label="Live simulation"><h3>${k === 1 ? 'Overnight results' : 'Live results'}</h3>
          <div class="nums"><div><strong id="n1"></strong><span>Fraud stopped in time</span></div><div><strong id="n2"></strong><span id="n2l"></span></div><div><strong id="n3"></strong><span id="n3l"></span></div></div>
          ${s.events ? `<div class="row">${s.events.map(e => `<button class="btn" data-ev="${e}">${e === 'drift' ? 'Fraudsters change tactics' : 'Send bad labels'}</button>`).join('')}</div>` : ''}
          <div class="chart"${k === 1 ? ' hidden' : ''}><svg role="img" aria-label="Fraud stopped and good payments blocked over the last minute"></svg>
          <div class="key"><span><i style="color:var(--good)"></i>Fraud stopped</span><span><i style="color:var(--bad)"></i>Good payments blocked</span>${s.ghost ? `<span><i style="color:var(--${k === 8 ? 'bad' : 'soft'});border-top-style:dashed"></i>${s.ghost}</span>` : ''}</div></div>
          <p class="note" id="team"></p><ul class="logl"></ul>
          <div><h3>Payments passing through</h3><ul class="feed"></ul></div>
          <p class="note">Simulated data. Fraud is far more common here than in real life, and time runs faster${k >= 5 ? ': labels take 3 seconds instead of weeks' : ''}.</p></section>
      </div>
      <section class="rt-end" hidden><p>${s.gap}</p><p><strong>Now break it.</strong> ${use} any wire to cut it and see what fails. ${use} it again to repair it.</p>${k < N ? `<a class="btn" href="${link(k + 1)}">Go to step ${k + 1}: ${STEPS[k].short.replace(/^[A-Z](?=[a-z])/, c => c.toLowerCase())}</a>` : `<a class="btn" href="${link(0)}">See the whole journey</a>`}</section>
      <div class="rt-more"><div class="two"><section><h2>What you’re adding</h2><div class="parts">${s.add.map(p => `<div><em aria-hidden="true">${P[p].e}</em><h3>${P[p].n}</h3><p>${P[p].what}</p><p class="t">Tools: ${P[p].tools}</p></div>`).join('')}</div>
        ${gone.length ? `<p style="margin-top:12px;color:var(--soft)">Leaving the board: ${gone.join(', ')}.</p>` : ''}${s.dropWires ? '<p style="margin-top:12px;color:var(--soft)">Two old wires into the registry are gone, because both now go through the gate.</p>' : ''}</section>
        <section><h2>Try this on the board</h2><ul class="tries">${s.tries.map(t => `<li>${t}</li>`).join('')}</ul></section></div>
      <section><h2>What it looks like in Python</h2>${s.code.map(([n, src], i) => `<div class="codebox"><header><span>${n}</span><button data-copy="${i}">Copy</button></header><pre tabindex="0"><code>${paint(src)}</code></pre></div>`).join('')}</section>
      <section class="key-idea"><h2>Remember</h2><p>${s.learn}</p></section></div>
      <nav class="rt-nav" aria-label="Previous and next"><a class="btn" href="${link(k - 1)}">${k > 1 ? 'Back to step ' + (k - 1) : 'Back to overview'}</a>${k < N ? `<a class="btn main" href="${link(k + 1)}">Next: ${STEPS[k].title.replace(/^[A-Z]/, c => c.toLowerCase())}</a>` : ''}</nav></main>`;
    const cur = $('.rt-steps [aria-current]'), bar = $('.rt-steps ol'); bar.scrollLeft = cur.offsetLeft - bar.clientWidth / 2 + cur.offsetWidth / 2;

    const say = (t, c = '') => { const e = $('.say'); e.textContent = t; e.className = 'say ' + c; };
    const sim = new RealtimeSim(k, w => st.wires[w] === 'on');
    const how = touch ? 'Tap where data comes from, then where it goes.' : 'Click where data comes from, then where it goes. You can also drag.';
    const next = () => s.wires.find(w => !st.wires[w]);
    function refresh() {
      st.done = !next() && !st.slots.length;
      $('.trayw').hidden = !st.slots.length;
      $('.tray').innerHTML = st.slots.map(p => `<button data-add="${p}">${P[p].e} ${P[p].n}</button>`).join('');
      $('.tasks').innerHTML = s.wires.map(w => `<li class="${st.wires[w] ? 'ok' : ''}"><i aria-label="${st.wires[w] ? 'Done' : 'To do'}">${st.wires[w] ? '✓' : ''}</i>${W[w].ask}</li>`).join('');
      $('#rt-hint').hidden = st.done; $('.rt-end').hidden = !st.done;
      board.draw();
      if (st.done && !done[k]) { done[k] = 1; try { localStorage.setItem('rt-ml-done', JSON.stringify(done)); } catch (e) {} cur.classList.add('done'); $('b', cur).textContent = '✓'; }
    }
    const place = p => {
      if (!st.slots.includes(p)) return;
      st.slots = st.slots.filter(x => x !== p); st.parts.push(p);
      say(`${P[p].n}: ${P[p].what}` + (st.slots.length ? '' : ' ' + how)); refresh();
    };
    const join = (a, b) => {
      const id = `${a}>${b}`; st.sel = null;
      if (s.wires.includes(id) && !st.wires[id]) {
        st.wires[id] = 'on'; sim.rewire(); refresh();
        return say(W[id].ok + (st.done ? ' That’s everything for this step.' : ''), 'good');
      }
      const later = STEPS.findIndex((x, i) => i >= k && x.wires.includes(id));
      if (st.wires[id]) say(`${P[a].n} and ${P[b].n} are already connected.`);
      else if (s.wires.includes(`${b}>${a}`)) say(`Right pair, wrong direction. Start from ${P[b].n}.`, 'bad');
      else if (later >= 0) say(`Good thinking. That connection comes in step ${later + 1}.`, 'bad');
      else if (k === 8 && (id === 'learner>registry' || id === 'train>registry')) say('That would go around the gate. Send the model to the release gate first.', 'bad');
      else say(`That doesn’t fit. ${P[a].n} gives out ${P[a].out}. ${P[b].n} needs ${P[b].needs}.`, 'bad');
      board.draw();
    };
    const board = Board($('.board'), st, {
      none() { if (st.sel) { st.sel = null; board.draw(); } },
      join,
      part(p) {
        if (st.slots.includes(p)) return place(p);
        if (st.sel === p) { st.sel = null; return board.draw(); }
        if (st.sel) return join(st.sel, p);
        st.sel = p; board.draw(); say(`${P[p].n} gives out ${P[p].out}. Now ${touch ? 'tap' : 'click'} the part that should receive it.`);
      },
      wire(id) {
        const cut = st.wires[id] === 'on'; st.wires[id] = cut ? 'cut' : 'on'; sim.rewire(); st.sel = null; board.draw();
        const [a, b] = id.split('>').map(x => P[x].n);
        cut ? say(`You cut ${a} to ${b}. ${W[id].cut}`, 'bad') : say(`${a} to ${b} is repaired.`, 'good');
      }
    });
    $('.tray').onclick = e => { const b = e.target.closest('[data-add]'); if (b) place(b.dataset.add); };
    $('#rt-hint').onclick = () => {
      if (st.slots.length) return place(st.slots[0]);
      const [a, b] = next().split('>'); say(`Connect ${P[a].n} to ${P[b].n}.`);
      root.querySelectorAll('.part').forEach(n => { n.classList.remove('hint'); if (n.dataset.id === a || n.dataset.id === b) { void n.offsetWidth; n.classList.add('hint'); } });
    };
    $('#rt-reset').onclick = () => { live(); live = lesson(k); };
    root.querySelectorAll('[data-ev]').forEach(b => b.onclick = () => {
      if (b.dataset.ev === 'drift') { sim.drift(); say('The fraud now looks different: small payments, made at home, from new devices. The model was trained on the old kind.'); }
      else { sim.attack(); say('For ten seconds, every label is wrong. Watch what the learner does with them.'); }
    });
    root.querySelectorAll('[data-copy]').forEach(b => b.onclick = () => navigator.clipboard.writeText(s.code[b.dataset.copy][1]).then(() => 'Copied', () => 'Select the code to copy it').then(t => { b.textContent = t; setTimeout(() => (b.textContent = 'Copy'), 1800); }));

    /* Live panel */
    const pct = v => Math.round(v * 100) + '%';
    function panel() {
      const v = sim.stats(), scoring = sim.last.scored;
      const set = (id, t, c = '') => { const e = $(id); e.textContent = t; e.className = c; };
      if (k === 1) {
        set('#n1', '0%', 'badc'); set('#n2', scoring ? pct(v.caught) : 'None'); $('#n2l').textContent = 'Fraud in the morning report';
        set('#n3', scoring ? '24 h' : 'Never'); $('#n3l').textContent = 'Longest wait for a result';
      } else {
        set('#n1', pct(v.caught), v.caught > .7 ? 'good' : 'badc'); set('#n2', pct(v.blocked), v.blocked > .15 ? 'badc' : ''); $('#n2l').textContent = 'Good payments blocked';
        if (k === 3) { set('#n3', sim.saved.toLocaleString('en')); $('#n3l').textContent = 'Payments saved for training'; }
        else if (k >= 6) { set('#n3', sim.version ? 'v' + sim.version : 'None'); $('#n3l').textContent = 'Newest model version'; }
        else { set('#n3', sim.last.live ? '< 50 ms' : 'None'); $('#n3l').textContent = 'Typical wait for a decision'; }
      }
      const mr = sim.monRecall();
      $('#team').textContent = k < 5 ? (k > 1 ? 'Only this simulation knows the true outcomes. Your team can’t measure this until step 5.' : '')
        : mr === null ? 'What your team sees: nothing yet. The monitor needs decisions and true outcomes.'
        : `What your team sees: ${pct(mr)} of reported fraud was stopped.${sim.alert ? ' Alert is on.' : ''}`
        + (k >= 7 ? ` The learner has made ${sim.updates.toLocaleString('en')} small updates${k === 8 ? `, and the gate held back ${sim.held} model${sim.held === 1 ? '' : 's'}` : ''}.` : '');
      $('.logl').replaceChildren(...sim.log.map(l => Object.assign(document.createElement('li'), { textContent: `${Math.max(0, Math.round((sim.t - l.t) / 25))} s ago: ${l.text}` })));
      $('.part[data-id=monitor]')?.classList.toggle('alarm', sim.alert); $('.part[data-id=sched]')?.classList.toggle('alarm', sim.job > 0); $('.part[data-id=train]')?.classList.toggle('alarm', sim.job > 0);
      chart();
    }
    function chart() {
      const svg = $('.chart svg'), w = svg.clientWidth, h = 150, L = 42, B = 22, pts = sim.line;
      if (!w) return;
      const end = Math.max(1300, sim.t), X = t => L + (w - L - 6) * (t - end + 1300) / 1300, Y = v => 8 + (h - B - 8) * (1 - Math.max(0, Math.min(1, v)));
      const path = key => pts.filter(p => p[key] !== null && p.t >= end - 1300).map((p, i) => (i ? 'L' : 'M') + X(p.t).toFixed(1) + ' ' + Y(p[key]).toFixed(1)).join('');
      svg.innerHTML = [0, .5, 1].map(v => `<line x1="${L}" x2="${w - 6}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line)"/><text x="${L - 8}" y="${Y(v) + 4}" text-anchor="end">${v * 100}%</text>`).join('') +
        (s.ghost ? `<path d="${path('g')}" fill="none" stroke="var(--${k === 8 ? 'bad' : 'soft'})" stroke-width="2" stroke-dasharray="5 5"/>` : '') +
        (k > 1 ? `<path d="${path('b')}" fill="none" stroke="var(--bad)" stroke-width="2.5"/><path d="${path('v')}" fill="none" stroke="var(--good)" stroke-width="3"/>` : `<path d="M${X(end - 1300)} ${Y(0)}L${X(sim.t)} ${Y(0)}" stroke="var(--good)" stroke-width="3"/>`) +
        `<text x="${w - 6}" y="${h - 4}" text-anchor="end">Last 52 seconds</text>`;
    }
    function feed(p) {
      const amount = Math.max(1, Math.round(45 * Math.exp(p.x[1] * .9))), n = Math.max(1, Math.round(1 + p.x[4]));
      const what = [`$${amount.toLocaleString('en')}`, p.x[2] ? 'abroad' : 'at home', p.x[3] ? 'new device' : null, n > 1 ? `${n} in a minute` : null].filter(Boolean).join(', ');
      const [t, c] = p.truth ? (!p.flag ? ['Fraud missed', 'badc'] : p.live ? ['Fraud stopped', 'good'] : ['Fraud, found late', 'badc']) : p.flag ? [p.live ? 'Blocked by mistake' : 'Flagged by mistake', 'badc'] : ['Genuine', ''];
      const li = document.createElement('li'), b = document.createElement('b'); li.append(what, b); b.textContent = t; b.className = c;
      const ul = $('.feed'); ul.prepend(li); while (ul.children.length > 5) ul.lastChild.remove();
    }
    let raf = 0, prev = 0, owed = 0, nPanel = 0, nFeed = 0;
    const loop = now => {
      const dt = Math.min(200, now - (prev || now)); prev = now; owed += dt / 40;
      let p; while (owed >= 1) { p = sim.tick(); owed--; nFeed++; if (nFeed > 30 && (p.truth || nFeed > 55)) { feed(p); nFeed = 0; } }
      if (now - nPanel > 250) { nPanel = now; panel(); }
      raf = requestAnimationFrame(loop);
    };
    for (let i = 0, n = 0; n < 5 && i < 400; i++) { const p = sim.tick(true); if (i % 7 === 0) { feed(p); n++; } }
    refresh(); say(st.done ? 'This step is complete.' : st.slots.length ? `Add the new part${st.slots.length > 1 ? 's' : ''} first. ${touch ? 'Tap' : 'Click'} a dashed box.` : how);
    raf = requestAnimationFrame(loop);
    window.claude?.hot?.snapshot(() => ({ k, parts: st.parts, wires: st.wires }));
    return () => { cancelAnimationFrame(raf); board.stop(); };
  }

  function show(saved) {
    live?.();
    const h = location.hash.slice(1), k = single ? STEPS.findIndex(s => s.slug === h) + 1 : +document.body.dataset.step;
    live = k ? lesson(k, saved) : overview();
    if (single && !saved) scrollTo(0, 0);
  }
  if (single) addEventListener('hashchange', () => show());
  const hot = window.claude?.hot; hot?.ready ? hot.ready(d => show(d && d.k ? d : undefined)) : show();
})();
