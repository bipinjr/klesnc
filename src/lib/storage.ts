import { supabase } from '@/integrations/supabase/client';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;

/**
 * Extract the relative storage path from a full public URL or return as-is if already a path.
 */
export function extractStoragePath(url: string, bucket: string): string | null {
  if (!url) return null;
  if (!url.startsWith('http')) return url; // already a relative path
  const prefix = `${SUPABASE_URL}/storage/v1/object/public/${bucket}/`;
  if (url.startsWith(prefix)) return url.slice(prefix.length);
  return null;
}

/**
 * Get a signed URL for a photo stored in participant-photos bucket.
 * Handles both full public URLs (legacy) and relative paths.
 */
export async function getSignedPhotoUrl(photoUrl: string | null): Promise<string> {
  if (!photoUrl) return '/placeholder.svg';
  const path = extractStoragePath(photoUrl, 'participant-photos');
  if (path) {
    const { data } = await supabase.storage.from('participant-photos').createSignedUrl(path, 3600);
    return data?.signedUrl || '/placeholder.svg';
  }
  // External URL (e.g., Google Drive) - return as-is
  return photoUrl;
}

// Signed URLs already issued, so a screen that refreshes itself (Arrivals does every 10 seconds) neither asks for
// new ones nor downloads the same photos again. A new photo always gets a new path, so an entry can't go stale.
const REUSE_MS = 50 * 60 * 1000; // links last an hour; stop reusing them 10 minutes before that
const MAX_PER_CALL = 200;
const signed = new Map<string, { url: string; until: number }>();

/**
 * Resolve photo_url for an array of participants to signed URLs, all in one request instead of one per photo.
 */
export async function resolvePhotoUrls<T extends { photo_url?: string | null }>(items: T[]): Promise<T[]> {
  const now = Date.now();
  const pathOf = (item: T) => (item.photo_url ? extractStoragePath(item.photo_url, 'participant-photos') : null);
  const missing = [...new Set(items.map(pathOf))].filter(
    (path): path is string => !!path && (signed.get(path)?.until ?? 0) <= now,
  );
  for (let i = 0; i < missing.length; i += MAX_PER_CALL) {
    const { data } = await supabase.storage
      .from('participant-photos')
      .createSignedUrls(missing.slice(i, i + MAX_PER_CALL), 3600);
    data?.forEach((d) => {
      if (d.path && d.signedUrl) signed.set(d.path, { url: d.signedUrl, until: now + REUSE_MS });
    });
  }
  return items.map((item) => {
    const path = pathOf(item);
    // No photo or an unsigned one shows the placeholder; an external link (e.g. Google Drive) is used as it is.
    const url = path ? signed.get(path)?.url : item.photo_url;
    return { ...item, photo_url: url || '/placeholder.svg' };
  });
}
