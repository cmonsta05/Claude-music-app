import type { GenreProfile } from "./taste";

// A playful "listener type" for the Taste Card, built from your top genre and how spread out your taste is.
const NOUNS: [RegExp, string, string][] = [
  [/metal|core|thrash|doom/, "Volume Knob Breaker", "Has never once turned it down."],
  [/hip hop|rap|trap|drill/, "Bar Scholar", "Rewinds the verse to catch the wordplay."],
  [/r&b|rnb|neo soul|soul/, "Velvet Voice Collector", "Every playlist is a slow-burn mood."],
  [/funk|disco|boogie/, "Groove Dealer", "Can't sit still past the first bassline."],
  [/jazz|fusion|bebop|swing/, "Late-Night Improviser", "Prefers the take where they messed around."],
  [/house|techno|edm|electro|trance|dubstep|drum and bass|dnb/, "Night Shift Raver", "Lives for the drop at 2 a.m."],
  [/classic rock|blues rock|southern rock|hard rock/, "Riff Archaeologist", "Born a few decades too late."],
  [/indie|alternative|shoegaze|dream pop|bedroom/, "Basement Show Regular", "Liked them before the festival slot."],
  [/punk|emo|grunge/, "Mosh Pit Philosopher", "Feelings, but louder."],
  [/rock/, "Riff Chaser", "Air guitar is a lifestyle."],
  [/country|americana|bluegrass/, "Back-Road Poet", "Every song is a story with a truck in it."],
  [/folk|singer-songwriter|acoustic/, "Campfire Romantic", "Cries at the bridge, every time."],
  [/classical|orchestra|baroque|opera|score|soundtrack/, "Concert Hall Ghost", "Hums things with no lyrics."],
  [/latin|reggaeton|salsa|bachata|afro/, "Dance Floor Diplomat", "Brings the whole room in."],
  [/k-pop|j-pop|pop/, "Hook Hunter", "Knows the chorus by the second listen."],
  [/lo-fi|ambient|chill|new age/, "Calm Mode Specialist", "Has a playlist for every kind of focus."],
];

export interface Persona { title: string; tagline: string; spread: number }

/** spread: 0 = one genre only, 1 = evenly spread across many genres. */
export function personaFor(profile: GenreProfile): Persona {
  const entries = Object.entries(profile).sort((a, b) => b[1] - a[1]);
  if (!entries.length) return { title: "Mystery Listener", tagline: "Still mapping your taste.", spread: 0 };
  const total = entries.reduce((s, [, w]) => s + w, 0);
  const top = entries.slice(0, 12);
  const entropy = -top.reduce((s, [, w]) => { const p = w / total; return p > 0 ? s + p * Math.log(p) : s; }, 0);
  const spread = Math.min(1, entropy / Math.log(Math.max(2, top.length)));
  const adjective = spread > 0.85 ? "Omnivorous" : spread > 0.65 ? "Restless" : spread > 0.45 ? "Dedicated" : "Devoted";
  const g = entries[0][0].toLowerCase();
  const [, noun, tagline] = NOUNS.find(([re]) => re.test(g)) ?? [null, "Sound Explorer", "Finds the song before everyone else."];
  return { title: `The ${adjective} ${noun}`, tagline, spread };
}
