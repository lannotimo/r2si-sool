'use strict';
(() => {
  const { hash, coords, salts } = window.PUZZLE;
  const separators = window.SEPARATORS;
  const $ = id => document.getElementById(id);
  const SALTS_PER_JOB = 5;

  // Runs inside a worker from its own source text, so it can only use what it is sent.
  const workerMain = () => {
    const K = new Int32Array(64);
    const H = new Int32Array(8);
    // SHA-256 constants are the fractional bits of the square and cube roots of the first primes.
    for (let n = 2, count = 0; count < 64; n++) {
      let prime = true;
      for (let d = 2; d * d <= n; d++) if (n % d === 0) { prime = false; break; }
      if (!prime) continue;
      const bits = root => ((root - Math.floor(root)) * 0x100000000) | 0;
      if (count < 8) H[count] = bits(Math.sqrt(n));
      K[count++] = bits(Math.cbrt(n));
    }
    const w = new Int32Array(64);
    const out = new Int32Array(8);
    const block = new Uint8Array(64);
    const view = new DataView(block.buffer);

    const compress = () => {
      for (let i = 0; i < 16; i++) w[i] = view.getInt32(i * 4);
      for (let i = 16; i < 64; i++) {
        const x = w[i - 15], y = w[i - 2];
        const s0 = (x >>> 7 | x << 25) ^ (x >>> 18 | x << 14) ^ (x >>> 3);
        const s1 = (y >>> 17 | y << 15) ^ (y >>> 19 | y << 13) ^ (y >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
      }
      let a = H[0], b = H[1], c = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
      for (let i = 0; i < 64; i++) {
        const S1 = (e >>> 6 | e << 26) ^ (e >>> 11 | e << 21) ^ (e >>> 25 | e << 7);
        const t1 = (h + S1 + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0;
        const S0 = (a >>> 2 | a << 30) ^ (a >>> 13 | a << 19) ^ (a >>> 22 | a << 10);
        const t2 = (S0 + ((a & b) ^ (a & c) ^ (b & c))) | 0;
        h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
      }
      out[0] = H[0] + a; out[1] = H[1] + b; out[2] = H[2] + c; out[3] = H[3] + d;
      out[4] = H[4] + e; out[5] = H[5] + f; out[6] = H[6] + g; out[7] = H[7] + h;
    };

    let coordBytes, target;
    const encode = text => new TextEncoder().encode(text);
    onmessage = ({ data }) => {
      if (data.coords) {
        coordBytes = data.coords.map(encode);
        target = Int32Array.from({ length: 8 }, (_, i) => parseInt(data.hash.slice(i * 8, i * 8 + 8), 16) | 0);
        return postMessage({ ready: true });
      }
      const { jobSalts, order, sep } = data;
      const sepBytes = encode(sep);
      for (let s = 0; s < jobSalts.length; s++) {
        const saltBytes = encode(jobSalts[s]);
        for (let c = 0; c < coordBytes.length; c++) {
          const first = order === 'sc' ? saltBytes : coordBytes[c];
          const last = order === 'sc' ? coordBytes[c] : saltBytes;
          const length = first.length + sepBytes.length + last.length;
          // One SHA-256 block holds 55 bytes of text beside its padding.
          if (length > 55) throw new RangeError('message too long');
          block.fill(0);
          block.set(first, 0);
          block.set(sepBytes, first.length);
          block.set(last, first.length + sepBytes.length);
          block[length] = 0x80;
          view.setUint32(60, length * 8);
          compress();
          if (out[0] === target[0] && out.every((word, i) => word === target[i])) {
            return postMessage({ found: { coord: c, salt: jobSalts[s] }, tried: s * coordBytes.length + c + 1 });
          }
        }
      }
      postMessage({ tried: jobSalts.length * coordBytes.length });
    };
  };

  const options = id => [...$(id).options].map(o => ({ value: o.value, label: o.textContent }));
  const variants = options('order').flatMap(order => options('sep').map(sep => ({ order, sep })));
  const total = coords.length * salts.length * variants.length;
  const number = n => Math.round(n).toLocaleString('et-EE');
  const pick = items => items[Math.floor(Math.random() * items.length)];
  const shuffle = items => {
    const copy = [...items];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  };
  const makeJobs = () => shuffle(variants.flatMap(({ order, sep }) => {
    const mixed = shuffle(salts);
    const jobs = [];
    for (let i = 0; i < mixed.length; i += SALTS_PER_JOB) jobs.push({ jobSalts: mixed.slice(i, i + SALTS_PER_JOB), order, sep });
    return jobs;
  }));

  let run = null;
  let answer = null;

  const reels = (coord, salt, order, sep) => {
    $('reel-coord').textContent = coord;
    $('reel-salt').textContent = salt;
    $('reel-order').textContent = order;
    $('reel-sep').textContent = sep;
  };
  const publish = finished => {
    window.dispatchEvent(new CustomEvent('solver-progress', { detail: { tried: run.tried, found: answer !== null, finished } }));
  };
  const showProgress = () => {
    const seconds = (performance.now() - run.start) / 1000;
    $('auto-progress').value = run.tried / total;
    $('auto-count').textContent = `${number(run.tried)} / ${number(total)}, ${number(run.tried / seconds)} räsi sekundis`;
    publish(false);
    return seconds;
  };
  const stop = message => {
    showProgress();
    publish(true);
    clearInterval(run.timer);
    run.workers.forEach(worker => worker.terminate());
    run = null;
    $('auto-start').textContent = 'Räsi kõik läbi';
    $('automaat').classList.remove('spinning');
    $('auto-status').textContent = message;
  };

  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  const lockReels = async final => {
    const pools = [coords, salts, options('order').map(o => o.label), options('sep').map(o => o.label)];
    const ticksPerReel = 9;
    for (let tick = 0; tick < ticksPerReel * final.length; tick++) {
      const locked = Math.floor(tick / ticksPerReel);
      // The coordinate is the prize, so the reels lock from right to left.
      reels(...final.map((value, i) => (i >= final.length - locked ? value : pick(pools[i]))));
      await new Promise(resolve => setTimeout(resolve, 80));
    }
  };

  const presentAnswer = async () => {
    const label = (id, value) => $(id).querySelector(`[value="${value}"]`).textContent;
    const final = [answer.coord, answer.salt, label('order', answer.order), label('sep', answer.sep)];
    $('auto-start').disabled = true;
    if (!calm()) await lockReels(final);
    reels(...final);
    $('automaat').classList.add('won');
    $('auto-start').disabled = false;
    $('order').value = answer.order;
    $('order').dispatchEvent(new Event('change'));
    $('sep').value = answer.sep;
    $('sep').dispatchEvent(new Event('change'));
    for (const name of ['coord', 'salt']) {
      $(name).value = answer[name];
      $(name).dispatchEvent(new Event('show-choice'));
    }
    $('check').dataset.byAutomaat = 'true';
    $('check').requestSubmit();
  };

  const start = () => {
    answer = null;
    $('automaat').classList.remove('won');
    $('automaat').classList.add('spinning');
    $('auto-start').textContent = 'Pea, aitab!';
    $('auto-status').textContent = 'Räsin, räsin, räsin...';

    const jobs = makeJobs();
    const url = URL.createObjectURL(new Blob([`(${workerMain})()`], { type: 'text/javascript' }));
    const count = Math.max(1, (navigator.hardwareConcurrency || 4) - 1);
    const current = { start: performance.now(), tried: 0, next: 0, done: 0, job: jobs[0], workers: [] };
    run = current;

    const spin = () => {
      const { jobSalts, order, sep } = current.job;
      reels(pick(coords), pick(jobSalts), order.label, sep.label);
      showProgress();
    };
    current.timer = setInterval(spin, calm() ? 1000 : 80);

    for (let i = 0; i < count; i++) {
      const worker = new Worker(url);
      let job = null;
      current.workers.push(worker);
      worker.onerror = () => { if (run === current) stop('Automaat ei saanud selles brauseris tööd teha.'); };
      worker.onmessage = ({ data }) => {
        if (run !== current) return;
        if (data.tried) { current.tried += data.tried; current.done++; }
        if (data.found) {
          answer = { coord: coords[data.found.coord], salt: data.found.salt, order: job.order.value, sep: job.sep.value };
          const seconds = showProgress();
          stop(`Aega kulus ${seconds.toLocaleString('et-EE', { maximumFractionDigits: 1 })} sekundit.`);
          return presentAnswer();
        }
        if (current.done === jobs.length) return stop('Kõik on läbi räsitud, aga ükski ei klapi. Sool on otsas.');
        if (current.next >= jobs.length) return;
        job = jobs[current.next++];
        current.job = job;
        worker.postMessage({ jobSalts: job.jobSalts, order: job.order.value, sep: separators[job.sep.value] });
      };
      worker.postMessage({ coords, hash });
    }
    URL.revokeObjectURL(url);
  };

  $('auto-start').addEventListener('click', () => {
    if (run) stop('Automaat läks kohvipausile.');
    else start();
  });

  $('auto-total').textContent = number(total);
})();
