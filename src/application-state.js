/** Apply the object-only JSON Merge Patch used by the KUI callback protocol. */
export function applyModelPatch(model, patch) {
  if (!model || typeof model !== "object" || Array.isArray(model) ||
      !patch || typeof patch !== "object" || Array.isArray(patch)) {
    throw new TypeError("KUI model patches must be objects.");
  }
  const result = { ...model };
  for (const [key, value] of Object.entries(patch)) {
    if (value === null) delete result[key];
    else if (value && typeof value === "object" && !Array.isArray(value) &&
             result[key] && typeof result[key] === "object" && !Array.isArray(result[key])) {
      result[key] = applyModelPatch(result[key], value);
    } else result[key] = value;
  }
  return result;
}
