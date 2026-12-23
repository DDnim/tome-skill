"""tome-streamlit: runs a Streamlit app and notes which line of its code made each element.

    python tome_run.py --sources FILE --root DIR APP.py [streamlit run options...]

It is `streamlit run APP.py ...` in this same Python, with one thing added: every
element and block the app sends to a browser is noted with the place in the
app's own code that made it (the first frame under DIR that is not Streamlit's
or an installed package's). The notes go to FILE as JSON, a moment after they
change:

    {"version": 1, "streamlit": "1.67.0", "files": ["/abs/helper.py"], "sessions": {SESSION: {
        "updated": 1764206400.1, "run": 3,
        "elements": {"[0,2,1,0]": {"kind": "element", "type": "button",
                                    "file": "/abs/app.py", "line": 14, "code": "st.button(\"Refresh\")",
                                    "text": "Refresh", "stack": [[file, line, function], ...]}}}}}

The key is the element's delta path (where it sits: root container, then the
index in each block), the same path the browser holds for it. A full rerun of
a session starts its notes over; a fragment's rerun replaces only its own.
`files`: the app's own modules it loaded.

It changes nothing in the app or in Streamlit's files: the notes are taken in
this process only. Should Streamlit's insides differ from what it expects, it
says so once and runs the app without notes.
"""

from __future__ import annotations

import json
import linecache
import os
import sys
import threading
import time

MAX_SESSIONS = 8
MAX_ELEMENTS = 5000
MAX_TEXT = 200
MAX_STACK = 6
FLUSH_S = 0.3


def _norm(p: str) -> str:
    return os.path.normcase(os.path.realpath(p))


class Notes:
    def __init__(self, out: str, root: str, st_dir: str, version: str):
        self.out = out
        self.root = _norm(root)
        self.st_dir = _norm(st_dir)
        self.version = version
        self.sessions: dict[str, dict] = {}
        self.lock = threading.Lock()
        self.dirty = threading.Event()
        self._own = {}

    # -- which frames are the app's --

    def is_app_file(self, filename: str) -> bool:
        own = self._own.get(filename)
        if own is not None:
            return own
        real = _norm(filename) if filename and not filename.startswith("<") else ""
        own = bool(real) and (real == self.root or real.startswith(self.root + os.sep)) and not real.startswith(self.st_dir + os.sep)
        if own:
            parts = real[len(self.root):].split(os.sep)
            if any(p in ("site-packages", "dist-packages", ".venv", "venv", "node_modules") for p in parts):
                own = False
        self._own[filename] = own
        return own

    def app_frames(self, frame) -> list[list]:
        out = []
        f = frame
        while f is not None:
            fn = f.f_code.co_filename
            if self.is_app_file(fn):
                out.append([os.path.realpath(fn), f.f_lineno, f.f_code.co_name])
                if len(out) >= MAX_STACK:
                    break
            f = f.f_back
        return out

    # -- noting --

    def session(self, sid: str) -> dict:
        s = self.sessions.get(sid)
        if s is None:
            s = self.sessions[sid] = {"updated": time.time(), "run": 0, "elements": {}}
            if len(self.sessions) > MAX_SESSIONS:
                oldest = min(self.sessions, key=lambda k: self.sessions[k]["updated"])
                del self.sessions[oldest]
        return s

    def new_run(self, sid: str, full: bool) -> None:
        with self.lock:
            s = self.session(sid)
            s["run"] += 1
            if full:
                s["elements"] = {}
            s["updated"] = time.time()
        self.dirty.set()

    def note(self, sid: str, delta_path, kind: str, type_: str, text: str, frames: list[list]) -> None:
        if not frames:
            return
        file, line, _ = frames[0]
        linecache.checkcache(file)
        code = linecache.getline(file, line).strip()[:MAX_TEXT]
        key = json.dumps(list(delta_path), separators=(",", ":"))
        with self.lock:
            s = self.session(sid)
            els = s["elements"]
            if key not in els and len(els) >= MAX_ELEMENTS:
                return
            els[key] = {"kind": kind, "type": type_, "file": file, "line": line, "code": code, "text": text[:MAX_TEXT], "stack": frames}
            s["updated"] = time.time()
        self.dirty.set()

    def flush_forever(self) -> None:
        while True:
            self.dirty.wait()
            time.sleep(FLUSH_S)
            self.dirty.clear()
            try:
                self.write()
            except Exception as e:  # the app goes on; the notes are a help
                print(f"tome-streamlit: could not write {self.out}: {e}", file=sys.stderr)

    def files(self) -> list[str]:
        """The app's own modules this process loaded (a change to one changes the app)."""
        # From the module's own dict: asking a lazy module for a name may load it.
        found = {getattr(m, "__dict__", {}).get("__file__") for m in list(sys.modules.values())}
        return sorted(os.path.realpath(f) for f in found if isinstance(f, str) and f.endswith(".py") and self.is_app_file(f))[:200]

    def write(self) -> None:
        files = self.files()
        with self.lock:
            data = json.dumps({"version": 1, "streamlit": self.version, "root": self.root, "pid": os.getpid(), "files": files, "sessions": self.sessions}, ensure_ascii=False)
        tmp = f"{self.out}.{os.getpid()}.tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            f.write(data)
        os.replace(tmp, self.out)


def _text_of(proto) -> str:
    """A short text the element shows: its label, its body, its title."""
    for name in ("label", "body", "title", "value", "placeholder"):
        try:
            v = getattr(proto, name)
        except Exception:
            continue
        if isinstance(v, str) and v.strip():
            return v.strip()
    return ""


def install(out: str, root: str) -> Notes | None:
    """Notes every element the app sends from now on, in this process. None when Streamlit is not as expected."""
    import streamlit
    from streamlit import delta_generator as dgm

    try:
        from streamlit.runtime.scriptrunner import get_script_run_ctx
    except ImportError:
        from streamlit.runtime.scriptrunner_utils.script_run_context import get_script_run_ctx  # type: ignore

    notes = Notes(out, root, os.path.dirname(streamlit.__file__), getattr(streamlit, "__version__", "?"))
    original = getattr(dgm, "_enqueue_message", None)
    if not callable(original):
        print("tome-streamlit: this Streamlit has no delta_generator._enqueue_message; the app runs without notes of its code", file=sys.stderr)
        return None

    def enqueue(msg):
        try:
            ctx = get_script_run_ctx()
            delta = msg.delta if msg.HasField("delta") else None
            which = delta.WhichOneof("type") if delta is not None else None
            if ctx is not None and which in ("new_element", "add_block"):
                part = getattr(delta, which)
                inner = part.WhichOneof("type") or ""
                proto = getattr(part, inner) if inner else None
                notes.note(
                    ctx.session_id,
                    tuple(msg.metadata.delta_path),
                    "element" if which == "new_element" else "block",
                    inner,
                    _text_of(proto) if proto is not None else "",
                    notes.app_frames(sys._getframe(1)),
                )
        except Exception as e:  # never in the app's way
            print(f"tome-streamlit: {e!r}", file=sys.stderr)
        return original(msg)

    dgm._enqueue_message = enqueue

    try:
        from streamlit.runtime.scriptrunner_utils.script_run_context import ScriptRunContext

        reset = ScriptRunContext.reset

        def reset_and_note(self, *args, **kwargs):
            out = reset(self, *args, **kwargs)
            try:
                notes.new_run(self.session_id, not getattr(self, "fragment_ids_this_run", None))
            except Exception:
                pass
            return out

        ScriptRunContext.reset = reset_and_note
    except Exception:
        pass  # without it, a removed element's note stays until its place is used again

    threading.Thread(target=notes.flush_forever, name="tome-streamlit-notes", daemon=True).start()
    return notes


def main(argv: list[str]) -> int:
    sources = root = None
    rest = []
    i = 0
    while i < len(argv):
        a = argv[i]
        if a == "--sources" and i + 1 < len(argv):
            sources = argv[i + 1]
            i += 2
        elif a == "--root" and i + 1 < len(argv):
            root = argv[i + 1]
            i += 2
        else:
            rest = argv[i:]
            break
    if not sources or not root or not rest:
        print(__doc__, file=sys.stderr)
        return 2
    try:
        import streamlit  # noqa: F401
    except ImportError:
        print(f"tome-streamlit: no Streamlit in {sys.executable}", file=sys.stderr)
        return 3
    install(sources, root)
    from streamlit.web import cli

    sys.argv = ["streamlit", "run", *rest]
    return cli.main()


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
