// Runs inside the app's page (the app's own origin, the second port). While
// the page is taking a comment, it tells the page which part of the app the
// person picked: a Streamlit element, the block around it (columns, a tab,
// an expander, a form, a container) or the elements of a dragged area, each
// with the delta path Streamlit gave it, the same path tome_run.py noted the
// line of code under. It draws the comments' pins on the parts they are
// about. It talks to the page by messages only.
(() => {
  if (window.parent === window || window.__tomeProbe) return;
  window.__tomeProbe = true;
  const send = (msg) => window.parent.postMessage({ tome: 1, ...msg }, "*");
  const MAX_TEXT = 600;
  const ELEMENT = '[data-testid="stElementContainer"]';
  // A block's own box, as Streamlit 1.40 to 1.67 mark it (several boxes can be one block: the outermost names it).
  const BLOCK = ["stLayoutWrapper", "stColumn", "stHorizontalBlock", "stTabs", "stTabPanel", "stExpander", "stForm", "stPopover", "stChatMessage", "stVerticalBlockBorderWrapper"].map((t) => `[data-testid="${t}"]`).join(", ");
  let picking = false;
  // The pins' colours, when an app's shell shows the page (one look for each state, as in its list); null: the page's own.
  let shades = null;

  // -- Streamlit's tree, as React holds it --

  const fiberOf = (el) => {
    for (const k in el) if (k.startsWith("__reactFiber$")) return el[k];
    return null;
  };
  const isNode = (n) => n && typeof n === "object" && (n.element || n.deltaBlock);
  /** The nodes of Streamlit's tree a DOM element is in, the innermost first (an element, then its blocks). */
  function chainOf(dom) {
    const out = [];
    const seen = new Set();
    for (let f = fiberOf(dom), i = 0; f && i < 3000; f = f.return, i++) {
      const n = f.memoizedProps?.node;
      if (isNode(n) && !seen.has(n)) {
        seen.add(n);
        out.push(n);
      }
    }
    return out;
  }
  const nodeOf = (dom) => chainOf(dom)[0] ?? null;
  const elementPath = (n) => (n?.metadata?.deltaPath ? Array.from(n.metadata.deltaPath) : null);
  /** A block's path: from an element inside it, as many steps up as the blocks between. */
  function blockPath(dom, node) {
    if (!node) return null;
    for (const c of dom.querySelectorAll(ELEMENT)) {
      const chain = chainOf(c);
      const p = elementPath(chain[0]);
      const k = chain.indexOf(node);
      if (p && k > 0 && p.length - k >= 1) return p.slice(0, p.length - k);
    }
    return null;
  }
  function blockType(node) {
    const b = node?.deltaBlock;
    if (!b) return null;
    if (typeof b.type === "string") return b.type;
    for (const k of ["expandable", "tabContainer", "tab", "form", "column", "horizontal", "vertical", "flexContainer", "popover", "dialog", "chatMessage"]) if (b[k]) return k;
    return "block";
  }

  // -- what a part is --

  const rectOf = (el) => {
    const r = el.getBoundingClientRect();
    return [r.left, r.top, r.width, r.height];
  };
  const clean = (s) => (s ?? "").replace(/\s+/g, " ").trim();
  /** What a part says, without the names of its icons (Material icons are words in a font). */
  function textOf(dom) {
    const skip = '[data-testid="stIconMaterial"], [data-testid="stElementToolbar"], [data-tome-probe], style, script';
    const walk = document.createTreeWalker(dom, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.parentElement?.closest(skip) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) });
    const out = [];
    for (let n = walk.nextNode(); n && out.length < 400; n = walk.nextNode()) out.push(n.nodeValue);
    return clean(out.join(" "));
  }

  function describe(dom) {
    const isElement = dom.matches(ELEMENT);
    const node = nodeOf(dom);
    const kind = node?.element ? "element" : "block";
    const keyed = dom.matches('[class*="st-key-"]') ? dom : [...dom.querySelectorAll('[class*="st-key-"]')].find((d) => nodeOf(d) === node);
    const key = [...(keyed?.classList ?? [])].find((c) => c.startsWith("st-key-"))?.slice("st-key-".length) ?? null;
    const inner = isElement ? dom.querySelector("[data-testid]") : dom;
    const label = dom.querySelector('[data-testid="stWidgetLabel"], [data-testid="stExpander"] summary, [data-testid="stMetricLabel"]');
    return {
      kind,
      type: kind === "element" ? (node?.element?.type ?? null) : blockType(node),
      testid: inner?.getAttribute("data-testid") ?? null,
      path: kind === "element" ? elementPath(node) : blockPath(dom, node),
      key,
      label: label ? textOf(label).slice(0, 300) : null,
      text: textOf(dom).slice(0, MAX_TEXT),
    };
  }

  /** The part under the pointer: the element there, or with Alt (or off any element) the block around. */
  function partAt(x, y, wide) {
    const at = document.elementFromPoint(x, y);
    if (!at || at.closest("[data-tome-probe]")) return null;
    const element = at.closest(ELEMENT);
    if (element && !wide && element.getBoundingClientRect().height > 0) return element;
    // The app's own outermost block (the main area, the sidebar) is not a part to point at.
    for (let b = (element ? element.parentElement : at)?.closest(BLOCK); b; b = b.parentElement?.closest(BLOCK)) {
      const p = blockPath(b, nodeOf(b));
      if (p && p.length > 1) return b;
      if (p) break;
    }
    return element ?? null;
  }

  // -- the overlay: the outline, the pins --

  const layer = document.createElement("div");
  layer.setAttribute("data-tome-probe", "");
  layer.style.cssText = "position:fixed;inset:0;z-index:2147483647;pointer-events:none;overflow:hidden";
  const box = document.createElement("div");
  box.style.cssText = "position:absolute;pointer-events:none;border:2px solid #e0892b;background:rgba(224,137,43,.12);border-radius:4px;display:none;box-sizing:border-box";
  const spot = box.cloneNode();
  spot.style.background = "rgba(224,137,43,.08)";
  // An agent at work: its pin rings, its part has a dashed outline.
  const motion = document.createElement("style");
  motion.textContent = "@keyframes tome-probe-ring{0%{box-shadow:0 0 0 0 rgba(107,79,214,.5)}100%{box-shadow:0 0 0 10px rgba(107,79,214,0)}}@media (prefers-reduced-motion:reduce){[data-tome-probe] *{animation:none!important}}";
  layer.append(motion, spot, box);
  const mount = () => !layer.isConnected && document.body && document.body.append(layer);
  const place = (el, r) => {
    mount();
    Object.assign(el.style, { display: "block", left: r[0] + "px", top: r[1] + "px", width: r[2] + "px", height: r[3] + "px" });
  };
  const hide = (el) => (el.style.display = "none");

  let marks = [];
  let spotOn = null;
  let works = [];
  let anchorOn = null;
  let told = "";
  const workBoxes = [];
  let found = new Map();
  let dirty = true;
  new MutationObserver(() => (dirty = true)).observe(document.documentElement, { childList: true, subtree: true });
  function domOf(kind, p) {
    if (!Array.isArray(p)) return null;
    const key = `${kind}:${p.join(",")}`;
    if (dirty) {
      found = new Map();
      dirty = false;
    }
    if (found.has(key)) {
      const d = found.get(key);
      if (d?.isConnected) return d;
    }
    let hit = null;
    if (kind === "element") {
      for (const c of document.querySelectorAll(ELEMENT)) if (elementPath(nodeOf(c))?.join(",") === p.join(",")) hit = c;
    } else {
      for (const b of document.querySelectorAll(BLOCK)) if (blockPath(b, nodeOf(b))?.join(",") === p.join(",")) hit = hit ?? b;
    }
    found.set(key, hit);
    return hit;
  }

  const pins = new Map();
  /** A pin as the shell draws that state: kept (dashed), sent, at work (ringed), taken, answered. */
  function shade(pin, m, nth) {
    const c = shades;
    const [background, color, border, shadow] =
      { pending: [c.panel, c["queue-text"], `1.5px dashed ${c.pending}`, ""], working: [c.panel, c["work-text"], "0", `inset 0 0 0 2px ${c.work}`], taken: [c.panel, c.dim, "0", `inset 0 0 0 1px ${c.dim}`], replied: [c.new, c.on, "0", `0 0 0 1.5px ${c.panel}`] }[m.look] ??
      [c.queue, c.on, "0", `0 0 0 1.5px ${c.panel}`];
    Object.assign(pin.style, { background, color, border, boxShadow: shadow, borderRadius: "11px", animation: "", outline: m.on ? `2px solid ${c.sel}` : "", outlineOffset: "2px" });
    const step = pin.querySelector("[data-step]");
    if (nth) pin.style.left = Math.max(4, parseFloat(pin.style.left) - nth * 28) + "px";
    // Near the right edge, or beside others, its words go to the left of it.
    const left = nth > 0 || parseFloat(pin.style.left) > innerWidth - 290;
    if (step) Object.assign(step.style, { background: c.panel, color: c.text, left: left ? "auto" : "calc(100% + 6px)", right: left ? "calc(100% + 6px)" : "auto" });
  }
  function frame() {
    const visible = new Set();
    // In a shell the pins on one part stand side by side, to the left; one that says what the agent does is the last.
    const beside = new Map();
    for (const m of shades ? [...marks].sort((a, b) => Boolean(a.step) - Boolean(b.step)) : marks) {
      const d = domOf(m.kind, m.path);
      let pin = pins.get(m.n);
      if (!d) {
        if (pin) pin.style.display = "none";
        continue;
      }
      const r = d.getBoundingClientRect();
      if (!pin) {
        pin = document.createElement("button");
        pin.type = "button";
        pin.style.cssText = "position:absolute;pointer-events:auto;min-width:22px;height:22px;padding:0 5px;box-sizing:border-box;border:0;border-radius:11px 11px 11px 2px;color:#fff;font:600 12px/22px -apple-system,BlinkMacSystemFont,sans-serif;text-align:center;box-shadow:0 1px 4px rgba(0,0,0,.3);cursor:pointer;transform:translateY(-100%)";
        pin.addEventListener("click", (e) => {
          e.preventDefault();
          e.stopPropagation();
          send({ type: "show", n: Number(pin.dataset.n) });
        });
        pins.set(m.n, pin);
        mount();
        layer.append(pin);
      }
      pin.dataset.n = String(m.n);
      pin.textContent = String(m.n);
      if (typeof m.step === "string" && m.step) {
        // What the agent does now, beside its pin.
        const label = document.createElement("span");
        label.textContent = m.step.slice(0, 120);
        label.dataset.step = "";
        label.style.cssText = "position:absolute;left:calc(100% + 6px);top:0;max-width:260px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;padding:0 8px;border-radius:11px;background:#fff;color:#5a3fc0;font-weight:500;box-shadow:0 1px 4px rgba(0,0,0,.2);pointer-events:none";
        pin.append(label);
      }
      pin.style.animation = m.look === "working" ? "tome-probe-ring 1.6s infinite" : "";
      // A pending comment's pin is hollow and dashed; one the agent answered is green; one an agent works on, violet.
      pin.style.background = m.look === "working" ? "#6b4fd6" : m.look === "pending" ? "#ffffff" : m.look === "replied" ? (m.on ? "#1f5c41" : "#2f7d5b") : m.on ? "#b7600f" : "#e0892b";
      pin.style.color = m.look === "pending" ? "#98520e" : "#fff";
      pin.style.border = m.look === "pending" ? "1.5px dashed #e0892b" : "0";
      pin.style.lineHeight = m.look === "pending" ? "19px" : "22px";
      const off = r.height === 0 || r.bottom < 0 || r.top > innerHeight;
      pin.style.display = off ? "none" : "block";
      pin.style.left = Math.min(Math.max(r.right - 6, 4), innerWidth - 26) + "px";
      pin.style.top = Math.max(r.top + 2, 24) + "px";
      if (shades) {
        const part = `${m.kind}:${m.path.join(",")}`;
        const nth = beside.get(part) ?? 0;
        beside.set(part, nth + 1);
        shade(pin, m, nth);
      }
      visible.add(m.n);
    }
    for (const [n, pin] of pins) {
      if (!visible.has(n) && !marks.some((m) => m.n === n)) {
        pin.remove();
        pins.delete(n);
      }
    }
    const s = spotOn && domOf(spotOn.kind, spotOn.path);
    if (s) place(spot, rectOf(s));
    else hide(spot);
    for (let i = 0; i < Math.max(works.length, workBoxes.length); i++) {
      const w = works[i] && domOf(works[i].kind, works[i].path);
      if (w && !workBoxes[i]) {
        workBoxes[i] = box.cloneNode();
        Object.assign(workBoxes[i].style, { border: "2px dashed #6b4fd6", background: "rgba(107,79,214,.08)" });
        layer.append(workBoxes[i]);
      }
      if (w && shades) Object.assign(workBoxes[i].style, { borderColor: shades.work, background: shades["work-wash"] });
      if (w) place(workBoxes[i], rectOf(w));
      else if (workBoxes[i]) hide(workBoxes[i]);
    }
    // Where the part the page's bubble stands by is now, when that changes (null: out of sight).
    const a = anchorOn && domOf(anchorOn.kind, anchorOn.path);
    let where = null;
    if (a) {
      const r = rectOf(a);
      if (r[3] > 0 && r[1] + r[3] > 0 && r[1] < innerHeight) where = r.map(Math.round);
    }
    const key = anchorOn ? `${anchorOn.kind}:${anchorOn.path.join(",")}` : null;
    const now = JSON.stringify([key, where]);
    if (now !== told) {
      told = now;
      if (key) send({ type: "where", key, rect: where });
    }
    if (marks.length || spotOn || works.length || anchorOn) requestAnimationFrame(frame);
  }
  const redraw = () => requestAnimationFrame(frame);

  // -- picking --

  let start = null;
  let last = null;
  const dragRect = (e) => [Math.min(start[0], e.clientX), Math.min(start[1], e.clientY), Math.abs(e.clientX - start[0]), Math.abs(e.clientY - start[1])];
  function within(r) {
    const out = [];
    for (const c of document.querySelectorAll(ELEMENT)) {
      const [x, y, w, h] = rectOf(c);
      if (w === 0 || h === 0) continue;
      if (x >= r[0] - 2 && y >= r[1] - 2 && x + w <= r[0] + r[2] + 2 && y + h <= r[1] + r[3] + 2) out.push(c);
      if (out.length >= 20) break;
    }
    return out;
  }
  /** In a shell a pin is clicked while pointing too: its thread opens in the shell's list. */
  const onPin = (e) => Boolean(shades && e.target?.closest?.("[data-tome-probe] button"));
  const stop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();
  };
  addEventListener(
    "pointerdown",
    (e) => {
      if (!picking || e.button !== 0 || onPin(e)) return;
      stop(e);
      start = [e.clientX, e.clientY];
    },
    true,
  );
  addEventListener(
    "pointermove",
    (e) => {
      if (!picking) return;
      last = e;
      if (start) {
        const r = dragRect(e);
        if (r[2] > 6 || r[3] > 6) place(box, r);
        return;
      }
      const part = partAt(e.clientX, e.clientY, e.altKey);
      if (part) place(box, rectOf(part));
      else hide(box);
    },
    true,
  );
  addEventListener(
    "pointerup",
    (e) => {
      if (!picking || !start) return;
      stop(e);
      const r = dragRect(e);
      start = null;
      hide(box);
      const width = innerWidth;
      if (r[2] > 6 || r[3] > 6) return void send({ type: "area", rect: r, width, elements: within(r).map(describe) });
      const part = partAt(e.clientX, e.clientY, e.altKey);
      if (part) send({ type: "pick", rect: rectOf(part), width, element: describe(part) });
    },
    true,
  );
  for (const name of ["click", "mousedown", "mouseup", "dblclick", "contextmenu", "submit", "keydown"]) {
    addEventListener(name, (e) => picking && !onPin(e) && !(name === "keydown" && e.key !== "Enter" && e.key !== " ") && stop(e), true);
  }
  // Alt pressed or let go while pointing: the outline follows.
  for (const name of ["keydown", "keyup"]) {
    addEventListener(name, (e) => {
      if (picking && e.key === "Alt" && last && !start) {
        const part = partAt(last.clientX, last.clientY, e.type === "keydown");
        if (part) place(box, rectOf(part));
      }
    });
  }
  // Esc reaches the page while the app has the focus (C does not: Streamlit's own key clears its cache).
  addEventListener(
    "keydown",
    (e) => {
      if (e.key === "Escape") send({ type: "key", key: "Escape" });
      if (!shades || e.isComposing) return;
      // In a shell: send all from anywhere; C while pointing goes back to using the app (while using it, C is Streamlit's).
      const all = e.key === "Enter" && e.shiftKey && (e.metaKey || e.ctrlKey);
      const point = picking && (e.key === "c" || e.key === "C") && !e.metaKey && !e.ctrlKey && !e.altKey;
      if (!all && !point) return;
      stop(e);
      send({ type: "key", key: e.key, ...(all ? { all: true } : {}) });
    },
    true,
  );

  addEventListener("message", (e) => {
    if (e.source !== window.parent || !e.data || e.data.tome !== 1) return;
    const m = e.data;
    if (m.type === "pick") {
      picking = Boolean(m.on);
      if (m.embed) {
        // The page is embedded in an app: the outlines take the app's colours.
        const look = m.look ?? {};
        if (look.line) box.style.borderColor = look.line;
        if (look.wash) box.style.background = spot.style.background = look.wash;
        if (look.sel) spot.style.borderColor = look.sel;
        shades = look.pins ?? null;
      }
      start = null;
      document.documentElement.style.cursor = picking ? "crosshair" : "";
      if (!picking) hide(box);
      redraw();
    } else if (m.type === "marks") {
      marks = Array.isArray(m.marks) ? m.marks.filter((x) => Number.isInteger(x?.n) && Array.isArray(x.path)) : [];
      spotOn = m.spot && Array.isArray(m.spot.path) ? m.spot : null;
      works = Array.isArray(m.works) ? m.works.filter((x) => Array.isArray(x?.path)) : [];
      anchorOn = m.anchor && Array.isArray(m.anchor.path) ? m.anchor : null;
      told = "";
      redraw();
    } else if (m.type === "reveal") {
      domOf(m.kind, m.path)?.scrollIntoView({ block: "center", behavior: "smooth" });
    }
  });
  send({ type: "ready" });
})();
