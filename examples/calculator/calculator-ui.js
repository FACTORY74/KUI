const states = new WeakMap();

const standardKeys = [
  ["%", "CE", "C", "⌫"],
  ["1/x", "x²", "√x", "÷"],
  ["7", "8", "9", "×"],
  ["4", "5", "6", "−"],
  ["1", "2", "3", "+"],
  ["±", "0", ".", "="]
];

const scientificKeys = [
  ["abs", "π", "e", "C", "⌫", "÷"],
  ["sin", "cos", "tan", "ln", "log", "×"],
  ["sin⁻¹", "cos⁻¹", "tan⁻¹", "10ˣ", "eˣ", "−"],
  ["xʸ", "x³", "x²", "√x", "∛x", "+"],
  ["(", ")", "n!", "7", "8", "9"],
  ["±", "%", "4", "5", "6", "="],
  ["1", "2", "3", "0", ".", "="]
];

const baseDigits = {
  2:  "01",
  8:  "01234567",
  10: "0123456789",
  16: "0123456789ABCDEF"
};

export const stylesheet = "/examples/calculator/calculator-ui.css";
export const workspaceClass = "kui-calculator-extension";

export const controls = Object.freeze({
  calculator: {
    properties: ["label"],
    render:     renderCalculator,
    validate:   validateCalculator
  }
});

function validateCalculator(node, path, { errors }) {
  if (typeof node.label !== "string" || !node.label.trim()) errors.push(`${path}.label must be text.`);
}

function renderCalculator(node, { registerCleanup }) {
  const state = states.get(node) ?? newState();
  states.set(node, state);
  const calculator = document.createElement("section");
  calculator.className = "kui-calculator";
  calculator.setAttribute("aria-label", node.label);
  calculator.tabIndex = 0;

  const redraw = () => {
    calculator.replaceChildren();
    calculator.append(buildCalculator(state, redraw));
  };
  calculator.addEventListener("keydown", (event) => handleKeyboard(event, state, redraw));
  redraw();
  registerCleanup(() => calculator.replaceChildren());
  return calculator;
}

function newState() {
  return {
    mode:       "standard",
    angle:      "DEG",
    expression: "0",
    memory:     0,
    history:    [],
    error:      "",
    programmer: {
      base:    10,
      word:    64,
      entry:   "0",
      value:   0n,
      pending: null,
      fresh:   true
    }
  };
}

function buildCalculator(state, redraw) {
  const shell = document.createElement("div");
  shell.className = "kui-calculator__window";
  shell.append(buildTitlebar(state, redraw), buildWorkspace(state, redraw));
  return shell;
}

function buildTitlebar(state, redraw) {
  const bar = document.createElement("header");
  bar.className = "kui-calculator__titlebar";
  const product = document.createElement("div");
  product.className = "kui-calculator__product";
  product.textContent = "Calculator";
  const modes = document.createElement("nav");
  modes.className = "kui-calculator__modes";
  modes.setAttribute("aria-label", "Calculator mode");
  for (const [id, label] of [["standard", "Standard"], ["scientific", "Scientific"], ["programmer", "Programmer"]]) {
    const button = makeButton(label, "mode", () => { state.mode = id; state.error = ""; redraw(); });
    button.classList.toggle("is-active", state.mode === id);
    button.setAttribute("aria-pressed", String(state.mode === id));
    modes.append(button);
  }
  bar.append(product, modes);
  return bar;
}

function buildWorkspace(state, redraw) {
  const workspace = document.createElement("div");
  workspace.className = "kui-calculator__workspace";
  const main = document.createElement("div");
  main.className = "kui-calculator__main";
  main.append(buildDisplay(state), state.mode === "programmer" ? buildProgrammer(state, redraw) : buildArithmetic(state, redraw));
  workspace.append(main, buildHistory(state, redraw));
  return workspace;
}

function buildDisplay(state) {
  const display = document.createElement("section");
  display.className = "kui-calculator__display";
  display.setAttribute("aria-live", "polite");
  const hint = document.createElement("div");
  hint.className = "kui-calculator__hint";
  hint.textContent = state.mode === "scientific" ? state.angle : state.mode === "programmer" ? `${wordLabel(state.programmer.word)} · ${baseLabel(state.programmer.base)}` : "Standard";
  const expression = document.createElement("output");
  expression.className = "kui-calculator__expression";
  const value = document.createElement("output");
  value.className = "kui-calculator__value";
  if (state.mode === "programmer") {
    expression.textContent = state.programmer.pending ? `${formatProgram(state.programmer.value, state.programmer.base)} ${state.programmer.pending}` : "";
    value.textContent = state.error || state.programmer.entry;
  } else {
    expression.textContent = state.error ? "" : state.expression;
    value.textContent = state.error || preview(state);
  }
  display.append(hint, expression, value);
  return display;
}

function buildArithmetic(state, redraw) {
  const panel = document.createElement("div");
  panel.className = "kui-calculator__keys";
  if (state.mode === "scientific") panel.classList.add("kui-calculator__keys--scientific");
  if (state.mode === "scientific") {
    const angle = document.createElement("div");
    angle.className = "kui-calculator__angles";
    for (const mode of ["DEG", "RAD", "GRAD"]) {
      const button = makeButton(mode, "angle", () => { state.angle = mode; redraw(); });
      button.classList.toggle("is-active", state.angle === mode);
      button.setAttribute("aria-pressed", String(state.angle === mode));
      angle.append(button);
    }
    panel.append(angle);
  }
  if (state.mode === "standard") {
    const memory = document.createElement("div");
    memory.className = "kui-calculator__memory";
    for (const label of ["MC", "MR", "M+", "M−", "MS"]) memory.append(arithmeticButton(label, state, redraw));
    panel.append(memory);
  }
  const rows = state.mode === "scientific" ? scientificKeys : standardKeys;
  for (const row of rows) {
    const rowElement = document.createElement("div");
    rowElement.className = "kui-calculator__key-row";
    for (const label of row.filter(Boolean)) rowElement.append(arithmeticButton(label, state, redraw));
    panel.append(rowElement);
  }
  return panel;
}

function arithmeticButton(label, state, redraw) {
  const button = makeButton(label, "key", () => {
    try {
      applyArithmetic(label, state);
    } catch (error) {
      state.error = error.message || "Calculation error";
    }
    redraw();
  });
  button.classList.toggle("kui-calculator__key--equals", label === "=");
  button.classList.toggle("kui-calculator__key--operator", ["÷", "×", "−", "+", "xʸ"].includes(label));
  button.setAttribute("aria-label", keyLabel(label));
  return button;
}

function buildProgrammer(state, redraw) {
  const panel = document.createElement("div");
  panel.className = "kui-calculator__programmer";
  panel.append(buildRadix(state, redraw), buildBitPanel(state, redraw));
  const keys = document.createElement("div");
  keys.className = "kui-calculator__keys kui-calculator__keys--programmer";
  for (const row of [["AND", "OR", "XOR", "NOT", "<<", ">>"], ["A", "B", "C", "D", "E", "F"], ["CE", "C", "⌫", "÷", "×", "−"], ["7", "8", "9", "+", "=", ""], ["4", "5", "6", "MOD", "±", ""], ["1", "2", "3", "0", "", ""]]) {
    const rowElement = document.createElement("div");
    rowElement.className = "kui-calculator__key-row";
    for (const label of row.filter(Boolean)) {
      const button = makeButton(label, "key", () => {
        try {
          applyProgrammer(label, state);
        } catch (error) {
          state.error = error.message || "Calculation error";
        }
        redraw();
      });
      const isDigit = /^[0-9A-F]$/.test(label);
      button.disabled = isDigit && !baseDigits[state.programmer.base].includes(label);
      button.classList.toggle("kui-calculator__key--equals", label === "=");
      button.classList.toggle("kui-calculator__key--operator", ["AND", "OR", "XOR", "NOT", "<<", ">>", "÷", "×", "−", "+", "MOD"].includes(label));
      rowElement.append(button);
    }
    keys.append(rowElement);
  }
  panel.append(keys);
  return panel;
}

function buildRadix(state, redraw) {
  const section = document.createElement("section");
  section.className = "kui-calculator__radix";
  const bases = [[16, "HEX"], [10, "DEC"], [8, "OCT"], [2, "BIN"]];
  for (const [base, label] of bases) {
    const button = makeButton(label, "base", () => {
      const value = programEntryValue(state.programmer);
      state.programmer.base = base;
      state.programmer.entry = formatProgram(value, base);
      redraw();
    });
    button.classList.toggle("is-active", state.programmer.base === base);
    button.setAttribute("aria-pressed", String(state.programmer.base === base));
    section.append(button);
  }
  const words = document.createElement("div");
  words.className = "kui-calculator__words";
  for (const size of [64, 32, 16, 8]) {
    const button = makeButton(wordLabel(size), "word", () => {
      state.programmer.word = size;
      state.programmer.value = maskWord(programEntryValue(state.programmer), size);
      state.programmer.entry = formatProgram(state.programmer.value, state.programmer.base);
      redraw();
    });
    button.classList.toggle("is-active", state.programmer.word === size);
    button.setAttribute("aria-pressed", String(state.programmer.word === size));
    words.append(button);
  }
  section.append(words);
  return section;
}

function buildBitPanel(state, redraw) {
  const panel = document.createElement("section");
  panel.className = "kui-calculator__bits";
  panel.setAttribute("aria-label", "Binary bit display");
  const value = maskWord(programEntryValue(state.programmer), state.programmer.word);
  for (let index = state.programmer.word - 1; index >= 0; index--) {
    const bit = (value >> BigInt(index)) & 1n;
    const button = makeButton(String(bit), "bit", () => {
      const changed = value ^ (1n << BigInt(index));
      state.programmer.entry = formatProgram(changed, state.programmer.base);
      state.programmer.value = changed;
      redraw();
    });
    button.classList.toggle("is-set", bit === 1n);
    button.title = `Bit ${index}`;
    button.setAttribute("aria-label", `Bit ${index}: ${bit}`);
    panel.append(button);
  }
  return panel;
}

function buildHistory(state, redraw) {
  const aside = document.createElement("aside");
  aside.className = "kui-calculator__history";
  const heading = document.createElement("div");
  heading.className = "kui-calculator__history-heading";
  heading.textContent = "History";
  const clear = makeButton("Clear", "history-clear", () => { state.history = []; redraw(); });
  clear.disabled = !state.history.length;
  heading.append(clear);
  const list = document.createElement("ol");
  if (!state.history.length) {
    const empty = document.createElement("li");
    empty.textContent = "No calculations yet";
    list.append(empty);
  }
  for (const item of state.history.slice(0, 18)) {
    const entry = document.createElement("li");
    const expression = document.createElement("span");
    expression.textContent = item.expression;
    const value = document.createElement("button");
    value.type = "button";
    value.textContent = item.value;
    value.addEventListener("click", () => {
      if (state.mode === "programmer") state.programmer.entry = item.value;
      else state.expression = item.value;
      redraw();
    });
    entry.append(expression, value);
    list.append(entry);
  }
  aside.append(heading, list);
  return aside;
}

function makeButton(label, className, listener) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = `kui-calculator__${className}`;
  button.textContent = label;
  button.addEventListener("click", listener);
  return button;
}

function applyArithmetic(key, state) {
  state.error = "";
  if (/^[0-9.]$/.test(key)) return appendExpression(key, state);
  if (["+", "−", "×", "÷", "xʸ"].includes(key)) return appendOperator(key, state);
  if (key === "=") return evaluateArithmetic(state);
  if (key === "C") { state.expression = "0"; return; }
  if (key === "CE") { state.expression = "0"; return; }
  if (key === "⌫") { state.expression = state.expression.length > 1 ? state.expression.slice(0, -1) : "0"; return; }
  if (key === "±") { state.expression = `−(${state.expression})`; return; }
  if (key === "%") { state.expression = `(${state.expression})/100`; return; }
  if (key === "π" || key === "e") { appendExpression(key, state); return; }
  if (key === "(") { state.expression = state.expression === "0" ? "(" : `${state.expression}(`; return; }
  if (key === ")") { state.expression += ")"; return; }
  if (key === "1/x") { state.expression = `1/(${state.expression})`; return; }
  if (key === "x²") { state.expression = `(${state.expression})^2`; return; }
  if (key === "x³") { state.expression = `(${state.expression})^3`; return; }
  if (key === "√x") { state.expression = `sqrt(${state.expression})`; return; }
  if (key === "∛x") { state.expression = `cbrt(${state.expression})`; return; }
  if (key === "n!") { state.expression = `(${state.expression})!`; return; }
  if (key === "10ˣ") { state.expression = `10^(${state.expression})`; return; }
  if (key === "eˣ") { state.expression = `exp(${state.expression})`; return; }
  if (["abs", "sin", "cos", "tan", "sin⁻¹", "cos⁻¹", "tan⁻¹", "ln", "log"].includes(key)) {
    const name = { "sin⁻¹": "asin", "cos⁻¹": "acos", "tan⁻¹": "atan", ln: "ln" }[key] ?? key;
    state.expression = `${name}(${state.expression})`;
    return;
  }
  if (key === "MC") { state.memory = 0; return; }
  if (key === "MR") { state.expression = formatNumber(state.memory); return; }
  if (key === "MS") { state.memory = evaluate(state.expression, state.angle); return; }
  if (key === "M+") { state.memory += evaluate(state.expression, state.angle); return; }
  if (key === "M−") { state.memory -= evaluate(state.expression, state.angle); }
}

function appendExpression(value, state) {
  if (state.expression === "0" && /^[0-9.]$/.test(value)) state.expression = value === "." ? "0." : value;
  else state.expression += value;
}

function appendOperator(key, state) {
  const operator = { "−": "−", "×": "×", "÷": "÷", "xʸ": "^" }[key] ?? key;
  state.expression = /[+−×÷^]\s*$/.test(state.expression) ? state.expression.replace(/[+−×÷^]\s*$/, operator) : `${state.expression} ${operator} `;
}

function evaluateArithmetic(state) {
  try {
    const expression = state.expression;
    const value = evaluate(expression, state.angle);
    const formatted = formatNumber(value);
    state.history.unshift({ expression, value: formatted });
    state.expression = formatted;
  } catch (error) {
    state.error = error.message || "Invalid expression";
  }
}

function preview(state) {
  try { return formatNumber(evaluate(state.expression, state.angle)); } catch { return ""; }
}

function applyProgrammer(key, state) {
  const program = state.programmer;
  state.error = "";
  if (/^[0-9A-F]$/.test(key)) {
    if (baseDigits[program.base].includes(key)) {
      program.entry = program.fresh || program.entry === "0" ? key : `${program.entry}${key}`;
      program.fresh = false;
    }
    return;
  }
  if (key === "C" || key === "CE") { program.entry = "0"; program.value = 0n; program.pending = null; program.fresh = true; return; }
  if (key === "⌫") { program.entry = program.entry.length > 1 ? program.entry.slice(0, -1) : "0"; program.fresh = false; return; }
  if (key === "±") { program.entry = formatProgram(maskWord(-programEntryValue(program), program.word), program.base); program.fresh = true; return; }
  if (key === "NOT") { program.entry = formatProgram(maskWord(~programEntryValue(program), program.word), program.base); program.fresh = true; return; }
  if (["+", "−", "×", "÷", "MOD", "AND", "OR", "XOR", "<<", ">>"].includes(key)) {
    commitProgram(program);
    program.pending = key;
    program.fresh = true;
    return;
  }
  if (key === "=") {
    commitProgram(program);
    program.pending = null;
    program.fresh = true;
  }
}

function commitProgram(program) {
  const next = maskWord(programEntryValue(program), program.word);
  if (program.pending === null) program.value = next;
  else {
    try {
      const value = program.value;
      const operation = program.pending;
      const result = {
        "+":   value + next,
        "−":   value - next,
        "×":   value * next,
        "÷":   next === 0n ? null : value / next,
        "MOD": next === 0n ? null : value % next,
        "AND": value & next,
        "OR":  value | next,
        "XOR": value ^ next,
        "<<":  value << next,
        ">>":  value >> next
      }[operation];
      if (result === null) throw new Error("Cannot divide by zero");
      program.value = maskWord(result, program.word);
    } catch (error) {
      throw error;
    }
  }
  program.entry = formatProgram(program.value, program.base);
}

function programEntryValue(program) {
  const digits = baseDigits[program.base];
  let value = 0n;
  for (const character of program.entry.toUpperCase()) {
    const digit = digits.indexOf(character);
    if (digit < 0) continue;
    value = value * BigInt(program.base) + BigInt(digit);
  }
  return maskWord(value, program.word);
}

function maskWord(value, word) {
  return BigInt.asUintN(word, value);
}

function formatProgram(value, base) {
  return maskWord(value, 64).toString(base).toUpperCase();
}

function handleKeyboard(event, state, redraw) {
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  const key = event.key;
  const arithmetic = { Enter: "=", "=": "=", Escape: "C", Backspace: "⌫", "/": "÷", "*": "×", "-": "−", "+": "+", "(": "(", ")": ")", "%": "%" };
  const program = { ...arithmetic, "&": "AND", "|": "OR", "^": "XOR", "~": "NOT" };
  const directInput = state.mode === "programmer" ? /^[0-9a-f]$/i.test(key) : /^[0-9.]$/.test(key);
  const mapped = (state.mode === "programmer" ? program : arithmetic)[key] ?? (directInput ? key : null);
  if (!mapped) return;
  event.preventDefault();
  try {
    if (state.mode === "programmer") applyProgrammer(mapped.toUpperCase(), state);
    else applyArithmetic(mapped, state);
  } catch (error) {
    state.error = error.message || "Calculation error";
  }
  redraw();
}

function evaluate(expression, angle) {
  const tokens = tokenize(expression);
  let position = 0;
  const peek = () => tokens[position];
  const consume = (expected) => {
    const token = tokens[position++];
    if (expected && token !== expected) throw new Error("Invalid expression");
    return token;
  };
  const primary = () => {
    const token = consume();
    if (token === "(") { const value = add(); consume(")"); return value; }
    if (token === "+") return primary();
    if (token === "−" || token === "-") return -primary();
    if (/^(?:\d+\.?\d*|\.\d+)(?:e[+−-]?\d+)?$/i.test(token)) return Number(token.replace("−", "-"));
    if (token === "π") return Math.PI;
    if (token === "e") return Math.E;
    if (/^[a-z]+$/i.test(token)) {
      consume("(");
      const value = add();
      consume(")");
      return callFunction(token, value, angle);
    }
    throw new Error("Invalid expression");
  };
  const postfix = () => {
    let value = primary();
    while (peek() === "!") { consume("!"); value = factorial(value); }
    return value;
  };
  const power = () => {
    let value = postfix();
    if (peek() === "^") { consume("^"); value **= power(); }
    return value;
  };
  const multiply = () => {
    let value = power();
    while (["×", "*", "÷", "/"].includes(peek())) {
      const operator = consume();
      const right = power();
      value = operator === "×" || operator === "*" ? value * right : value / right;
    }
    return value;
  };
  const add = () => {
    let value = multiply();
    while (["+", "−", "-"].includes(peek())) {
      const operator = consume();
      const right = multiply();
      value = operator === "+" ? value + right : value - right;
    }
    return value;
  };
  const value = add();
  if (position !== tokens.length || !Number.isFinite(value)) throw new Error("Invalid calculation");
  return value;
}

function tokenize(expression) {
  const tokens = expression.match(/(?:\d+\.?\d*|\.\d+)(?:e[+−-]?\d+)?|sin|cos|tan|asin|acos|atan|sqrt|cbrt|exp|abs|ln|log|π|e|[+−*/×÷^!()]/gi) ?? [];
  if (tokens.join("") !== expression.replace(/\s+/g, "")) throw new Error("Invalid expression");
  return tokens;
}

function callFunction(name, value, angle) {
  const radians = (number) => angle === "RAD" ? number : number * (angle === "DEG" ? Math.PI / 180 : Math.PI / 200);
  const degrees = (number) => angle === "RAD" ? number : number / (angle === "DEG" ? Math.PI / 180 : Math.PI / 200);
  const functions = {
    sin:  () => Math.sin(radians(value)), cos:  () => Math.cos(radians(value)), tan:  () => Math.tan(radians(value)),
    asin: () => degrees(Math.asin(value)), acos: () => degrees(Math.acos(value)), atan: () => degrees(Math.atan(value)),
    sqrt: () => Math.sqrt(value), cbrt: () => Math.cbrt(value), exp: () => Math.exp(value), abs: () => Math.abs(value), ln: () => Math.log(value), log: () => Math.log10(value)
  };
  if (!functions[name]) throw new Error("Unknown function");
  return functions[name]();
}

function factorial(value) {
  if (!Number.isInteger(value) || value < 0 || value > 170) throw new Error("Factorial supports whole numbers from 0 to 170");
  let result = 1;
  for (let number = 2; number <= value; number++) result *= number;
  return result;
}

function formatNumber(value) {
  if (!Number.isFinite(value)) throw new Error("Result is undefined");
  return Number(value.toPrecision(15)).toString().replace("-", "−");
}

function keyLabel(key) {
  return { "÷": "divide", "×": "multiply", "−": "subtract", "⌫": "backspace", "√x": "square root", "x²": "square", "x³": "cube", "xʸ": "power", "±": "change sign" }[key] ?? key;
}

function wordLabel(word) { return { 64: "QWORD", 32: "DWORD", 16: "WORD", 8: "BYTE" }[word]; }
function baseLabel(base) { return { 16: "HEX", 10: "DEC", 8: "OCT", 2: "BIN" }[base]; }
