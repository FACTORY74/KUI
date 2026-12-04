import { controlRegistry } from "./control-registry.js";
import { buttonAppearances, toneKinds } from "./control-constants.js";
import { rejectUnknown, validateConfirm, validateField } from "./validation-helpers.js";

/** Validate the structural page contract and its registered host references. */
export function validateDefinition(definition, actionNames, resourceNames, customControls, resources) {
  const errors  = [];
  const seen = new WeakSet();
  const context = { errors, actionNames, resourceNames, customControls, resources, visit };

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

    const descriptor = Object.prototype.hasOwnProperty.call(controlRegistry, node.type) ? controlRegistry[node.type] : undefined;
    if (!descriptor) {
      errors.push(`${path}.type must be a registered KUI node type.`);
      return;
    }

    rejectUnknown(node, ["type", ...descriptor.properties], path, errors);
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
      }
    }
  }

  visit(definition, "page");
  return errors;
}
