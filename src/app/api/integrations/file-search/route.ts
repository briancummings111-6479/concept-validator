import { NextResponse, type NextRequest } from "next/server";
import {
  createFileSearchStore,
  deleteFileSearchDocument,
  deleteFileSearchStore,
  getFileSearchStore,
  inferMimeTypeFromFileName,
  listFileSearchDocuments,
  listFileSearchStores,
  uploadBlobToFileSearchStore,
  type FileSearchDocumentSummary,
  type FileSearchStoreSummary,
} from "@/lib/clients/file-search";
import { isGeminiConfigured } from "@/lib/clients/gemini";
import { getFileSearchConfig, setFileSearchConfig } from "@/lib/settings";

export const maxDuration = 120;

export async function GET(request: NextRequest) {
  try {
    const config = await getFileSearchConfig();
    if (!isGeminiConfigured()) {
      return NextResponse.json({
        geminiConfigured: false,
        config,
        stores: [] as FileSearchStoreSummary[],
        activeStore: null as FileSearchStoreSummary | null,
        documents: [] as FileSearchDocumentSummary[],
      });
    }

    const includeDocs =
      request.nextUrl.searchParams.get("includeDocs") === "1";
    const stores = await listFileSearchStores();
    let activeStore: FileSearchStoreSummary | null = null;
    let documents: FileSearchDocumentSummary[] = [];

    if (config.storeName) {
      try {
        activeStore = await getFileSearchStore(config.storeName);
        if (includeDocs) {
          documents = await listFileSearchDocuments(config.storeName, 300);
        }
      } catch (err) {
        console.warn("Failed to fetch active File Search store:", err);
      }
    }

    return NextResponse.json({
      geminiConfigured: true,
      config,
      stores,
      activeStore,
      documents,
    });
  } catch (err) {
    console.error("GET /api/integrations/file-search error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to load Gemini File Search stores.",
      },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    if (!isGeminiConfigured()) {
      return NextResponse.json(
        {
          error:
            "GEMINI_API_KEY is not configured. Add it to your environment variables first.",
        },
        { status: 400 }
      );
    }

    const contentType = request.headers.get("content-type") || "";
    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      const config = await getFileSearchConfig();
      const targetStoreName =
        String(formData.get("storeName") ?? "").trim() || config.storeName;

      if (!targetStoreName) {
        return NextResponse.json(
          { error: "Create or select a File Search Store before uploading." },
          { status: 400 }
        );
      }

      const rawFiles = formData.getAll("files");
      const files = rawFiles.filter((f): f is File => f instanceof File);
      if (files.length === 0) {
        return NextResponse.json(
          { error: "No files were included in the upload." },
          { status: 400 }
        );
      }

      const uploaded: { fileName: string; documentName?: string; done: boolean }[] =
        [];
      const failed: { fileName: string; error: string }[] = [];

      for (const file of files) {
        const mimeType = inferMimeTypeFromFileName(file.name, file.type);
        if (!mimeType) {
          failed.push({
            fileName: file.name,
            error:
              "Unsupported file format. Supported: .md, .txt, .pdf, .docx, .csv, .json, .html",
          });
          continue;
        }
        try {
          const res = await uploadBlobToFileSearchStore({
            storeName: targetStoreName,
            blob: file,
            displayName: file.name,
            mimeType,
            waitForCompletion: files.length <= 5,
            timeoutMs: 45_000,
          });
          uploaded.push({
            fileName: file.name,
            documentName: res.documentName,
            done: res.done,
          });
        } catch (err) {
          failed.push({
            fileName: file.name,
            error: err instanceof Error ? err.message : String(err),
          });
        }
      }

      const [activeStore, documents] = await Promise.all([
        getFileSearchStore(targetStoreName).catch(() => null),
        listFileSearchDocuments(targetStoreName, 300).catch(() => []),
      ]);

      return NextResponse.json({
        ok: true,
        uploaded,
        failed,
        activeStore,
        documents,
      });
    }

    const body = (await request.json()) as {
      action?:
        | "create_store"
        | "select_store"
        | "disconnect_store"
        | "delete_store"
        | "delete_document"
        | "save_config";
      displayName?: string;
      storeName?: string;
      documentName?: string;
      useInDirectoryDiscovery?: boolean;
      useInDirectoryPillars?: boolean;
    };

    if (body.action === "create_store") {
      const created = await createFileSearchStore(
        body.displayName || "Niche Directory Playbook"
      );
      const nextConfig = await setFileSearchConfig({
        storeName: created.name,
        storeDisplayName: created.displayName,
      });
      const stores = await listFileSearchStores();
      return NextResponse.json({
        ok: true,
        config: nextConfig,
        activeStore: created,
        stores,
        documents: [],
      });
    }

    if (body.action === "select_store") {
      const targetName = String(body.storeName ?? "").trim();
      if (!targetName) {
        return NextResponse.json(
          { error: "storeName is required." },
          { status: 400 }
        );
      }
      const activeStore = await getFileSearchStore(targetName);
      const nextConfig = await setFileSearchConfig({
        storeName: activeStore.name,
        storeDisplayName: activeStore.displayName,
      });
      const documents = await listFileSearchDocuments(activeStore.name, 300);
      return NextResponse.json({
        ok: true,
        config: nextConfig,
        activeStore,
        documents,
      });
    }

    if (body.action === "disconnect_store") {
      const nextConfig = await setFileSearchConfig({
        storeName: "",
        storeDisplayName: "",
      });
      return NextResponse.json({
        ok: true,
        config: nextConfig,
        activeStore: null,
        documents: [],
      });
    }

    if (body.action === "delete_store") {
      const targetName = String(body.storeName ?? "").trim();
      if (!targetName) {
        return NextResponse.json(
          { error: "storeName is required." },
          { status: 400 }
        );
      }
      await deleteFileSearchStore(targetName, true);
      const current = await getFileSearchConfig();
      const nextConfig =
        current.storeName === targetName
          ? await setFileSearchConfig({ storeName: "", storeDisplayName: "" })
          : current;
      const stores = await listFileSearchStores();
      return NextResponse.json({
        ok: true,
        config: nextConfig,
        stores,
        activeStore: null,
        documents: [],
      });
    }

    if (body.action === "delete_document") {
      const docName = String(body.documentName ?? "").trim();
      if (!docName) {
        return NextResponse.json(
          { error: "documentName is required." },
          { status: 400 }
        );
      }
      await deleteFileSearchDocument(docName);
      const current = await getFileSearchConfig();
      const [activeStore, documents] = current.storeName
        ? await Promise.all([
            getFileSearchStore(current.storeName).catch(() => null),
            listFileSearchDocuments(current.storeName, 300).catch(() => []),
          ])
        : [null, []];
      return NextResponse.json({
        ok: true,
        activeStore,
        documents,
      });
    }

    if (body.action === "save_config") {
      const nextConfig = await setFileSearchConfig({
        useInDirectoryDiscovery: body.useInDirectoryDiscovery,
        useInDirectoryPillars: body.useInDirectoryPillars,
      });
      return NextResponse.json({ ok: true, config: nextConfig });
    }

    return NextResponse.json(
      { error: "Unsupported File Search action." },
      { status: 400 }
    );
  } catch (err) {
    console.error("POST /api/integrations/file-search error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to run File Search operation.",
      },
      { status: 500 }
    );
  }
}
