import { currentBusinessId } from '$lib/stores/globalStore';
import { api } from '$lib/services/apiClient';

// Uploads files directly to R2 from the browser via presigned PUT URLs minted
// server-side (see /api/storage/upload-urls). Replaces the old
// firebaseStorageService.js, which uploaded straight to Supabase Storage and
// returned a 10-year signed URL. Callers now get back a bare object key —
// resolving a key to a displayable URL happens later, on demand, via
// /api/storage/read-urls (see attachmentReadService.js).
let cachedBusinessId = null;
currentBusinessId.subscribe((id) => {
  cachedBusinessId = id;
});

async function requestUploadUrl(category, filename, contentType) {
  if (!cachedBusinessId) {
    throw new Error('No business selected; cannot upload file');
  }

  const data = await api.storage.uploadUrls({
    businessId: cachedBusinessId,
    files: [{ category, filename, contentType }]
  });

  return data.uploads[0];
}

async function uploadAndGetKey(fileObject, category) {
  const { key, uploadUrl } = await requestUploadUrl(category, fileObject.name, fileObject.type);

  const putResponse = await api.uploadToPresignedUrl(uploadUrl, fileObject);

  if (!putResponse.ok) {
    throw new Error(`Upload to storage failed with status ${putResponse.status}`);
  }

  return key;
}

export async function uploadItemImage(fileObject) {
  try {
    return await uploadAndGetKey(fileObject, 'items');
  } catch (error) {
    console.error('Error uploading item image to R2:', error);
    throw error;
  }
}

export async function uploadInventoryAttachmentSingle(fileObject) {
  try {
    return await uploadAndGetKey(fileObject, 'warehouse');
  } catch (error) {
    console.error('Error uploading inventory attachment to R2:', error);
    throw error;
  }
}

export async function uploadInventoryAttachments(files) {
  if (!files || files.length === 0) return [];

  const results = [];

  for (let i = 0; i < files.length; i++) {
    const file = files[i];

    if (file.fileObject) {
      try {
        const key = await uploadInventoryAttachmentSingle(file.fileObject);
        results.push({ name: file.name, url: key, type: file.fileObject.type });
      } catch (error) {
        console.error(`Error uploading attachment ${i + 1}:`, error);
      }
    }
  }

  return results;
}

export async function uploadVendorAttachments(files) {
  if (!files || files.length === 0) {
    return [];
  }

  const uploadedAttachments = [];

  try {
    for (let i = 0; i < files.length; i++) {
      const file = files[i];

      // Skip files that are already uploaded
      if (file.uploadedUrl) {
        uploadedAttachments.push({
          name: file.name,
          url: file.uploadedUrl,
          type: file.type
        });
        continue;
      }

      // Skip files that are existing and unchanged
      if (file.isExisting) {
        uploadedAttachments.push({
          name: file.name,
          url: file.url,
          type: file.type
        });
        continue;
      }

      // Upload new file
      if (file.fileObject) {
        try {
          const key = await uploadAndGetKey(file.fileObject, 'vendors');

          uploadedAttachments.push({
            name: file.name,
            url: key,
            type: file.type
          });
        } catch (uploadError) {
          console.error(`Error uploading attachment ${i + 1}:`, uploadError);
          // Continue with next file instead of throwing
        }
      }
    }

    return uploadedAttachments;
  } catch (error) {
    console.error('Error uploading vendor attachments:', error);
    throw error;
  }
}
