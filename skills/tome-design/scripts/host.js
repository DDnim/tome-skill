// Inside the shell's frame, before the page's own scripts: the host object the
// shell made for it (docs/EMBED.md, section 13). Another page around it, or
// none, gives nothing.
try {
  if (window.parent !== window && window.parent.tomeShellHost) window.tomeHost = window.parent.tomeShellHost;
} catch {
  // Not the shell's: another origin.
}
