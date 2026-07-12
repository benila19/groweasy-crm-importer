interface Props {
  columns: string[];
  rows: Record<string, string>[];
  maxHeight?: string;
  emptyLabel?: string;
}

export default function DataTable({ columns, rows, maxHeight = "60vh", emptyLabel = "No rows" }: Props) {
  if (rows.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-8 text-center text-sm text-slate-500 dark:text-slate-400">
        {emptyLabel}
      </div>
    );
  }

  return (
    <div
      className="overflow-auto rounded-xl border border-slate-200 dark:border-slate-800"
      style={{ maxHeight }}
    >
      <table className="min-w-full border-collapse text-sm">
        <thead className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-900">
          <tr>
            {columns.map((col) => (
              <th
                key={col}
                className="whitespace-nowrap border-b border-slate-200 dark:border-slate-800 px-4 py-2.5 text-left font-semibold text-slate-600 dark:text-slate-300"
              >
                {col}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr
              key={i}
              className="odd:bg-white even:bg-slate-50 dark:odd:bg-slate-950 dark:even:bg-slate-900/50 hover:bg-indigo-50 dark:hover:bg-indigo-950/30"
            >
              {columns.map((col) => (
                <td key={col} className="whitespace-nowrap px-4 py-2 text-slate-700 dark:text-slate-300">
                  {row[col] ?? ""}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
