import { useLayoutEffect, useRef } from 'react';
import { Table, TableProps } from '@mui/material';

// Use the same localized headings in both layouts, including CSV report totals.
export function ResponsiveTable(props: TableProps) {
  const ref = useRef<HTMLTableElement>(null);
  useLayoutEffect(() => {
    const table = ref.current;
    if (!table?.tHead) return;
    const headers = Array.from(table.tHead.rows[0].cells, (c) => c.textContent?.trim() || '');
    for (const section of Array.from(table.tBodies)) {
      for (const row of Array.from(section.rows)) {
        let i = 0;
        for (const cell of Array.from(row.cells)) {
          cell.dataset.label = cell.colSpan === 1 ? headers[i] || '' : '';
          i += cell.colSpan;
        }
      }
    }
  });
  return <Table {...props} ref={ref} className="bom-report" />;
}
