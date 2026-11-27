export class ApiError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
export function createApi(baseUrl, getToken) {
  return async function request(path, { method = 'GET', body, token = getToken() } = {}) {
    const response = await fetch(`${baseUrl.replace(/\/$/, '')}${path}`, {
      method, headers: { ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {})
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new ApiError(response.status, data.message || 'Request failed');
    return data;
  };
}
