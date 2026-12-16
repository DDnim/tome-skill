// Embedded in an app (docs/EMBED.md): `?embed=team`, or a host object the app
// put in before the page's scripts (`window.tomeHost`: `{embed, lang, theme,
// post(message)}`). Then the page is only the drawing: no bar of its own, the
// host's colours and language, a comment box beside what is selected; it
// tells the host what happens (`post`) and the host drives it
// (`window.tomeEmbed`). Without either, nothing here changes the page.

const browser = typeof window !== "undefined";
export const host = (browser && window.tomeHost) || null;
export const EMBED = browser && (new URLSearchParams(location.search).get("embed") === "team" || Boolean(host?.embed));

/** Tells the host (through the `post` it put in): `ready`, `commentsSent`, `escapeUnhandled`, `bubble`, `counts`, `serverLost`, `serverBack`. */
export function tell(type, more = {}) {
  if (!EMBED || typeof host?.post !== "function") return;
  try {
    host.post({ type, ...more });
  } catch {
    // The host is gone: nobody to tell.
  }
}

/** The host's colours and fonts: CSS variables on the page (`--bg`, `--panel`…) and its scheme. */
export function applyTheme(theme) {
  if (!EMBED || !theme) return;
  const style = document.documentElement.style;
  for (const [k, v] of Object.entries(theme.vars ?? {})) if (k.startsWith("--")) style.setProperty(k, String(v));
  if (theme.scheme === "dark" || theme.scheme === "light") style.setProperty("color-scheme", theme.scheme);
}

/** The scheme the drawing is shown in: the host's; null: the page's own (what the person last chose, else the system's). */
export const hostScheme = (theme) => (theme?.scheme === "dark" || theme?.scheme === "light" ? theme.scheme : null);

if (EMBED) {
  document.documentElement.classList.add("embed");
  applyTheme(host?.theme);
  // Until a drawing is open: the colours can change, and there is no box to close.
  window.tomeEmbed = { setTheme: applyTheme, closeBubble: () => {} };
}

// The host hears `ready` once the drawing is up (or after a few seconds, whatever the page shows).
let toldReady = false;
/** `hint`: what to do on this page, in the host's language. */
export function maybeReady(hint) {
  if (!EMBED || toldReady) return;
  toldReady = true;
  // After the next paint; a page drawn off screen paints no frame, so a timer too.
  let said = false;
  const go = () => {
    if (said) return;
    said = true;
    tell("ready", { boards: 1, ...(hint ? { hint: hint.slice(0, 120) } : {}) });
  };
  requestAnimationFrame(() => requestAnimationFrame(go));
  setTimeout(go, 120);
}

/** Embedded: the page's server stopped answering (told once), then answered again. */
let lost = false;
export function serverAnswered(ok) {
  if (!EMBED) return;
  if (!ok && !lost) {
    lost = true;
    tell("serverLost");
  } else if (ok && lost) {
    lost = false;
    tell("serverBack");
  }
}

/** Resolves when the page shows again (now, if it shows). */
export const shown = () =>
  new Promise((go) => {
    if (!document.hidden) return go();
    const on = () => {
      if (document.hidden) return;
      document.removeEventListener("visibilitychange", on);
      go();
    };
    document.addEventListener("visibilitychange", on);
  });
