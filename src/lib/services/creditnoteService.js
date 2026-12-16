import { supabase } from '$lib/supabaseClient';
import { formatTimeInTimezone, formatDateInTimezone } from '$lib/utils/timezoneUtils';
import { fetchAreaLabelMap, resolveAreaLabel, fetchVehicleLabelMap, resolveVehicleLabel, fetchWarehouseLabelMap, resolveWarehouseLabel } from '$lib/services/customOptionsService';
import { fetchVendorLabelMap, resolveVendorName, resolveVendorCategory } from '$lib/services/vendorService';
import { api } from '$lib/services/apiClient';
import { CREDIT_NOTE_STATUS, CREDIT_NOTE_REFUND_TYPE_DEFAULT } from '$lib/utils/constants';
import { orderDiscountFinancials } from '$lib/utils/invoiceSummary.js';


export async function createCreditNote(payload) {
  try {
    const result = await api.creditnote.create(payload);

    // Hydrate the raw rows into the same UI shape fetchCreditNotes returns, so
    // the caller's table row / open detail view carry resolved vehicle,
    // warehouse, area and date values instead of raw ids.
    const records = await hydrateCreditNoteRecords(result.records || [], payload?.businessId);
    return { records, collection: result.collection || null };
  } catch (error) {
    console.error('Error in createCreditNote:', error);
    throw error;
  }
}

/**
 * Resolve raw credit_notes rows (as returned by the create / update endpoints)
 * into the label-resolved UI shape produced by fetchCreditNotes.
 */
export async function hydrateCreditNoteRecords(records, businessId) {
  const rows = (Array.isArray(records) ? records : [records]).filter(Boolean);
  if (rows.length === 0 || !businessId) return [];
  const [areaLabelMap, vehicleLabelMap, vendorLabelMap, warehouseLabelMap] = await Promise.all([
    fetchAreaLabelMap(businessId),
    fetchVehicleLabelMap(businessId),
    fetchVendorLabelMap(businessId),
    fetchWarehouseLabelMap(businessId)
  ]);
  return rows.map((cn) =>
    transformCreditNoteToUI(cn, areaLabelMap, vehicleLabelMap, vendorLabelMap, warehouseLabelMap)
  );
}

/**
 * Delete a credit note and REVERSE all side effects:
 * - Subtract total_amount from vendor's amountpending (debit back)
 * - For Additional Item returns: subtract quantities from items' availabletoorder
 * - For Crate Collection: subtract vendor amount from their amountpending
 */
export async function deleteCreditNote(creditNoteId, businessId, reason = null, user = {}) {
  try {
    if (!creditNoteId || !businessId) return false;

    // Server-side, single transaction: reverses vendor balance + item stock and
    // deletes the record atomically. See /api/creditnote/delete.
    await api.creditnote.delete({
      creditNoteId,
      businessId,
      reason,
      cancelledByUserId: user.userId || null,
      cancelledByName: user.userName || null
    });
    return true;
  } catch (error) {
    console.error('Error in deleteCreditNote:', error);
    return false;
  }
}

// Retracts a crate collection and every vendor row in it, server-side in one
// transaction.
export async function deleteCrateCollection(crateCollectionId, businessId, reason = null, user = {}) {
  try {
    if (!crateCollectionId || !businessId) return false;
    await api.creditnote.delete({
      crateCollectionId,
      businessId,
      reason,
      cancelledByUserId: user.userId || null,
      cancelledByName: user.userName || null
    });
    return true;
  } catch (error) {
    console.error('Error in deleteCrateCollection:', error);
    return false;
  }
}

// Saves an edited crate collection (header plus its full vendor list); the
// server reconciles vendor rows in one transaction. The caller refetches.
export async function updateCrateCollection(crateCollectionId, businessId, payload) {
  const result = await api.creditnote.update({ crateCollectionId, businessId, payload });
  return { _dbId: result.collection?._id || crateCollectionId, creditNoteType: 'Crate Collection' };
}

/**
 * Update an existing credit note
 * 1. Reverse old side effects (old amountpending, old item stock)
 * 2. Update the DB record
 * 3. Apply new side effects (new amountpending, new item stock)
 */
export async function updateCreditNote(creditNoteId, businessId, payload) {
  try {
    if (!creditNoteId || !businessId) throw new Error('Credit note ID and business ID required');

    // Server-side, single transaction: reverses old side effects, updates the
    // record, and applies new side effects atomically. See /api/creditnote/update.
    const result = await api.creditnote.update({ creditNoteId, businessId, payload });

    const [hydrated] = await hydrateCreditNoteRecords(result.record || null, businessId);
    return hydrated || null;
  } catch (error) {
    console.error('Error in updateCreditNote:', error);
    throw error;
  }
}

export async function fetchCreditNotes(businessId) {
  try {
    if (!businessId) return [];
    const { data, error } = await supabase
      .from('credit_notes')
      .select('*')
      .eq('businessid', businessId)
      // A cancelled note stays in the list, greyed and pilled 'Cancelled', so a
      // deletion is visible rather than silently removing the document. Only
      // superseded notes are hidden: those are an edit's internal artifact (the
      // pre-edit version), never something the user retracted deliberately.
      .neq('status', CREDIT_NOTE_STATUS.SUPERSEDED)
      .order('createdat', { ascending: false });
    if (error) throw error;
    const [areaLabelMap, vehicleLabelMap, vendorLabelMap, warehouseLabelMap] = await Promise.all([
      fetchAreaLabelMap(businessId),
      fetchVehicleLabelMap(businessId),
      fetchVendorLabelMap(businessId),
      fetchWarehouseLabelMap(businessId)
    ]);
    return (data || []).map(cn => transformCreditNoteToUI(cn, areaLabelMap, vehicleLabelMap, vendorLabelMap, warehouseLabelMap));
  } catch (error) {
    console.error('Error in fetchCreditNotes:', error);
    return [];
  }
}

const CRATE_COUNT_FIELDS = [
  'emptyCratesDeposit',
  'emptyCratesReturn',
  'fullCratesStandardReturn',
  'fullCratesArrangedReturn'
];

export async function fetchCrateCollections(businessId) {
  try {
    if (!businessId) return [];
    const { data, error } = await supabase
      .from('crate_collections')
      .select('*, credit_notes(*)')
      .eq('businessid', businessId)
      .order('createdat', { ascending: false });
    if (error) throw error;
    const [areaLabelMap, vehicleLabelMap, vendorLabelMap, warehouseLabelMap] = await Promise.all([
      fetchAreaLabelMap(businessId),
      fetchVehicleLabelMap(businessId),
      fetchVendorLabelMap(businessId),
      fetchWarehouseLabelMap(businessId)
    ]);
    return (data || []).map((cc) => {
      // A live collection hides vendors removed from it; a cancelled one keeps
      // them all, since cancelling it cancels every vendor row.
      const isCancelled = cc.status === CREDIT_NOTE_STATUS.CANCELLED;
      const vendors = (cc.credit_notes || [])
        .filter((cn) => cn.status !== CREDIT_NOTE_STATUS.SUPERSEDED)
        .filter((cn) => isCancelled || cn.status !== CREDIT_NOTE_STATUS.CANCELLED)
        .map((cn) => transformCreditNoteToUI(cn, areaLabelMap, vehicleLabelMap, vendorLabelMap, warehouseLabelMap));
      return transformCrateCollectionToUI(cc, vendors, vehicleLabelMap, warehouseLabelMap);
    });
  } catch (error) {
    console.error('Error in fetchCrateCollections:', error);
    return [];
  }
}

// Display-only preview; the real number is reserved server-side on create.
export async function fetchNextCrateCollectionNumber(businessId) {
  try {
    if (!businessId) return null;
    const { data, error } = await supabase
      .from('crate_collections')
      .select('collection_number')
      .eq('businessid', businessId)
      .order('collection_number', { ascending: false })
      .limit(1);
    if (error) throw error;
    return (data?.[0]?.collection_number || 0) + 1;
  } catch (error) {
    console.error('Error in fetchNextCrateCollectionNumber:', error);
    return null;
  }
}

export const crateCollectionName = (number) => `Crate Collection ${number}`;

// What a credit note or crate collection row can be searched by: invoice
// number, vendor name(s), collection name and vehicle number.
export const creditNoteSearchValues = (item) => [
  item.id,
  item.vendor,
  item.collectionName,
  item.collectionVehicleId ? item.collectionVehicle : null,
  ...(item.vendors || []).map((v) => v.vendor)
];

function transformCrateCollectionToUI(cc, vendors, vehicleLabelMap = {}, warehouseLabelMap = {}) {
  const displayDate = cc.collection_date || cc.createdat;
  const amount = +vendors.reduce((sum, v) => sum + (Number(v.amount) || 0), 0).toFixed(2);

  // One row per vendor for the detail table: counts plus what each column was
  // valued at when the record was written.
  const vendorRows = vendors.map((v) => {
    const item = v.items?.[0] || {};
    const row = {
      vendorId: v.vendorId,
      vendorName: v.vendor,
      subtitle: item.subtitle || v.vendorType || '',
      vendorAreaId: v.vendorAreaId || null,
      vendorAreaLabel: v.vendorArea || '',
      amounts: {},
      totalAmount: Number(v.amount) || 0
    };
    for (const field of CRATE_COUNT_FIELDS) row[field] = Number(item[field]) || 0;
    for (const line of item.valuation?.lines || []) row.amounts[line.key] = Number(line.amount) || 0;
    return row;
  });
  const areaLabels = [...new Set(vendors.map((v) => v.vendorArea).filter(Boolean))];

  return {
    id: cc.invoice_number,
    _dbId: cc._id,
    invoiceNumber: cc.invoice_number,
    collectionNumber: cc.collection_number,
    collectionName: crateCollectionName(cc.collection_number),
    creditNoteType: 'Crate Collection',
    date: formatDateInTimezone(displayDate, cc.timezone_offset, { year: 'numeric', month: 'short', day: '2-digit' }),
    dateLong: formatDateInTimezone(displayDate, cc.timezone_offset, { year: 'numeric', month: 'long', day: '2-digit' }),
    subText: formatTimeInTimezone(cc.createdat, cc.timezone_offset, 'time'),
    createdAt: cc.createdat,
    invoiceDate: cc.collection_date,
    collectionDate: cc.collection_date,
    collectionVehicleId: cc.collection_vehicle || '',
    collectionVehicle: resolveVehicleLabel(cc.collection_vehicle, vehicleLabelMap),
    collectionWarehouseId: cc.destination_warehouse_id || null,
    collectionWarehouseLabel: resolveWarehouseLabel(cc.destination_warehouse_id, warehouseLabelMap) || '-',
    collectionAreaLabel: areaLabels.join(', ') || '-',
    fullCratesArrangedReturn: vendorRows.reduce((sum, r) => sum + r.fullCratesArrangedReturn, 0),
    amount,
    status: cc.status,
    cancellationReason: cc.cancellation_reason || null,
    cancelledBy: cc.cancelled_by_name || null,
    createdBy: cc.created_by_name,
    role: cc.created_by_role,
    vendors,
    vendorRows,
    _raw: cc
  };
}

function transformCreditNoteToUI(cn, areaLabelMap = {}, vehicleLabelMap = {}, vendorLabelMap = {}, warehouseLabelMap = {}) {
  const isCollection = cn.credit_note_type === 'Crate Collection';
  const displayDate = cn.return_date || cn.collection_date || cn.createdat;

  const formattedDate = formatDateInTimezone(displayDate, cn.timezone_offset, { year: 'numeric', month: 'short', day: '2-digit' });
  const dateLong = formatDateInTimezone(displayDate, cn.timezone_offset, { year: 'numeric', month: 'long', day: '2-digit' });

  let parsedItems = cn.items;
  if (typeof parsedItems === 'string') {
    try { parsedItems = JSON.parse(parsedItems); } catch { parsedItems = []; }
  }

  let parsedAreas = cn.collection_areas;
  if (typeof parsedAreas === 'string') {
    try { parsedAreas = JSON.parse(parsedAreas); } catch { parsedAreas = []; }
  }

  return {
    id: cn.credit_note_number,
    _dbId: cn._id,
    date: formattedDate,
    dateLong: dateLong,
    subText: formatTimeInTimezone(cn.createdat, cn.timezone_offset, 'time'),
    creditNoteType: cn.credit_note_type,
    returnReason: cn.return_reason || '-',
    // Notes written before refund_type existed settled against dues.
    refundType: isCollection ? null : cn.refund_type || CREDIT_NOTE_REFUND_TYPE_DEFAULT,
    destinationWarehouseId: cn.destination_warehouse_id || null,
    destinationWarehouseLabel: resolveWarehouseLabel(cn.destination_warehouse_id, warehouseLabelMap) || '-',
    vendor: resolveVendorName(cn.vendor_id, vendorLabelMap, cn.vendor_name) || '-',
    vendorId: cn.vendor_id,
    vendorName: resolveVendorName(cn.vendor_id, vendorLabelMap, cn.vendor_name),
    vendorType: resolveVendorCategory(cn.vendor_id, vendorLabelMap, cn.vendor_category),
    vendorAreaId: cn.vendor_area,
    vendorArea: resolveAreaLabel(cn.vendor_area, areaLabelMap),
    invoiceDate: cn.return_date || cn.collection_date,
    returnDate: cn.return_date,
    collectionDate: cn.collection_date,
    collectionAreas: parsedAreas || [],
    collectionAreaLabels: (parsedAreas || []).map((id) => resolveAreaLabel(id, areaLabelMap)),
    collectionVehicleId: cn.collection_vehicle || '',
    collectionVehicle: resolveVehicleLabel(cn.collection_vehicle, vehicleLabelMap),
    // A collection reuses destination_warehouse_id as the warehouse its mapped
    // crate items move in and out of.
    collectionWarehouseId: isCollection ? cn.destination_warehouse_id || null : null,
    collectionWarehouseLabel: isCollection
      ? resolveWarehouseLabel(cn.destination_warehouse_id, warehouseLabelMap) || '-'
      : '-',
    amount: cn.total_amount,
    financials: {
      taxable: cn.taxable_amount || 0,
      nonTaxable: cn.non_taxable_amount || 0,
      vat: cn.vat_amount || 0,
      total: cn.total_amount || 0,
      // Return notes can carry a discount, shown in Payment Details the same
      // way an order's is. Crate collections never do (amount stays 0).
      ...orderDiscountFinancials(cn)
    },
    items: (parsedItems || []).map(item => ({ ...item, amount: item.amount || item.total || 0 })),
    createdBy: cn.created_by_name,
    role: cn.created_by_role,
    status: cn.status,
    // Why a retracted note was cancelled. Null on notes cancelled before this
    // was recorded, and on live ones.
    cancellationReason: cn.cancellation_reason || null,
    cancelledBy: cn.cancelled_by_name || null,
    orderType: isCollection ? 'Collection' : 'Credit Note',
    crateCollectionId: cn.crate_collection_id || null,
    invoiceNumber: cn.credit_note_number,
    _raw: cn
  };
}