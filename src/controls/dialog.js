let dialogId = 0;

export function createDialog({ element, statusKinds }) {
  const dialogs = new Set();
  function confirmAction(node) {
    const confirmation = typeof node.confirm === "string" ? { message: node.confirm } : node.confirm;
    const dialog = document.createElement("dialog");
    const tone = statusKinds.has(confirmation.tone) ? confirmation.tone : "accent";
    const titleId = `kui-dialog-title-${++dialogId}`;
    const messageId = `kui-dialog-message-${dialogId}`;
    dialog.className = `kui-dialog kui-dialog--${tone}`;
    dialog.setAttribute("aria-labelledby", titleId);
    dialog.setAttribute("aria-describedby", messageId);

    const form = element("form", "kui-dialog__form");
    form.method = "dialog";
    const header = element("header", "kui-dialog__header");
    header.append(element("span", "kui-dialog__overline", confirmation.overline ?? "CONFIRM ACTION"));
    const title = element("h2", "kui-dialog__title", confirmation.title ?? "Are you sure?");
    title.id = titleId;
    header.append(title);
    const body = element("div", "kui-dialog__body");
    const message = element("p", "kui-dialog__message", confirmation.message ?? `Continue with ${node.label ?? "this action"}?`);
    message.id = messageId;
    body.append(message);

    const actionsRow = element("footer", "kui-dialog__actions");
    const cancel = element("button", "kui-button kui-button--subtle", confirmation.cancelLabel ?? "Cancel");
    cancel.type = "button";
    cancel.addEventListener("click", () => dialog.close("cancel"));
    const accept = element("button", `kui-button kui-button--${tone}`, confirmation.confirmLabel ?? "Continue");
    accept.type = "submit";
    actionsRow.append(cancel, accept);
    form.append(header, body, actionsRow);
    dialog.append(form);
    document.body.append(dialog);
    dialogs.add(dialog);

    return new Promise((resolve) => {
      dialog.addEventListener("close", () => {
        resolve(dialog.returnValue === "confirm");
        dialogs.delete(dialog);
        dialog.remove();
      }, { once: true });
      form.addEventListener("submit", (event) => {
        event.preventDefault();
        dialog.close("confirm");
      });
      dialog.addEventListener("cancel", () => resolve(false), { once: true });
      dialog.showModal();
      accept.focus();
    });
  }

  return {
    confirmAction,
    closeAll() {
      for (const dialog of dialogs) dialog.close("cancel");
    }
  };
}
