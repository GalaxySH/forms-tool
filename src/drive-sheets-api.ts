/**
 * Drive (read-only: download, list forms) and Sheets (values get/put, grow a tab) calls, plain
 * fetch like forms-api.ts.
 */
import { writeFile, readFile, mkdir } from "node:fs/promises";
import { dirname } from "node:path";
import { getAccessToken } from "./auth.js";

async function authed(url: string, init: RequestInit = {}): Promise<Response> {
  const accessToken = await getAccessToken();
  const res = await fetch(url, {
    ...init,
    headers: { Authorization: `Bearer ${accessToken}`, ...(init.headers ?? {}) },
  });
  if (!res.ok) throw new Error(`${init.method ?? "GET"} ${url.split("?")[0]} failed (${res.status}): ${(await res.text()).slice(0, 1500)}`);
  return res;
}

/** Download a Drive file's bytes (binary files only; Google Docs would need export). */
export async function driveDownload(fileId: string, outPath: string): Promise<{ bytes: number; mimeType: string }> {
  const id = encodeURIComponent(fileId);
  const meta = (await (
    await authed(`https://www.googleapis.com/drive/v3/files/${id}?fields=mimeType,size,name&supportsAllDrives=true`)
  ).json()) as { mimeType: string };
  const res = await authed(`https://www.googleapis.com/drive/v3/files/${id}?alt=media&supportsAllDrives=true`);
  const buf = Buffer.from(await res.arrayBuffer());
  await mkdir(dirname(outPath), { recursive: true });
  await writeFile(outPath, buf);
  return { bytes: buf.length, mimeType: meta.mimeType };
}

/** Google Forms the account can see (owned or shared), newest first. */
export async function listForms(): Promise<unknown> {
  const out: unknown[] = [];
  let pageToken = "";
  do {
    const q = new URLSearchParams({
      q: "mimeType='application/vnd.google-apps.form' and trashed=false",
      fields: "nextPageToken,files(id,name,modifiedTime,owners(emailAddress))",
      orderBy: "modifiedTime desc",
      pageSize: "100",
      supportsAllDrives: "true",
      includeItemsFromAllDrives: "true",
    });
    if (pageToken) q.set("pageToken", pageToken);
    const json = (await (await authed(`https://www.googleapis.com/drive/v3/files?${q}`)).json()) as {
      files?: unknown[];
      nextPageToken?: string;
    };
    out.push(...(json.files ?? []));
    pageToken = json.nextPageToken ?? "";
  } while (pageToken);
  return out;
}

const SHEETS = "https://sheets.googleapis.com/v4/spreadsheets";

export async function sheetGet(spreadsheetId: string, range: string): Promise<unknown> {
  return (await authed(`${SHEETS}/${spreadsheetId}/values/${encodeURIComponent(range)}?valueRenderOption=FORMATTED_VALUE`)).json();
}

/** Make sure the tab `title` has at least `minRows` rows: appends blank rows at the bottom, never
 *  removes any. A values PUT can't write past a tab's last row, so callers grow the tab first. */
export async function sheetGrow(spreadsheetId: string, title: string, minRows: number): Promise<unknown> {
  const meta = (await (
    await authed(`${SHEETS}/${spreadsheetId}?fields=sheets.properties(sheetId,title,gridProperties.rowCount)`)
  ).json()) as { sheets: { properties: { sheetId: number; title: string; gridProperties: { rowCount: number } } }[] };
  const tab = meta.sheets.find((s) => s.properties.title === title);
  if (!tab) throw new Error(`no tab named "${title}"`);
  const have = tab.properties.gridProperties.rowCount;
  if (have >= minRows) return { title, rows: have, added: 0 };
  await authed(`${SHEETS}/${spreadsheetId}:batchUpdate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      requests: [{ appendDimension: { sheetId: tab.properties.sheetId, dimension: "ROWS", length: minRows - have } }],
    }),
  });
  return { title, rows: minRows, added: minRows - have };
}

/** Clear `range`, then write the 2D array in `jsonPath` starting at its top-left (USER_ENTERED, so dates and times parse like typed values). */
export async function sheetPut(spreadsheetId: string, range: string, jsonPath: string): Promise<unknown> {
  const values = JSON.parse(await readFile(jsonPath, "utf8"));
  if (!Array.isArray(values)) throw new Error("JSON file must contain a 2D array");
  await authed(`${SHEETS}/${spreadsheetId}/values/${encodeURIComponent(range)}:clear`, { method: "POST" });
  return (
    await authed(`${SHEETS}/${spreadsheetId}/values/${encodeURIComponent(range)}?valueInputOption=USER_ENTERED`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ range, majorDimension: "ROWS", values }),
    })
  ).json();
}
