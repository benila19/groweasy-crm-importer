"use client";

import { useMemo, useState } from "react";
import Papa from "papaparse";
import FileUpload from "@/components/FileUpload";
import DataTable from "@/components/DataTable";
import StatCard from "@/components/StatCard";
import { extractCrmRecords } from "@/lib/api";
import { CRM_FIELDS, ExtractionResult, RawRow } from "@/types/crm";

type Step = "upload" | "preview" | "processing" | "results";

export default function Home() {
  const [step, setStep] = useState<Step>("upload");
  const [fileName, setFileName] = useState<string>("");
  const [rawColumns, setRawColumns] = useState<string[]>([]);
  const [rawRows, setRawRows] = useState<RawRow[]>([]);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [result, setResult] = useState<ExtractionResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [darkMode, setDarkMode] = useState(false);

  const handleFileSelected = (file: File) => {
    setError(null);
    setFileName(file.name);

    Papa.parse<RawRow>(file, {
      header: true,
      skipEmptyLines: true,
      complete: (results) => {
        if (!results.data.length) {
          setError("This CSV appears to have no data rows.");
          return;
        }
        setRawColumns(results.meta.fields || []);
        setRawRows(results.data);
        setStep("preview");
      },
      error: (err) => setError(`Failed to parse CSV: ${err.message}`),
    });
  };

  const handleConfirm = async () => {
    setStep("processing");
    setError(null);
    setProgress({ done: 0, total: rawRows.length });
    try {
      const res = await extractCrmRecords(rawRows, {
        onProgress: (done, total) => setProgress({ done, total }),
      });
      setResult(res);
      setStep("results");
    } catch (err: any) {
      setError(err.message || "AI extraction failed. Please try again.");
      setStep("preview");
    }
  };

  const reset = () => {
    setStep("upload");
    setFileName("");
    setRawColumns([]);
    setRawRows([]);
    setResult(null);
    setError(null);
  };

  const skippedRows = useMemo(
    () => result?.skipped.map((s) => ({ ...s.row, __reason: s.reason })) || [],
    [result]
  );
  const skippedColumns = useMemo(() => {
    const cols = new Set<string>();
    skippedRows.forEach((r) => Object.keys(r).forEach((k) => cols.add(k)));
    return Array.from(cols);
  }, [skippedRows]);

  return (
    <div className={darkMode ? "dark" : ""}>
      <main className="min-h-screen bg-slate-50 dark:bg-slate-950 transition-colors">
        <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
          <header className="mb-8 flex items-center justify-between">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                GrowEasy CRM Importer
              </h1>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                Upload any CSV — AI maps it into GrowEasy CRM format automatically.
              </p>
            </div>
            <button
              onClick={() => setDarkMode((d) => !d)}
              className="rounded-full border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-900"
            >
              {darkMode ? "☀️ Light" : "🌙 Dark"}
            </button>
          </header>

          <StepIndicator step={step} />

          {error && (
            <div className="mb-6 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-400">
              {error}
            </div>
          )}

          {step === "upload" && (
            <section className="mt-6">
              <FileUpload onFileSelected={handleFileSelected} />
            </section>
          )}

          {step === "preview" && (
            <section className="mt-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-medium text-slate-700 dark:text-slate-300">{fileName}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {rawRows.length} row{rawRows.length !== 1 ? "s" : ""} · {rawColumns.length} column
                    {rawColumns.length !== 1 ? "s" : ""} detected
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={reset}
                    className="rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-900"
                  >
                    Choose different file
                  </button>
                  <button
                    onClick={handleConfirm}
                    className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500"
                  >
                    Confirm & Import
                  </button>
                </div>
              </div>
              <DataTable columns={rawColumns} rows={rawRows as any} />
            </section>
          )}

          {step === "processing" && (
            <section className="mt-16 flex flex-col items-center justify-center gap-4 text-center">
              <div className="h-10 w-10 animate-spin rounded-full border-4 border-indigo-200 border-t-indigo-600" />
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                AI is mapping your leads into GrowEasy CRM format…
              </p>
              <div className="w-64">
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                  <div
                    className="h-full rounded-full bg-indigo-600 transition-all"
                    style={{
                      width: `${progress.total ? Math.round((progress.done / progress.total) * 100) : 0}%`,
                    }}
                  />
                </div>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {progress.done} / {progress.total} rows processed
                </p>
              </div>
            </section>
          )}

          {step === "results" && result && (
            <section className="mt-6 space-y-6">
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                <StatCard label="Total Rows" value={rawRows.length} />
                <StatCard label="Imported" value={result.totalImported} tone="success" />
                <StatCard label="Skipped" value={result.totalSkipped} tone="warning" />
                <StatCard
                  label="Success Rate"
                  value={rawRows.length ? `${Math.round((result.totalImported / rawRows.length) * 100)}%` : "0%"}
                />
              </div>

              <div>
                <h2 className="mb-2 text-sm font-semibold text-slate-700 dark:text-slate-300">
                  Imported CRM Records ({result.totalImported})
                </h2>
                <DataTable columns={CRM_FIELDS} rows={result.records as any} emptyLabel="No records were imported." />
              </div>

              {result.totalSkipped > 0 && (
                <div>
                  <h2 className="mb-2 text-sm font-semibold text-slate-700 dark:text-slate-300">
                    Skipped Records ({result.totalSkipped})
                  </h2>
                  <DataTable columns={skippedColumns} rows={skippedRows as any} emptyLabel="No skipped rows." />
                </div>
              )}

              <button
                onClick={reset}
                className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500"
              >
                Import another CSV
              </button>
            </section>
          )}
        </div>
      </main>
    </div>
  );
}

function StepIndicator({ step }: { step: Step }) {
  const steps: { key: Step; label: string }[] = [
    { key: "upload", label: "Upload" },
    { key: "preview", label: "Preview" },
    { key: "processing", label: "AI Processing" },
    { key: "results", label: "Results" },
  ];
  const activeIndex = steps.findIndex((s) => s.key === step);

  return (
    <div className="flex items-center gap-2">
      {steps.map((s, i) => (
        <div key={s.key} className="flex items-center gap-2">
          <div
            className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-semibold
              ${i <= activeIndex ? "bg-indigo-600 text-white" : "bg-slate-200 text-slate-500 dark:bg-slate-800 dark:text-slate-400"}`}
          >
            {i + 1}
          </div>
          <span
            className={`text-xs font-medium ${i <= activeIndex ? "text-slate-800 dark:text-slate-200" : "text-slate-400 dark:text-slate-600"}`}
          >
            {s.label}
          </span>
          {i < steps.length - 1 && <div className="h-px w-8 bg-slate-300 dark:bg-slate-700" />}
        </div>
      ))}
    </div>
  );
}
