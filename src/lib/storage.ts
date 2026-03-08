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

/**
 * Resolve photo_url for an array of participants to signed URLs.
 */
export async function resolvePhotoUrls<T extends { photo_url?: string | null }>(items: T[]): Promise<T[]> {
  return Promise.all(items.map(async (item) => ({
    ...item,
    photo_url: await getSignedPhotoUrl(item.photo_url ?? null),
  })));
}
