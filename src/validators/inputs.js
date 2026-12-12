import { rejectUnknown, validateAction, validateDateProperties, validateStepper } from "../validation-helpers.js";

export function validateInput(node, path, { errors, actionNames }) {
  if (typeof node.label !== "string" || !node.label) errors.push(`${path}.label must be text.`);
  if (node.onChange) validateAction(node.onChange, `${path}.onChange`, errors, actionNames);
  for (const name of ["required", "disabled", "multiple", "multiline"]) {
    if (node[name] !== undefined && typeof node[name] !== "boolean") errors.push(`${path}.${name} must be a boolean.`);
  }
}

export function validateTextField(node, path, context) {
  validateInput(node, path, context);
  if (node.inputType !== undefined && !["text", "email", "url", "tel", "password"].includes(node.inputType)) context.errors.push(`${path}.inputType is not supported; use numberStepper for numeric input.`);
}

export function validateOptionsInput(node, path, context) {
  validateInput(node, path, context);
  if (!Array.isArray(node.options) || !node.options.length) context.errors.push(`${path}.options must be a non-empty array.`);
  for (const [index, option] of (Array.isArray(node.options) ? node.options : []).entries()) {
    if (typeof option === "string") continue;
    rejectUnknown(option, ["label", "value"], `${path}.options[${index}]`, context.errors);
    if (typeof option?.label !== "string" || typeof option?.value !== "string") context.errors.push(`${path}.options[${index}] requires text label and value.`);
  }
}

export function validateSearchField(node, path, context) {
  validateInput(node, path, context);
  if (node.onSearch) validateAction(node.onSearch, `${path}.onSearch`, context.errors, context.actionNames);
}

export function validateDatePicker(node, path, context) {
  validateInput(node, path, context);
  validateDateProperties(node, path, context.errors);
}

export function validateFilePicker(node, path, context) {
  const { errors, actionNames } = context;
  validateInput(node, path, context);
  if (node.accept !== undefined && typeof node.accept !== "string") errors.push(`${path}.accept must be text.`);
  if (node.onUpload) validateAction(node.onUpload, `${path}.onUpload`, errors, actionNames);
}

export function validateNumberStepper(node, path, context) {
  validateInput(node, path, context);
  validateStepper(node, path, context.errors);
}

