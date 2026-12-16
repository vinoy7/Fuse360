import { supabase } from "$lib/supabaseClient";
import { currentBusinessId, signedInUser } from "$lib/stores/globalStore";
import { uploadItemImage } from "$lib/services/attachmentUploadService";
import { resolveReadUrls } from "$lib/services/attachmentReadService";
import { getCurrentTimestampWithTimezone } from "$lib/utils/timezoneUtils";
import { getUserProfile } from "./Adaptor/AuthService";
import { formatHistoryAmount } from "$lib/utils/GlobalUtilityFunction";
import { api } from "$lib/services/apiClient";

let cachedBusinessId = null;
let cachedUserData = null;

// Select all item columns plus the resolved custom_options labels via FK.
// Aliases let us name the embedded rows; nullable FKs return null until backfilled.
const ITEMS_SELECT = `
  *,
  itemcategory_option:itemcategory_id ( id, value, label ),
  packagetype_option:packagetype_id ( id, value, label )
`;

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

async function processItemImage(files) {
  if (!files || files.length === 0) return null;

  const file = files[0];

  if (file.uploadedUrl) {
    return file.uploadedUrl;
  }

  if (file.isExisting) {
    return file.url;
  }

  if (file.fileObject) {
    const key = await uploadItemImage(file.fileObject);
    return key;
  }

  return null;
}

function formatFieldLabel(fieldName) {
  const labels = {
    itemname: 'Item Name',
    itemcode: 'Item Code',
    brandname: 'Brand Name',
    itemcategory: 'Item Category',
    packagetype: 'Package Type',
    quantityperpackage: 'Quantity per Package',
    quantityunit: 'Unit',
    totalpiecesperpackage: 'Total Pieces per Package',
    purchasepackageprice: 'Purchase Package Price',
    purchasepriceincvat: 'Purchase Price incl. VAT',
    retailpackageprice: 'Retail Package Price',
    wholesalepackageprice: 'Wholesale Package Price',
    applyvat: 'Apply VAT',
    retailpriceincvat: 'Retail Price incl. VAT',
    wholesalepriceincvat: 'Wholesale Price incl. VAT',
    availabletoorder: 'Available to Order',
    itemimageurl: 'Item Image'
  };
  return labels[fieldName.toLowerCase()] || fieldName;
}

function formatValueForDisplay(fieldName, value) {
  if (value === null || value === undefined) return '-';

  const fieldLower = fieldName.toLowerCase();
  
  if (typeof value === 'boolean') {
    return value ? 'Yes' : 'No';
  }

  if (fieldLower.includes('price') || fieldLower.includes('vat')) {
    return `SR ${parseFloat(value).toFixed(2)}`;
  }

  if (fieldLower === 'quantityunit') {
    const unitMap = { gm: 'gm', kg: 'kg', ml: 'ml', ltr: 'L', cl: 'cl', pcs: 'Pieces' };
    return unitMap[value.toLowerCase()] || value;
  }

  if (fieldLower === 'packagetype') {
    if (!value) return '-';
    return value.charAt(0).toUpperCase() + value.slice(1);
  }

  return String(value);
}

function detectChanges(oldItem, newUpdates, labelChanges = []) {
  const changes = [];
  const fieldsToTrack = [
    'itemname',
    'itemcode',
    'brandname',
    'quantityperpackage',
    'quantityunit',
    'totalpiecesperpackage',
    'purchasepackageprice',
    'retailpackageprice',
    'wholesalepackageprice',
    'applyvat',
    'availabletoorder',
    'itemimageurl'
  ];

  for (const field of fieldsToTrack) {
    const dbField = field;
    const oldValue = oldItem[dbField];
    const newValue = newUpdates[field];

    if (newValue === undefined) continue;

    const oldNormalized = String(oldValue || '').trim().toLowerCase();
    const newNormalized = String(newValue || '').trim().toLowerCase();

    if (oldNormalized === newNormalized) continue;

    changes.push({
      label: formatFieldLabel(field),
      from: formatValueForDisplay(field, oldValue),
      to: formatValueForDisplay(field, newValue)
    });
  }

  // Category & package type are FK-backed; compare human-readable labels
  // (resolved by the caller) rather than raw option ids.
  for (const { label, from, to } of labelChanges) {
    if (to === undefined) continue;
    const oldNormalized = String(from || '').trim().toLowerCase();
    const newNormalized = String(to || '').trim().toLowerCase();
    if (oldNormalized === newNormalized) continue;
    changes.push({
      label,
      from: from || '-',
      to: to || '-'
    });
  }

  return changes;
}

function createEditHistoryEntry(changes, remarks = null) {
  if (!changes || changes.length === 0) return null;

  const userName = cachedUserData?.fullName || 
                   cachedUserData?.name || 
                   cachedUserData?.email || 
                   'Unknown User';
  const userId = cachedUserData?.id || null;

  const entry = {
    id: `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
    user: userName,
    userId: userId,
    date: new Date().toISOString(),
    changes: changes
  };

  // Add remarks only if provided and not empty
  if (remarks && typeof remarks === 'string' && remarks.trim().length > 0) {
    entry.remarks = remarks.trim();
  }

  return entry;
}

function createCreationHistoryEntry() {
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

export async function checkItemCodeExists(itemCode) {
  // "-" means "no code" and is shared by every codeless item, so it can never
  // count as a duplicate.
  if (!cachedBusinessId || !itemCode || itemCode.trim() === '-') {
    return false;
  }

  try {
    const { data, error } = await supabase
      .from("items")
      .select("itemcode")
      .eq("businessid", cachedBusinessId)
      .eq("itemcode", itemCode)
      .limit(2);

    if (error) {
      console.error('Error checking item code:', error);
      throw new Error('Unable to verify item code. Please try again.');
    }

    return data.length > 0;
  } catch (error) {
    console.error('Error in checkItemCodeExists:', error);
    throw error;
  }
}


async function withResolvedImageUrls(items) {
  const keys = items.map(item => item.itemImageUrl).filter(Boolean);
  if (keys.length === 0) return items;

  try {
    const urls = await resolveReadUrls(keys);
    return items.map(item =>
      item.itemImageUrl && urls[item.itemImageUrl]
        ? { ...item, itemImageDisplayUrl: urls[item.itemImageUrl] }
        : item
    );
  } catch (error) {
    console.error('Failed to resolve item image URLs:', error);
    return items;
  }
}

export async function fetchItems({ availableOnly = false } = {}) {
  if (!cachedBusinessId) {
    return [];
  }

  try {
    let query = supabase
      .from("items")
      .select(ITEMS_SELECT)
      .eq("businessid", cachedBusinessId);

    if (availableOnly) {
      query = query.eq("isavailable", true);
    }

    const { data, error } = await query.order("index", { ascending: true });

    if (error) {
      return [];
    }

    return withResolvedImageUrls(data.map(item => transformDBItemToUIItem(item)) || []);
  } catch (error) {
    return [];
  }
}

export async function fetchItemByCode(itemCode) {
  if (!cachedBusinessId || !itemCode) {
    return null;
  }

  try {
    const { data, error } = await supabase
      .from("items")
      .select(ITEMS_SELECT)
      .eq("businessid", cachedBusinessId)
      .eq("itemcode", itemCode)
      .single();

    if (error) {
      return null;
    }

    const [resolved] = await withResolvedImageUrls([transformDBItemToUIItem(data)]);
    return resolved;
  } catch (error) {
    return null;
  }
}

export async function fetchItemById(itemId) {
  if (!cachedBusinessId || !itemId) {
    return null;
  }

  try {
    const { data, error } = await supabase
      .from("items")
      .select(ITEMS_SELECT)
      .eq("businessid", cachedBusinessId)
      .eq("_id", itemId)
      .single();

    if (error) {
      return null;
    }

    const [resolved] = await withResolvedImageUrls([transformDBItemToUIItem(data)]);
    return resolved;
  } catch (error) {
    return null;
  }
}

// items.itemcode is NOT NULL at the DB level, so "no item code" is stored as the
// "-" placeholder rather than null. Normalizing happens at the boundaries: blanks
// become "-" on the way in (here), and "-" becomes "" on the way into the form.
export const NO_ITEM_CODE = '-';

function normalizeItemCodeForDb(code) {
  if (code === undefined) return undefined;
  const trimmed = (code ?? '').toString().trim();
  return trimmed === '' ? NO_ITEM_CODE : trimmed;
}

/**
 * Inserts an item or returnable through /api/item/create, which places it at
 * the end of its group's display order. Null on failure.
 */
async function insertItem(dbItem) {
  const { item } = await api.item.create({ businessId: cachedBusinessId, item: dbItem });
  return item ? transformDBItemToUIItem(item) : null;
}

export async function createItem(itemData) {
  if (!cachedBusinessId) {
    return null;
  }

  try {
    const purchasePrice = parseFloat(itemData.purchasePackagePrice) || 0;
    const retailPrice = parseFloat(itemData.retailPackagePrice) || 0;
    const wholesalePrice = parseFloat(itemData.wholesalePackagePrice) || 0;
    const applyVat = itemData.applyVat || false;
    const purchasePriceIncVat = applyVat ? +(purchasePrice * 1.15).toFixed(2) : 0;
    const retailPriceIncVat = applyVat ? +(retailPrice * 1.15).toFixed(2) : 0;
    const wholesalePriceIncVat = applyVat ? +(wholesalePrice * 1.15).toFixed(2) : 0;

    let imageUrl = null;
    try {
      imageUrl = await processItemImage(itemData.files);
    } catch (uploadError) {
      console.error('Image processing failed:', uploadError);
    }

    // businessid and index (end of the catalog's display order) are set by
    // the server.
    const dbItem = {
      itemcode: normalizeItemCodeForDb(itemData.itemCode),
      itemname: itemData.itemName,
      brandname: itemData.brandName,
      itemcategory_id: itemData.categoryId || null,
      packagetype_id: itemData.packageTypeId || null,
      quantityperpackage: parseFloat(itemData.quantity),
      quantityunit: itemData.unit,
      totalpiecesperpackage: parseInt(itemData.totalPieces),
      itemprice: retailPrice,
      purchasepackageprice: purchasePrice,
      purchasepriceincvat: purchasePriceIncVat,
      retailpackageprice: retailPrice,
      wholesalepackageprice: wholesalePrice,
      applyvat: applyVat,
      retailpriceincvat: retailPriceIncVat,
      wholesalepriceincvat: wholesalePriceIncVat,
      itemimageurl: imageUrl,
      isavailable: true,
      availabletoorder: 0,
      edithistory: [createCreationHistoryEntry()]
    };

    return await insertItem(dbItem);
  } catch (error) {
    return null;
  }
}

export async function createPackaging(packagingData) {
  if (!cachedBusinessId) {
    return null;
  }

  try {
    const price = packagingData.packagingPrice ?? 0;

    const dbItem = {
      item_type: 'packaging',
      packaging_mode: packagingData.mode,
      itemcode: NO_ITEM_CODE,
      itemname: packagingData.packagingName,
      brandname: '',
      itemcategory_id: null,
      packagetype_id: null,
      quantityperpackage: 1,
      quantityunit: 'pcs',
      totalpiecesperpackage: null,
      itemprice: price,
      retailpackageprice: price,
      wholesalepackageprice: 0,
      purchasepackageprice: 0,
      applyvat: false,
      isavailable: true,
      availabletoorder: 0,
      edithistory: [createCreationHistoryEntry()]
    };

    return await insertItem(dbItem);
  } catch (error) {
    return null;
  }
}

export async function updatePackaging(itemId, packagingData) {
  if (!cachedBusinessId || !itemId) {
    return null;
  }

  try {
    const existing = await fetchItemById(itemId);
    if (!existing || existing.itemType !== 'packaging') {
      return null;
    }

    const tzInfo = getCurrentTimestampWithTimezone();
    const price = packagingData.packagingPrice ?? 0;
    const oldDb = existing._dbItem || {};

    const modeLabel = (m) => (m === 'return' ? 'Return' : m === 'deposit' ? 'Deposit' : '-');
    const changes = [];
    const track = (label, from, to) => {
      if (String(from ?? '').trim() !== String(to ?? '').trim()) {
        changes.push({ label, from: from ?? '-', to: to ?? '-' });
      }
    };

    track('Mode', modeLabel(oldDb.packaging_mode), modeLabel(packagingData.mode));
    track('Returnable Name', oldDb.itemname, packagingData.packagingName);
    track('Returnable Price', `SR ${Number(oldDb.itemprice ?? 0).toFixed(2)}`, `SR ${Number(price).toFixed(2)}`);

    let newEditHistory = existing.editHistory || [];
    const historyEntry = createEditHistoryEntry(changes);
    if (historyEntry) {
      newEditHistory = [historyEntry, ...newEditHistory];
    }

    const { data, error } = await supabase
      .from("items")
      .update({
        packaging_mode: packagingData.mode,
        itemname: packagingData.packagingName,
        itemprice: price,
        retailpackageprice: price,
        edithistory: newEditHistory,
        updatedat: tzInfo.utcIso
      })
      .eq("businessid", cachedBusinessId)
      .eq("_id", itemId)
      .select("*");

    if (error || !data || data.length === 0) {
      return null;
    }

    return transformDBItemToUIItem(data[0]);
  } catch (error) {
    console.error('Error in updatePackaging:', error);
    return null;
  }
}

export async function updateItem(itemCode, updates, itemId = null) {
  if (!cachedBusinessId) {
    return null;
  }

  if (itemCode === null || itemCode === undefined) {
    return null;
  }

  try {
    let existingItem = null;
    
    // "-" is the placeholder every codeless item shares, so looking a row up by
    // it would resolve an arbitrary one. Fall through to the _id lookup instead.
    if (itemCode && itemCode.trim() !== '' && itemCode.trim() !== NO_ITEM_CODE) {
      existingItem = await fetchItemByCode(itemCode);
    }

    if (!existingItem && itemId) {
      existingItem = await fetchItemById(itemId);
    }
    
    if (!existingItem) {
      return null;
    }

    const tzInfo = getCurrentTimestampWithTimezone();

    const purchasePrice = updates.purchasePackagePrice !== undefined 
      ? parseFloat(updates.purchasePackagePrice) || 0 
      : undefined;
    const retailPrice = updates.retailPackagePrice !== undefined 
      ? parseFloat(updates.retailPackagePrice) || 0 
      : undefined;
    const wholesalePrice = updates.wholesalePackagePrice !== undefined 
      ? parseFloat(updates.wholesalePackagePrice) || 0 
      : undefined;
    const applyVat = updates.applyVat !== undefined ? updates.applyVat : undefined;

    let imageUrl = undefined;
    if (updates.files !== undefined) {
      try {
        imageUrl = await processItemImage(updates.files);
      } catch (uploadError) {
        console.error('Image processing failed during update:', uploadError);
      }
    }

    const allowedUpdates = {
      itemname: updates.itemName,
      itemcode: normalizeItemCodeForDb(updates.itemCode),
      brandname: updates.brandName,
      itemcategory_id: updates.categoryId,
      packagetype_id: updates.packageTypeId,
      quantityperpackage: updates.quantityPerPackage,
      quantityunit: updates.quantityUnit,
      totalpiecesperpackage: updates.totalPiecesPerPackage,
      itemprice: retailPrice,
      isavailable: updates.isAvailable,
      purchasepackageprice: purchasePrice,
      retailpackageprice: retailPrice,
      wholesalepackageprice: wholesalePrice,
      applyvat: applyVat,
      itemimageurl: imageUrl,
      updatedat: tzInfo.utcIso
    };

    if (purchasePrice !== undefined && applyVat !== undefined) {
      allowedUpdates.purchasepriceincvat = applyVat ? +(purchasePrice * 1.15).toFixed(2) : 0;
    }
    if (retailPrice !== undefined && applyVat !== undefined) {
      allowedUpdates.retailpriceincvat = applyVat ? +(retailPrice * 1.15).toFixed(2) : 0;
    }
    if (wholesalePrice !== undefined && applyVat !== undefined) {
      allowedUpdates.wholesalepriceincvat = applyVat ? +(wholesalePrice * 1.15).toFixed(2) : 0;
    }

    const oldDb = existingItem._dbItem;
    const labelChanges = [];
    if (updates.categoryId !== undefined) {
      labelChanges.push({
        label: formatFieldLabel('itemcategory'),
        from: oldDb.itemcategory_option?.label ?? oldDb.itemcategory,
        to: updates.categoryLabel
      });
    }
    if (updates.packageTypeId !== undefined) {
      labelChanges.push({
        label: formatFieldLabel('packagetype'),
        from: oldDb.packagetype_option?.label ?? oldDb.packagetype,
        to: updates.packageTypeLabel
      });
    }

    const changes = detectChanges(existingItem._dbItem, allowedUpdates, labelChanges);
    let newEditHistory = existingItem.editHistory || [];

    // Extract remarks if provided
    const remarks = updates.remarks || null;

    if (changes.length > 0) {
      const historyEntry = createEditHistoryEntry(changes, remarks);
      if (historyEntry) {
        newEditHistory = [historyEntry, ...newEditHistory];
      }
    }

    allowedUpdates.edithistory = newEditHistory;

    Object.keys(allowedUpdates).forEach(key => 
      allowedUpdates[key] === undefined && delete allowedUpdates[key]
    );

    // Update by _id (unique). itemcode is not unique and can be empty, so keying
    // the write on it could update multiple rows. We already resolved the exact
    // row above (by code or id), so use its _id.
    const targetId = existingItem._dbItem?._id;
    if (!targetId) {
      console.error('Could not resolve item _id for update');
      return null;
    }

    const { data, error } = await supabase
      .from("items")
      .update(allowedUpdates)
      .eq("businessid", cachedBusinessId)
      .eq("_id", targetId)
      .select("*");

    if (error) {
      console.error('Error updating item:', error);
      return null;
    }

    if (!data || data.length === 0) {
      return null;
    }

    return transformDBItemToUIItem(data[0]);
  } catch (error) {
    console.error('Error in updateItem:', error);
    return null;
  }
}

export async function toggleItemAvailability(itemCode, itemId = null) {
  if (!cachedBusinessId) {
    return false;
  }

  if (!itemCode && !itemId) {
    return false;
  }

  try {
    // Read, flip and history entry happen server-side against the locked row.
    await api.item.toggleAvailability({
      businessId: cachedBusinessId,
      itemId,
      itemCode,
      userName: cachedUserData?.fullName || cachedUserData?.name || cachedUserData?.email || null,
      userId: cachedUserData?.id || null
    });
    return true;
  } catch (error) {
    console.error('Error in toggleItemAvailability:', error);
    return false;
  }
}

// Deletes by _id (the only unique key). itemcode can be null/empty and is NOT
// unique, so deleting by itemcode could wipe multiple rows.
export async function deleteItem(itemId) {
  if (!cachedBusinessId || !itemId) {
    return false;
  }

  try {
    const { error } = await supabase
      .from("items")
      .delete()
      .eq("businessid", cachedBusinessId)
      .eq("_id", itemId);

    if (error) {
      return false;
    }

    return true;
  } catch (error) {
    return false;
  }
}

export async function updateItemsOrder(orderedItems) {
  if (!cachedBusinessId || !orderedItems || orderedItems.length === 0) {
    return false;
  }

  try {
    // One server-side statement sets every item's index to its position.
    await api.item.reorder({
      businessId: cachedBusinessId,
      itemIds: orderedItems.map((item) => item.id)
    });
    return true;
  } catch (error) {
    console.error('Error saving item order:', error);
    return false;
  }
}

function transformDBItemToUIItem(dbItem) {
  let editHistory = [];
  
  if (dbItem.edithistory && Array.isArray(dbItem.edithistory)) {
    const currentYearFallback = new Date().getFullYear();
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

    const parsedHistory = dbItem.edithistory.map(entry => {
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
        // 'created' marks the packaging creation entry so the drawer can render
        // it with the "created on" label instead of "edited on".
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

  return {
    id: dbItem._id,
    index: dbItem.index ?? 0,
    itemType: dbItem.item_type ?? 'item',
    packagingMode: dbItem.packaging_mode ?? null,
    itemName: dbItem.itemname,
    itemCategory: dbItem.itemcategory_option?.label ?? dbItem.itemcategory,
    itemCategoryId: dbItem.itemcategory_id ?? null,
    packageType: dbItem.packagetype_option?.label ?? dbItem.packagetype ?? null,
    packageTypeId: dbItem.packagetype_id ?? null,

    // Returnables have no package size, so tables leave the Package cell blank.
    package: dbItem.item_type === 'packaging'
      ? ''
      : (dbItem.quantityperpackage != null && dbItem.totalpiecesperpackage != null)
        ? `${dbItem.quantityperpackage}${dbItem.quantityunit || ''} x ${dbItem.totalpiecesperpackage}`
        : '',
    quantityAvailable: dbItem.totalpiecesperpackage,
    availableToOrder: dbItem.availabletoorder || 0,
    isActive: dbItem.isavailable,
    price: dbItem.itemprice,
    purchasePackagePrice: parseFloat(dbItem.purchasepackageprice) || 0,
    purchasePriceIncVat: parseFloat(dbItem.purchasepriceincvat) || 0,
    retailPackagePrice: dbItem.retailpackageprice || dbItem.itemprice || 0,
    wholesalePackagePrice: dbItem.wholesalepackageprice || 0,
    applyVat: dbItem.applyvat || false,
    retailPriceIncVat: dbItem.retailpriceincvat || 0,
    wholesalePriceIncVat: dbItem.wholesalepriceincvat || 0,
    itemCode: dbItem.itemcode,
    brandName: dbItem.brandname,
    itemImageUrl: dbItem.itemimageurl || null,
    editHistory: editHistory,
    _raw: {
      itemCode: dbItem.itemcode,
      itemName: dbItem.itemname,
      brandName: dbItem.brandname,
      category: dbItem.itemcategory_option?.label ?? dbItem.itemcategory,
      categoryId: dbItem.itemcategory_id ?? null,
      packageType: dbItem.packagetype_option?.label ?? dbItem.packagetype ?? null,
      packageTypeId: dbItem.packagetype_id ?? null,
      quantity: dbItem.quantityperpackage,
      unit: dbItem.quantityunit,
      totalPieces: dbItem.totalpiecesperpackage,
      packagePrice: dbItem.itemprice,
      purchasePackagePrice: parseFloat(dbItem.purchasepackageprice) || 0,
      retailPackagePrice: dbItem.retailpackageprice || dbItem.itemprice || 0,
      wholesalePackagePrice: dbItem.wholesalepackageprice || 0,
      applyVat: dbItem.applyvat || false
    },
    _dbItem: dbItem
  };
}