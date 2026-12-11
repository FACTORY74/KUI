import { createDocumentEditorRenderer } from "./document-editor.js";

/**
 * Rich first-party controls live behind this boundary so workspace assembly stays
 * focused on primitive controls.  Applications still opt in declaratively by
 * registering the matching control type.
 */
export function createFirstPartyRenderers(dependencies) {
  return {
    renderDocumentEditor:  createDocumentEditorRenderer(dependencies)
  };
}
