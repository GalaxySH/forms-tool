/** Apps Script API v1 calls (project create + content get/update), plain fetch like forms-api.ts. */
import { readdir, readFile, writeFile, mkdir } from "node:fs/promises";
import { join, extname, basename } from "node:path";
import { getAccessToken } from "./auth.js";

const SCRIPT_URL = "https://script.googleapis.com/v1/projects";

type FileType = "SERVER_JS" | "HTML" | "JSON";
interface ScriptFile {
  name: string;
  type: FileType;
  source: string;
}

async function call(method: string, url: string, body?: unknown): Promise<unknown> {
  const accessToken = await getAccessToken();
  const res = await fetch(url, {
    method,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new Error(`Apps Script ${method} failed (${res.status}): ${(await res.text()).slice(0, 2000)}`);
  return res.json();
}

/** Create a new script project bound to a Drive file (e.g. a spreadsheet). */
export function createBoundProject(parentId: string, title: string): Promise<unknown> {
  return call("POST", SCRIPT_URL, { title, parentId });
}

export async function pullContent(scriptId: string, dir: string): Promise<string[]> {
  const { files = [] } = (await call("GET", `${SCRIPT_URL}/${encodeURIComponent(scriptId)}/content`)) as {
    files?: ScriptFile[];
  };
  await mkdir(dir, { recursive: true });
  const ext: Record<FileType, string> = { SERVER_JS: ".gs", HTML: ".html", JSON: ".json" };
  const written: string[] = [];
  for (const f of files) {
    const path = join(dir, f.name + ext[f.type]);
    await writeFile(path, f.source, "utf8");
    written.push(path);
  }
  return written;
}

/** Replace the project's entire content with the .gs/.js/.html/appsscript.json files in `dir`. */
export async function pushContent(scriptId: string, dir: string): Promise<unknown> {
  const types: Record<string, FileType> = { ".gs": "SERVER_JS", ".js": "SERVER_JS", ".html": "HTML", ".json": "JSON" };
  const files: ScriptFile[] = [];
  for (const entry of await readdir(dir)) {
    const type = types[extname(entry)];
    if (!type) continue;
    if (type === "JSON" && entry !== "appsscript.json") continue;
    files.push({ name: basename(entry, extname(entry)), type, source: await readFile(join(dir, entry), "utf8") });
  }
  if (!files.some((f) => f.name === "appsscript")) {
    throw new Error(`${dir} has no appsscript.json manifest; pushing without one would delete the project's manifest.`);
  }
  return call("PUT", `${SCRIPT_URL}/${encodeURIComponent(scriptId)}/content`, { files });
}
