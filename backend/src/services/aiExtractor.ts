import {
  CRM_FIELDS,
  CRM_STATUS_VALUES,
  DATA_SOURCE_VALUES,
  CrmRecord,
  ExtractionResult,
  RawRow,
  SkippedRecord,
} from "../types/crm";
import { chunkRows } from "./csvParser";
import { buildUserPrompt } from "./promptBuilder";
import { callAi } from "./aiClient";

const BATCH_SIZE = Number(process.env.BATCH_SIZE || 20);
const MAX_RETRIES = Number(process.env.MAX_RETRIES || 2);

function sanitizeRecord(raw: any): CrmRecord {
  const rec: any = {};
  for (const field of CRM_FIELDS) {
    const val = raw?.[field];
    rec[field] = typeof val === "string" ? val.trim() : val ? String(val) : "";
  }
  // Enforce enum constraints - never let a hallucinated value through
  if (!CRM_STATUS_VALUES.includes(rec.crm_status)) rec.crm_status = "";
  if (!DATA_SOURCE_VALUES.includes(rec.data_source)) rec.data_source = "";
  // Guard against literal newlines breaking CSV export downstream
  rec.crm_note = String(rec.crm_note || "").replace(/\r?\n/g, "\\n");
  rec.description = String(rec.description || "").replace(/\r?\n/g, "\\n");
  return rec as CrmRecord;
}

function isUsableRecord(rec: CrmRecord): boolean {
  // Belt-and-braces: enforce rule 7 (must have email or mobile) even if the
  // model forgot to skip it upstream.
  return Boolean(rec.email?.trim() || rec.mobile_without_country_code?.trim());
}

async function extractBatch(
  rows: RawRow[]
): Promise<{ records: CrmRecord[]; skipped: SkippedRecord[] }> {
  let lastError: unknown;

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    try {
      const prompt = buildUserPrompt(rows);
      const raw = await callAi(prompt);
      const parsed = JSON.parse(raw);

      const records: CrmRecord[] = Array.isArray(parsed.records)
        ? parsed.records.map(sanitizeRecord).filter(isUsableRecord)
        : [];

      const skipped: SkippedRecord[] = Array.isArray(parsed.skipped)
        ? parsed.skipped.map((s: any) => ({
            row: s?.row ?? {},
            reason: String(s?.reason || "skipped by AI"),
          }))
        : [];

      return { records, skipped };
    } catch (err) {
      lastError = err;
      // brief backoff before retrying a failed batch
      if (attempt < MAX_RETRIES) {
        await new Promise((r) => setTimeout(r, 500 * (attempt + 1)));
      }
    }
  }

  // All retries exhausted - mark every row in this batch as skipped rather
  // than failing the whole import.
  console.error("Batch extraction failed after retries:", lastError);
  return {
    records: [],
    skipped: rows.map((row) => ({
      row,
      reason: "AI extraction failed for this batch after retries",
    })),
  };
}

export async function extractCrmRecords(
  rows: RawRow[],
  onProgress?: (done: number, total: number) => void
): Promise<ExtractionResult> {
  const batches = chunkRows(rows, BATCH_SIZE);
  const records: CrmRecord[] = [];
  const skipped: SkippedRecord[] = [];

  let done = 0;
  for (const batch of batches) {
    const result = await extractBatch(batch);
    records.push(...result.records);
    skipped.push(...result.skipped);
    done += batch.length;
    onProgress?.(done, rows.length);
  }

  return {
    records,
    skipped,
    totalImported: records.length,
    totalSkipped: skipped.length,
  };
}
