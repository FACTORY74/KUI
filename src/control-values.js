export function createControlValues() {
  const controls = new Map();

  function register(node, element, readSelection) {
    if (node.id) controls.set(node.id, { node, element, readSelection });
  }

  function capture(refs) {
    const entries = [];
    for (const id of refs) {
      const control = controls.get(id);
      if (!control) throw new Error(`Control ${id} is not available.`);
      if (control.readSelection) {
        const value = control.readSelection();
        if (value === undefined) return { invalid: control.node.label ?? id };
        entries.push([id, value]);
        continue;
      }
      const inputs = [...control.element.querySelectorAll("input, select, textarea")];
      if (!inputs.length) throw new Error(`Input control ${id} has no input.`);
      if (control.node.disabled || inputs.every((input) => input.disabled)) {
        throw new Error(`Input control ${id} is disabled.`);
      }
      for (const input of inputs) {
        if (!input.disabled && !input.checkValidity()) {
          input.reportValidity();
          return { invalid: control.node.label ?? id };
        }
      }
      const first = inputs[0];
      let value;
      if (first.type === "radio") value = inputs.find((input) => input.checked)?.value ?? "";
      else if (first.type === "checkbox") value = first.checked;
      else if (first.type === "file") value = first.multiple ? [...first.files] : first.files[0] ?? null;
      else if (control.node.control === "searchableSelect" || control.node.type === "searchableSelect") {
        const hidden = inputs.find((input) => input.type === "hidden");
        if (!hidden) throw new Error(`Input control ${id} has no selected value.`);
        value = hidden.value;
      } else value = first.value;
      entries.push([id, value]);
    }
    return { values: Object.fromEntries(entries) };
  }

  return { register, capture, clear: () => controls.clear() };
}
