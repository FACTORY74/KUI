let fieldId = 0;

export function createFormRenderers({ element, inputRenderers, invokeAction, renderNumberStepper }) {
  function renderForm(node) {
    const form = element("form", "kui-form");
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      if (!form.reportValidity()) return;
      const data = new FormData(form);
      const values = Object.fromEntries(data.entries());
      for (const field of node.fields ?? []) {
        if (field.disabled) continue;
        if (field.multiple) values[field.name] = data.getAll(field.name);
        else if (["checkbox", "switch"].includes(field.control)) {
          values[field.name] = Boolean(form.elements.namedItem(field.name)?.checked);
        }
      }
      invokeAction({
        action: node.submitAction,
        id: node.id,
        label: node.submitLabel ?? "Save",
        confirm: node.confirm,
        valueRefs: node.valueRefs
      }, { values });
    });

    for (const field of node.fields ?? []) {
      form.append(renderField(field));
    }

    const submit = element("button", "kui-button kui-button--accent", node.submitLabel ?? "Save");
    submit.type = "submit";
    form.append(submit);
    return form;
  }

  function renderField(field) {
    const dedicated = {
      checkbox:         inputRenderers.renderCheckbox,
      datePicker:       inputRenderers.renderDatePicker,
      filePicker:       inputRenderers.renderFilePicker,
      radioGroup:       inputRenderers.renderRadioGroup,
      searchField:      inputRenderers.renderSearchField,
      searchableSelect: inputRenderers.renderSearchableSelect,
      switch:           inputRenderers.renderSwitch,
      select:           inputRenderers.renderSelect
    }[field.control] ?? (field.control !== "numberStepper" ? inputRenderers.renderTextField : null);
    if (dedicated) {
      const control = dedicated(field);
      control.classList.add(`kui-field--${field.size ?? "standard"}`);
      return control;
    }

    const size = field.size ?? (field.control === "numberStepper" ? "compact" : "standard");
    const group = element("div", `kui-field kui-field--${size}`);
    const id = `kui-field-${++fieldId}`;
    const label = element("label", "kui-field__label", field.label);
    label.htmlFor = id;
    group.append(label);

    if (field.control === "numberStepper") {
      const stepper = renderNumberStepper(field);
      stepper.querySelector("input").id = id;
      stepper.querySelector("input").required = Boolean(field.required);
      group.append(stepper);
      return group;
    }

    return group;
  }

  return { renderForm, renderField };
}
