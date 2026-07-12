import { parse } from "csv-parse/sync";
import { RawRow } from "../types/crm";

/**
 * Parses raw CSV text into an array of row objects, keyed by whatever
 * headers the uploaded file actually has. We deliberately do NOT assume
 * fixed column names here - that mapping is the AI's job downstream.
 */
export function parseCsv(csvText: string): RawRow[] {
  if (!csvText || !csvText.trim()) {
    throw new Error("CSV file is empty");
  }

  const records: RawRow[] = parse(csvText, {
    columns: (headerRow: string[]) =>
      headerRow.map((h) => (h ?? "").trim()),
    skip_empty_lines: true,
    trim: true,
    relax_column_count: true,
    bom: true,
  });

  // Drop fully-blank rows (all values empty)
  return records.filter((row) =>
    Object.values(row).some((v) => (v ?? "").toString().trim().length > 0)
  );
}

export function chunkRows<T>(rows: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < rows.length; i += size) {
    chunks.push(rows.slice(i, i + size));
  }
  return chunks;
}
