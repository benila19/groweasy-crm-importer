import { ExtractionResult, RawRow } from "@/types/crm";

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8080";

interface ExtractCallbacks {
  onProgress?: (done: number, total: number) => void;
}

/**
 * Calls POST /api/extract with the already-parsed preview rows, and
 * consumes the Server-Sent Events stream for live progress + final result.
 */
export async function extractCrmRecords(
  rows: RawRow[],
  { onProgress }: ExtractCallbacks = {}
): Promise<ExtractionResult> {
  const response = await fetch(`${API_BASE}/api/extract`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ rows }),
  });

  if (!response.ok || !response.body) {
    const errBody = await response.json().catch(() => ({}));
    throw new Error(errBody?.error || `Request failed with status ${response.status}`);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  return new Promise<ExtractionResult>((resolve, reject) => {
    (async () => {
      try {
        // eslint-disable-next-line no-constant-condition
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          const events = buffer.split("\n\n");
          buffer = events.pop() || "";

          for (const chunk of events) {
            const eventMatch = chunk.match(/^event: (.+)$/m);
            const dataMatch = chunk.match(/^data: (.+)$/m);
            if (!eventMatch || !dataMatch) continue;

            const eventName = eventMatch[1].trim();
            const data = JSON.parse(dataMatch[1]);

            if (eventName === "progress") {
              onProgress?.(data.done, data.total);
            } else if (eventName === "done") {
              resolve(data as ExtractionResult);
              return;
            } else if (eventName === "error") {
              reject(new Error(data.error || "Extraction failed"));
              return;
            }
          }
        }
        reject(new Error("Stream ended before extraction completed"));
      } catch (err) {
        reject(err);
      }
    })();
  });
}
