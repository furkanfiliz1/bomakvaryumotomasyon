import { Fragment, ReactNode, useState } from 'react';
import {
  IconButton,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TablePagination,
  TableRow,
  TableSortLabel,
} from '@mui/material';
import Edit from '@mui/icons-material/EditOutlined';
import Delete from '@mui/icons-material/DeleteOutline';
import ExpandMore from '@mui/icons-material/ExpandMore';

export function RecordActions({ edit, remove, reason }: { edit?: () => void; remove?: () => void; reason?: string }) {
  return (
    <span className="bom-tools" title={reason}>
      {edit && (
        <IconButton size="small" aria-label="Düzenle" title="Düzenle" disabled={!!reason} onClick={edit}>
          <Edit />
        </IconButton>
      )}
      {remove && (
        <IconButton size="small" color="error" aria-label="Sil" title="Sil" disabled={!!reason} onClick={remove}>
          <Delete />
        </IconButton>
      )}
      {reason && <small>{reason}</small>}
    </span>
  );
}

type Column<T> = [label: string, cell: (row: T) => ReactNode, sortValue?: (row: T) => string | number | undefined];

export function RecordTable<T extends { id?: string }>({
  rows,
  columns,
  actions,
  detail,
}: {
  rows: T[];
  columns: Column<T>[];
  actions?: (row: T) => ReactNode;
  detail?: (row: T) => ReactNode;
}) {
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(25);
  const [expanded, setExpanded] = useState<string>();
  const [sort, setSort] = useState({ index: -1, desc: false });
  const value = columns[sort.index]?.[2];
  const sorted = value
    ? [...rows].sort((a, b) => {
        const left = value(a) ?? '',
          right = value(b) ?? '';
        const diff =
          typeof left === 'number' && typeof right === 'number'
            ? left - right
            : String(left).localeCompare(String(right), 'tr', { numeric: true });
        return sort.desc ? -diff : diff;
      })
    : rows;
  const current = Math.min(page, Math.max(0, Math.ceil(rows.length / size) - 1));
  const tools = !!(actions || detail);
  const length = columns.length + Number(tools);
  function changeSort(index: number) {
    setSort({ index, desc: index === sort.index && !sort.desc });
    setPage(0);
  }
  return (
    <>
      {columns.some((c) => c[2]) && (
        <select
          className="bom-sort"
          aria-label="Sırala"
          value={sort.index}
          onChange={(e) => changeSort(Number(e.target.value))}
        >
          <option value={-1}>Varsayılan sıralama</option>
          {columns.map(
            ([label, , sortValue], i) =>
              sortValue && (
                <option key={label} value={i}>
                  {label}
                </option>
              ),
          )}
        </select>
      )}
      {value && <ButtonDirection desc={sort.desc} toggle={() => changeSort(sort.index)} />}
      <TableContainer>
        <Table className="bom-report" size="small">
          <TableHead>
            <TableRow>
              {columns.map(([label, , sortValue], i) => (
                <TableCell key={label} sortDirection={i === sort.index ? (sort.desc ? 'desc' : 'asc') : false}>
                  {sortValue ? (
                    <TableSortLabel
                      hideSortIcon
                      active={i === sort.index}
                      direction={sort.desc ? 'desc' : 'asc'}
                      onClick={() => changeSort(i)}
                    >
                      {label}
                    </TableSortLabel>
                  ) : (
                    label
                  )}
                </TableCell>
              ))}
              {tools && (
                <TableCell align="right" className="bom-tools-cell">
                  İşlemler
                </TableCell>
              )}
            </TableRow>
          </TableHead>
          <TableBody>
            {!rows.length && (
              <TableRow>
                <TableCell className="bom-empty" colSpan={length}>
                  Bu seçimle eşleşen kayıt yok.
                </TableCell>
              </TableRow>
            )}
            {sorted.slice(current * size, (current + 1) * size).map((row, i) => {
              const key = row.id || String(i);
              const open = expanded === key;
              return (
                <Fragment key={key}>
                  <TableRow>
                    {columns.map(([label, cell]) => (
                      <TableCell key={label} data-label={label}>
                        <div>{cell(row) ?? '—'}</div>
                      </TableCell>
                    ))}
                    {tools && (
                      <TableCell align="right" data-label="İşlemler" className="bom-tools-cell">
                        <div className="bom-tools">
                          {detail && (
                            <IconButton
                              size="small"
                              aria-label="Detaylar"
                              aria-expanded={open}
                              onClick={() => setExpanded(open ? undefined : key)}
                            >
                              <ExpandMore sx={{ transform: open ? 'rotate(180deg)' : undefined }} />
                            </IconButton>
                          )}
                          {actions?.(row)}
                        </div>
                      </TableCell>
                    )}
                  </TableRow>
                  {detail && open && (
                    <TableRow>
                      <TableCell colSpan={length} className="bom-detail">
                        <div>{detail(row)}</div>
                      </TableCell>
                    </TableRow>
                  )}
                </Fragment>
              );
            })}
          </TableBody>
        </Table>
      </TableContainer>
      {rows.length > 10 && (
        <TablePagination
          component="div"
          count={rows.length}
          rowsPerPage={size}
          page={current}
          rowsPerPageOptions={[10, 25, 50, 100]}
          onPageChange={(_, p) => setPage(p)}
          onRowsPerPageChange={(e) => {
            setSize(Number(e.target.value));
            setPage(0);
          }}
        />
      )}
    </>
  );
}
function ButtonDirection({ desc, toggle }: { desc: boolean; toggle: () => void }) {
  return (
    <button className="bom-sort" onClick={toggle}>
      {desc ? 'Azalan ↓' : 'Artan ↑'}
    </button>
  );
}
