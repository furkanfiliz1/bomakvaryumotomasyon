import { Fragment, ReactNode, useState } from 'react';
import {
  Button,
  Checkbox,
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

export function RecordActions({
  edit,
  remove,
  reason,
  removeReason,
}: {
  edit?: () => void;
  remove?: () => void;
  reason?: string;
  removeReason?: string;
}) {
  const note = reason || removeReason;
  return (
    <span className="bom-tools" title={note}>
      {edit && (
        <IconButton size="small" aria-label="Düzenle" title="Düzenle" disabled={!!reason} onClick={edit}>
          <Edit />
        </IconButton>
      )}
      {remove && (
        <IconButton size="small" color="error" aria-label="Sil" title="Sil" disabled={!!note} onClick={remove}>
          <Delete />
        </IconButton>
      )}
      {note && <small>{note}</small>}
    </span>
  );
}

type Column<T> = [label: string, cell: (row: T) => ReactNode, sortValue?: (row: T) => string | number | undefined];

export function RecordTable<T extends { id?: string }>({
  rows,
  columns,
  actions,
  detail,
  bulk,
}: {
  rows: T[];
  columns: Column<T>[];
  actions?: (row: T) => ReactNode;
  detail?: (row: T) => ReactNode;
  bulk?: { remove: (rows: T[]) => void; busy?: boolean; reason?: (row: T) => string | undefined };
}) {
  const [picked, setPicked] = useState<Set<string>>(new Set());
  // Only rows still listed count, so a filter change never deletes hidden records.
  const selectable = bulk ? rows.filter((r) => r.id && !bulk.reason?.(r)) : [];
  const selected = selectable.filter((r) => picked.has(r.id!));
  const allSelected = !!selectable.length && selected.length === selectable.length;
  const selectAll = (
    <Checkbox
      size="small"
      inputProps={{ 'aria-label': 'Tümünü seç' }}
      checked={allSelected}
      indeterminate={!allSelected && !!selected.length}
      disabled={!selectable.length || bulk?.busy}
      onChange={() => setPicked(new Set(allSelected ? [] : selectable.map((r) => r.id!)))}
    />
  );
  function pick(id: string) {
    const next = new Set(picked);
    if (!next.delete(id)) next.add(id);
    setPicked(next);
  }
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
  const length = columns.length + Number(tools) + Number(!!bulk);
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
      {bulk && !!rows.length && (
        <div className="bom-bulk">
          <label className="bom-bulk-all">{selectAll}Tümünü seç</label>
          <span>{selected.length.toLocaleString('tr-TR')} seçili</span>
          <Button
            size="small"
            color="error"
            variant="outlined"
            startIcon={<Delete />}
            disabled={!selected.length || bulk.busy}
            onClick={() => bulk.remove(selected)}
          >
            Seçilenleri sil
          </Button>
        </div>
      )}
      <TableContainer>
        <Table className="bom-report" size="small">
          <TableHead>
            <TableRow>
              {bulk && (
                <TableCell padding="checkbox" className="bom-check">
                  {selectAll}
                </TableCell>
              )}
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
                  <TableRow selected={!!bulk && selected.includes(row)}>
                    {bulk && (
                      <TableCell padding="checkbox" data-label="Seç" className="bom-check">
                        <Checkbox
                          size="small"
                          inputProps={{ 'aria-label': 'Kaydı seç' }}
                          title={bulk.reason?.(row)}
                          checked={selected.includes(row)}
                          disabled={!row.id || !!bulk.reason?.(row) || bulk.busy}
                          onChange={() => pick(row.id!)}
                        />
                      </TableCell>
                    )}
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
