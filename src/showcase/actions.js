export function createShowcaseActions(model, getWorkspace) {
  return {
    "record.create":      () => ({ state: "success", message: "Record creation panel opened." }),
    "resource.refresh":   () => {
      model.resources["customers.search"].state = "ready";
      delete model.resources["customers.search"].message;
      getWorkspace().refresh();
      return { state: "success", message: "Customer resource refreshed from its host provider." };
    },
    "resource.offline":   () => {
      model.resources["customers.search"].state = "offline";
      model.resources["customers.search"].message = "Customer service is unavailable. Retry when connectivity returns.";
      getWorkspace().refresh();
      return { state: "warning", message: "Offline state simulated. Existing cached views remain available." };
    },
    "customer.create":    () => ({ state: "success", message: "Customer creation action dispatched to the host." }),
    "customer.export":    () => ({ state: "info",    message: "Export requested. The host controls file creation." }),
    "calendar.today":     () => ({ state: "info",    message: "Calendar returned to today." }),
    "calendar.create":    () => ({ state: "success", message: "New delivery action dispatched." }),
    "calendar.select":    ({ date }) => ({ state: "info", message: `Selected ${date}. The host can load this day's events.` }),
    "file.open":          ({ item }) => ({ state: "info", message: `Selected ${item.label}. The host supplies file content and permissions.` }),
    "dialog.standard":    () => ({ state: "success", message: "Standard confirmation accepted." }),
    "dialog.information": () => ({ state: "info", message: "Information acknowledged." }),
    "dialog.warning":     () => ({ state: "warning", message: "Warning confirmation accepted." }),
    "dialog.destructive": () => ({ state: "danger", message: "Draft removal confirmed in the UI-only example." }),
    "settings.save":      ({ values }) => ({ state: "success", message: `Saved preferences for ${values.displayName} at ${values.endpoint}.` }),
    "service.open":       () => ({ state: "info", message: "The host would open the customer service." }),
    "service.health":     () => ({ state: "success", message: "Customer service health check passed." }),
    "service.refresh":    () => ({ state: "success", message: "Customer service status refreshed." }),
    "settings.pageSize":  ({ value }) => ({ state: "info", message: `Page size set to ${value} rows.` }),
    "settings.refreshInterval": ({ value }) => ({ state: "info", message: `Refresh interval set to ${value} minutes.` }),
    "controls.changed":         ({ value }) => ({ state: "info", message: `Control value changed to ${value}.` }),
    "controls.search":          ({ value }) => ({ state: "info", message: `Search requested for ${value}.` }),
    "controls.upload":          ({ files }) => ({ state: "success", message: `${files.length} file(s) handed to the host upload action.` })
  };
}
