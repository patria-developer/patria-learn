/**
 * Pasted text stays what it was; only a bare address becomes a link. When the text looks like Markdown, the editor offers
 * to turn it into blocks. This remembers which part of the lesson that is while the rest changes, and forgets it once
 * anything in that part is changed.
 */
import type { Slice } from "@tiptap/pm/model";
import { Plugin, PluginKey, type EditorState, type Transaction } from "@tiptap/pm/state";

type Offer = { text: string; from: number; to: number; pasted: Slice };
type State = { coming?: string; offer?: Offer };

const key = new PluginKey<State>("pasteOffer");

export const pasteOffer = (state: EditorState) => key.getState(state)?.offer;
/** Before each paste: its text when there will be something to offer. Without it, an older offer ends. */
export const pasteComes = (state: EditorState, coming?: string) => state.tr.setMeta(key, { coming } satisfies State);

/**
 * Where a paste put its text. That can be behind the cursor: a block of code goes after the paragraph it's in. Only a
 * place that holds this text and nothing else counts, so that taking the offer never replaces words of the author.
 */
function placeOf(text: string, tr: Transaction) {
  const places: { from: number; to: number }[] = [];
  tr.mapping.maps.forEach((map, at) =>
    map.forEach((_from, _to, start, end) => {
      const later = tr.mapping.slice(at + 1);
      places.push({ from: later.map(start, -1), to: later.map(end, 1) });
    }),
  );
  const bare = (some: string) => some.replace(/\s+/g, "");
  return places.find(({ from, to }) => from < to && bare(tr.doc.textBetween(from, to, "\n")) === bare(text));
}

export const pasteOffers = () =>
  new Plugin<State>({
    key,
    state: {
      init: () => ({}),
      apply(tr, state) {
        const told = tr.getMeta(key) as State | undefined;
        if (told) return told;
        if (!tr.docChanged) return state;
        if (state.coming !== undefined && tr.getMeta("paste")) {
          const place = placeOf(state.coming, tr);
          return place ? { offer: { text: state.coming, ...place, pasted: tr.doc.slice(place.from, place.to) } } : {};
        }
        if (!state.offer) return {};
        const from = tr.mapping.map(state.offer.from, 1);
        const to = tr.mapping.map(state.offer.to, -1);
        if (from >= to) return {};
        const now = tr.doc.slice(from, to);
        // Right after the paste the editor itself makes links of addresses. That isn't a change by the author.
        return tr.getMeta("appendedTransaction") || now.content.eq(state.offer.pasted.content) ? { offer: { ...state.offer, from, to, pasted: now } } : {};
      },
    },
  });
