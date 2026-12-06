/** Create immutable, self-identifying control descriptors for the registry. */
export function createControlRegistry(descriptors) {
  return Object.freeze(Object.fromEntries(Object.entries(descriptors).map(([type, descriptor]) => {
    const properties = Object.freeze([...descriptor.properties]);
    return [type, Object.freeze({ type, ...descriptor, properties })];
  })));
}
