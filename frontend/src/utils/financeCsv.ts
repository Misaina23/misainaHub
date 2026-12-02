export function buildFinanceCsv(rows: Array<Array<string | number | null | undefined>>): string {
  return rows
    .map((row) =>
      row
        .map((value) => {
          let text = value === null || value === undefined ? '' : String(value);
          if (typeof value === 'string' && /^[\s]*[=+\-@]/.test(value)) {
            text = `'${text}`;
          }
          return `"${text.replace(/"/g, '""')}"`;
        })
        .join(';')
    )
    .join('\r\n');
}
