import { supabase } from '$lib/supabaseClient';
import { orderDiscountFinancials } from '$lib/utils/invoiceSummary.js';
import { fetchAreaLabelMap, resolveAreaLabel } from '$lib/services/customOptionsService';
import { fetchVendorLabelMap, resolveVendorName } from '$lib/services/vendorService';
import { fetchWarehouseLabelMap, resolveWarehouseLabel } from '$lib/services/customOptionsService';
import { fetchVehicleLabelMap, fetchSalesPointLabelMap, resolveSalesPointLabel } from '$lib/services/customOptionsService';
import { fetchCrateCollectionMappings, CRATE_TRIGGERS } from '$lib/services/Automations/CreditNotes/crateCollectionMapping';
import {
  PAYMENT_METHOD,
  PAYMENT_STATUS,
  PAYMENT_TYPE
} from '$lib/utils/constants/payment';
import {
  VENDOR_LEDGER_ENTRY_TYPE,
  VENDOR_LEDGER_SOURCE_TABLE
} from '$lib/utils/constants/vendorLedger';
import {
  CREDIT_NOTE_TYPE,
  CREDIT_NOTE_TYPE_RETURN_LEGACY,
  CREDIT_NOTE_STATUS,
  CREDIT_NOTE_STATUSES_VOID
} from '$lib/utils/constants/creditNote';

// PostgREST `not.in` value for credit notes that no longer stand.
const VOID_CREDIT_NOTE_STATUS_LIST = `(${CREDIT_NOTE_STATUSES_VOID.join(',')})`;

// A crate row's quantity per report column. Notes from before the
// deposit/return split carry emptyCratesLoaned / emptyCratesReturned /
// fullCratesReturned instead; read those the way invoice.svelte does.
const LEGACY_CRATE_KEYS = {
  emptyCratesDeposit: 'emptyCratesLoaned',
  emptyCratesReturn: 'emptyCratesReturned',
  fullCratesStandardReturn: 'fullCratesReturned'
};
function crateQuantity(row, key) {
  return Number(row?.[key] ?? row?.[LEGACY_CRATE_KEYS[key]] ?? 0) || 0;
}
import { fetchItems } from '$lib/services/itemsService';
import { fetchWarehouseStockMap } from '$lib/services/itemStockService';
import { INVENTORY_TYPES } from '$lib/utils/constants/InventoryConstants';
import { VAT_RATE } from '$lib/utils/orderPricing';
import { getVendorsForBusiness } from '$lib/services/orderService';
import { transformPOToUI } from '$lib/services/purchaseOrderService';
import { formatDateInTimezone, parseStoredUTC, BUSINESS_TIMEZONE, toBusinessDateOnly } from '$lib/utils/timezoneUtils';
import {
  PAYMENT_REVERSAL_KIND,
  collapseLedgerToRecords,
  splitStatement,
  ageOutstanding
} from '$lib/ledger/statement.js';

// Cash Sales walk-in orders are recorded with this fixed vendor id (see
// UNKNOWN_VENDOR_UUID in src/routes/api/order/create-with-payment/+server.js).
// Resolving the display name from the id — rather than trusting the persisted
// vendor_name column — keeps orders created before the "Cash Sale Vendor"
// rename grouping correctly here too.
const UNKNOWN_VENDOR_UUID = '00000000-0000-0000-0000-000000000000';

// Shared column definitions for the Crate Collection Report, one source of
// truth for both the PDF and CSV export.
export const CRATE_REPORT_COLUMNS = [
  { key: 'emptyCratesDeposit', label: 'Empty Crates – Deposit' },
  { key: 'emptyCratesReturn', label: 'Empty Crates – Return' },
  { key: 'fullCratesStandardReturn', label: 'Full Crates Standard – Return' },
  { key: 'fullCratesArrangedReturn', label: 'Full Crates Arranged – Return' }
];

const CRATE_NEGATIVE_CATEGORY_KEYS = new Set([
  'emptyCratesReturn',
  'fullCratesStandardReturn',
  'fullCratesArrangedReturn'
]);

export function signedCrateAmount(key, rawAmount) {
  const magnitude = Math.abs(Number(rawAmount) || 0);
  return CRATE_NEGATIVE_CATEGORY_KEYS.has(key) ? -magnitude : magnitude;
}

// DATE columns (invoice_date, collection_date, purchase_date, return_date) hold
// a calendar day, so they are compared against the picked calendar days as
// 'YYYY-MM-DD'. Comparing them with toISOString() bounds turned the picker's
// local midnight into the previous UTC day east of UTC (Mahe is UTC+4), which
// Postgres casts back to a date — so the day before every range leaked in.
function calendarDayRange(startDate, endDate) {
  return { startDay: toBusinessDateOnly(startDate), endDay: toBusinessDateOnly(endDate) };
}

// PostgREST silently caps an unranged select at 1000 rows; report queries that
// can exceed that page through with .range(). `buildQuery` must return a fresh,
// deterministically ordered query each call.
const REPORT_PAGE_SIZE = 1000;
async function fetchAllPages(buildQuery) {
  const rows = [];
  for (let from = 0; ; from += REPORT_PAGE_SIZE) {
    const { data, error } = await buildQuery().range(from, from + REPORT_PAGE_SIZE - 1);
    if (error) throw error;
    rows.push(...(data || []));
    if (!data || data.length < REPORT_PAGE_SIZE) return rows;
  }
}

// Order numbers like INV-MF-26-00035 / PO-26-00003: the trailing digit run is
// the business-wide running number, the two-digit group before it the year.
// Sales points only change the letters, so ranges and sorting go by
// (year, sequence) rather than comparing whole strings alphabetically —
// "INV-NI-…" sorts after "INV-CH-…" whatever the numbers say.
function documentSequenceKey(number) {
  const match = String(number || '').match(/(?:-(\d{2}))?-(\d+)$/);
  if (!match) return null;
  return [match[1] ? Number(match[1]) : 0, Number(match[2])];
}

function compareDocumentNumbers(a, b) {
  const ka = documentSequenceKey(a);
  const kb = documentSequenceKey(b);
  if (ka && kb) return ka[0] - kb[0] || ka[1] - kb[1] || String(a).localeCompare(String(b));
  return String(a || '').localeCompare(String(b || ''));
}

function withinDocumentRange(number, from, to) {
  if (from && compareDocumentNumbers(number, from) < 0) return false;
  if (to && compareDocumentNumbers(number, to) > 0) return false;
  return true;
}

export async function fetchSalesReportData(businessId, reportType, startDate, endDate) {
  try {
    const { startDay, endDay } = calendarDayRange(startDate, endDate);

    const orderType = reportType === 'delivery' ? 'Delivery' : 'Cash Sales';

    const { data, error } = await supabase
      .from('orders')
      .select('*')
      .eq('businessid', businessId)
      .eq('order_type', orderType)
      .in('status', ['pending_payment', 'paid', 'partially_paid'])
      .gte('invoice_date', startDay)
      .lte('invoice_date', endDay)
      .order('invoice_date', { ascending: true });

    if (error) {
      console.error('Error fetching sales data:', error);
      return [];
    }

    const vendorLabelMap = await fetchVendorLabelMap(businessId);

    return formatSalesData(data || [], vendorLabelMap);
  } catch (error) {
    console.error('Error in fetchSalesReportData:', error);
    return [];
  }
}

function formatSalesData(orders, vendorLabelMap = {}) {
  return orders.map(order => {
    const taxable = parseFloat(order.taxable_amount || 0);
    const nonTaxable = parseFloat(order.non_taxable_amount || 0);
    const vat = parseFloat(order.vat_amount || 0);
    const amount = taxable + nonTaxable;
    const total = amount + vat;

    return {
      vendor: resolveVendorName(order.vendor_id, vendorLabelMap, order.vendor_name) || '-',
      invoice: order.invoice_number || '-',
      date: formatDate(order.invoice_date),
      amount: amount.toFixed(2),
      vat: vat.toFixed(2),
      total: total.toFixed(2)
    };
  });
}

export async function fetchPurchaseReportData(businessId, startDate, endDate) {
  try {
    const start = new Date(startDate);
    start.setHours(0, 0, 0, 0);
    const end = new Date(endDate);
    end.setHours(23, 59, 59, 999);

    const startDateStr = start.toISOString();
    const endDateStr = end.toISOString();

    console.log('Fetching purchase data from inventory table:', {
      businessId,
      startDate: startDateStr,
      endDate: endDateStr
    });

    const { data, error } = await supabase
      .from('inventory')
      .select('*')
      .eq('businessid', businessId)
      .gte('deliverydate', startDateStr)
      .lte('deliverydate', endDateStr)
      .order('deliverydate', { ascending: true });

    if (error) {
      console.error('Error fetching purchase data:', error);
      return [];
    }

    console.log('Fetched inventory records:', data?.length || 0);

    return formatPurchaseData(data || []);
  } catch (error) {
    console.error('Error in fetchPurchaseReportData:', error);
    return [];
  }
}

function formatPurchaseData(inventoryRecords) {
  return inventoryRecords.map((record) => {
    const amount = parseFloat(record.totalamount || 0);

    return {
      date: formatDate(record.deliverydate),
      inventory: record.inventoryname || '-',
      invId: record.inventoryid || record.inventorycode || '-',
      amount: amount.toFixed(2)
    };
  });
}

export async function fetchPaymentsReportData(businessId, paymentType, startDate, endDate) {
  try {
    const start = new Date(startDate);
    start.setHours(0, 0, 0, 0);
    const end = new Date(endDate);
    end.setHours(23, 59, 59, 999);

    const startDateStr = start.toISOString();
    const endDateStr = end.toISOString();

    const paymentTypeToMatch = paymentType === 'delivery' ? 'Delivery' : 'Cash Sales';

    console.log('Fetching payments data from payments table:', {
      businessId,
      paymentType: paymentTypeToMatch,
      startDate: startDateStr,
      endDate: endDateStr
    });

    let data;
    try {
      data = await fetchAllPages(() =>
        supabase
          .from('payments')
          .select('*')
          .eq('businessid', businessId)
          .eq('payment_type', paymentTypeToMatch)
          // Exclude returned payments; cash sales whose payment was skipped at
          // creation (a placeholder 0 amount, not a real payment); and the cash
          // handed back for Cash-refund credit notes ('Refund') plus the
          // counter-rows that retract them — those are credit-note plumbing
          // typed Cash Sales, not money received.
          .not('status', 'in', `("${PAYMENT_STATUS.RETURNED}","${PAYMENT_STATUS.UNPAID}","${PAYMENT_STATUS.REFUND}")`)
          .or(`payment_method.is.null,payment_method.neq.${PAYMENT_METHOD.REFUND_REVERSED}`)
          .gte('recorded_at', startDateStr)
          .lte('recorded_at', endDateStr)
          .order('recorded_at', { ascending: true })
          .order('_id', { ascending: true })
      );
    } catch (error) {
      console.error('Error fetching payments data:', error);
      return [];
    }

    console.log('Fetched payment records:', data?.length || 0);

    const vendorLabelMap = await fetchVendorLabelMap(businessId);

    return formatPaymentsData(data || [], vendorLabelMap);
  } catch (error) {
    console.error('Error in fetchPaymentsReportData:', error);
    return [];
  }
}

function formatPaymentsData(payments, vendorLabelMap = {}) {
  return payments.map(payment => {
    const amount = parseFloat(payment.amount || 0);
    const paymentMode = payment.payment_method || 'Cash';

    return {
      // recorded_at is naive UTC; formatDate would read it as viewer-local
      // time and show the previous day for anything recorded 00:00–04:00 Mahe.
      date: formatCreatedDate(payment.recorded_at),
      vendor: resolveVendorName(payment.vendor_id, vendorLabelMap, payment.vendor_name) || '-',
      amount: amount.toFixed(2),
      mode: paymentMode
    };
  });
}

export async function getVendorAreaByVendorId(vendorId) {
  try {
    if (!vendorId) return null;

    const { data, error } = await supabase
      .from('internal_vendors')
      .select('vendorarea, businessid')
      .eq('_id', vendorId)
      .limit(1);

    if (error) {
      console.error('Error fetching vendor area:', error);
      return null;
    }

    if (!data || data.length === 0) {
      return null;
    }

    const areaLabelMap = await fetchAreaLabelMap(data[0]?.businessid);
    const label = resolveAreaLabel(data[0]?.vendorarea, areaLabelMap);
    return label === '-' ? null : label;
  } catch (error) {
    console.error('Error in getVendorAreaByVendorId:', error);
    return null;
  }
}

// ─── Vendor statement ────────────────────────────────────────────────────────
//
// Every vendor-facing figure — the Vendor / Debtor Report, the Weekly Report's
// summary, the Outstanding Report — is built from this one statement, read
// from vendor_ledger_entries (the ledger internal_vendors.amountpending is
// derived from). That is what keeps them from disagreeing: the Weekly
// Report's Balance Due IS the Vendor Report's closing balance for the same
// day, and both are what the vendor owes.

// The vendor's ledger, or the whole business's when vendorId is null.
// Paginated: PostgREST silently caps an unranged select at 1000 rows, and the
// opening balance needs every entry the vendor has ever had.
async function fetchVendorLedgerEntries(businessId, vendorId = null) {
  return fetchAllPages(() => {
    let query = supabase
      .from('vendor_ledger_entries')
      .select(
        '_id, vendor_id, amount, entry_type, source_table, source_id, source_number, reverses_entry_id, superseded_at, entry_date, due_date, createdat'
      )
      .eq('businessid', businessId)
      .order('_id', { ascending: true });
    if (vendorId) query = query.eq('vendor_id', vendorId);
    return query;
  });
}

// Original payment id -> number of the -R row Reverse Payment wrote for it.
async function fetchPaymentReversalNumbers(businessId, vendorId = null) {
  const rows = await fetchAllPages(() => {
    let query = supabase
      .from('payments')
      .select('_id, payment_number, reverses_payment_id')
      .eq('businessid', businessId)
      .eq('payment_type', PAYMENT_TYPE.DELIVERY)
      .not('reverses_payment_id', 'is', null)
      .order('_id', { ascending: true });
    if (vendorId) query = query.eq('vendor_id', vendorId);
    return query;
  });
  return new Map(rows.map((p) => [p.reverses_payment_id, p.payment_number]));
}

async function fetchVendorStatement(businessId, vendorId) {
  const [entries, reversalNumbers] = await Promise.all([
    fetchVendorLedgerEntries(businessId, vendorId),
    fetchPaymentReversalNumbers(businessId, vendorId)
  ]);
  return collapseLedgerToRecords(entries, reversalNumbers);
}

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// 'YYYY-MM-DD' -> 'DD-Mon-YYYY', read straight off the calendar day so no
// timezone can shift it.
function formatBusinessDay(day) {
  const match = String(day || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return '-';
  return `${match[3]}-${SHORT_MONTHS[Number(match[2]) - 1]}-${match[1]}`;
}

// 'YYYY-MM-DD' -> 'Nov 27, 2026', for the Weekly Report's date columns.
function formatBusinessDayShort(day) {
  const match = String(day || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return '-';
  return `${SHORT_MONTHS[Number(match[2]) - 1]} ${Number(match[3])}, ${match[1]}`;
}

/**
 * Vendor / Debtor Report (Daily & Custom): one vendor's statement of total
 * due. Rows are the period's statement records (see collapseLedgerToRecords),
 * walking a running balance forward from the opening balance, so the closing
 * balance is what the vendor owed at the end of the period's last day.
 *
 * "Debit"/"Credit" follow the wholesaler's accounts-receivable view — a
 * delivered order is a Debit (the vendor owes more), a payment a Credit.
 */
export async function fetchVendorLedgerReportData(businessId, vendorId, startDate, endDate) {
  try {
    const { startDay, endDay } = calendarDayRange(startDate, endDate);

    const { data: vendorInfo, error: vendorError } = await supabase
      .from('internal_vendors')
      .select('vendorname')
      .eq('_id', vendorId)
      .single();
    if (vendorError) console.error('Error fetching vendor info:', vendorError);

    const vendorArea = await getVendorAreaByVendorId(vendorId);
    const statement = await fetchVendorStatement(businessId, vendorId);
    const { openingBalance, inPeriod, closingBalance } = splitStatement(statement, startDay, endDay);

    let running = openingBalance;
    const rows = inPeriod.map((r) => {
      running += r.debtDelta;
      return {
        date: formatBusinessDay(r.businessDate),
        type: r.type,
        refNo: r.refNo,
        debit: r.debtDelta > 0 ? r.debtDelta.toFixed(2) : undefined,
        credit: r.debtDelta < 0 ? Math.abs(r.debtDelta).toFixed(2) : undefined,
        balance: running.toFixed(2)
      };
    });

    const totalDebit = inPeriod.reduce((sum, r) => sum + (r.debtDelta > 0 ? r.debtDelta : 0), 0);
    const totalCredit = inPeriod.reduce((sum, r) => sum + (r.debtDelta < 0 ? -r.debtDelta : 0), 0);

    return {
      vendorName: vendorInfo?.vendorname || '-',
      vendorArea: vendorArea || '',
      data: rows,
      totals: { debit: totalDebit.toFixed(2), credit: totalCredit.toFixed(2) },
      openingBalance: openingBalance.toFixed(2),
      closingBalance: closingBalance.toFixed(2)
    };
  } catch (error) {
    console.error('Error in fetchVendorLedgerReportData:', error);
    return {
      vendorName: '-',
      vendorArea: '',
      data: [],
      totals: { debit: '0.00', credit: '0.00' },
      openingBalance: '0.00',
      closingBalance: '0.00'
    };
  }
}

// Rows by id, in chunks small enough for the request URL.
async function fetchRowsByIds(table, columns, ids) {
  const unique = [...new Set(ids.filter(Boolean))];
  const rows = [];
  for (let i = 0; i < unique.length; i += 100) {
    const { data, error } = await supabase.from(table).select(columns).in('_id', unique.slice(i, i + 100));
    if (error) throw error;
    rows.push(...(data || []));
  }
  return new Map(rows.map((r) => [r._id, r]));
}

// The Weekly Report's Crate Collection rows, in the crate collection flow's
// column order. Plain hyphens: the dot-matrix print is ASCII.
const WEEKLY_CRATE_ROWS = [
  { key: 'emptyCratesDeposit', name: 'Empty Crates - Deposit' },
  { key: 'emptyCratesReturn', name: 'Empty Crates - Returned' },
  { key: 'fullCratesStandardReturn', name: 'Full Crates Returned - Standard' },
  { key: 'fullCratesArrangedReturn', name: 'Full Crates Returned - Arranged' }
];

// Prices each crate category at the current price of the item it is mapped
// to — the valuation for collections saved before it was snapshotted on the
// note. Loaded on first use only.
function crateFallbackPricer(businessId) {
  let priceOf = null;
  return async () => {
    if (priceOf) return priceOf;
    const mappings = await fetchCrateCollectionMappings(businessId);
    const itemIds = [
      ...new Set(CRATE_TRIGGERS.map((t) => mappings[t.triggerKey]?.mapped_item_id).filter(Boolean))
    ];
    let priceByItemId = {};
    if (itemIds.length > 0) {
      const { data: itemRows, error: itemsError } = await supabase
        .from('items')
        .select('_id, itemprice, retailpackageprice')
        .in('_id', itemIds);
      if (itemsError) throw itemsError;
      priceByItemId = Object.fromEntries(
        (itemRows || []).map((item) => [item._id, parseFloat(item.retailpackageprice || item.itemprice) || 0])
      );
    }
    priceOf = (key) => {
      const trigger = CRATE_TRIGGERS.find((t) => t.key === key);
      return priceByItemId[mappings[trigger?.triggerKey]?.mapped_item_id] || 0;
    };
    return priceOf;
  };
}

// One crate collection row's SR amount per category, signed as the ledger
// posted it (deposit charges the vendor, returns credit them): the valuation
// snapshotted on the note, else the current-price fallback.
async function crateCategoryAmounts(row, loadFallbackPrices) {
  const storedLines = Array.isArray(row?.valuation?.lines) ? row.valuation.lines : null;
  const priceOf = storedLines ? null : await loadFallbackPrices();
  return Object.fromEntries(
    CRATE_TRIGGERS.map((trigger) => [
      trigger.key,
      storedLines
        ? storedLines
            .filter((line) => line.key === trigger.key)
            .reduce((sum, line) => sum + (parseFloat(line.amount) || 0), 0)
        : signedCrateAmount(trigger.key, crateQuantity(row, trigger.key) * priceOf(trigger.key))
    ])
  );
}

const parseLineItems = (items) => {
  if (typeof items === 'string') {
    try { items = JSON.parse(items); } catch { return []; }
  }
  return Array.isArray(items) ? items : [];
};

/**
 * Weekly Report: what the vendor took and gave back this week, and where their
 * account stands at the end of it.
 *
 * Columns: one per day the vendor was invoiced and one per day they returned
 * items (Adjust Total Due returns — a cash refund never touches what they
 * owe). A day with both has two columns, in the order the first of each
 * happened. Crate Collection is a grid of its own with its own date columns
 * (crateColumns), one per day a collection was made, whatever the item grid's
 * columns are.
 *
 * Grid: Items, then Returnables, one row per item per column, a return's
 * quantities and amounts negative. Amounts are the line totals the vendor is
 * charged (after discount, with VAT), so a column's Invoice Amount is exactly
 * what that day's invoices or returns moved the balance by. Then the four
 * Crate Collection rows, quantities as collected and amounts signed (a deposit
 * charges, a return credits).
 *
 * Summary: Opening Balance + Total Invoice Amount + Crate Collection +
 * Payments Received = Net Payable.
 *
 * Every figure is a statement record from the same ledger as the Vendor /
 * Debtor Report, dated by business date, so Net Payable always equals that
 * report's closing balance on the week's last day.
 *
 * Opening Balance is what the vendor owed before the week, plus anything in
 * the week that is not an invoice, a return, a crate collection or a payment:
 * the opening balance a vendor was created with, or a balance edit. A vendor
 * created mid-week with an opening balance therefore shows it as Opening
 * Balance, not as a separate line. (The Vendor / Debtor Report lists such an
 * entry as a row of its own, so its opening figure for the same period is the
 * balance before the week only.)
 *
 * Page splitting and empty-row hiding are weeklyReportPages' job
 * (weeklyReportLayout.js); this returns the whole week.
 */
export async function fetchVendorWeeklyReportData(businessId, vendorId, startDate, endDate) {
  try {
    const { startDay, endDay } = calendarDayRange(startDate, endDate);

    const { data: vendorInfo, error: vendorError } = await supabase
      .from('internal_vendors')
      .select('vendorname')
      .eq('_id', vendorId)
      .single();
    if (vendorError) console.error('Error fetching vendor info:', vendorError);

    const vendorArea = await getVendorAreaByVendorId(vendorId);
    const statement = await fetchVendorStatement(businessId, vendorId);
    const { openingBalance, inPeriod, closingBalance } = splitStatement(statement, startDay, endDay);

    const isInvoice = (r) =>
      r.kind === VENDOR_LEDGER_ENTRY_TYPE.INVOICE && r.sourceTable === VENDOR_LEDGER_SOURCE_TABLE.ORDERS;
    const isReturn = (r) => r.kind === VENDOR_LEDGER_ENTRY_TYPE.CREDIT_NOTE_RETURN;
    const isCrate = (r) => r.kind === VENDOR_LEDGER_ENTRY_TYPE.CRATE_COLLECTION;
    const isPayment = (r) => r.kind === VENDOR_LEDGER_ENTRY_TYPE.PAYMENT || r.kind === PAYMENT_REVERSAL_KIND;

    const invoiceRecords = inPeriod.filter(isInvoice);
    const returnRecords = inPeriod.filter(isReturn);
    const crateRecords = inPeriod.filter(isCrate);
    const paymentRecords = inPeriod.filter(isPayment);
    // What is left: the opening balance a vendor was created with, a balance
    // edit, a write-off. These have no summary line; they count as part of
    // the Opening Balance (see the summary below).
    const openingRecords = inPeriod.filter(
      (r) => !isInvoice(r) && !isReturn(r) && !isCrate(r) && !isPayment(r)
    );

    const [ordersById, creditNotesById] = await Promise.all([
      fetchRowsByIds('orders', '_id, items', invoiceRecords.map((r) => r.sourceId)),
      fetchRowsByIds(
        'credit_notes',
        '_id, items',
        [...returnRecords, ...crateRecords].map((r) => r.sourceId)
      )
    ]);

    // ── Columns ──
    // inPeriod runs by business date, then by when each record was first
    // entered, so within a day the invoice and return columns open in the
    // order the first of each happened.
    const columns = [];
    const openColumn = (day, kind) => {
      if (!columns.some((c) => c.day === day && c.kind === kind)) columns.push({ day, kind });
    };
    for (const record of inPeriod) {
      if (isInvoice(record)) openColumn(record.businessDate, 'invoice');
      else if (isReturn(record)) openColumn(record.businessDate, 'return');
    }
    // Stable: a day's columns keep the order they opened in.
    columns.sort((a, b) => a.day.localeCompare(b.day));
    const columnOf = (day, kind) => columns.findIndex((c) => c.day === day && c.kind === kind);
    const emptyCells = () => columns.map(() => 0);

    // Crate Collection's own columns: one per day with a collection, in date
    // order. A day's collections add up in its column.
    const crateColumns = [...new Set(crateRecords.map((r) => r.businessDate))]
      .sort((a, b) => a.localeCompare(b))
      .map((day) => ({ day }));
    const crateColumnOf = (day) => crateColumns.findIndex((c) => c.day === day);
    const emptyCrateCells = () => crateColumns.map(() => 0);

    // ── Items & Returnables ──
    const lineRows = new Map(); // row key -> { name, isReturnable, quantities, amounts }
    let gridTotal = 0;

    const addDocumentLines = (record, items, sign) => {
      const col = columnOf(record.businessDate, isReturn(record) ? 'return' : 'invoice');
      let documentTotal = 0;
      for (const line of parseLineItems(items)) {
        const isReturnable = line.itemType === 'packaging';
        const baseName = line.itemName || line.name || line.itemCode || '-';
        const mode = isReturnable ? (line.packagingMode === 'return' ? 'Return' : 'Deposit') : '';
        // A returnable's itemCode is always '-', so rows key on the catalog id;
        // its Deposit and Return lines are separate rows.
        const key = `${isReturnable ? 'returnable' : 'item'}:${line.id || line.itemCode || baseName}:${mode}`;
        if (!lineRows.has(key)) {
          lineRows.set(key, {
            name: isReturnable ? `${baseName} - ${mode}` : baseName,
            isReturnable,
            quantities: emptyCells(),
            amounts: emptyCells()
          });
        }
        const row = lineRows.get(key);
        const qty = sign * (parseFloat(line.quantity ?? line.qty ?? 0) || 0);
        const amount = sign * (parseFloat(line.total ?? line.amount ?? 0) || 0);
        row.quantities[col] += qty;
        row.amounts[col] += amount;
        documentTotal += amount;
      }
      gridTotal += documentTotal;
      if (Math.abs(documentTotal - record.debtDelta) > 0.005) {
        console.error('Weekly report: document lines do not add up to its ledger amount', {
          refNo: record.refNo, lines: +documentTotal.toFixed(2), ledger: record.debtDelta
        });
      }
    };

    for (const record of invoiceRecords) {
      const order = ordersById.get(record.sourceId);
      if (!order) console.error('Weekly report: invoiced order not found', record.refNo);
      addDocumentLines(record, order?.items, +1);
    }
    for (const record of returnRecords) {
      const note = creditNotesById.get(record.sourceId);
      if (!note) console.error('Weekly report: return credit note not found', record.refNo);
      addDocumentLines(record, note?.items, -1);
    }

    const toRows = (rows) =>
      rows
        .map(({ name, quantities, amounts }) => ({
          name,
          quantities: quantities.map((q) => +q.toFixed(3)),
          amounts: amounts.map((a) => +a.toFixed(2))
        }))
        .sort((a, b) => a.name.localeCompare(b.name));
    const allLineRows = [...lineRows.values()];
    const items = toRows(allLineRows.filter((r) => !r.isReturnable));
    const returnables = toRows(allLineRows.filter((r) => r.isReturnable));

    // ── Crate Collection ──
    const loadFallbackPrices = crateFallbackPricer(businessId);
    const crateCells = new Map(
      WEEKLY_CRATE_ROWS.map(({ key }) => [key, { quantities: emptyCrateCells(), amounts: emptyCrateCells() }])
    );
    for (const record of crateRecords) {
      const row = creditNotesById.get(record.sourceId)?.items?.[0];
      if (!row) {
        console.error('Weekly report: crate collection not found', record.refNo);
        continue;
      }
      const col = crateColumnOf(record.businessDate);
      const amounts = await crateCategoryAmounts(row, loadFallbackPrices);
      let noteTotal = 0;
      for (const { key } of WEEKLY_CRATE_ROWS) {
        const cells = crateCells.get(key);
        cells.quantities[col] += crateQuantity(row, key);
        cells.amounts[col] += amounts[key] || 0;
        noteTotal += amounts[key] || 0;
      }
      if (Math.abs(noteTotal - record.debtDelta) > 0.005) {
        console.error('Weekly report: crate collection amounts do not add up to its ledger amount', {
          refNo: record.refNo, categories: +noteTotal.toFixed(2), ledger: record.debtDelta
        });
      }
    }
    const crateRows = WEEKLY_CRATE_ROWS.map(({ key, name }) => ({
      name,
      quantities: crateCells.get(key).quantities,
      amounts: crateCells.get(key).amounts.map((a) => +a.toFixed(2))
    }));

    // ── Summary ──
    // From the ledger, so the lines always add up to Net Payable.
    const sum = (records) => +records.reduce((total, r) => total + r.debtDelta, 0).toFixed(2);
    const totalInvoiceAmount = sum([...invoiceRecords, ...returnRecords]);
    const crateCollectionAmount = sum(crateRecords);
    const paymentsAmount = sum(paymentRecords);
    const reportOpeningBalance = +(openingBalance + sum(openingRecords)).toFixed(2);

    if (Math.abs(gridTotal - totalInvoiceAmount) > 0.005) {
      console.error('Weekly report: item grid does not add up to Total Invoice Amount', {
        vendorId, gridTotal: +gridTotal.toFixed(2), totalInvoiceAmount
      });
    }
    const linesTotal = +(
      reportOpeningBalance + totalInvoiceAmount + crateCollectionAmount + paymentsAmount
    ).toFixed(2);
    if (Math.abs(linesTotal - closingBalance) > 0.005) {
      console.error('Weekly report: summary lines do not add up to the ledger balance', {
        vendorId, linesTotal, closingBalance
      });
    }

    return {
      vendorName: vendorInfo?.vendorname || '-',
      vendorArea: vendorArea || '-',
      hasActivity: inPeriod.length > 0,
      columns: columns.map((c) => ({ day: c.day, kind: c.kind, label: formatBusinessDayShort(c.day) })),
      items,
      returnables,
      crateColumns: crateColumns.map((c) => ({ day: c.day, label: formatBusinessDayShort(c.day) })),
      crateRows,
      openingBalance: reportOpeningBalance.toFixed(2),
      totalInvoiceAmount: totalInvoiceAmount.toFixed(2),
      crateCollectionAmount: crateCollectionAmount.toFixed(2),
      paymentsAmount: paymentsAmount.toFixed(2),
      netPayable: closingBalance.toFixed(2)
    };
  } catch (error) {
    console.error('Error in fetchVendorWeeklyReportData:', error);
    throw error;
  }
}

/**
 * Aggregate crate collection quantities across ALL vendors for a date range,
 * one row per vendor with a qty + SR amount per crate category.
 *
 * Amounts are what each collection actually charged or credited: the
 * valuation snapshotted on the note when it was saved (items[0].valuation,
 * written by crateCollectionRows.js), which is also what the vendor ledger
 * posted. Signed as stored — a deposit charges the vendor (positive), returns
 * credit them back (negative).
 *
 * Notes saved before the valuation snapshot existed fall back to the current
 * price of the item each category is mapped to, with deposit positive and
 * returns negative.
 *
 * Cancelled and superseded collections are left out: the ledger has already
 * reversed them.
 */
export async function fetchCrateCollectionReportData(businessId, startDate, endDate) {
  try {
    const { startDay, endDay } = calendarDayRange(startDate, endDate);

    const notes = await fetchAllPages(() =>
      supabase
        .from('credit_notes')
        .select('_id, vendor_id, vendor_name, collection_date, items')
        .eq('businessid', businessId)
        .eq('credit_note_type', 'Crate Collection')
        .not('status', 'in', VOID_CREDIT_NOTE_STATUS_LIST)
        .gte('collection_date', startDay)
        .lte('collection_date', endDay)
        .order('_id', { ascending: true })
    );

    // Current-price fallback, only needed for notes with no stored valuation.
    const loadFallbackPrices = crateFallbackPricer(businessId);

    const byVendor = new Map();
    for (const note of notes) {
      const row = Array.isArray(note.items) ? note.items[0] : null;
      if (!row) continue;

      const vendorId = note.vendor_id;
      if (!byVendor.has(vendorId)) {
        byVendor.set(vendorId, {
          vendorId,
          vendorName: note.vendor_name || 'Unknown Vendor',
          quantities: Object.fromEntries(CRATE_TRIGGERS.map((t) => [t.key, 0])),
          amounts: Object.fromEntries(CRATE_TRIGGERS.map((t) => [t.key, 0]))
        });
      }
      const entry = byVendor.get(vendorId);

      const amounts = await crateCategoryAmounts(row, loadFallbackPrices);
      for (const trigger of CRATE_TRIGGERS) {
        entry.quantities[trigger.key] += crateQuantity(row, trigger.key);
        entry.amounts[trigger.key] += amounts[trigger.key];
      }
    }

    return Array.from(byVendor.values())
      .map((vendor) => {
        const categories = CRATE_TRIGGERS.map((trigger) => ({
          key: trigger.key,
          qty: vendor.quantities[trigger.key],
          amount: +vendor.amounts[trigger.key].toFixed(2)
        }));
        const total = +categories.reduce((sum, c) => sum + c.amount, 0).toFixed(2);
        return { vendorId: vendor.vendorId, vendorName: vendor.vendorName, categories, total };
      })
      .sort((a, b) => a.vendorName.localeCompare(b.vendorName));
  } catch (error) {
    console.error('Error fetching crate collection report data:', error);
    throw error;
  }
}

/**
 * Column set shared by every "item matrix" report (Management Purchase,
 * Management Sales Items, Stock Report, ...): every catalog item — regular
 * items and Returnables (packaging: crates/bottles) alike — grouped Items
 * first then Returnables (each group in the catalog's own display order,
 * items.index, rather than an alphabetical sort), matching the same
 * Items/Returnables grouping the Items checklist and Items Available table
 * already use. Interleaving the two by raw catalog index (sorted the same
 * way a plain items list is) is what used to scatter Returnable columns in
 * between Item columns instead of after them.
 *
 * A Returnable's plain name is ambiguous on its own (the same crate/bottle
 * can exist as a separate Deposit entry and a separate Return entry), so its
 * column label carries the Deposit/Return suffix, matching
 * packagingDisplayName in itemsAvailableTable.svelte.
 */
async function fetchItemMatrixCatalogColumns() {
  const allItems = await fetchItems();
  const toColumn = (item) => {
    const applyVat = item.applyVat === true;
    if (item.itemType !== 'packaging') {
      return { id: item.id, label: item.itemName, applyVat, price: item.purchasePackagePrice || 0 };
    }
    // Returnables have no purchase price (saved as 0); their one price is the
    // Returnable Price in itemprice, stored negative for Return mode.
    const price = Math.abs(parseFloat(item.price ?? item.retailPackagePrice) || 0);
    const mode = item.packagingMode === 'return' ? 'Return' : item.packagingMode === 'deposit' ? 'Deposit' : '';
    return { id: item.id, label: mode ? `${item.itemName} - ${mode}` : item.itemName, applyVat, price };
  };
  const items = allItems.filter((item) => item.itemType === 'item').map(toColumn);
  const returnables = allItems.filter((item) => item.itemType === 'packaging').map(toColumn);
  return [...items, ...returnables];
}

/**
 * Narrows fetchItemMatrixCatalogColumns to whatever the Items checklist has
 * checked (empty selection = show all) — used by Management Purchase and
 * Management Sales (Items), which offer that checklist; Stock Report always
 * shows every catalog entry, so it calls fetchItemMatrixCatalogColumns
 * directly instead.
 */
async function resolveItemMatrixColumns(selectedItemIds = []) {
  const columns = await fetchItemMatrixCatalogColumns();
  return columns.filter((col) => selectedItemIds.length === 0 || selectedItemIds.includes(col.id));
}

/**
 * Management Report → Purchase: one row per inventory record of the chosen
 * type (Supplier Purchase, Inventory Transfer, ...), one column per item —
 * same shape as the trip sheet's vendor/item matrix.
 *
 * `selectedItemIds` narrows the column set to what the Items checklist has
 * checked (an empty array means "show every item"), and columns keep the
 * catalog's own display order (items.index) rather than an alphabetical
 * sort, matching how item columns read elsewhere in the app.
 *
 * sourceWarehouseLabel/destinationWarehouseLabel are only meaningful for
 * Inventory Transfer, and are resolved straight from the selected Transfer
 * Source/Destination filters (mandatory for that inventory type) rather than
 * from the matched rows — so the report header still names the route even
 * when the date range/item selection matches zero records.
 */
export async function fetchManagementPurchaseReportData(
  businessId,
  inventoryType,
  startDate,
  endDate,
  selectedItemIds = [],
  sourceWarehouseId = '',
  destinationWarehouseId = ''
) {
  try {
    const start = new Date(startDate);
    start.setHours(0, 0, 0, 0);
    const end = new Date(endDate);
    end.setHours(23, 59, 59, 999);

    let query = supabase
      .from('inventory')
      .select('_id, inventoryid, deliverydate, source_warehouse_id, destination_warehouse_id')
      .eq('businessid', businessId)
      .eq('inventory_type', inventoryType)
      .gte('deliverydate', start.toISOString())
      .lte('deliverydate', end.toISOString())
      .order('deliverydate', { ascending: true });

    if (sourceWarehouseId) query = query.eq('source_warehouse_id', sourceWarehouseId);
    if (destinationWarehouseId) query = query.eq('destination_warehouse_id', destinationWarehouseId);

    const { data: inventoryRows, error } = await query;

    if (error) throw error;

    const columns = await resolveItemMatrixColumns(selectedItemIds);

    let sourceWarehouseLabel = '';
    let destinationWarehouseLabel = '';
    if (inventoryType === INVENTORY_TYPES.INVENTORY_TRANSFER && (sourceWarehouseId || destinationWarehouseId)) {
      const warehouseLabelMap = await fetchWarehouseLabelMap(businessId);
      sourceWarehouseLabel = resolveWarehouseLabel(sourceWarehouseId, warehouseLabelMap);
      destinationWarehouseLabel = resolveWarehouseLabel(destinationWarehouseId, warehouseLabelMap);
    }

    if (!inventoryRows || inventoryRows.length === 0) {
      return { items: columns.map((c) => c.label), rows: [], sourceWarehouseLabel, destinationWarehouseLabel };
    }

    const inventoryIds = inventoryRows.map((r) => r._id);
    const { data: itemRows, error: itemsError } = await supabase
      .from('inventory_items')
      .select('inventoryid, item_id, quantity, total')
      .in('inventoryid', inventoryIds);

    if (itemsError) throw itemsError;

    // `total` is the line amount snapshotted when the inventory was saved
    // (excl. VAT), so the report's value row matches the inventory record
    // itself. inventory_items doesn't store the VAT flag, so VAT is added
    // from the item's catalog Apply VAT setting — except Stock Adjustment,
    // whose `total` is already priced incl. VAT.
    const addVat = inventoryType !== INVENTORY_TYPES.STOCK_ADJUSTMENT;
    const quantitiesByInventory = new Map();
    const valuesByInventory = new Map();
    for (const row of itemRows || []) {
      if (!quantitiesByInventory.has(row.inventoryid)) {
        quantitiesByInventory.set(row.inventoryid, new Map());
        valuesByInventory.set(row.inventoryid, new Map());
      }
      const byItem = quantitiesByInventory.get(row.inventoryid);
      byItem.set(row.item_id, (byItem.get(row.item_id) || 0) + (Number(row.quantity) || 0));
      const valueByItem = valuesByInventory.get(row.inventoryid);
      valueByItem.set(row.item_id, (valueByItem.get(row.item_id) || 0) + (parseFloat(row.total) || 0));
    }

    const rows = inventoryRows.map((inv) => {
      const byItem = quantitiesByInventory.get(inv._id) || new Map();
      const valueByItem = valuesByInventory.get(inv._id) || new Map();
      const quantities = columns.map((col) => byItem.get(col.id) || 0);
      const values = columns.map((col) => {
        const amount = valueByItem.get(col.id) || 0;
        return addVat && col.applyVat ? +(amount * (1 + VAT_RATE)).toFixed(2) : amount;
      });
      return { label: inv.inventoryid || '-', quantities, values };
    });

    return {
      items: columns.map((c) => c.label),
      rows,
      sourceWarehouseLabel,
      destinationWarehouseLabel
    };
  } catch (error) {
    console.error('Error fetching management purchase report data:', error);
    throw error;
  }
}

/**
 * Management Report → Sales (Items): one row per vendor, one column per
 * item — quantities sold, aggregated across every order in range. Same
 * matrix shape as the Purchase report, but sourced from `orders.items`
 * (each cart line already carries the item's id/name/quantity) instead of
 * `inventory_items`.
 *
 * An empty salesPointIds skips the sales-point filter entirely, so orders
 * without a sales point are included too.
 */
export async function fetchManagementSalesItemsReportData(businessId, salesPointIds, startDate, endDate, selectedItemIds = []) {
  try {
    const { startDay, endDay } = calendarDayRange(startDate, endDate);

    const orders = await fetchAllPages(() => {
      let query = supabase
        .from('orders')
        .select('_id, vendor_id, vendor_name, items')
        .eq('businessid', businessId)
        .in('status', ['pending_payment', 'paid', 'partially_paid'])
        .gte('invoice_date', startDay)
        .lte('invoice_date', endDay)
        .order('_id', { ascending: true });
      if (salesPointIds && salesPointIds.length > 0) {
        query = query.in('sales_point_id', salesPointIds);
      }
      return query;
    });

    const columns = await resolveItemMatrixColumns(selectedItemIds);
    const columnIndexById = new Map(columns.map((c, idx) => [c.id, idx]));

    const vendorLabelMap = await fetchVendorLabelMap(businessId);
    const byVendor = new Map();

    for (const order of orders || []) {
      let orderItems = order.items;
      if (typeof orderItems === 'string') {
        try { orderItems = JSON.parse(orderItems); } catch { orderItems = []; }
      }
      if (!Array.isArray(orderItems) || orderItems.length === 0) continue;

      const vendorKey = order.vendor_id || order.vendor_name || 'Unknown Vendor';
      if (!byVendor.has(vendorKey)) {
        byVendor.set(vendorKey, {
          vendorName:
            order.vendor_id === UNKNOWN_VENDOR_UUID
              ? 'Cash Sale Vendor'
              : resolveVendorName(order.vendor_id, vendorLabelMap, order.vendor_name) || 'Unknown Vendor',
          quantities: new Array(columns.length).fill(0),
          values: new Array(columns.length).fill(0)
        });
      }
      const entry = byVendor.get(vendorKey);

      for (const item of orderItems) {
        const itemId = item.id || item.itemId || item._id;
        const colIdx = columnIndexById.get(itemId);
        if (colIdx === undefined) continue;
        const quantity = Number(item.quantity || item.qty || 0);
        entry.quantities[colIdx] += quantity;
        // Older cart lines may lack amount/total, so derive it from
        // qty x unitPrice — but only when it is missing: a line discounted to
        // 0 really was sold for 0.
        const rawAmount = item.amount ?? item.total;
        let amount = parseFloat(rawAmount) || 0;
        if (rawAmount == null || rawAmount === '') amount = quantity * (parseFloat(item.unitPrice || 0) || 0);
        // Value is incl. VAT: use the line's own `vat` (orderPricing, on the
        // discounted amount) when saved, else derive it from the Apply VAT
        // flag — the line's own, falling back to the catalog's.
        let vat = parseFloat(item.vat);
        if (isNaN(vat)) {
          const applyVat = item.applyVat != null
            ? item.applyVat === true || item.applyVat === 'true'
            : columns[colIdx].applyVat;
          vat = applyVat ? amount * VAT_RATE : 0;
        }
        entry.values[colIdx] += amount + vat;
      }
    }

    const rows = Array.from(byVendor.values())
      .map((v) => ({ label: v.vendorName, quantities: v.quantities, values: v.values }))
      .sort((a, b) => a.label.localeCompare(b.label));

    return {
      items: columns.map((c) => c.label),
      rows
    };
  } catch (error) {
    console.error('Error fetching management sales items report data:', error);
    throw error;
  }
}

function formatAmountString(value) {
  return (Number(value) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/**
 * Management Report → Sales (Invoice): one row per invoice, matching the
 * real Invoice PDF's amount breakdown (Taxable/VAT/Non-Taxable/Total) —
 * built on the same receipts/components/table.svelte the Invoice and the
 * legacy sales/payments reports already use, so it reads exactly like an
 * invoice line-item list rather than the item-matrix reports.
 *
 * salesTypes is an array of Bulk Invoice Report's own field values,
 * 'delivery' | 'cash' — a checklist, not a single radio choice, so both can
 * be checked at once to cover every order regardless of type.
 * An empty salesPointIds skips the sales-point filter.
 */
export async function fetchManagementSalesInvoiceReportData(businessId, salesTypes, salesPointIds, startDate, endDate) {
  try {
    const { startDay, endDay } = calendarDayRange(startDate, endDate);

    const orderTypes = (salesTypes || []).map((t) => (t === 'cash' ? 'Cash Sales' : 'Delivery'));

    const orders = await fetchAllPages(() => {
      let query = supabase
        .from('orders')
        .select('_id, vendor_id, vendor_name, invoice_number, invoice_date, taxable_amount, non_taxable_amount, vat_amount, sales_point_id')
        .eq('businessid', businessId)
        .in('order_type', orderTypes)
        .in('status', ['pending_payment', 'paid', 'partially_paid'])
        .gte('invoice_date', startDay)
        .lte('invoice_date', endDay)
        .order('_id', { ascending: true });
      if (salesPointIds && salesPointIds.length > 0) {
        query = query.in('sales_point_id', salesPointIds);
      }
      return query;
    });
    // By date, then by running invoice number, so same-day invoices keep a
    // stable order across sales-point prefixes.
    orders.sort(
      (a, b) =>
        String(a.invoice_date).localeCompare(String(b.invoice_date)) ||
        compareDocumentNumbers(a.invoice_number, b.invoice_number)
    );

    const vendorLabelMap = await fetchVendorLabelMap(businessId);

    const rows = (orders || []).map((order) => {
      const taxable = parseFloat(order.taxable_amount || 0);
      const nonTax = parseFloat(order.non_taxable_amount || 0);
      const vat = parseFloat(order.vat_amount || 0);
      const total = taxable + nonTax + vat;

      return {
        vendor: resolveVendorName(order.vendor_id, vendorLabelMap, order.vendor_name) || '-',
        invoice: order.invoice_number || '-',
        date: formatDate(order.invoice_date),
        taxable: formatAmountString(taxable),
        vat: formatAmountString(vat),
        nonTax: formatAmountString(nonTax),
        total: formatAmountString(total)
      };
    });

    const sums = (orders || []).reduce(
      (acc, order) => {
        acc.taxable += parseFloat(order.taxable_amount || 0);
        acc.nonTax += parseFloat(order.non_taxable_amount || 0);
        acc.vat += parseFloat(order.vat_amount || 0);
        return acc;
      },
      { taxable: 0, nonTax: 0, vat: 0 }
    );

    return {
      rows,
      totals: {
        taxable: formatAmountString(sums.taxable),
        vat: formatAmountString(sums.vat),
        nonTax: formatAmountString(sums.nonTax),
        total: formatAmountString(sums.taxable + sums.nonTax + sums.vat)
      }
    };
  } catch (error) {
    console.error('Error fetching management sales invoice report data:', error);
    throw error;
  }
}

/**
 * VAT Report: one calendar month's sales totals. Counts the same invoices as
 * Management Report → Sales (Invoice): Delivery and Cash Sales orders that
 * have been invoiced (delivered / settled, not pending delivery or
 * cancelled), by invoice date.
 *
 * That month's returns (Return Items credit notes, by return date) are netted
 * into the same figures: each return's taxable, non-taxable and VAT amounts
 * come off the sales ones, so the report shows net sales with no separate
 * returns line. Retracted notes and the superseded versions of edited ones
 * are left out, and crate collections are not sales returns.
 *
 * month is 0-11. Returns raw numbers; the PDF and CSV format them.
 */
export async function fetchVatReportData(businessId, year, month) {
  try {
    // The month as calendar days ('YYYY-MM-DD'): ISO timestamps of local
    // midnight shifted it to "last day of the previous month through the
    // second-to-last day of this one" east of UTC.
    const { startDay: firstDay } = calendarDayRange(new Date(year, month, 1), new Date(year, month, 1));
    const { startDay: nextMonthDay } = calendarDayRange(new Date(year, month + 1, 1), new Date(year, month + 1, 1));

    const orders = await fetchAllPages(() =>
      supabase
        .from('orders')
        .select('_id, taxable_amount, non_taxable_amount, vat_amount')
        .eq('businessid', businessId)
        .in('order_type', ['Delivery', 'Cash Sales'])
        .in('status', ['pending_payment', 'paid', 'partially_paid'])
        .gte('invoice_date', firstDay)
        .lt('invoice_date', nextMonthDay)
        .order('_id', { ascending: true })
    );

    const returns = await fetchAllPages(() =>
      supabase
        .from('credit_notes')
        .select('_id, taxable_amount, non_taxable_amount, vat_amount')
        .eq('businessid', businessId)
        .in('credit_note_type', [CREDIT_NOTE_TYPE.RETURN_ITEMS, CREDIT_NOTE_TYPE_RETURN_LEGACY])
        .not('status', 'in', `(${CREDIT_NOTE_STATUS.CANCELLED},${CREDIT_NOTE_STATUS.SUPERSEDED})`)
        .gte('return_date', firstDay)
        .lt('return_date', nextMonthDay)
        .order('_id', { ascending: true })
    );

    const addTo = (sign) => (acc, row) => {
      acc.taxable += sign * parseFloat(row.taxable_amount || 0);
      acc.nonTaxable += sign * parseFloat(row.non_taxable_amount || 0);
      acc.vat += sign * parseFloat(row.vat_amount || 0);
      return acc;
    };
    const sums = (returns || []).reduce(
      addTo(-1),
      (orders || []).reduce(addTo(1), { taxable: 0, nonTaxable: 0, vat: 0 })
    );
    const round = (v) => +v.toFixed(2);

    return {
      invoiceCount: (orders || []).length,
      returnCount: (returns || []).length,
      // Before VAT, like the taxable and non-taxable lines below it, so the
      // report reads down: Total Sales − Non-Taxable = Taxable. VAT has its
      // own line.
      totalSales: round(sums.taxable + sums.nonTaxable),
      nonTaxable: round(sums.nonTaxable),
      taxable: round(sums.taxable),
      vat: round(sums.vat),
      vatDue: round(sums.vat)
    };
  } catch (error) {
    console.error('Error fetching VAT report data:', error);
    throw error;
  }
}

// Shared column definitions for the Outstanding Report, one source of truth
// for the PDF table and the CSV export.
export const OUTSTANDING_REPORT_COLUMNS = [
  { key: 'totalOutstanding', label: 'Total Outstanding (SR)', align: 'right', width: 171 },
  { key: 'notDue', label: 'Not Due Yet (SR)', align: 'right', width: 171 },
  { key: 'd1_30', label: '1-30 days OD (SR)', align: 'right', width: 171 },
  { key: 'd31_60', label: '31-60 days OD (SR)', align: 'right', width: 171 },
  { key: 'd61_90', label: '61-90 days OD (SR)', align: 'right', width: 171 },
  { key: 'd90plus', label: '90+ days OD (SR)', align: 'right', width: 171 },
  { key: 'creditLimit', label: 'Credit Limit (SR)', align: 'right', width: 171 }
];

/**
 * Outstanding Report: one row per vendor — what they owed at the end of the
 * Report Date, aged into buckets by how overdue it is then.
 *
 * Total Outstanding is the vendor's statement balance on that day: the same
 * figure the Vendor / Debtor Report closes on for a period ending that day,
 * built from the same ledger records (see collapseLedgerToRecords). Unlike
 * reading orders' current amount_received, this is a true as-of figure — a
 * payment made after the Report Date doesn't count yet — and it includes every
 * charge the vendor owes, not just invoices (a crate deposit, an opening
 * balance), and every credit (returns, crate returns, advance payments).
 *
 * Aging is oldest-first: the balance is made up of the vendor's most recent
 * charges, and everything they paid or were credited is taken off the oldest
 * first — the order auto-allocated payments settle invoices in. Each charge is
 * aged from its due date: an invoice's own due date, else its invoice date
 * plus the vendor's credit period; any other charge (crate deposit, opening
 * balance, payment reversal) is due on its own date.
 *
 * A vendor in credit (they have paid ahead) shows that credit as a negative
 * Not Due Yet amount, so every row's buckets still add up to its total.
 *
 * vendorIds empty/omitted = every active vendor. Every targeted vendor gets
 * a row regardless of balance (including SR 0.00 across the board) — the
 * caller decides who's in scope by what they select, this just reports it.
 */
export async function fetchOutstandingReportData(businessId, reportDate, vendorIds = []) {
  try {
    const asOfDay = toBusinessDateOnly(reportDate);

    const allVendors = await getVendorsForBusiness(businessId);
    const targetVendors = vendorIds.length > 0 ? allVendors.filter((v) => vendorIds.includes(v.value)) : allVendors;
    const targetIds = new Set(targetVendors.map((v) => v.value));

    // One pass over the business's ledger (paginated), split by vendor —
    // rather than one request per vendor, or a vendor_id IN (...) list that
    // can outgrow the request URL with hundreds of vendors selected.
    const [entries, reversalNumbers] = await Promise.all([
      fetchVendorLedgerEntries(businessId),
      fetchPaymentReversalNumbers(businessId)
    ]);
    const entriesByVendor = new Map();
    for (const entry of entries) {
      if (!targetIds.has(entry.vendor_id)) continue;
      if (!entriesByVendor.has(entry.vendor_id)) entriesByVendor.set(entry.vendor_id, []);
      entriesByVendor.get(entry.vendor_id).push(entry);
    }

    const sums = { totalOutstanding: 0, notDue: 0, d1_30: 0, d31_60: 0, d61_90: 0, d90plus: 0 };
    const rows = [];

    for (const vendor of targetVendors) {
      // Aged oldest-first by the shared statement module (src/lib/ledger).
      const records = collapseLedgerToRecords(entriesByVendor.get(vendor.value) || [], reversalNumbers);
      const { balance, buckets: b } = ageOutstanding(records, asOfDay, vendor.creditPeriod);

      sums.totalOutstanding += balance;
      for (const key of Object.keys(b)) sums[key] += b[key];

      rows.push({
        label: vendor.label,
        cells: {
          totalOutstanding: formatAmountString(balance),
          notDue: formatAmountString(b.notDue),
          d1_30: formatAmountString(b.d1_30),
          d31_60: formatAmountString(b.d31_60),
          d61_90: formatAmountString(b.d61_90),
          d90plus: formatAmountString(b.d90plus),
          creditLimit: formatAmountString(vendor.creditLimit)
        }
      });
    }

    rows.sort((a, b) => a.label.localeCompare(b.label));

    const totalRow = {
      label: 'Total',
      cells: {
        totalOutstanding: formatAmountString(sums.totalOutstanding),
        notDue: formatAmountString(sums.notDue),
        d1_30: formatAmountString(sums.d1_30),
        d31_60: formatAmountString(sums.d31_60),
        d61_90: formatAmountString(sums.d61_90),
        d90plus: formatAmountString(sums.d90plus),
        creditLimit: ''
      }
    };

    return { rows, totalRow };
  } catch (error) {
    console.error('Error fetching outstanding report data:', error);
    throw error;
  }
}

function formatDate(dateString) {
  if (!dateString) return '-';
  const date = new Date(dateString);
  const day = String(date.getDate()).padStart(2, '0');
  const month = date.toLocaleDateString('en-US', { month: 'short' });
  return `${day}-${month}-${date.getFullYear()}`;
}

// A stored creation timestamp (naive UTC) as the business's calendar day, in
// formatDate's DD-Mon-YYYY shape. formatDate itself would parse a naive
// timestamp as viewer-local time and can land on the wrong day.
function formatCreatedDate(timestamp) {
  if (!timestamp) return '-';
  const date = parseStoredUTC(timestamp);
  if (isNaN(date.getTime())) return '-';
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', { timeZone: BUSINESS_TIMEZONE, day: '2-digit', month: 'short', year: 'numeric' })
      .formatToParts(date)
      .map((p) => [p.type, p.value])
  );
  return `${parts.day}-${parts.month}-${parts.year}`;
}

function longDate(dateString) {
  if (!dateString) return '-';
  return formatDateInTimezone(dateString, null, { year: 'numeric', month: 'long', day: 'numeric' }) || '-';
}

// Builds the same orderDetails shape the real Invoice PDF (invoice.svelte,
// via manualOrders/manualOrderInvoice's derivation) needs — scoped to the
// normal Delivery/Cash Sales case only, since that's all Bulk Invoice Report
// ever generates (no proforma/credit-note/crate-collection branch here).
function buildOrderDetailsForInvoice(order, vendorLabelMap, areaLabelMap, salesPointLabelMap) {
  let items = order.items;
  if (typeof items === 'string') {
    try { items = JSON.parse(items); } catch { items = []; }
  }

  const transformedItems = (Array.isArray(items) ? items : []).map((item) => {
    let packageStr = '-';
    if (item.quantityperpackage && item.quantityunit && item.totalpiececsperpackage) {
      packageStr = `${item.quantityperpackage}${item.quantityunit} x ${item.totalpiececsperpackage}`;
    } else if (item.package) {
      packageStr = item.package;
    }
    let amount = item.amount || item.total || 0;
    if (amount === 0 || amount === '0') {
      const quantity = parseFloat(item.quantity || item.qty || 0);
      const unitPrice = parseFloat(item.unitPrice || 0);
      amount = quantity * unitPrice;
    }
    return {
      name: item.itemName || item.name || '-',
      pkg: packageStr,
      qty: item.quantity || item.qty || 0,
      amount: parseFloat(amount) || 0,
      itemType: item.itemType || 'item',
      packagingMode: item.packagingMode ?? null
    };
  });

  const STATUS_LABELS = {
    paid: 'Paid',
    pending_payment: 'Pending Payment',
    partially_paid: 'Pending Payment',
    delivery_pending: 'Delivery Pending',
    delivery_scheduled: 'Delivery Scheduled'
  };

  const salesPointLabel = order.sales_point_id ? resolveSalesPointLabel(order.sales_point_id, salesPointLabelMap) : null;

  return {
    id: order.invoice_number || '-',
    vendor: resolveVendorName(order.vendor_id, vendorLabelMap, order.vendor_name) || '-',
    vendorType: order.vendor_category || 'Retailer',
    area: resolveAreaLabel(order.vendorarea, areaLabelMap),
    salesPoint: salesPointLabel,
    paymentMethod: order.payment_method || '-',
    date: longDate(order.invoice_date),
    createdDate: longDate(order.createdat),
    dueDate: longDate(order.due_date),
    deliveryDate: longDate(order.delivery_date || order.due_date),
    createdBy: order.createdbyname || '',
    orderType: order.order_type || 'Delivery',
    status: STATUS_LABELS[order.status] || 'Delivery Pending',
    items: transformedItems,
    financials: {
      taxable: parseFloat(order.taxable_amount || 0),
      nonTaxable: parseFloat(order.non_taxable_amount || 0),
      vat: parseFloat(order.vat_amount || 0),
      subtotal: parseFloat(order.invoice_amount || 0),
      total: parseFloat(order.total_amount || 0),
      ...orderDiscountFinancials(order)
    },
    amountReceived: parseFloat(order.amount_received || 0),
    paymentStatus: order.status || 'unpaid',
    _raw: order
  };
}

/**
 * Bulk Invoice Report: every Delivery/Cash Sales order whose invoice number
 * falls within [invoiceFrom, invoiceTo] (inclusive), each mapped to the same
 * orderDetails shape the real per-order Invoice PDF uses — the "same
 * invoices ... printed from Orders" this report is meant to reproduce.
 *
 * Invoice numbers carry a sales-point code (INV-MF-26-00035) while the
 * running number is shared across the business, so the range and the order
 * go by (year, running number) — see documentSequenceKey — not by comparing
 * whole strings, which grouped invoices by prefix letters instead. A From
 * after To is read as the same range reversed.
 *
 * startDate/endDate, salesPointIds and vendorIds are all optional, additive
 * filters on top of the invoice number range — every selected filter narrows
 * the result together, matching the rest of the form. Sales Point is a
 * multi-select checklist here (unlike the Management reports' single-select
 * dropdown), so an empty salesPointIds and an empty vendorIds both mean "no
 * filter", the same "nothing checked = show all" convention as Vendor.
 */
export async function fetchOrdersForBulkInvoiceReport(businessId, orderType, invoiceFrom, invoiceTo, startDate, endDate, salesPointIds, vendorIds) {
  try {
    const [from, to] =
      invoiceFrom && invoiceTo && compareDocumentNumbers(invoiceFrom, invoiceTo) > 0
        ? [invoiceTo, invoiceFrom]
        : [invoiceFrom, invoiceTo];

    const fetched = await fetchAllPages(() => {
      let query = supabase
        .from('orders')
        .select('*')
        .eq('businessid', businessId)
        .eq('order_type', orderType)
        .in('status', ['pending_payment', 'paid', 'partially_paid', 'delivery_pending', 'delivery_scheduled'])
        .order('_id', { ascending: true });

      if (startDate && endDate) {
        const { startDay, endDay } = calendarDayRange(startDate, endDate);
        query = query.gte('invoice_date', startDay).lte('invoice_date', endDay);
      }
      if (salesPointIds && salesPointIds.length > 0) {
        query = query.in('sales_point_id', salesPointIds);
      }
      if (vendorIds && vendorIds.length > 0) {
        query = query.in('vendor_id', vendorIds);
      }
      return query;
    });

    const orders = fetched
      .filter((order) => withinDocumentRange(order.invoice_number, from, to))
      .sort((a, b) => compareDocumentNumbers(a.invoice_number, b.invoice_number));
    if (orders.length === 0) return [];

    const [vendorLabelMap, areaLabelMap, salesPointLabelMap] = await Promise.all([
      fetchVendorLabelMap(businessId),
      fetchAreaLabelMap(businessId),
      fetchSalesPointLabelMap(businessId)
    ]);

    return orders.map((order) => buildOrderDetailsForInvoice(order, vendorLabelMap, areaLabelMap, salesPointLabelMap));
  } catch (error) {
    console.error('Error fetching orders for bulk invoice report:', error);
    throw error;
  }
}

/**
 * Bulk Purchase Order Report: every purchase order whose PO number falls
 * within [poFrom, poTo] (inclusive), transformed with the exact same
 * transformPOToUI() the single-PO print/detail view uses — Purchase Orders
 * have no vendor field (they're internal warehouse documents), so unlike
 * invoices there's no vendor grouping concept here.
 *
 * startDate/endDate is an optional additive filter on purchase_date, on top
 * of the PO number range, matching the rest of the form.
 */
export async function fetchPOsForBulkReport(businessId, poFrom, poTo, startDate, endDate) {
  try {
    // Same numeric range as the Bulk Invoice Report; the picker lists POs
    // newest first, so a From after To is read as the range reversed.
    const [from, to] =
      poFrom && poTo && compareDocumentNumbers(poFrom, poTo) > 0 ? [poTo, poFrom] : [poFrom, poTo];

    const fetched = await fetchAllPages(() => {
      let query = supabase
        .from('purchase_orders')
        .select('*')
        .eq('businessid', businessId)
        .order('_id', { ascending: true });
      if (startDate && endDate) {
        const { startDay, endDay } = calendarDayRange(startDate, endDate);
        query = query.gte('purchase_date', startDay).lte('purchase_date', endDay);
      }
      return query;
    });

    const pos = fetched
      .filter((po) => withinDocumentRange(po.purchase_order_number, from, to))
      .sort((a, b) => compareDocumentNumbers(a.purchase_order_number, b.purchase_order_number));
    if (pos.length === 0) return [];

    const vehicleLabelMap = await fetchVehicleLabelMap(businessId);
    return pos.map((po) => transformPOToUI(po, vehicleLabelMap));
  } catch (error) {
    console.error('Error fetching purchase orders for bulk report:', error);
    throw error;
  }
}

export function calculateTotals(data, reportType) {
  if (!data || data.length === 0) {
    return { amount: '0.00', vat: '0.00', total: '0.00' };
  }

  let totalAmount = 0;
  let totalVat = 0;
  let totalSum = 0;

  data.forEach(row => {
    if (reportType === 'sales') {
      totalAmount += parseFloat(row.amount || 0);
      totalVat += parseFloat(row.vat || 0);
      totalSum += parseFloat(row.total || 0);
    } else if (reportType === 'payments') {
      totalAmount += parseFloat(row.amount || 0);
    } else if (reportType === 'purchase') {
      totalAmount += parseFloat(row.amount || 0);
    } else if (reportType === 'vendors') {
      if (row.type === 'Invoice') {
        totalAmount += parseFloat(row.amount || 0);
      } else {
        totalAmount -= parseFloat(row.amount || 0);
      }
    }
  });

  if (reportType === 'sales') {
    return {
      amount: totalAmount.toFixed(2),
      vat: totalVat.toFixed(2),
      total: totalSum.toFixed(2)
    };
  }

  return {
    amount: totalAmount.toFixed(2),
    vat: '0.00',
    total: totalAmount.toFixed(2)
  };
}

/**
 * Stock Report: an item matrix (same shape/columns as
 * fetchManagementPurchaseReportData/fetchManagementSalesItemsReportData, via
 * the shared fetchItemMatrixCatalogColumns) with one row per chosen
 * warehouse (the ones checked, or every warehouse for "All Combined", which
 * the caller then sums into a single row). Every catalog
 * entry — items and Returnables alike — gets a column regardless of whether
 * it's stocked here, so the report also shows what's missing rather than
 * silently omitting it; unlike those two reports there's no Items checklist
 * to narrow the set.
 *
 * Each row's `values` are qty x the item's current purchase package price —
 * stock valued at cost, at today's prices.
 *
 * @param {{ id: string, label: string }[]} warehouses
 */
export async function fetchStockReportData(warehouses) {
  const [columns, stockMaps] = await Promise.all([
    fetchItemMatrixCatalogColumns(),
    Promise.all(warehouses.map((w) => fetchWarehouseStockMap(w.id)))
  ]);

  return {
    items: columns.map((col) => col.label),
    // Per item column: whether its catalog Apply VAT is on — feeds the
    // Taxed / Non-Taxed Items columns on the All Combined report.
    itemTaxed: columns.map((col) => col.applyVat),
    rows: warehouses.map((warehouse, i) => {
      const quantities = columns.map((col) => stockMaps[i][col.id] || 0);
      return {
        label: warehouse.label,
        quantities,
        values: quantities.map((qty, colIdx) => qty * columns[colIdx].price)
      };
    })
  };
}
