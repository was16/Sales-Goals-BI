/** The name of a field for people and for forms. For example, "items[1].price". */
export function fieldName(path: readonly PropertyKey[]) {
  return path.reduce<string>((name, key) => {
    if (typeof key === "number") return `${name}[${key}]`;
    return name === "" ? String(key) : `${name}.${String(key)}`;
  }, "");
}
