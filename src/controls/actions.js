export function createActionRenderers({ getValue, setValue, element, iconBaseUrl, iconUrl, invokeAction, notifyValueChange, resolveValue }) {
  function renderButton(node) {
    const button = element("button", `kui-button kui-button--${node.tone ?? "subtle"}`);
    button.type = "button";
    button.disabled = Boolean(node.disabled);
    button.textContent = node.label ?? "Action";
    button.addEventListener("click", () => invokeAction(node));
    return button;
  }

  function createIconButton(node) {
    const button = element("button", "kui-icon-button");
    button.type = "button";
    button.disabled = Boolean(node.disabled);
    button.setAttribute("aria-label", node.label ?? "Action");
    button.title = node.label ?? "Action";

    const icon = document.createElement("img");
    icon.className = "kui-icon";
    icon.src = iconUrl(node.icon, iconBaseUrl);
    icon.alt = "";
    icon.setAttribute("aria-hidden", "true");
    button.append(icon);
    return button;
  }

  function renderIconButton(node) {
    const button = createIconButton(node);
    button.addEventListener("click", () => invokeAction(node));
    return button;
  }

  function renderNumberStepper(node) {
    const stepper = element("div", "kui-number-stepper");
    stepper.setAttribute("role", "group");
    stepper.setAttribute("aria-label", node.label ?? "Number input");

    const input = document.createElement("input");
    const min = Number.isInteger(node.min) ? node.min : Number.NEGATIVE_INFINITY;
    const max = Number.isInteger(node.max) ? node.max : Number.POSITIVE_INFINITY;
    const step = Number.isInteger(node.step) && node.step > 0 ? node.step : 1;
    const digits = Math.min(Math.max(Number.isInteger(node.digits) ? node.digits : 4, 1), 4);
    let value = integerValue(getValue(node, resolveValue(node.value)), min, max);

    input.type = "number";
    input.name = node.name ?? "";
    input.value = String(value);
    input.min = Number.isFinite(min) ? String(min) : "";
    input.max = Number.isFinite(max) ? String(max) : "";
    input.step = String(step);
    input.inputMode = "numeric";
    input.disabled = Boolean(node.disabled);
    input.required = Boolean(node.required);
    input.style.setProperty("--kui-number-width", `${digits * 8 + 18}px`);
    input.setAttribute("aria-label", node.label ?? "Number input");

    const decrement = renderStepperButton("Decrease", "minus", () => updateValue(value - step));
    const increment = renderStepperButton("Increase", "plus", () => updateValue(value + step));
    decrement.disabled = increment.disabled = Boolean(node.disabled);

    input.addEventListener("input", () => setValue(node, input.value));
    input.addEventListener("change", () => updateValue(Number(input.value)));
    input.value = String(getValue(node, value));
    stepper.append(decrement, input, increment);
    return stepper;

    function updateValue(nextValue) {
      value = integerValue(nextValue, min, max);
      setValue(node, value);
      input.value = String(value);
      notifyValueChange(node, value);
    }
  }

  function renderStepperButton(label, iconName, onClick) {
    const button = element("button", "kui-number-stepper__button");
    button.type = "button";
    button.setAttribute("aria-label", label);
    button.title = label;

    const icon = document.createElement("img");
    icon.className = "kui-icon";
    icon.src = iconUrl(iconName, iconBaseUrl);
    icon.alt = "";
    icon.setAttribute("aria-hidden", "true");
    button.append(icon);
    button.addEventListener("click", onClick);
    return button;
  }

  function integerValue(value, min, max) {
    const integer = Number.isFinite(Number(value)) ? Math.round(Number(value)) : 0;
    return Math.min(max, Math.max(min, integer));
  }

  return { createIconButton, renderButton, renderIconButton, renderNumberStepper };
}
