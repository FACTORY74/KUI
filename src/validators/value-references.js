import { controlManifest } from "../control-contract.js";

export function createValueReferenceValidator(errors) {
  const targets = new Map();
  const references = [];

  function addTarget(node, type) {
    if (!node?.id) return;
    if (targets.has(node.id)) targets.set(node.id, null);
    else targets.set(node.id, controlManifest.valueControlTypes.includes(type) &&
      (type !== "table" || typeof node.selectionKey === "string" && Boolean(node.selectionKey.trim())));
  }

  function addAction(node, path) {
    if (node?.valueRefs !== undefined) references.push({ node, path });
  }

  function finish() {
    for (const { node, path } of references) {
      if (!Array.isArray(node.valueRefs) || !node.valueRefs.length ||
          node.valueRefs.some((id) => typeof id !== "string" || !id.trim()) ||
          new Set(node.valueRefs).size !== node.valueRefs.length) {
        errors.push(`${path}.valueRefs must be a non-empty array of unique control IDs.`);
        continue;
      }
      if (node.payload && Object.prototype.hasOwnProperty.call(node.payload, "controlValues")) {
        errors.push(`${path}.payload.controlValues conflicts with valueRefs.`);
      }
      for (const id of node.valueRefs) {
        if (targets.get(id) !== true) errors.push(`${path}.valueRefs references an unknown, ambiguous, or non-value control: ${id}.`);
      }
    }
  }

  return { addTarget, addAction, finish };
}
