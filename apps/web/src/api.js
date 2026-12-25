export async function api(path, body, method = body === undefined ? 'GET' : 'POST') {
  const res = await fetch(`/api${path}`, { method, credentials: 'same-origin',
    ...(body !== undefined && { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }) });
  const data = await res.json().catch(() => null);
  if (res.status === 401 && path !== '/login') window.dispatchEvent(new Event('signed-out'));
  if (!res.ok) throw new Error(data?.error || `request failed (${res.status})`);
  return data;
}
