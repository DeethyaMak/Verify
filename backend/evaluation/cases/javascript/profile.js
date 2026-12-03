export async function loadProfile(userId) {
  const response = await fetch(`/api/users/${encodeURIComponent(userId)}`);
  if (!response.ok) {
    throw new Error(`Loading the profile failed with status ${response.status}`);
  }
  return response.json();
}

export function renderName(element, profile) {
  element.textContent = profile.name ?? "Unknown";
}
