import { base } from '$app/paths';

export const AppRoutes = {
  HOME: {
    baseUrl: () => base + "/"
  },
  DASHBOARD:{
    baseUrl: () => base + "/dashboard",
  },
  WAREHOUSE: {
    baseUrl: () => base + "/warehouse",
    add: () => base + "/warehouse/add",
  },
  MANUALORDERS: {
    baseUrl: () => base + "/manualOrders",
  },
  PAYMENTS: {
    baseUrl: () => base + "/payments",
  },
  REPORTS: {
    baseUrl: () => base + "/reports",
  },
  DELIVERY : {
    baseUrl: () => base + "/delivery",
  },
  INTERNALVENDORS : {
    baseUrl: () => base + "/internalVendors",
    transactions: () => base + "/internalVendors/transaction",
  },
};