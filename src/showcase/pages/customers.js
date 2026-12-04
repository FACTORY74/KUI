export const customersPage = {
    id:       "customers",
    navLabel: "Customers",
    title:    "Customer register",
    subtitle: "REST RESOURCE / CUSTOMERS.SEARCH",
    type:     "page",
    children: [
      {
        type:     "commandBar",
        children: [
          { type: "button", label: "New customer", tone: "accent", action: "customer.create" },
          { type: "button", label: "Export",        action: "customer.export" }
        ]
      },
      {
        type:     "panel",
        title:    "Customers",
        children: [
          {
            type:      "table",
            label:     "Customer register",
            resource:  "customers.search",
            emptyState:"No customers match this filter.",
            searchable:true,
            sortable:  true,
            pageSize:  2,
            columns: [
              { key: "name",    header: "CUSTOMER" },
              { key: "owner",   header: "OWNER" },
              { key: "status",  header: "STATE", cell: "tag", filterable: true },
              { key: "renewal", header: "RENEWAL" }
            ]
          }
        ]
      }
    ]
  };
