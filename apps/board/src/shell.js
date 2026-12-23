// In an app's shell (docs/EMBED.md, sections 9–12): what it is told of the
// drawing, as values with no Excalidraw in them. `nameOf(elements)`: what
// some elements are in a person's words (comments.jsx).
import { t } from "./i18n.js";
import { changedIds } from "./regions.js";

const field = (label, value, mono = false) => ({ type: "field", label, value: String(value), mono });
const flat = (s) => String(s ?? "").replace(/\s+/g, " ").trim();
const size = (n) => Math.round(n);

/** An element with the text that is inside it. */
const withText = (e, byId) => [e, ...(e.boundElements ?? []).filter((b) => b.type === "text").map((b) => byId.get(b.id)).filter(Boolean)];

/** What arrows tie an element to (`→ Home`, `← Login`); of an arrow or a line: its two ends. */
export function tiesOf(element, elements, nameOf) {
  const byId = new Map(elements.map((e) => [e.id, e]));
  const name = (id) => (byId.has(id) ? nameOf(withText(byId.get(id), byId)) : "");
  const ends = (a) => [a.startBinding?.elementId, a.endBinding?.elementId];
  const out = [];
  if (element.type === "arrow" || element.type === "line") {
    const [from, to] = ends(element);
    if (name(from)) out.push(`← ${name(from)}`);
    if (name(to)) out.push(`→ ${name(to)}`);
    return out;
  }
  for (const a of elements) {
    if (a.type !== "arrow" && a.type !== "line") continue;
    const [from, to] = ends(a);
    if (from === element.id && name(to)) out.push(`→ ${name(to)}`);
    if (to === element.id && name(from)) out.push(`← ${name(from)}`);
  }
  return [...new Set(out)];
}

/**
 * The `selected` value: what is chosen, then the board. `chosen`: {ids, rect} (the shapes selected or an area
 * picked) or null; `elements`: the drawing's; `state`: whether it is saved, in words.
 */
export function selectedOf({ chosen, elements, nameOf, state }) {
  const ids = new Set(chosen?.ids ?? []);
  const mine = elements.filter((e) => ids.has(e.id));
  const sections = [];
  if (chosen) {
    const shapes = mine.filter((e) => e.type !== "text" || !ids.has(e.containerId));
    const items = [];
    if (shapes.length === 1) {
      const said = mine.find((e) => e.type === "text");
      if (said) items.push(field(t("Text"), flat(said.text).slice(0, 300)));
      const ties = tiesOf(shapes[0], elements, nameOf);
      if (ties.length) items.push(field(t("Connected"), ties.slice(0, 12).join("  ")));
    } else {
      for (const e of shapes.slice(0, 20)) {
        const said = e.type === "text" ? e : mine.find((x) => x.type === "text" && x.containerId === e.id);
        items.push(field(nameOf([{ type: e.type }]), flat(said?.text).slice(0, 60) || "–"));
      }
    }
    items.push(field(t("Size"), `${size(chosen.rect.width)} × ${size(chosen.rect.height)}`));
    sections.push({ title: nameOf(mine), items });
  }
  sections.push({ title: t("Board"), items: [field(t("State"), state), field(t("Shapes"), elements.filter((e) => e.type !== "text" || !e.containerId).length)] });
  return { name: chosen ? nameOf(mine) : "", sections };
}

/**
 * What an edit from outside did: {ids: what it added, then what it changed, added, edited, removed}. `ids`: the changed
 * ones (regions.js). A shape that only got an arrow or a text tied to it is not one changed; a text in a shape counts as
 * the shape.
 */
export function outsideEdit(before, after, ids) {
  const old = new Map(before.map((e) => [e.id, e]));
  const now = new Map(after.filter((e) => !e.isDeleted).map((e) => [e.id, e]));
  const own = (e) => (e.type === "text" && e.containerId ? e.containerId : e.id);
  const same = (id) => changedIds([{ ...old.get(id), boundElements: null }], [{ ...now.get(id), boundElements: null }]).length === 0;
  const added = [...new Set(ids.filter((id) => !old.has(id)).map((id) => own(now.get(id))))].filter((id) => !old.has(id));
  const edited = [...new Set(ids.filter((id) => !(old.has(id) && same(id))).map((id) => own(now.get(id))))].filter((id) => !added.includes(id));
  const removed = new Set(before.filter((e) => !e.isDeleted && !now.has(e.id)).map(own).filter((id) => !now.has(id)));
  return { ids: [...added, ...edited], added: added.length, edited: edited.length, removed: removed.size };
}

/** The `changes` value, the last first. `edits`: [{id, at, ids, added, edited, removed}]. */
export function changesOf(edits, elements, nameOf) {
  const byId = new Map(elements.map((e) => [e.id, e]));
  return edits.map((x) => {
    const live = x.ids.map((id) => byId.get(id)).filter(Boolean);
    // By the shape with words, if there is one: that is what a person knows it by.
    const shapes = live.filter((e) => e.type !== "text" || !byId.has(e.containerId));
    const main = shapes.find((e) => withText(e, byId).some((y) => y.type === "text")) ?? shapes[0] ?? live[0];
    const name = main ? nameOf(withText(main, byId)) : t("Board");
    const more = shapes.length - 1;
    return {
      id: x.id,
      title: more > 0 ? t("{name} and {n} more", { name, n: more }) : name,
      where: [x.added && t("{n} added", { n: x.added }), x.edited && t("{n} edited", { n: x.edited }), x.removed && t("{n} removed", { n: x.removed })].filter(Boolean).join(" · "),
      at: x.at,
      ...(live.length ? { actions: [{ type: "button", id: `see:${x.id}`, label: t("Look at it"), look: true }] } : {}),
    };
  }).reverse();
}
