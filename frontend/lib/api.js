export async function api(path, { method = "GET", body } = {}) {
  if (method !== "GET") await fetch("/api/auth/csrf");
  const token = document.cookie.match(/csrftoken=([^;]+)/)?.[1] || "";
  const form = body instanceof FormData;
  const res = await fetch("/api/" + path, { method, headers: { "X-CSRFToken": token, ...(!form && { "Content-Type": "application/json" }) }, body: form ? body : body && JSON.stringify(body) });
  const data = res.status === 204 ? null : await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(Object.values(data || {}).flat().join(" ") || "Request failed");
  return data;
}
