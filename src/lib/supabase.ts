// Supabase REST API client - no SDK needed, uses fetch directly
// This keeps the bundle small and avoids npm install issues

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

type QueryParams = Record<string, string | number | boolean | null>;

function getHeaders(useServiceKey = false) {
  const key = useServiceKey && SUPABASE_SERVICE_KEY ? SUPABASE_SERVICE_KEY : SUPABASE_ANON_KEY;
  return {
    'Content-Type': 'application/json',
    'apikey': key,
    'Authorization': `Bearer ${key}`,
    'Prefer': 'return=representation',
  };
}

function buildUrl(table: string, params: QueryParams = {}) {
  const url = new URL(`${SUPABASE_URL}/rest/v1/${table}`);
  Object.entries(params).forEach(([k, v]) => {
    if (v !== null && v !== undefined) url.searchParams.set(k, String(v));
  });
  return url.toString();
}

export async function dbSelect<T>(
  table: string,
  params: QueryParams = {},
  useServiceKey = false
): Promise<T[]> {
  const res = await fetch(buildUrl(table, params), {
    headers: { ...getHeaders(useServiceKey), 'Accept': 'application/json' },
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`DB select failed: ${await res.text()}`);
  return res.json();
}

export async function dbInsert<T>(
  table: string,
  data: Partial<T>,
  useServiceKey = false
): Promise<T> {
  const res = await fetch(buildUrl(table), {
    method: 'POST',
    headers: getHeaders(useServiceKey),
    body: JSON.stringify(data),
  });
  if (!res.ok) throw new Error(`DB insert failed: ${await res.text()}`);
  const rows = await res.json();
  return Array.isArray(rows) ? rows[0] : rows;
}

export async function dbUpdate<T>(
  table: string,
  filter: QueryParams,
  data: Partial<T>,
  useServiceKey = false
): Promise<T[]> {
  const res = await fetch(buildUrl(table, filter), {
    method: 'PATCH',
    headers: getHeaders(useServiceKey),
    body: JSON.stringify(data),
  });
  if (!res.ok) throw new Error(`DB update failed: ${await res.text()}`);
  return res.json();
}

export async function dbDelete(
  table: string,
  filter: QueryParams,
  useServiceKey = false
): Promise<void> {
  const res = await fetch(buildUrl(table, filter), {
    method: 'DELETE',
    headers: getHeaders(useServiceKey),
  });
  if (!res.ok) throw new Error(`DB delete failed: ${await res.text()}`);
}

// Storage helpers
export async function storageUpload(
  bucket: string,
  path: string,
  file: Uint8Array | Blob,
  contentType = 'application/json',
  useServiceKey = false
): Promise<string> {
  const key = useServiceKey && SUPABASE_SERVICE_KEY ? SUPABASE_SERVICE_KEY : SUPABASE_ANON_KEY;
  const res = await fetch(`${SUPABASE_URL}/storage/v1/object/${bucket}/${path}`, {
    method: 'POST',
    headers: {
      'apikey': key,
      'Authorization': `Bearer ${key}`,
      'Content-Type': contentType,
    },
    body: file instanceof Blob ? file : new Blob([file.buffer as ArrayBuffer]),
  });
  if (!res.ok) throw new Error(`Storage upload failed: ${await res.text()}`);
  return `${SUPABASE_URL}/storage/v1/object/public/${bucket}/${path}`;
}

export function storagePublicUrl(bucket: string, path: string): string {
  return `${SUPABASE_URL}/storage/v1/object/public/${bucket}/${path}`;
}
