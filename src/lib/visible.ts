/** The first and the last of each group. The same list as private.has_visible_text, in the database. */
const INVISIBLE: readonly (readonly [number, number])[] = [
  // Controls and spaces
  [0x0000, 0x0020],
  [0x007f, 0x00a0],
  [0x1680, 0x1680],
  [0x2000, 0x200f],
  [0x2028, 0x202f],
  [0x205f, 0x206f],
  [0x3000, 0x3000],
  [0xfeff, 0xfeff],
  // Characters that show nothing
  [0x00ad, 0x00ad],
  [0x034f, 0x034f],
  [0x061c, 0x061c],
  [0x115f, 0x1160],
  [0x17b4, 0x17b5],
  [0x180b, 0x180f],
  [0x2800, 0x2800],
  [0x3164, 0x3164],
  [0xfe00, 0xfe0f],
  [0xffa0, 0xffa0],
  [0xfff0, 0xfffb],
  [0x1bca0, 0x1bca3],
  [0x1d159, 0x1d159],
  [0x1d173, 0x1d17a],
  [0xe0000, 0xe0fff],
];

const isVisible = (character: string) => {
  const code = character.codePointAt(0) ?? 0;
  return !INVISIBLE.some(([first, last]) => code >= first && code <= last);
};

/** Whether a person can see any of it. */
export const hasVisibleText = (text: string) => [...text].some(isVisible);
