import path from "node:path";
import { GoogleGenAI, type Document, type FileSearchStore } from "@google/genai";
import { isGeminiConfigured } from "@/lib/clients/gemini";

const SUPPORTED_MIME_BY_EXT: Record<string, string> = {
  ".pdf": "application/pdf",
  ".txt": "text/plain",
  ".md": "text/markdown",
  ".markdown": "text/markdown",
  ".csv": "text/csv",
  ".json": "application/json",
  ".html": "text/html",
  ".htm": "text/html",
  ".docx":
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".doc": "application/msword",
  ".rtf": "application/rtf",
  ".xml": "application/xml",
};

export const SUPPORTED_PLAYBOOK_EXTENSIONS = Object.keys(SUPPORTED_MIME_BY_EXT);

export interface FileSearchStoreSummary {
  name: string;
  displayName: string;
  activeDocumentsCount: number;
  pendingDocumentsCount: number;
  failedDocumentsCount: number;
  sizeBytes: number;
  createTime?: string;
  updateTime?: string;
}

export interface FileSearchDocumentSummary {
  name: string;
  displayName: string;
  mimeType: string;
  sizeBytes: number;
  state: string;
  updateTime?: string;
}

function getGenAIClient(): GoogleGenAI {
  if (!isGeminiConfigured()) {
    throw new Error(
      "GEMINI_API_KEY is not configured. Add it to your environment variables first."
    );
  }
  return new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
}

export function inferMimeTypeFromFileName(
  fileName: string,
  providedMimeType?: string
): string | null {
  const cleanProvided = providedMimeType?.split(";")[0]?.trim().toLowerCase();
  const ext = path.extname(fileName).toLowerCase();
  if (ext && SUPPORTED_MIME_BY_EXT[ext]) {
    // Prefer canonical extension MIME for markdown/text when browser sends application/octet-stream
    if (
      !cleanProvided ||
      cleanProvided === "application/octet-stream" ||
      ext === ".md" ||
      ext === ".markdown"
    ) {
      return SUPPORTED_MIME_BY_EXT[ext];
    }
    return cleanProvided;
  }
  if (
    cleanProvided &&
    Object.values(SUPPORTED_MIME_BY_EXT).includes(cleanProvided)
  ) {
    return cleanProvided;
  }
  return null;
}

function toStoreSummary(store: FileSearchStore): FileSearchStoreSummary {
  return {
    name: store.name || "",
    displayName: store.displayName || store.name || "Unnamed Store",
    activeDocumentsCount: Number(store.activeDocumentsCount ?? 0) || 0,
    pendingDocumentsCount: Number(store.pendingDocumentsCount ?? 0) || 0,
    failedDocumentsCount: Number(store.failedDocumentsCount ?? 0) || 0,
    sizeBytes: Number(store.sizeBytes ?? 0) || 0,
    createTime: store.createTime,
    updateTime: store.updateTime,
  };
}

function toDocSummary(doc: Document): FileSearchDocumentSummary {
  return {
    name: doc.name || "",
    displayName: doc.displayName || doc.name || "Untitled Document",
    mimeType: doc.mimeType || "text/plain",
    sizeBytes: Number(doc.sizeBytes ?? 0) || 0,
    state: String(doc.state ?? "STATE_UNSPECIFIED"),
    updateTime: doc.updateTime,
  };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isTransientUploadError(err: unknown): boolean {
  const status = Number(
    (err as { status?: number; code?: number })?.status ??
      (err as { status?: number; code?: number })?.code ??
      0
  );
  if (status === 429 || status === 500 || status === 502 || status === 503) {
    return true;
  }
  const msg = err instanceof Error ? err.message : String(err);
  return /429|503|rate limit|temporar|timeout|ECONNRESET/i.test(msg);
}

export async function listFileSearchStores(): Promise<
  FileSearchStoreSummary[]
> {
  const ai = getGenAIClient();
  const pager = await ai.fileSearchStores.list({ config: { pageSize: 20 } });
  const results: FileSearchStoreSummary[] = [];
  for await (const store of pager) {
    if (store.name) {
      results.push(toStoreSummary(store));
    }
    if (results.length >= 50) break;
  }
  return results;
}

export async function createFileSearchStore(
  displayName: string
): Promise<FileSearchStoreSummary> {
  const ai = getGenAIClient();
  const cleanName = displayName.trim() || "Niche Directory Playbook";
  const created = await ai.fileSearchStores.create({
    config: {
      displayName: cleanName,
    },
  });
  return toStoreSummary(created);
}

export async function getFileSearchStore(
  storeName: string
): Promise<FileSearchStoreSummary> {
  const ai = getGenAIClient();
  const store = await ai.fileSearchStores.get({ name: storeName });
  return toStoreSummary(store);
}

export async function deleteFileSearchStore(
  storeName: string,
  force = true
): Promise<void> {
  const ai = getGenAIClient();
  await ai.fileSearchStores.delete({
    name: storeName,
    config: { force },
  });
}

export async function listFileSearchDocuments(
  storeName: string,
  maxDocs = 300
): Promise<FileSearchDocumentSummary[]> {
  const ai = getGenAIClient();
  const pager = await ai.fileSearchStores.documents.list({
    parent: storeName,
    config: { pageSize: 20 },
  });
  const docs: FileSearchDocumentSummary[] = [];
  for await (const doc of pager) {
    if (doc.name) {
      docs.push(toDocSummary(doc));
    }
    if (docs.length >= maxDocs) break;
  }
  return docs;
}

export async function deleteFileSearchDocument(
  documentName: string
): Promise<void> {
  const ai = getGenAIClient();
  await ai.fileSearchStores.documents.delete({
    name: documentName,
    config: { force: true },
  });
}

async function pollUploadOperation(
  ai: GoogleGenAI,
  initialOp: Awaited<
    ReturnType<GoogleGenAI["fileSearchStores"]["uploadToFileSearchStore"]>
  >,
  timeoutMs = 90_000
): Promise<{ documentName?: string; done: boolean }> {
  let operation = initialOp;
  const startedAt = Date.now();

  while (!operation.done) {
    if (Date.now() - startedAt > timeoutMs) {
      return {
        done: false,
        documentName: operation.response?.documentName,
      };
    }
    await sleep(1500);
    operation = await ai.operations.get({ operation });
  }

  if (operation.error) {
    const errMsg =
      typeof operation.error.message === "string"
        ? operation.error.message
        : JSON.stringify(operation.error);
    throw new Error(`Gemini File Search indexing failed: ${errMsg}`);
  }

  return {
    done: true,
    documentName: operation.response?.documentName,
  };
}

export async function uploadBlobToFileSearchStore(params: {
  storeName: string;
  blob: Blob;
  displayName: string;
  mimeType: string;
  waitForCompletion?: boolean;
  timeoutMs?: number;
}): Promise<{ documentName?: string; done: boolean }> {
  const ai = getGenAIClient();
  const maxAttempts = 3;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const op = await ai.fileSearchStores.uploadToFileSearchStore({
        fileSearchStoreName: params.storeName,
        file: params.blob,
        config: {
          displayName: params.displayName,
          mimeType: params.mimeType,
        },
      });
      if (params.waitForCompletion === false) {
        return { done: Boolean(op.done), documentName: op.response?.documentName };
      }
      return await pollUploadOperation(ai, op, params.timeoutMs);
    } catch (err) {
      if (attempt < maxAttempts && isTransientUploadError(err)) {
        await sleep(1500 * attempt);
        continue;
      }
      throw err;
    }
  }

  return { done: false };
}

export async function uploadLocalFileToFileSearchStore(params: {
  storeName: string;
  filePath: string;
  displayName?: string;
  mimeType?: string;
  timeoutMs?: number;
}): Promise<{ documentName?: string; done: boolean }> {
  const ai = getGenAIClient();
  const displayName = params.displayName || path.basename(params.filePath);
  const mimeType =
    params.mimeType || inferMimeTypeFromFileName(params.filePath) || "text/plain";
  const maxAttempts = 4;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const op = await ai.fileSearchStores.uploadToFileSearchStore({
        fileSearchStoreName: params.storeName,
        file: params.filePath,
        config: {
          displayName,
          mimeType,
        },
      });
      return await pollUploadOperation(ai, op, params.timeoutMs ?? 120_000);
    } catch (err) {
      if (attempt < maxAttempts && isTransientUploadError(err)) {
        await sleep(2000 * attempt);
        continue;
      }
      throw err;
    }
  }

  return { done: false };
}
