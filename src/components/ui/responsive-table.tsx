import type { ReactNode } from "react";

export type TableColumn<Row> = {
  key: keyof Row;
  header: string;
  render?: (value: Row[keyof Row], row: Row) => ReactNode;
};

export function ResponsiveTable<Row extends { id: string }>({
  columns,
  rows,
  getPrimaryLabel,
}: {
  columns: TableColumn<Row>[];
  rows: Row[];
  getPrimaryLabel: (row: Row) => string;
}) {
  return (
    <div className="border-border overflow-hidden rounded-xl border">
      <div className="hidden overflow-x-auto sm:block">
        <table className="w-full border-collapse text-left text-sm">
          <thead className="bg-muted/70">
            <tr>
              {columns.map((column) => (
                <th
                  key={String(column.key)}
                  scope="col"
                  className="text-secondary px-4 py-3 font-medium"
                >
                  {column.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-border divide-y">
            {rows.map((row) => (
              <tr key={row.id}>
                {columns.map((column) => (
                  <td key={String(column.key)} className="px-4 py-3">
                    {column.render
                      ? column.render(row[column.key], row)
                      : String(row[column.key] ?? "")}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="divide-border divide-y sm:hidden">
        {rows.map((row) => (
          <li key={row.id} className="space-y-3 p-4">
            <h3 className="font-medium">{getPrimaryLabel(row)}</h3>
            {columns.slice(1).map((column) => (
              <p
                key={String(column.key)}
                className="text-secondary flex justify-between gap-3 text-sm"
              >
                <span>{column.header}</span>
                <span className="text-foreground text-right">
                  {column.render
                    ? column.render(row[column.key], row)
                    : String(row[column.key] ?? "")}
                </span>
              </p>
            ))}
          </li>
        ))}
      </ul>
    </div>
  );
}
