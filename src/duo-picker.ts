/** Duo pairing picker (mockup: fourbeat-duo-picker-mockups). Character cosmetic only. */
import { characterMeta, versionedAsset, type CharacterId } from './characters';
import { DUO_PAIRS, DUO_PAIR_LIST, activeDuoPair, type DuoPairId } from './v14';

type Art = 'live' | 'final' | 'draft';
const COLORS: Record<CharacterId, string> = { neon: '#b07cff', ginger: '#ff8a2b', cherry: '#e63252', sage: '#6ee7b7', cadence: '#ff3fa4' };
const ui = (path: string): string => versionedAsset('./ui/duo-picker/' + path, 2);
const who = (id: DuoPairId): string => DUO_PAIRS[id].members.map((m) => characterMeta(m).name).join(' + ');
const isCadence = (id: DuoPairId): boolean => DUO_PAIRS[id].members.includes('cadence');
const badge = (art: Art): string => (art === 'final' ? '' : `<span class="duo-badge ${art}">${art === 'live' ? 'Live art' : 'Draft art'}</span>`);

/** Paired thumbnail art for every pair. */
function thumb(id: DuoPairId): string {
  return `<span class="duo-thumb"><img class="duo-pair" src="${ui(`pairs/pair-${id}.png`)}" alt=""></span>`;
}

export interface DuoPickerModel {
  lead: CharacterId;
  picked: DuoPairId | null;
  open: boolean;
}

export function duoShown(m: Pick<DuoPickerModel, 'lead' | 'picked'>): DuoPairId {
  return activeDuoPair(m.lead, m.picked);
}

export function duoPickerHtml(m: DuoPickerModel): string {
  const shown = duoShown(m);
  const pair = DUO_PAIRS[shown];
  const option = (id: DuoPairId): string =>
    `<button type="button" class="duo-opt" role="radio" aria-checked="${id === shown}" data-duo="${id}">${thumb(id)}<span class="t"><span class="n">${DUO_PAIRS[id].name}</span><span class="p">${who(id)}</span><span class="b">${badge(DUO_PAIRS[id].art)}</span></span>${id === shown ? '<span class="chk">SELECTED</span>' : ''}</button>`;
  const crew = DUO_PAIR_LIST.filter((id) => !isCadence(id));
  const cadence = DUO_PAIR_LIST.filter(isCadence);
  const draft = DUO_PAIR_LIST.filter((id) => DUO_PAIRS[id].art === 'draft').length;
  const draftNote = pair.art === 'draft' ? `<div class="duo-draftcall">DRAFT ART SELECTED · “${pair.name}” uses draft duo art only.</div>` : '';
  return `<button type="button" class="duo-head" data-duo-toggle aria-expanded="${m.open}">${thumb(shown)}<span class="duo-copy"><span class="duo-kicker">Duo Pairing <span class="cos">Character cosmetic</span></span><span class="duo-name">${pair.name}</span><span class="duo-sub">${who(shown)}${badge(pair.art)}</span></span><span class="duo-right">${badge(pair.art)}<span class="duo-change">${m.open ? 'Close ▴' : 'Change ▾'}</span></span></button>` +
    (m.open
      ? `<div class="duo-panel"><div class="duo-group">Crew duos · ${crew.length}</div><div class="duo-grid" role="radiogroup" aria-label="Crew duos">${crew.map(option).join('')}</div><div class="duo-group">Cadence duos · ${cadence.length}</div><div class="duo-grid" role="radiogroup" aria-label="Cadence duos">${cadence.map(option).join('')}</div>${draftNote}<p class="duo-note">${draft ? `<b>Draft art</b> ${draft}. ` : ''}Pairing is cosmetic and does not change the song or chart.</p></div><div class="duo-scrollhint"></div>`
      : '');
}

export function duoBarColors(m: Pick<DuoPickerModel, 'lead' | 'picked'>): [string, string] {
  const [a, b] = DUO_PAIRS[duoShown(m)].members;
  return [COLORS[a], COLORS[b]];
}
