import { Router, Request, Response } from "express";
import multer from "multer";
import { parseCsv } from "../services/csvParser";
import { extractCrmRecords } from "../services/aiExtractor";
import { RawRow } from "../types/crm";

const router = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });

/**
 * POST /api/extract
 * Accepts either:
 *  - multipart/form-data with a "file" field (raw CSV upload), or
 *  - application/json with { rows: RawRow[] } (already-parsed preview rows)
 * Streams progress via Server-Sent Events, ending with the final result.
 */
router.post("/", upload.single("file"), async (req: Request, res: Response) => {
  let rows: RawRow[];

  try {
    if (req.file) {
      rows = parseCsv(req.file.buffer.toString("utf-8"));
    } else if (req.body?.rows && Array.isArray(req.body.rows)) {
      rows = req.body.rows;
    } else {
      return res.status(400).json({ error: "No CSV file or rows provided" });
    }
  } catch (err: any) {
    return res.status(400).json({ error: `Failed to parse CSV: ${err.message}` });
  }

  if (rows.length === 0) {
    return res.status(400).json({ error: "CSV contains no data rows" });
  }

  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    Connection: "keep-alive",
  });

  const send = (event: string, data: unknown) => {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  try {
    const result = await extractCrmRecords(rows, (done, total) => {
      send("progress", { done, total });
    });
    send("done", result);
  } catch (err: any) {
    send("error", { error: err.message || "Extraction failed" });
  } finally {
    res.end();
  }
});

export default router;
