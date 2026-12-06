export function createLayoutRenderers({ element, iconBaseUrl, iconUrl, renderButton, renderField, renderIconButton, renderNode }) {
  function renderContainer(node, className) {
    const container = element("section", className);

    if (node.title) {
      container.append(element("h1", "kui-page-title", node.title));
    }

    if (node.description) {
      container.append(element("p", "kui-page-description", node.description));
    }

    for (const child of node.children ?? []) {
      container.append(renderNode(child));
    }

    return container;
  }

  function renderPanel(node) {
    const panel = element("section", "kui-panel");

    if (node.title || node.action) {
      const header = element("header", "kui-panel__header");
      const heading = element("h2", "kui-panel__title", node.title ?? "Panel");
      header.append(heading);

      if (node.action) {
        header.append(renderButton({
          action:     node.action,
          id:         node.id,
          valueRefs:  node.valueRefs,
          label:      node.actionLabel ?? "View",
          tone:       "subtle",
          type:       "button"
        }));
      }

      panel.append(header);
    }

    const body = element("div", "kui-panel__body");
    for (const child of node.children ?? []) {
      body.append(renderNode(child));
    }
    panel.append(body);
    return panel;
  }

  function renderSignaturePanel(node) {
    const panel = element("article", `kui-signature-panel kui-signature-panel--${node.tone ?? "info"}`);
    const heading = element("header", "kui-signature-panel__header");
    const identity = element("div", "kui-signature-panel__identity");
    const icon = document.createElement("img");
    icon.className = "kui-signature-panel__icon";
    icon.src = iconUrl(node.icon ?? "circuit", iconBaseUrl);
    icon.alt = "";
    icon.setAttribute("aria-hidden", "true");
    const titleBlock = element("div", "kui-signature-panel__title-block");

    titleBlock.append(
      element("span", "kui-signature-panel__overline", node.overline ?? "SERVICE"),
      element("h2", "kui-signature-panel__title", node.title ?? "Untitled")
    );
    identity.append(icon, titleBlock);
    heading.append(identity);
    panel.append(heading);

    const body = element("div", "kui-signature-panel__body");
    if (node.description) {
      body.append(element("p", "kui-signature-panel__description", node.description));
    }

    if (node.status) {
      const statusLine = element("p", `kui-signature-panel__status kui-signature-panel__status--${node.statusTone ?? "success"}`);
      statusLine.append(
        element("span", "kui-signature-panel__status-dot"),
        element("strong", "", node.status),
        ...(node.statusDetail ? [element("span", "kui-signature-panel__status-detail", node.statusDetail)] : [])
      );
      body.append(statusLine);
    }

    if (node.endpoint) {
      body.append(element("code", "kui-signature-panel__endpoint", node.endpoint));
    }

    if (Array.isArray(node.actions) && node.actions.length > 0) {
      const actions = element("div", "kui-signature-panel__actions");
      actions.setAttribute("role", "group");
      actions.setAttribute("aria-label", `${node.title ?? "Panel"} actions`);
      for (const action of node.actions) {
        actions.append(renderIconButton({ ...action, id: node.id, valueRefs: action.valueRefs ?? node.valueRefs }));
      }
      body.append(actions);
    }

    panel.append(body);
    return panel;
  }

  function renderCommandBar(node) {
    const bar = element("nav", "kui-command-bar");
    bar.setAttribute("aria-label", node.label ?? "Page actions");

    for (const child of node.children ?? []) {
      bar.append(renderNode(child));
    }
    return bar;
  }

  function renderControlRow(node) {
    const row = element("div", "kui-control-row");
    row.setAttribute("role", "group");
    row.setAttribute("aria-label", node.label ?? "Inline controls");

    for (const child of node.children ?? []) {
      row.append(renderNode(child));
    }
    return row;
  }

  function renderFieldRow(node) {
    const row = element("div", "kui-field-row");
    row.setAttribute("role", "group");
    row.setAttribute("aria-label", node.label ?? "Related controls");

    for (const field of node.fields) {
      row.append(renderField(field));
    }
    return row;
  }

  return { renderContainer, renderPanel, renderSignaturePanel, renderCommandBar, renderControlRow, renderFieldRow };
}
