import { createKuiWorkspace } from "./kui.js";
import { model } from "./showcase/model.js";
import { createShowcaseActions } from "./showcase/actions.js";
import { homePage } from "./showcase/pages/home.js";
import { customersPage } from "./showcase/pages/customers.js";
import { calendarPage } from "./showcase/pages/calendar.js";
import { filesPage } from "./showcase/pages/files.js";
import { dialogsPage } from "./showcase/pages/dialogs.js";
import { settingsPage } from "./showcase/pages/settings.js";
import { controlsPage } from "./showcase/pages/controls.js";

const pages = [homePage, customersPage, calendarPage, filesPage, dialogsPage, settingsPage, controlsPage];
const requestedPage = new URLSearchParams(window.location.search).get("page");
const initialPage = pages.some((page) => page.id === requestedPage) ? requestedPage : "home";
let workspace;

workspace = createKuiWorkspace({
  root:      document.querySelector("#kui-root"),
  pages,
  model,
  workspace: {
    product:     "KUI WORKBENCH",
    initialPage
  },
  actions: createShowcaseActions(model, () => workspace)
});

window.kuiWorkspace = workspace;
