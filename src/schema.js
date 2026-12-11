import { controlRegistry } from "./control-registry.js";
import { controlManifest } from "./control-contract.js";
import { buttonAppearances, toneKinds } from "./control-constants.js";
import { rejectUnknown, validateConfirm, validateField } from "./validation-helpers.js";
import { createValueReferenceValidator } from "./validators/value-references.js";

/** Validate the structural page contract and its registered host references. */
export function validateDefinition(definition, actionNames, resourceNames, resources, resolveValue, registry = controlRegistry) {
  const errors  = [];
  const seen = new WeakSet();
  const valueRefs = createValueReferenceValidator(errors);
  const context = { errors, actionNames, resourceNames, resources, resolveValue, visit };

  function visit(node, path) {
    if (!node || typeof node !== "object" || Array.isArray(node)) {
      errors.push(`${path} must be an object.`);
      return;
    }
    if (seen.has(node)) {
      errors.push(`${path} reuses a definition object; each control must have its own definition.`);
      return;
    }
    seen.add(node);

    const descriptor = Object.prototype.hasOwnProperty.call(registry, node.type) ? registry[node.type] : undefined;
    if (!descriptor) {
      errors.push(`${path}.type must be a registered KUI node type.`);
      return;
    }

    rejectUnknown(node, ["type", "id", ...descriptor.properties], path, errors);
    if (node !== definition) valueRefs.addTarget(node, node.type);
    valueRefs.addAction(node, path);
    const actionCollection = controlManifest.actionCollections[node.type];
    const actionItems = actionCollection ? node[actionCollection.property] : null;
    for (const [index, item] of (Array.isArray(actionItems) ? actionItems : []).entries()) {
      const when = actionCollection.when ?? {};
      if (Object.entries(when).every(([name, value]) => item?.[name] === value)) {
        valueRefs.addAction(item, `${path}.${actionCollection.property}[${index}]`);
      }
    }
    if (node.id !== undefined && (typeof node.id !== "string" || !node.id.trim())) {
      errors.push(`${path}.id must be a non-empty string.`);
    }
    if (node.children !== undefined && !Array.isArray(node.children)) errors.push(`${path}.children must be an array.`);
    if (node.confirm) validateConfirm(node.confirm, `${path}.confirm`, errors);
    if (node.tone && !(node.type === "button" ? buttonAppearances : toneKinds).has(node.tone)) errors.push(`${path}.tone is not a supported KUI tone.`);
    descriptor.validate?.(node, path, context);

    for (const [index, child] of (Array.isArray(node.children) ? node.children : []).entries()) visit(child, `${path}.children[${index}]`);
    for (const [index, field] of (Array.isArray(node.fields) ? node.fields : []).entries()) {
      const fieldPath = `${path}.fields[${index}]`;
      if (field && typeof field === "object" && seen.has(field)) errors.push(`${fieldPath} reuses a field definition.`);
      else {
        if (field && typeof field === "object") seen.add(field);
        validateField(field, fieldPath, errors, actionNames);
        valueRefs.addTarget(field, field?.control ?? "textField");
        valueRefs.addAction(field, fieldPath);
      }
    }
  }

  visit(definition, "page");
  valueRefs.finish();
  return errors;
}
