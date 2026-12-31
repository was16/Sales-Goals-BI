/** The first letters of the first and of the last name. */
export function initials(name: string) {
  const words = name.trim().split(/\s+/);
  return [words[0], ...words.slice(1).slice(-1)].map((word) => [...word][0]).join("").toUpperCase();
}
