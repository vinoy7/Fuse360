export const AppRoutes = {
  HOME: {
    baseUrl: () => "/"
  },
  DASHBOARD:{
    baseUrl: () => "/dashboard",
  },
  WAREHOUSE: {
    baseUrl: () => "/warehouse",
    add: () => "/warehouse/add",
  },
  MANUALORDERS: {
    baseUrl: () => "/manualOrders",
  },
  PAYMENTS: {
    baseUrl: () => "/payments",
  },
  REPORTS: {
    baseUrl: () => "/reports",
  },
  DELIVERY : {
    baseUrl: () => "/delivery",
  },
  INTERNALVENDORS : {
    baseUrl: () => "/internalVendors",
    transactions: () => "/internalVendors/transaction",
  },
};