import { currentBusinessId } from '$lib/stores/globalStore';
import { api } from '$lib/services/apiClient';

// Resolves stored object keys (or legacy full URLs, passed through unchanged)
// to displayable, presigned R2 URLs via /api/storage/read-urls. Call this
// wherever a stored itemimageurl/attachment value is about to be rendered —
// the stored value itself is no longer a usable URL for new uploads.
let cachedBusinessId = null;
currentBusinessId.subscribe((id) => {
  cachedBusinessId = id;
});

export async function resolveReadUrls(keys) {
  const uniqueKeys = [...new Set((keys || []).filter(Boolean))];
  if (uniqueKeys.length === 0) return {};

  if (!cachedBusinessId) {
    throw new Error('No business selected; cannot resolve file URLs');
  }

  const data = await api.storage.readUrls({
    businessId: cachedBusinessId,
    keys: uniqueKeys
  });

  return data.urls;
}

export async function resolveReadUrl(key) {
  if (!key) return key;
  const urls = await resolveReadUrls([key]);
  return urls[key] || key;
}
