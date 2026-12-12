import { toneKinds } from "./control-constants.js";
import { controlManifest } from "./control-contract.js";

export function validateAction(action, path, errors, actionNames) {
  if (typeof action !== "string" || action.length === 0) {
    errors.push(`${path} must name a host action.`);
  } else if (actionNames && !actionNames.has(action)) {
    errors.push(`${path} references an unregistered host action: ${action}.`);
  }
}

export function validServiceUrl(value) {
  if (typeof value !== "string" || !/^https?:\/\//i.test(value) || /[\s\\]/.test(value)) return false;
  try {
    const url = new URL(value);
    return Boolean(url.hostname) && !url.username && !url.password;
  } catch (error) {
    if (error instanceof TypeError) return false;
    throw error;
  }
}

export function validateConfirm(confirm, path, errors) {
  if (typeof confirm === "string") return;
  if (!confirm || typeof confirm !== "object" || Array.isArray(confirm)) {
    errors.push(`${path} must be a message string or confirmation object.`);
    return;
  }
  rejectUnknown(confirm, ["overline", "title", "message", "cancelLabel", "confirmLabel", "tone"], path, errors);
  if (confirm.tone && !toneKinds.has(confirm.tone)) errors.push(`${path}.tone is not a supported KUI tone.`);
}

export function validIsoDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

export function validateDateProperties(node, path, errors) {
  for (const key of controlManifest.dateProperties) {
    if (node[key] && !(controlManifest.dateBindingProperties.includes(key) &&
        typeof node[key] === "string" && node[key].startsWith("$")) && !validIsoDate(node[key])) {
      errors.push(`${path}.${key} must be a valid YYYY-MM-DD date${controlManifest.dateBindingProperties.includes(key) ? " or model binding" : ""}.`);
    }
  }
}

export function validateField(field, path, errors, actionNames) {
  if (!field || typeof field !== "object" || typeof field.name !== "string" || !field.name.trim() ||
      typeof field.label !== "string" || !field.label.trim()) {
    errors.push(`${path} requires non-empty string name and label properties.`);
    return;
  }
  rejectUnknown(field, controlManifest.fieldProperties, path, errors);
  if (field.size && !["compact", "standard", "wide"].includes(field.size)) errors.push(`${path}.size must be compact, standard, or wide.`);
  if (field.control && !["numberStepper", "select", "checkbox", "switch", "radioGroup", "searchField", "searchableSelect", "datePicker", "filePicker"].includes(field.control)) errors.push(`${path}.control is not a supported field control.`);
  for (const name of ["inputType", "type"]) {
    if (field[name] !== undefined && !["text", "email", "url", "tel", "password"].includes(field[name])) {
      errors.push(`${path}.${name} is not supported; use numberStepper for numeric input.`);
    }
  }
  if (field.onChange) validateAction(field.onChange, `${path}.onChange`, errors, actionNames);
  if (field.onSearch) validateAction(field.onSearch, `${path}.onSearch`, errors, actionNames);
  if (field.onUpload) validateAction(field.onUpload, `${path}.onUpload`, errors, actionNames);
  for (const name of ["required", "disabled", "multiple", "multiline"]) {
    if (field[name] !== undefined && typeof field[name] !== "boolean") errors.push(`${path}.${name} must be a boolean.`);
  }
  if (field.control === "numberStepper") validateStepper(field, path, errors);
  if (field.control === "datePicker") {
    validateDateProperties(field, path, errors);
  }
  if (["radioGroup", "searchableSelect", "select"].includes(field.control) && (!Array.isArray(field.options) || !field.options.length)) errors.push(`${path}.options must be a non-empty array.`);
  for (const [index, option] of (Array.isArray(field.options) ? field.options : []).entries()) {
    if (typeof option === "string") continue;
    rejectUnknown(option, ["label", "value"], `${path}.options[${index}]`, errors);
    if (typeof option?.label !== "string" || typeof option?.value !== "string") errors.push(`${path}.options[${index}] requires string label and value.`);
  }
}

export function validateStepper(node, path, errors) {
  if (node.value !== undefined && !Number.isInteger(node.value) &&
      !(typeof node.value === "string" && node.value.startsWith("$"))) {
    errors.push(`${path}.value must be an integer or model binding.`);
  }
  for (const name of ["min", "max", "step", "digits"]) {
    if (node[name] !== undefined && !Number.isInteger(node[name])) errors.push(`${path}.${name} must be an integer.`);
  }
  if (node.min !== undefined && node.max !== undefined && node.min > node.max) errors.push(`${path}.min must not exceed max.`);
  if (node.step !== undefined && node.step <= 0) errors.push(`${path}.step must be positive.`);
  if (node.digits !== undefined && (node.digits < 1 || node.digits > 4)) errors.push(`${path}.digits must be between 1 and 4.`);
}

export function validateTreeItem(item, path, errors) {
  rejectUnknown(item, ["label", "active", "expanded", "children"], path, errors);
  if (typeof item?.label !== "string") errors.push(`${path}.label must be a string.`);
  if (item?.children !== undefined && !Array.isArray(item.children)) errors.push(`${path}.children must be an array.`);
  for (const [index, child] of (Array.isArray(item?.children) ? item.children : []).entries()) validateTreeItem(child, `${path}.children[${index}]`, errors);
}

export function rejectUnknown(value, allowed, path, errors) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return;
  const names = new Set(allowed);
  for (const key of Object.keys(value)) {
    if (!names.has(key)) errors.push(`${path}.${key} is not a supported KUI property.`);
  }
}
