/**
 * Car Town HD browser test kit (not loaded by the game; inject it when testing).
 *
 * In the Browser pane (javascript_tool), on http://localhost:3100 (served at /dev/testkit.js when DEV_LOGIN=1):
 *   await new Promise(r => { const s = document.createElement('script');
 *     s.src = '/dev/testkit.js?' + Date.now(); s.onload = r; document.head.append(s); });
 *   await ctTest.waitBoot();
 *
 * Coordinates are STAGE units (what getBounds(stage) returns), not CSS pixels.
 * Why this exists:
 *  - The engine defines its own global MouseEvent/PointerEvent (AS3 classes), so
 *    `new MouseEvent(...)` fails; clicks use native constructors from a blank iframe.
 *  - The Browser pane's screenshot frame may not match an emulated viewport, so coordinate
 *    clicks miss; clicking by stage position / button label is reliable.
 *  - Screenshots get scaled down; ctTest.snapshot() shows the real canvas pixels.
 */
(function () {
  const frame = document.createElement('iframe');
  frame.style.display = 'none';
  document.documentElement.appendChild(frame);
  const NativePointer = frame.contentWindow.PointerEvent;
  const NativeMouse = frame.contentWindow.MouseEvent;
  const sleep = ms => new Promise(r => setTimeout(r, ms));

  const stage = () => window.flashPlayer && flashPlayer.stage;
  const main = () => { try { return stage().getChildAt(0).getChildAt(0); } catch (e) { return null; } };
  // getGameBase() returns a placeholder while the game is still loading
  const gameBase = () => { try { const gb = getGameBase(); return gb && typeof gb.getChildAt === 'function' ? gb : null; } catch (e) { return null; } };
  const gameSpace = () => { try { const gb = gameBase(); return gb && gb.numChildren ? gb.getChildAt(0) : null; } catch (e) { return null; } };
  const canvas = () => document.querySelector('#game canvas');
  const uiScale = () => {
    const l = window.flashPlayer && flashPlayer.layout;
    return l ? l.scaleX : 1;
  };

  /** Stage point -> client (CSS) point, using the engine's own layout. */
  function toClient(sx, sy) {
    const r = canvas().getBoundingClientRect(), l = flashPlayer.layout;
    return { x: r.left + sx * l.scaleX + l.offsetX, y: r.top + sy * l.scaleY + l.offsetY };
  }

  function fire(sx, sy, types) {
    const c = canvas(), p = toClient(sx, sy);
    const base = { clientX: p.x, clientY: p.y, bubbles: true, cancelable: true, pointerId: 1,
      pointerType: 'mouse', button: 0, isPrimary: true, view: window };
    for (const t of types) {
      const T = t.startsWith('pointer') ? NativePointer : NativeMouse;
      c.dispatchEvent(new T(t, { ...base, buttons: /down/.test(t) ? 1 : 0 }));
    }
  }

  async function click(sx, sy) {
    fire(sx, sy, ['pointermove', 'mousemove', 'pointerdown', 'mousedown']);
    await sleep(50);
    fire(sx, sy, ['pointerup', 'mouseup', 'click']);
  }

  /** Move the mouse in small steps ending at (sx, sy) so hover handlers fire. */
  async function hover(sx, sy) {
    for (let i = 5; i >= 0; i--) { fire(sx - i * 3, sy - i * 2, ['pointermove', 'mousemove']); await sleep(60); }
  }

  function walk(root, fn, depth = 14) {
    const go = (o, d) => {
      if (!o || d > depth || o.visible === false) return;
      fn(o, d);
      for (let i = 0; i < (o.numChildren | 0); i++) go(o.getChildAt(i), d + 1);
    };
    go(root || stage(), 0);
  }

  function textsOf(o) {
    const t = [];
    walk(o, x => { if (x.text && String(x.text).trim()) t.push(String(x.text).trim()); }, 5);
    return t;
  }

  function bounds(o) {
    const r = o.getBounds(stage());
    return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height),
      cx: r.x + r.width / 2, cy: r.y + r.height / 2 };
  }

  /** Visible buttons whose text contains `label` (case-insensitive). */
  function findButtons(label) {
    const out = [], q = String(label).toLowerCase();
    walk(stage(), o => {
      if (!(o.buttonMode || /Button/.test(o.constructor.name))) return;
      const t = textsOf(o).join(' | ');
      if (t.toLowerCase().includes(q)) out.push({ name: o.constructor.name, text: t, ...bounds(o), obj: o });
    });
    // smallest first: an exact button beats a whole panel that merely contains the word
    return out.sort((a, b) => (a.text.toLowerCase() === q ? -1 : 0) - (b.text.toLowerCase() === q ? -1 : 0) || a.w * a.h - b.w * b.h);
  }

  async function clickButton(label) {
    const b = findButtons(label)[0];
    if (!b) return null;
    await click(b.cx, b.cy);
    return { text: b.text, at: [Math.round(b.cx), Math.round(b.cy)] };
  }

  /** Objects whose class name matches `re`, with stage bounds. */
  function findByClass(re, root) {
    const out = [];
    walk(root || stage(), o => { if (re.test(o.constructor.name)) out.push({ name: o.constructor.name, ...bounds(o), obj: o }); });
    return out;
  }

  /** One-level listing of a container: class, name, x/y, visibility, stage bounds. */
  function tree(o, depth = 1) {
    const out = [];
    const go = (x, d, ind) => {
      for (let i = 0; i < (x.numChildren | 0); i++) {
        const c = x.getChildAt(i); let b = '';
        try { const r = c.getBounds(stage()); b = [r.x, r.y, r.width, r.height].map(Math.round).join(','); } catch (e) {}
        out.push(`${ind}${i}:${c.constructor.name}${c.name && !/^instance/.test(c.name) ? ' "' + c.name + '"' : ''} xy=${Math.round(c.x)},${Math.round(c.y)}${c.visible ? '' : ' (hidden)'} b=${b}`);
        if (d < depth) go(c, d + 1, ind + '  ');
      }
    };
    go(o || main(), 1, '');
    return out;
  }

  /** Hide / show modal popups (Daily Bonus etc.) so the town can be clicked in tests. */
  function setPopupsVisible(v) {
    const m = main();
    for (let i = 0; i < m.numChildren; i++) if (m.getChildAt(i).constructor.name === 'PopupContainer') m.getChildAt(i).visible = v;
  }

  /** Overlay a copy of the real canvas (or a stage region) in the top-left of the page. */
  function snapshot(region, width = 780) {
    document.querySelectorAll('.ct-snapshot').forEach(e => e.remove());
    flashPlayer.render();
    const c = canvas(), k = c.width / stage().stageWidth;
    const [sx, sy, sw, sh] = region || [0, 0, stage().stageWidth, stage().stageHeight];
    const o = document.createElement('canvas');
    o.width = width; o.height = Math.round(width * sh / sw);
    o.getContext('2d').drawImage(c, sx * k, sy * k, sw * k, sh * k, 0, 0, o.width, o.height);
    const im = new Image();
    im.src = o.toDataURL('image/jpeg', 0.9);
    im.className = 'ct-snapshot';
    im.style.cssText = `position:fixed;left:10px;top:60px;width:${width}px;z-index:999999;border:3px solid #fc0;pointer-events:none`;
    document.body.append(im);
    return [o.width, o.height];
  }
  const clearSnapshot = () => document.querySelectorAll('.ct-snapshot').forEach(e => e.remove());

  /** Animation frames per second; 0 means the tab is in the background (tweens will not run). */
  async function fps(ms = 1000) {
    let n = 0; const t0 = performance.now();
    await new Promise(r => { const f = () => { n++; if (performance.now() - t0 < ms) requestAnimationFrame(f); else r(); }; requestAnimationFrame(f); setTimeout(r, ms + 500); });
    return Math.round(n * 1000 / ms);
  }

  async function waitBoot(timeout = 40000) {
    const t0 = Date.now();
    while (Date.now() - t0 < timeout) {
      if (main() && gameSpace() && gameSpace().floor) { await sleep(1500); return true; }
      await sleep(500);
    }
    return false;
  }

  /**
   * Visible popup frames and how far each is from the screen centre (stage units).
   * A frame counts if its class looks like a popup/dialog frame and it is wider than 200.
   * |offset| > 20 usually means a centring bug (in widescreen: often exactly ±CT_BOX_X).
   */
  function popupCentres() {
    const s = stage(), cx = s.stageWidth / 2, out = [];
    walk(s, o => {
      const n = o.constructor.name;
      if (!/(BgFrame|Frame$|Popup$|Dialog$|PopupBody|IncomingChallenge|RaceResults)/.test(n)) return;
      let b; try { b = o.getBounds(s); } catch (e) { return; }
      if (b.width < 200 || b.height < 100) return;
      out.push({ name: n, x: Math.round(b.x), w: Math.round(b.width), offset: Math.round(b.x + b.width / 2 - cx) });
    }, 18);
    return out;
  }

  /** Quick health/layout summary. */
  function status() {
    const s = stage(), gs = gameSpace();
    let floor = null;
    try { const r = gs.floor.getBounds(s); floor = [Math.round(r.x), Math.round(r.width)]; } catch (e) {}
    return {
      mode: s && s.scaleMode, stage: s && [s.stageWidth, s.stageHeight], uiScale: +uiScale().toFixed(3),
      dpr: window.flashPlayer && flashPlayer.layout.dpr, canvas: canvas() && [canvas().width, canvas().height],
      mainX: main() && main().x, zoom: gs && +gs.scaleX.toFixed(3), floorOnStage: floor,
    };
  }

  window.ctTest = { stage, main, gameBase, gameSpace, toClient, click, hover, fire, walk, textsOf, bounds,
    findButtons, clickButton, findByClass, tree, setPopupsVisible, snapshot, clearSnapshot, fps, waitBoot, status, sleep, popupCentres };
})();
