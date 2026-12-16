import { supabase } from "$lib/supabaseClient";
import { currentBusinessId, signedInUser } from "$lib/stores/globalStore";
import { getCurrentTimestampWithTimezone, formatTimeInTimezone, getTodayInBusinessTimezone, toBusinessDateOnly } from "$lib/utils/timezoneUtils";
import { uploadVendorAttachments } from "$lib/services/attachmentUploadService";
import { resolveReadUrls } from "$lib/services/attachmentReadService";
import { fetchAreaLabelMap, resolveAreaLabel } from "$lib/services/customOptionsService";
import { fetchActiveCreditLimitBoosts, resolveCreditLimit, toActiveBoostMap } from "$lib/services/creditLimitBoostService";
import { getUserProfile } from "./Adaptor/AuthService";
import { formatHistoryAmount } from "$lib/utils/GlobalUtilityFunction";
import { api } from "$lib/services/apiClient";

let cachedBusinessId = null;
let cachedUserData = null;

currentBusinessId.subscribe(id => {
  cachedBusinessId = id;
});

signedInUser.subscribe(async (user) => {
  if (!user) {
    cachedUserData = null;
    return;
  }

  cachedUserData = {
    id: user.id || null,
    email: user.email || null,
    fullName: null,
    name: null
  };

  try {
    const profile = await getUserProfile();
    if (profile) {
      cachedUserData = {
        id: user.id || profile.id || null,
        email: user.email || profile.email || null,
        fullName: profile.full_name || null,
        name: profile.display_name || null
      };
    }
  } catch (err) {
    console.error('Failed to load user profile for edit history:', err);
  }
});

// Seeds the first edit-history row for a newly created vendor. Matches the
// shape used for items/packagings in itemsService: same fields as a normal edit
// entry, but marked type: 'created' with no field changes — the drawer renders
// it as "<user> created on <date>".
function createVendorCreationHistoryEntry() {
  const userName = cachedUserData?.fullName ||
                   cachedUserData?.name ||
                   cachedUserData?.email ||
                   'Unknown User';

  return {
    id: `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
    user: userName,
    userId: cachedUserData?.id || null,
    type: 'created',
    date: new Date().toISOString(),
    changes: []
  };
}

function getOwnerMobileNumber(ownerMobileNumber) {
  return ownerMobileNumber || null; 
}

async function fetchDueInvoiceCounts(businessId) {
  try {
    const { data, error } = await supabase
      .from('orders')
      .select('vendor_id, status')
      .eq('businessid', businessId)
      .in('status', ['pending_payment', 'partially_paid']);

    if (error) {
      console.error('Error fetching due invoice counts:', error);
      return {};
    }

    // Group by vendor_id and count each status
    const counts = {};
    (data || []).forEach(order => {
      if (!order.vendor_id) return;

      if (!counts[order.vendor_id]) {
        counts[order.vendor_id] = { pendingPayment: 0, partiallyPaid: 0 };
      }

      if (order.status === 'pending_payment') {
        counts[order.vendor_id].pendingPayment += 1;
      } else if (order.status === 'partially_paid') {
        counts[order.vendor_id].partiallyPaid += 1;
      }
    });

    return counts;
  } catch (error) {
    console.error('Error in fetchDueInvoiceCounts:', error);
    return {};
  }
}

/**
 * Batched version of fetchVendorInvoiceSummary's overdue calculation, across
 * every vendor for the business in one query — used by the vendor list, where
 * fetching each vendor's summary individually would mean one query per row.
 *
 * An invoice (order) is overdue when its remaining balance (total_amount -
 * amount_received) is still positive and its due_date has passed; a partially
 * paid invoice only contributes its remaining balance, not the full total.
 *
 * @returns {Promise<{ [vendorId: string]: number }>}
 */
export async function fetchOverdueAmountsByVendor(businessId) {
  try {
    const { data, error } = await supabase
      .from('orders')
      .select('vendor_id, total_amount, amount_received, due_date')
      .eq('businessid', businessId)
      .in('status', ['pending_payment', 'partially_paid']);

    if (error) {
      console.error('Error fetching overdue amounts by vendor:', error);
      return {};
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const overdueByVendor = {};
    (data || []).forEach(order => {
      if (!order.vendor_id || !order.due_date) return;

      const dueDate = new Date(order.due_date);
      dueDate.setHours(0, 0, 0, 0);
      if (dueDate >= today) return;

      const remaining = (parseFloat(order.total_amount) || 0) - (parseFloat(order.amount_received) || 0);
      if (remaining <= 0) return;

      overdueByVendor[order.vendor_id] = (overdueByVendor[order.vendor_id] || 0) + remaining;
    });

    Object.keys(overdueByVendor).forEach(vendorId => {
      overdueByVendor[vendorId] = Math.round(overdueByVendor[vendorId] * 100) / 100;
    });

    return overdueByVendor;
  } catch (error) {
    console.error('Error in fetchOverdueAmountsByVendor:', error);
    return {};
  }
}

/**
 * Active vendors for a picker, assembled server-side in one request:
 * { vendors, invoiceCounts, overdueAmounts, boosts }. Overdue is judged against
 * the business's calendar day, like the invoices' due status.
 */
export function fetchVendorOptions(businessId) {
  return api.vendor.options({ businessId, today: toBusinessDateOnly(getTodayInBusinessTimezone()) });
}

/**
 * Build a { vendorId: { name, category, area } } map from internal_vendors so callers
 * can resolve vendor details by vendor_id instead of relying on denormalized columns.
 * `area` is the resolved area label (not the stored id).
 */
export async function fetchVendorLabelMap(businessId) {
  if (!businessId) return {};

  try {
    const [{ data, error }, areaLabelMap] = await Promise.all([
      supabase
        .from("internal_vendors")
        .select("_id, vendorname, category, vendorarea")
        .eq("businessid", businessId),
      fetchAreaLabelMap(businessId)
    ]);

    if (error) throw error;

    const map = {};
    (data || []).forEach((vendor) => {
      map[vendor._id] = {
        name: vendor.vendorname,
        category: vendor.category,
        area: resolveAreaLabel(vendor.vendorarea, areaLabelMap)
      };
    });
    return map;
  } catch (error) {
    console.error("Error in fetchVendorLabelMap:", error);
    return {};
  }
}

const CREDIT_LIMIT_VENDORS_PAGE_SIZE = 1000;

/**
 * Active vendors with only what the Temporary Credit Limit vendor picker
 * shows: [{ id, name, area, creditLimit }], sorted by name. Paged, since a
 * select returns at most 1000 rows. Throws on failure so the caller can say so.
 */
export async function fetchVendorCreditLimits(businessId) {
  if (!businessId) return [];

  const fetchVendorPages = async () => {
    const rows = [];
    for (let from = 0; ; from += CREDIT_LIMIT_VENDORS_PAGE_SIZE) {
      const { data, error } = await supabase
        .from("internal_vendors")
        .select("_id, vendorname, vendorarea, credit_limit, vendor_group_id")
        .eq("businessid", businessId)
        .eq("isactive", true)
        .order("vendorname", { ascending: true })
        .range(from, from + CREDIT_LIMIT_VENDORS_PAGE_SIZE - 1);
      if (error) throw error;
      rows.push(...(data || []));
      if (!data || data.length < CREDIT_LIMIT_VENDORS_PAGE_SIZE) return rows;
    }
  };

  const [rows, areaLabelMap] = await Promise.all([
    fetchVendorPages(),
    fetchAreaLabelMap(businessId)
  ]);

  return rows.map((vendor) => ({
    id: vendor._id,
    name: vendor.vendorname,
    area: resolveAreaLabel(vendor.vendorarea, areaLabelMap),
    creditLimit: parseFloat(vendor.credit_limit) || 0,
    groupId: vendor.vendor_group_id ?? null
  }));
}

export function resolveVendorName(vendorId, vendorLabelMap = {}, fallback = "") {
  return vendorLabelMap[vendorId]?.name || fallback;
}

export function resolveVendorCategory(vendorId, vendorLabelMap = {}, fallback = "") {
  return vendorLabelMap[vendorId]?.category || fallback;
}

export function resolveVendorArea(vendorId, vendorLabelMap = {}, fallback = "") {
  return vendorLabelMap[vendorId]?.area || fallback;
}

// Adds displayUrl (a presigned R2 URL) to each attachment across every vendor
// passed in, alongside the untouched url (the durable stored key) — resolved
// in one batched call covering the whole list, so opening a vendor's detail
// drawer (which reuses this already-fetched row, not a fresh fetch) renders
// attachments immediately instead of flashing empty while each key resolves.
// url must stay the raw key — the edit form round-trips it back on save (see
// uploadVendorAttachments' isExisting branch).
async function withResolvedVendorAttachmentUrls(vendors) {
  const allKeys = vendors.flatMap(v => (v.attachments || []).map(a => a.url)).filter(Boolean);
  if (allKeys.length === 0) return vendors;

  try {
    const urls = await resolveReadUrls(allKeys);
    const withDisplayUrls = (list) =>
      (list || []).map(a => (a.url && urls[a.url] ? { ...a, displayUrl: urls[a.url] } : a));

    // transformDBVendorToUI builds _raw.attachments as a separate copy of the
    // same array, not a shared reference, so both copies need patching or
    // smartVendorDetailsDrawer (which reads _raw.attachments first) would
    // still see un-resolved keys.
    return vendors.map(vendor => ({
      ...vendor,
      attachments: withDisplayUrls(vendor.attachments),
      _raw: vendor._raw ? { ...vendor._raw, attachments: withDisplayUrls(vendor._raw.attachments) } : vendor._raw
    }));
  } catch (error) {
    console.error('Failed to resolve vendor attachment URLs:', error);
    return vendors;
  }
}

export async function fetchVendors() {
  if (!cachedBusinessId) {
    return [];
  }

  try {
    // None of these six depend on each other's results — every one is keyed
    // only by businessid — so they run in parallel rather than paying six
    // sequential round trips to the DB.
    const [
      { data: vendors, error: vendorsError },
      { data: owners, error: ownersError },
      invoiceCounts,
      overdueAmounts,
      areaLabelMap,
      creditLimitBoosts
    ] = await Promise.all([
      supabase
        .from("internal_vendors")
        .select("*")
        .eq("businessid", cachedBusinessId)
        .eq("isactive", true)
        .order("createdat", { ascending: false }),
      supabase
        .from("owners")
        .select("*")
        .eq("businessid", cachedBusinessId),
      fetchDueInvoiceCounts(cachedBusinessId),
      fetchOverdueAmountsByVendor(cachedBusinessId),
      fetchAreaLabelMap(cachedBusinessId),
      fetchActiveCreditLimitBoosts(cachedBusinessId)
    ]);

    if (vendorsError) {
      console.error("Error fetching vendors:", vendorsError);
      return [];
    }

    if (ownersError) {
      console.error("Error fetching owners:", ownersError);
    }

    const transformed = vendors.map(vendor => {
      const ownerData = owners?.find(o => o.vendor_id === vendor._id);
      const vendorCounts = invoiceCounts[vendor._id] || { pendingPayment: 0, partiallyPaid: 0 };
      const vendorOverdueAmount = overdueAmounts[vendor._id] || 0;
      return transformDBVendorToUI(vendor, ownerData, vendorCounts, areaLabelMap, vendorOverdueAmount, creditLimitBoosts[vendor._id]);
    }) || [];

    return withResolvedVendorAttachmentUrls(transformed);
  } catch (error) {
    console.error("Error in fetchVendors:", error);
    return [];
  }
}


/**
 * Just the vendor's saved Address (internal_vendors.vendoraddress), for the
 * invoice's "Billed To" line. '' when unset or the lookup fails — the invoice
 * then falls back to the vendor's area.
 */
export async function fetchVendorAddress(vendorId) {
  if (!cachedBusinessId || !vendorId) return '';

  try {
    const { data, error } = await supabase
      .from("internal_vendors")
      .select("vendoraddress")
      .eq("_id", vendorId)
      .eq("businessid", cachedBusinessId)
      .maybeSingle();

    if (error) throw error;
    return data?.vendoraddress?.trim() || '';
  } catch (error) {
    console.error("Error fetching vendor address:", error);
    return '';
  }
}

export async function createVendor(vendorData) {
  if (!cachedBusinessId) {
    return null;
  }

  try {
    // No timestamp here: the insert it used to feed now happens server-side,
    // which stamps its own.
    const ownerMobileForTable = getOwnerMobileNumber(
      vendorData.ownerMobileNumber,
      vendorData.ordersMobileNumber
    );

    // Process attachments
    let attachments = [];
    if (vendorData.attachments && vendorData.attachments.length > 0) {
      try {
        console.log('📁 Processing vendor attachments...');
        attachments = await uploadVendorAttachments(vendorData.attachments);
        console.log(`Uploaded ${attachments.length} attachments`);
      } catch (uploadError) {
        console.error('⚠️ Attachment upload failed, continuing without attachments:', uploadError);
      }
    }

    // Server-side, in one transaction: inserts the vendor and posts any opening
    // balance to the vendor ledger. amountpending is derived from that ledger,
    // never written here — see /api/vendor/create.
    const result = await api.vendor.create({
      businessId: cachedBusinessId,
      vendor: {
        vendorName: vendorData.vendorName,
        category: vendorData.category,
        subCategory: vendorData.subCategory,
        vendorArea: vendorData.vendorArea,
        vendorAddress: vendorData.vendorAddress,
        ownerName: vendorData.ownerName || null,
        ownerMobileNumber: ownerMobileForTable,
        email: vendorData.email || null,
        tin: vendorData.tin || null,
        licenseNumber: vendorData.licenseNumber || null,
        ordersMobileNumber: vendorData.ordersMobileNumber,
        openingBalance: vendorData.openingBalance ?? '',
        creditPeriod: vendorData.creditPeriod || '14',
        creditLimit: vendorData.creditLimit ?? '0',
        attachments: attachments.length > 0 ? JSON.stringify(attachments) : '[]',
        recordedByUserId: cachedUserData?.id || null,
        recordedByName: cachedUserData?.fullName || cachedUserData?.name || cachedUserData?.email || null
      },
      owner: vendorData.ownerName?.trim()
        ? {
            ownerName: vendorData.ownerName,
            ownerMobileNumber: ownerMobileForTable,
            ordersMobileNumber: vendorData.ordersMobileNumber,
            email: vendorData.email || null
          }
        : null,
      editHistoryEntry: createVendorCreationHistoryEntry()
    });

    const createdVendor = result?.vendor;
    if (!createdVendor) return null;

    const areaLabelMap = await fetchAreaLabelMap(cachedBusinessId);
    return transformDBVendorToUI(createdVendor, result.owner || null, { pendingPayment: 0, partiallyPaid: 0 }, areaLabelMap);
  } catch (error) {
    console.error("Error in createVendor:", error);
    return null;
  }
}

/**
 * Update vendor and owner details
 */
export async function updateVendor(vendorId, updates) {
  if (!cachedBusinessId || !vendorId) {
    return null;
  }

  try {
    const ownerMobileForTable = getOwnerMobileNumber(
      updates.ownerMobileNumber,
      updates.ordersMobileNumber
    );

    // Process attachments
    // An empty list is a real edit (every attachment removed), not "unchanged".
    let attachmentUpdates = undefined;
    if (Array.isArray(updates.attachments) && updates.attachments.length === 0) {
      attachmentUpdates = JSON.stringify([]);
    } else if (updates.attachments && updates.attachments.length > 0) {
      try {
        const attachments = await uploadVendorAttachments(updates.attachments);
        attachmentUpdates = JSON.stringify(attachments);
      } catch (uploadError) {
        console.error('⚠️ Attachment upload failed, continuing without updating attachments:', uploadError);
      }
    }

    // Server-side, in one transaction. A changed balance becomes a
    // manual_adjustment ledger entry for the difference — with a note naming the
    // movement — rather than an untraceable overwrite of amountpending. The
    // edit-history entry is diffed there too, against the row being updated,
    // and the response carries any credit limit boost running today. The area
    // labels are cached, so they load alongside.
    const [result, areaLabelMap] = await Promise.all([api.vendor.update({
      businessId: cachedBusinessId,
      vendorId,
      updates: {
        vendorName: updates.vendorName,
        category: updates.category,
        subCategory: updates.subCategory,
        vendorArea: updates.vendorArea,
        vendorAddress: updates.vendorAddress,
        ownerName: updates.ownerName || null,
        ownerMobileNumber: ownerMobileForTable,
        email: updates.email || null,
        tin: updates.tin || null,
        licenseNumber: updates.licenseNumber || null,
        ordersMobileNumber: updates.ordersMobileNumber,
        creditPeriod: updates.creditPeriod || '14',
        creditLimit: updates.creditLimit,
        attachments: attachmentUpdates,
        remarks: updates.remarks || null,
        recordedByUserId: cachedUserData?.id || null,
        recordedByName: cachedUserData?.fullName || cachedUserData?.name || cachedUserData?.email || null
      },
      owner: updates.ownerName?.trim()
        ? {
            ownerName: updates.ownerName,
            ownerMobileNumber: ownerMobileForTable,
            ordersMobileNumber: updates.ordersMobileNumber,
            email: updates.email || null
          }
        : null
    }), fetchAreaLabelMap(cachedBusinessId)]);

    const updatedVendor = result?.vendor;
    if (!updatedVendor) return null;

    // An edit replaces the vendor's row in the list, so it must keep any boost
    // running today rather than snapping back to the stored limit.
    const boost = toActiveBoostMap(result.boosts)[vendorId];
    return transformDBVendorToUI(updatedVendor, result.owner || null, { pendingPayment: 0, partiallyPaid: 0 }, areaLabelMap, 0, boost);
  } catch (error) {
    console.error("Error in updateVendor:", error);
    return null;
  }
}

/**
 * Soft delete vendor (mark as inactive)
 */
export async function deleteVendor(vendorId) {
  if (!cachedBusinessId || !vendorId) {
    return false;
  }

  try {
    const tzInfo = getCurrentTimestampWithTimezone();

    const { error } = await supabase
      .from("internal_vendors")
      .update({
        isactive: false,
        updatedat: tzInfo.utcIso
      })
      .eq("_id", vendorId)
      .eq("businessid", cachedBusinessId);

    if (error) {
      console.error("Error deleting vendor:", error);
      return false;
    }

    return true;
  } catch (error) {
    console.error("Error in deleteVendor:", error);
    return false;
  }
}

/**
 * Check if vendor name already exists
 */
export async function checkVendorNameExists(vendorName, excludeVendorId = null) {
  if (!cachedBusinessId) {
    return false;
  }

  try {
    let query = supabase
      .from("internal_vendors")
      .select("_id", { count: "exact", head: true })
      .eq("businessid", cachedBusinessId)
      .eq("isactive", true)
      // Escape LIKE wildcards: "Shop_1" must not match "Shop11".
      .ilike("vendorname", vendorName.replace(/[\\%_]/g, "\\$&"));

    if (excludeVendorId) {
      query = query.neq("_id", excludeVendorId);
    }

    const { count, error } = await query;

    if (error) {
      console.error("Error checking vendor name:", error);
      return false;
    }

    return count > 0;
  } catch (error) {
    console.error("Error in checkVendorNameExists:", error);
    return false;
  }
}


export async function fetchVendorInvoiceSummary(vendorId) {
  if (!cachedBusinessId || !vendorId) {
    return { totalInvoices: 0, overdueAmount: 0, dueAmount: 0, pendingPaymentCount: 0, partiallyPaidCount: 0 };
  }

  try {
    const { data: orders, error } = await supabase
      .from('orders')
      .select('_id, total_amount, amount_received, due_date, status')
      .eq('businessid', cachedBusinessId)
      .eq('vendor_id', vendorId)
      .in('status', ['pending_payment', 'partially_paid']);

    if (error) {
      console.error('Error fetching vendor invoice summary:', error);
      return { totalInvoices: 0, overdueAmount: 0, dueAmount: 0, pendingPaymentCount: 0, partiallyPaidCount: 0 };
    }

    if (!orders || orders.length === 0) {
      return { totalInvoices: 0, overdueAmount: 0, dueAmount: 0, pendingPaymentCount: 0, partiallyPaidCount: 0 };
    }

    // Today at midnight for date comparison
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    let overdueAmount = 0;
    let dueAmount = 0;
    let pendingPaymentCount = 0;
    let partiallyPaidCount = 0;

    orders.forEach(order => {
      const totalAmount = parseFloat(order.total_amount) || 0;
      const amountReceived = parseFloat(order.amount_received) || 0;
      const remaining = totalAmount - amountReceived;

      if (remaining <= 0) return;

      // Count by status
      if (order.status === 'pending_payment') {
        pendingPaymentCount++;
      } else if (order.status === 'partially_paid') {
        partiallyPaidCount++;
      }

      // Classify as overdue or due based on due_date
      if (order.due_date) {
        const dueDate = new Date(order.due_date);
        dueDate.setHours(0, 0, 0, 0);

        if (dueDate < today) {
          // Past due date → Overdue
          overdueAmount += remaining;
        } else {
          // Today or future → Due
          dueAmount += remaining;
        }
      } else {
        // No due date set → treat as Due
        dueAmount += remaining;
      }
    });

    return {
      totalInvoices: orders.length,
      overdueAmount: Math.round(overdueAmount * 100) / 100,
      dueAmount: Math.round(dueAmount * 100) / 100,
      pendingPaymentCount,
      partiallyPaidCount
    };
  } catch (error) {
    console.error('Error in fetchVendorInvoiceSummary:', error);
    return { totalInvoices: 0, overdueAmount: 0, dueAmount: 0, pendingPaymentCount: 0, partiallyPaidCount: 0 };
  }
}

/**
 * An orders row (as Supabase returns it) shaped for an invoice list: the
 * vendor invoices table and the invoice drawer it opens. Shared by the
 * vendor's invoices page and the dashboard's aging invoice list.
 *
 * @param {Object} order
 * @param {Record<string, string>} areaLabelMap from fetchAreaLabelMap
 */
export function toInvoiceRow(order, areaLabelMap = {}) {
  const totalAmount = parseFloat(order.total_amount) || 0;
  const amountReceived = parseFloat(order.amount_received) || 0;
  const remainingAmount = Math.round((totalAmount - amountReceived) * 100) / 100;

  return {
    id: order._id,
    invoiceNumber: order.invoice_number,
    invoiceDate: order.invoice_date,
    dueDate: order.due_date,
    totalAmount,
    amountReceived,
    remainingAmount,
    invoiceAmount: parseFloat(order.invoice_amount) || 0,
    vatAmount: parseFloat(order.vat_amount) || 0,
    // Needed by the payment summary card; without them the invoice drawer
    // renders a zero taxable base next to a real VAT figure.
    taxableAmount: parseFloat(order.taxable_amount) || 0,
    nonTaxableAmount: parseFloat(order.non_taxable_amount) || 0,
    status: order.status,
    paymentMethod: order.payment_method,
    orderType: order.order_type,
    items: order.items ? (typeof order.items === 'string' ? JSON.parse(order.items) : order.items) : [],
    createdAt: order.createdat,
    paymentCompletedAt: order.payment_completed_at,
    vendorName: order.vendor_name || '',
    vendorCategory: order.vendor_category || '',
    vendorArea: resolveAreaLabel(order.vendorarea, areaLabelMap),
    createdByName: order.createdbyname || '',
    createdByRole: order.createdby_role || '',
    referenceNumber: order.reference_number || null,
    orderHistory: order.orderhistory || [],
    _raw: order
  };
}

// The invoice date column's subtext for an overdue invoice.
export function overdueLabel(daysOverdue) {
  return daysOverdue === 1 ? 'Overdue since 1 day' : `Overdue since ${daysOverdue} days`;
}

// The subtext for an invoice not yet due: daysToDue is 0 for today, null with
// no due date.
export function dueLabel(daysToDue) {
  if (daysToDue === null) return 'No due date';
  if (daysToDue === 0) return 'Due today';
  if (daysToDue === 1) return 'Due tomorrow';
  return `Due in ${daysToDue} days`;
}

export async function fetchVendorInvoices(vendorId) {
  if (!cachedBusinessId || !vendorId) {
    return { overdue: [], due: [], paid: [] };
  }

  try {
    const { data: orders, error } = await supabase
      .from('orders')
      .select('*')
      .eq('businessid', cachedBusinessId)
      .eq('vendor_id', vendorId)
      .order('createdat', { ascending: false });

    if (error) {
      console.error('Error fetching vendor invoices:', error);
      return { overdue: [], due: [], paid: [] };
    }

    if (!orders || orders.length === 0) {
      return { overdue: [], due: [], paid: [] };
    }

    const areaLabelMap = await fetchAreaLabelMap(cachedBusinessId);

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const overdue = [];
    const due = [];
    const paid = [];

    orders.forEach(order => {
      const invoice = toInvoiceRow(order, areaLabelMap);

      // Paid orders
      if (order.status === 'paid') {
        // Fallback: payment_completed_at for deliveries, createdat for cash sales
        const rawDate = order.payment_completed_at || order.createdat;

        invoice.paidDate = new Date(
          new Date(rawDate.replace(' ', 'T') + (rawDate.includes('+') ? '' : 'Z')).getTime()
          + (order.timezone_offset ?? 330) * 60 * 1000
        ).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });

        invoice.paidTime = formatTimeInTimezone(rawDate, order.timezone_offset, 'time');

        paid.push(invoice);
        return;
      }

      // Skip statuses that aren't payment-related
      if (order.status !== 'pending_payment' && order.status !== 'partially_paid') {
        return;
      }

      // Classify as overdue or due
      if (order.due_date) {
        const dueDate = new Date(order.due_date);
        dueDate.setHours(0, 0, 0, 0);

        const diffTime = dueDate.getTime() - today.getTime();
        const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24));

        if (diffDays < 0) {
          // Overdue
          invoice.daysOverdue = Math.abs(diffDays);
          invoice.overdueLabel = overdueLabel(invoice.daysOverdue);
          overdue.push(invoice);
        } else {
          // Due (today or future)
          invoice.daysToDue = diffDays;
          invoice.dueLabel = dueLabel(diffDays);
          due.push(invoice);
        }
      } else {
        // No due date → treat as due with no specific timeline
        invoice.daysToDue = null;
        invoice.dueLabel = dueLabel(null);
        due.push(invoice);
      }
    });

    // Sort overdue by most overdue first
    overdue.sort((a, b) => b.daysOverdue - a.daysOverdue);
    // Sort due by soonest first
    due.sort((a, b) => (a.daysToDue ?? 9999) - (b.daysToDue ?? 9999));

    return { overdue, due, paid };
  } catch (error) {
    console.error('Error in fetchVendorInvoices:', error);
    return { overdue: [], due: [], paid: [] };
  }
}


// `creditLimitBoost` is the vendor's boost today (fetchActiveCreditLimitBoosts),
// or null. It sets the displayed creditLimit; _raw.creditLimit stays the stored
// limit, which is what the edit form loads.
function transformDBVendorToUI(dbVendor, dbOwner = null, invoiceCounts = { pendingPayment: 0, partiallyPaid: 0 }, areaLabelMap = {}, overdueAmount = 0, creditLimitBoost = null) {
  const categoryLabel = isFormattedLabel(dbVendor.category)
    ? dbVendor.category
    : getCategoryLabel(dbVendor.category);

  const subCategoryLabel = isFormattedLabel(dbVendor.subcategory)
    ? dbVendor.subcategory
    : getSubCategoryLabel(dbVendor.subcategory);

  const areaLabel = resolveAreaLabel(dbVendor.vendorarea, areaLabelMap);

  let editHistory = [];

  if (dbVendor.edithistory && Array.isArray(dbVendor.edithistory)) {
    const currentYearFallback = new Date().getFullYear();
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

    const parsedHistory = dbVendor.edithistory.map(entry => {
      let dateObj;
      let rawStr = entry.date || '';

      if (!rawStr.includes('T') && !rawStr.includes('-')) {
        dateObj = new Date(rawStr.includes(',') ? rawStr : `${rawStr}, ${currentYearFallback}`);
      } else {
        dateObj = new Date(rawStr);
      }

      let isValid = !isNaN(dateObj.getTime());

      return {
        ...entry,
        timestamp: isValid ? dateObj.getTime() : 0,
        parsedYear: isValid ? dateObj.getFullYear() : currentYearFallback,
        monthDay: isValid ? `${monthNames[dateObj.getMonth()]} ${String(dateObj.getDate()).padStart(2, '0')}` : rawStr
      };
    });

    parsedHistory.sort((a, b) => a.timestamp - b.timestamp);
    editHistory = parsedHistory.map((item, index, array) => {
      let showYear = false;

      if (index === 0) {
        showYear = true;
      } else if (item.parsedYear !== array[index - 1].parsedYear) {
        showYear = true;
      }

      return {
        id: item.id,
        user: item.user,
        userId: item.userId,
        // 'created' marks the vendor creation entry so the drawer can render it
        // with the "created on" label instead of "edited on".
        type: item.type || null,
        date: showYear ? `${item.monthDay}, ${item.parsedYear}` : item.monthDay,
        rawDate: item.date,
        changes: (item.changes || []).map(change => ({
          ...change,
          from: formatHistoryAmount(change.from),
          to: formatHistoryAmount(change.to)
        })),
        remarks: item.remarks
      };
    });
  }

  let attachments = [];
  if (dbVendor.attachments) {
    try {
      attachments =
        typeof dbVendor.attachments === 'string'
          ? JSON.parse(dbVendor.attachments)
          : dbVendor.attachments;
    } catch (error) {
      console.error('Error parsing vendor attachments:', error);
    }
  }

  return {
    id: dbVendor._id,
    vendorName: dbVendor.vendorname,
    name: dbVendor.vendorname,
    category: dbVendor.category,
    categoryLabel: categoryLabel,
    subCategory: dbVendor.subcategory,
    subCategoryLabel: subCategoryLabel,
    vendorArea: dbVendor.vendorarea,
    areaLabel: areaLabel,
    area: areaLabel,
    vendorAddress: dbVendor.vendoraddress,
    ownerName: dbVendor.ownername,
    mobileNumber: dbVendor.mobilenumber,
    email: dbVendor.email,
    ownerMobileNumber: dbOwner?.owner_mobile_number || dbVendor.mobilenumber,
    ownerEmail: dbOwner?.email || dbVendor.email,
    tin: dbVendor.tin,
    licenseNumber: dbVendor.license_number,
    ordersMobileNumber: dbVendor.orders_mobile_number,
    amountPending: dbVendor.amountpending || 0.00,
    openingBalance: dbVendor.amountpending || 0.00,
    amountOverdue: overdueAmount || 0,
    creditPeriod: dbVendor.credit_period ?? '14',
    // creditLimit, originalCreditLimit, isCreditLimitBoosted, creditLimitBoostPercentage
    ...resolveCreditLimit(dbVendor.credit_limit, creditLimitBoost),
    dueInvoices: dbVendor.dueinvoices || 0,
    pendingPaymentCount: invoiceCounts.pendingPayment || 0,
    partiallyPaidCount: invoiceCounts.partiallyPaid || 0,
    isActive: dbVendor.isactive,
    editHistory: editHistory,

    attachments: attachments,
    createdAt: new Date(dbVendor.createdat).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    }),
    // Raw timestamp kept alongside the formatted createdAt so the details drawer
    // can build a "created on" history row for vendors that predate history seeding.
    createdAtRaw: dbVendor.createdat || null,
    _raw: {
      vendorName: dbVendor.vendorname,
      category: dbVendor.category,
      subCategory: dbVendor.subcategory,
      vendorArea: dbVendor.vendorarea,
      vendorAddress: dbVendor.vendoraddress,
      ownerName: dbVendor.ownername,
      mobileNumber: dbVendor.mobilenumber,
      email: dbVendor.email,
      tin: dbVendor.tin,
      licenseNumber: dbVendor.license_number,
      ordersMobileNumber: dbVendor.orders_mobile_number,
      ownerMobileNumber: dbOwner?.owner_mobile_number || dbVendor.mobilenumber,
      ownerEmail: dbOwner?.email || dbVendor.email,
      openingBalance: dbVendor.amountpending || 0.00,
      creditPeriod: dbVendor.credit_period ?? '14',
      creditLimit: dbVendor.credit_limit || '0',
      attachments: attachments
    }
  };
}

function isFormattedLabel(value) {
  if (!value) return false;
  return value.includes(' ') || /^[A-Z]/.test(value);
}

function getCategoryLabel(value) {
  const categories = {
    'retailer': 'Retailer',
    'wholesaler': 'Wholesaler',
    'hospitality': 'Hospitality',
    'other': 'Other'
  };
  return categories[value] || value;
}

function getSubCategoryLabel(value) {
  const subCategories = {
    'grocery-store': 'Grocery Store',
    'supermarket': 'Supermarket',
    'hotel': 'Hotel',
    'restaurant': 'Restaurant',
    'takeaway': 'Takeaway',
    'cafe': 'Cafe',
    'wholesaler': 'Wholesaler',
    'others': 'Other',
    'other': 'Other'
  };
  return subCategories[value] || value;
}
