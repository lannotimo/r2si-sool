'use strict';
(() => {
  const { hash, coords, salts } = window.PUZZLE;
  const $ = id => document.getElementById(id);
  const KEY = 'r2si-sool';
  const SEPARATORS = window.SEPARATORS = { none: '', space: ' ', colon: ':', newline: '\n' };

  const load = () => {
    try {
      const saved = JSON.parse(localStorage.getItem(KEY)) || {};
      const { tried = 0, found = false } = saved.auto || {};
      return { log: Array.isArray(saved.log) ? saved.log : [], auto: { tried: Number(tried) || 0, found: found === true } };
    } catch {
      return { log: [], auto: { tried: 0, found: false } };
    }
  };
  let state = load();

  const say = (text, kind = 'notice') => {
    $('status').textContent = text;
    $('status').className = kind;
  };

  const MESSAGE_MS = 2000;
  let messageTimer = 0;
  const setButton = (kind, label) => {
    clearTimeout(messageTimer);
    $('calculate').className = kind;
    $('calculate').textContent = label;
  };
  const restoreButton = () => setButton('ready', 'Arvuta räsi');
  const resetButton = () => {
    restoreButton();
    $('compare').hidden = true;
    document.body.classList.remove('solved');
    say('', 'spoken');
  };
  const showMessage = (kind, label) => {
    setButton(kind, label);
    say(label, 'spoken');
    messageTimer = setTimeout(restoreButton, MESSAGE_MS);
  };

  // Single matching characters are not marked: some always match by chance and say nothing about being close.
  const showComparison = digest => {
    const same = digest === hash;
    for (const [id, value] of [['own-hash', digest], ['author-hash', hash]]) {
      $(id).textContent = value;
      $(id).dataset.tip = value;
    }
    $('verdict-main').textContent = same ? '✓ Räsid on samad.' : '✗ Räsid on erinevad.';
    $('verdict-next').textContent = same ? 'Leidsid õige paari!' : 'Proovi teist paari, järjekorda või eraldajat.';
    $('compare').classList.toggle('same', same);
    $('compare').hidden = false;
    document.body.classList.toggle('solved', same);
    restoreButton();
    say($('verdict').textContent, 'spoken');
  };

  // The pinned bar stops above the comparison, so it needs to know how tall that is.
  new ResizeObserver(() => {
    document.documentElement.style.setProperty('--compare-height', `${$('compare').offsetHeight}px`);
  }).observe($('compare'));

  const save = () => {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
      return true;
    } catch {
      say('Brauser ei luba andmeid salvestada. Lehe sulgemisel need kaovad.');
      return false;
    }
  };

  const sha256 = async text => {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('');
  };

  const total = coords.length * salts.length * $('order').options.length * $('sep').options.length;
  const known = { coord: new Set(coords), salt: new Set(salts) };
  const count = n => n.toLocaleString('et-EE');
  const renderTally = () => {
    const own = state.log.filter(e => !e.byAutomaat && known.coord.has(e.coord) && known.salt.has(e.salt));
    const tried = Math.min(total, own.length + state.auto.tried);
    const found = state.auto.found || own.some(e => e.digest === hash);
    $('tally-progress').value = tried / total;
    $('tally-tried').textContent = count(tried);
    $('tally-total').textContent = count(total);
    $('tally-percent').textContent = `${(tried / total * 100).toLocaleString('et-EE', { maximumSignificantDigits: 2 })}%`;
    $('tally-split').hidden = state.auto.tried === 0;
    $('tally-you').textContent = count(own.length);
    $('tally-auto').textContent = count(state.auto.tried);
    $('tally').classList.toggle('done', found);
    $('tally-found').hidden = !found;
  };
  window.addEventListener('solver-progress', ({ detail }) => {
    state.auto = { tried: detail.tried, found: detail.found };
    if (detail.finished) save();
    renderTally();
  });

  const renderLog = () => {
    $('log').replaceChildren(...state.log.map(entry => {
      const match = entry.digest === hash;
      const row = document.createElement('tr');
      const order = $('order').querySelector(`[value="${entry.order}"]`).textContent;
      const sep = $('sep').querySelector(`[value="${entry.sep}"]`).textContent;
      const cells = [entry.coord, entry.salt, `${order}, eraldaja: ${sep}`,
        `${entry.digest.slice(0, 16)}...`,
        match ? 'Sama' : 'Erinev'];
      for (const text of cells) row.insertCell().textContent = text;
      row.cells[3].dataset.tip = entry.digest;
      if (match) row.lastChild.className = 'match';
      return row;
    }));
    $('log-empty').hidden = state.log.length > 0;
    renderTally();
  };

  const setupList = (name, items, onPick) => {
    const input = $(name);
    const list = $(`${name}-list`);
    const rows = items.map((item, index) => {
      const row = document.createElement('li');
      const button = document.createElement('button');
      button.type = 'button';
      button.tabIndex = -1;
      button.textContent = item;
      button.dataset.number = index + 1;
      button.setAttribute('aria-pressed', 'false');
      row.append(button);
      return row;
    });
    const buttons = new Map(rows.map(row => [row.firstChild.textContent, row.firstChild]));
    list.append(...rows);
    let visible = rows;
    let pressed = null;
    let tabStop = null;
    // The whole list is one Tab stop, so passing it takes one key press and not thousands.
    const setTabStop = button => {
      if (tabStop) tabStop.tabIndex = -1;
      tabStop = button || null;
      if (tabStop) tabStop.tabIndex = 0;
    };
    const filter = () => {
      const query = $(`${name}-q`).value.trim().toLowerCase();
      visible = rows.filter((row, index) => {
        const hidden = !items[index].toLowerCase().includes(query);
        if (row.hidden !== hidden) row.hidden = hidden;
        return !hidden;
      });
      list.scrollTop = 0;
      setTabStop(pressed && !pressed.parentNode.hidden ? pressed : visible[0]?.firstChild);
      $(`${name}-n`).textContent = visible.length === items.length ? `Kirjeid: ${items.length}` : `Kirjeid: ${visible.length} / ${items.length}`;
    };
    const showChosen = () => {
      const value = input.value.trim();
      $(`${name}-now`).textContent = value || (name === 'coord' ? 'Vali koordinaat' : 'Vali sool');
      $(`${name}-slot`).classList.toggle('filled', Boolean(value));
      $(`${name}-clear`).hidden = !value;
    };
    const mark = () => {
      showChosen();
      pressed?.setAttribute('aria-pressed', 'false');
      pressed = buttons.get(input.value.trim()) || null;
      pressed?.setAttribute('aria-pressed', 'true');
      if (pressed && !pressed.parentNode.hidden) setTabStop(pressed);
      resetButton();
      onPick();
    };
    $(`${name}-q`).addEventListener('input', filter);
    list.addEventListener('keydown', event => {
      const index = visible.indexOf(event.target.closest('li'));
      const next = visible[{ ArrowDown: index + 1, ArrowUp: index - 1, Home: 0, End: visible.length - 1 }[event.key]];
      if (!next) return;
      event.preventDefault();
      setTabStop(next.firstChild);
      next.firstChild.focus();
    });
    list.addEventListener('click', event => {
      const button = event.target.closest('button');
      if (!button) return;
      input.value = button.textContent;
      mark();
    });
    input.addEventListener('input', mark);
    input.addEventListener('show-choice', () => {
      $(`${name}-q`).value = '';
      filter();
      mark();
      list.scrollTop += pressed.getBoundingClientRect().top - list.getBoundingClientRect().top - list.clientHeight / 2;
    });
    $(`${name}-now`).addEventListener('click', () => $(`${name}-q`).focus());
    $(`${name}-clear`).addEventListener('click', () => {
      input.value = '';
      mark();
      // The pressed button is hidden once its value is gone, so keyboard focus needs a new place.
      $('calculate').focus({ preventScroll: true });
    });
    showChosen();
    filter();
  };

  const parse = text => {
    const m = /^N(\d+) (\d+) ([\d.]+) E(\d+) (\d+) ([\d.]+)$/.exec(text);
    return m && { lat: +m[1] + m[2] / 60 + m[3] / 3600, lon: +m[4] + m[5] / 60 + m[6] / 3600 };
  };
  const points = coords.map(parse).filter(Boolean);
  const bounds = key => points.reduce(([lo, hi], p) => [Math.min(lo, p[key]), Math.max(hi, p[key])], [Infinity, -Infinity]);
  const [south, north] = bounds('lat');
  const [west, east] = bounds('lon');
  const OSM = 'https://www.openstreetmap.org';
  let mapped = null;
  let mapVisible = false;
  // A map that starts without a size stays at its small default until its frame changes size.
  const fitMap = () => {
    const frame = $('map-box').firstElementChild;
    if (!frame || !mapVisible) return;
    frame.style.width = 'calc(100% - 1px)';
    setTimeout(() => { frame.style.width = ''; }, 200);
  };
  const drawMap = () => {
    const text = $('coord').value.trim();
    const point = parse(text);
    const chosen = point ? text : '';
    const box = point ? [point.lon - 0.006, point.lat - 0.0025, point.lon + 0.006, point.lat + 0.0025] : [west, south, east, north];
    const query = new URLSearchParams({ bbox: box.map(n => n.toFixed(6)).join(','), layer: 'mapnik' });
    let view = `#map=12/${((south + north) / 2).toFixed(6)}/${((west + east) / 2).toFixed(6)}`;
    if (point) {
      const lat = point.lat.toFixed(6);
      const lon = point.lon.toFixed(6);
      query.set('marker', `${lat},${lon}`);
      view = `?mlat=${lat}&mlon=${lon}#map=17/${lat}/${lon}`;
    }
    $('map-link').href = `${OSM}/${view}`;
    if (!mapVisible || chosen === mapped) return;
    mapped = chosen;
    // A new frame per point keeps the browser's back button free of map steps.
    const frame = document.createElement('iframe');
    frame.title = point ? `Kaart: ${chosen}` : 'Kaart: Tartu ümbrus';
    frame.className = point ? '' : 'terminal';
    frame.src = `${OSM}/export/embed.html?${query}`;
    frame.addEventListener('load', () => setTimeout(fitMap, 300));
    $('map-box').replaceChildren(frame);
  };

  new IntersectionObserver(([entry]) => {
    mapVisible = entry.isIntersecting;
    drawMap();
    setTimeout(fitMap, 300);
  }).observe($('map-box'));

  $('target').textContent = hash;
  $('intro-hash').textContent = hash;
  $('copy').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(hash);
    } catch {
      return say('Kopeerimine ei õnnestunud. Märgi räsi ja kopeeri see käsitsi.');
    }
    say('Räsi on kopeeritud.', 'spoken');
    $('copy').classList.add('copied');
    setTimeout(() => $('copy').classList.remove('copied'), MESSAGE_MS);
  });

  $('check').addEventListener('submit', async event => {
    event.preventDefault();
    const byAutomaat = $('check').dataset.byAutomaat === 'true';
    delete $('check').dataset.byAutomaat;
    const coord = $('coord').value.trim();
    const salt = $('salt').value.trim();
    if (!coord || !salt) {
      $(coord ? 'salt-q' : 'coord-q').focus();
      return showMessage('ask', coord ? 'Vali sool' : salt ? 'Vali koordinaat' : 'Vali koordinaat ja sool');
    }
    if (!crypto.subtle) return say('Räsi arvutamiseks ava leht HTTPS-i või localhost\'i kaudu.');
    const order = $('order').value;
    const sep = $('sep').value;
    const parts = order === 'sc' ? [salt, coord] : [coord, salt];
    const digest = await sha256(parts.join(SEPARATORS[sep]));
    const same = e => e.coord === coord && e.salt === salt && e.order === order && e.sep === sep;
    const alreadyOwn = state.log.some(e => same(e) && !e.byAutomaat);
    state.log = state.log.filter(e => !same(e));
    state.log.unshift({ coord, salt, order, sep, digest, byAutomaat: byAutomaat && !alreadyOwn });
    renderLog();
    showComparison(digest);
    save();
  });

  // The tags stand in the order in which their values are joined.
  $('order').addEventListener('change', () => {
    const slots = [$('salt-slot'), $('coord-slot')];
    if ($('order').value === 'cs') slots.reverse();
    $('formula').prepend(slots[0]);
    $('formula').append(slots[1]);
    resetButton();
  });
  $('swap').addEventListener('click', () => {
    $('order').value = $('order').value === 'sc' ? 'cs' : 'sc';
    $('order').dispatchEvent(new Event('change'));
  });
  const JOINTS = { none: '+', space: '␣', colon: ':', newline: '↵' };
  const showJoint = () => {
    $('joint').textContent = JOINTS[$('sep').value];
    $('joint').classList.toggle('literal', $('sep').value !== 'none');
  };
  $('sep').addEventListener('change', () => { showJoint(); resetButton(); });

  $('clear').addEventListener('click', () => $('restart').showModal());
  $('restart-no').addEventListener('click', () => $('restart').close());
  $('restart-yes').addEventListener('click', () => {
    try { localStorage.removeItem(KEY); } catch { /* Blocked storage holds nothing to remove. */ }
    history.scrollRestoration = 'manual';
    location.reload();
  });

  setupList('coord', coords, drawMap);
  setupList('salt', salts, () => {});
  renderLog();
  drawMap();
  showJoint();
  resetButton();
})();
