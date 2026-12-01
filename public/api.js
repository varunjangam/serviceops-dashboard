export async function getJson(path, { filters, signal } = {}) {
  const query = filters?.toString();
  const response = await fetch(query ? path + '?' + query : path, { signal });
  if (!response.ok) {
    const problem = await response.json().catch(() => null);
    throw new Error(problem?.error || 'Request failed (HTTP ' + response.status + ').');
  }
  return response.json();
}
