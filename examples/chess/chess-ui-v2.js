// The board now accepts history. Use a distinct module identity even in tabs
// that already imported the original control definitions.
export { controls, workspaceClass } from "./chess-ui.js?v=2";
export const stylesheet = "/examples/chess/chess-ui.css?v=2";
