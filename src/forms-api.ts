/** Google Forms v1 REST calls (plain fetch; tokens from auth.ts). */
import { getAccessToken } from "./auth.js";

const FORMS_URL = "https://forms.googleapis.com/v1/forms";

async function safeText(res: Response): Promise<string> {
  try {
    return (await res.text()).slice(0, 2000);
  } catch {
    return "<no body>";
  }
}

/** Fetch the form's structure (items, title, etc.). */
export async function getForm(formId: string): Promise<unknown> {
  const accessToken = await getAccessToken();
  const res = await fetch(`${FORMS_URL}/${encodeURIComponent(formId)}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) throw new Error(`Forms get failed (${res.status}): ${await safeText(res)}`);
  return res.json();
}

/**
 * Apply structural edits (add/remove/update items) via batchUpdate.
 * `requests` is the raw array of Request objects the Forms API expects
 * (https://developers.google.com/forms/api/reference/rest/v1/forms/batchUpdate).
 */
export async function batchUpdate(formId: string, requests: unknown[]): Promise<unknown> {
  const accessToken = await getAccessToken();
  const res = await fetch(`${FORMS_URL}/${encodeURIComponent(formId)}:batchUpdate`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ requests }),
  });
  if (!res.ok) throw new Error(`Forms batchUpdate failed (${res.status}): ${await safeText(res)}`);
  return res.json();
}

/** List all submitted responses (follows nextPageToken). */
export async function listResponses(formId: string): Promise<unknown> {
  const accessToken = await getAccessToken();
  const out: Record<string, unknown>[] = [];
  let pageToken: string | undefined;
  do {
    const params = new URLSearchParams();
    if (pageToken) params.set("pageToken", pageToken);
    const res = await fetch(
      `${FORMS_URL}/${encodeURIComponent(formId)}/responses?${params}`,
      { headers: { Authorization: `Bearer ${accessToken}` } },
    );
    if (!res.ok) throw new Error(`Forms responses.list failed (${res.status}): ${await safeText(res)}`);
    const json = (await res.json()) as { responses?: Record<string, unknown>[]; nextPageToken?: string };
    out.push(...(json.responses ?? []));
    pageToken = json.nextPageToken;
  } while (pageToken);
  return out;
}
