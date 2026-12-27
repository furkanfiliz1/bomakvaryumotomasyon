import { useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  MenuItem,
  TextField,
} from '@mui/material';
import type { Published, Room } from '../../../types/layout';
import type { Tank } from '../../../types/tank';
import { extent } from '../../../utils/layout';
import { groupPreview, groupingSummary, groupedRackLabels } from '../../../utils/tankGrouping';
import { applyTankGrouping } from '../../../services/layoutService';

export function TankGroupingDialog({
  published,
  tanks,
  room,
  author,
  close,
  done,
}: {
  published: Published;
  tanks: Tank[];
  room: Room;
  author: string;
  close: () => void;
  done: (message: string) => void;
}) {
  const [roomId, setRoomId] = useState(room.id);
  const [selected, setSelected] = useState<string[]>([]);
  const [name, setName] = useState('');
  const [prefix, setPrefix] = useState('');
  const [confirmed, setConfirmed] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const area = published.plan.rooms.find((r) => r.id === roomId) || room;
  const racks = published.plan.racks.filter((r) => r.roomId === roomId);
  const rackLabels = groupedRackLabels(published.plan, tanks, published.tankGrouping);
  const bounds = extent(area.outline);
  const selection = selected.length ? { rackIds: selected, prefix, name } : undefined;
  let preview: ReturnType<typeof groupPreview> | undefined,
    issue = '';
  try {
    preview = groupPreview(published, tanks, selection);
  } catch (e) {
    issue = (e as Error).message;
  }
  const reset = () => {
    setConfirmed('');
    setError('');
  };
  const toggle = (id: string) => {
    setSelected((old) => (old.includes(id) ? old.filter((x) => x !== id) : [...old, id]));
    reset();
  };
  const changed = preview?.rows.filter((r) => r.old !== r.name) || [];
  return (
    <Dialog open fullWidth maxWidth="md" onClose={busy ? undefined : close}>
      <DialogTitle>Setleri grupla ve numaralandır</DialogTitle>
      <DialogContent dividers>
        <Alert severity="info" sx={{ mb: 2 }}>
          Mevcut FF, FY, D ve diğer önekler otomatik gruplandırılır. Farklı bir grup için setleri seçin. Sadece görünen
          numaralar değişir; stok, satış, çift ve yavru kimlikleri korunur.
        </Alert>
        <TextField
          select
          fullWidth
          size="small"
          label="Oda"
          value={roomId}
          disabled={busy}
          onChange={(e) => setRoomId(e.target.value)}
        >
          {published.plan.rooms.map((r) => (
            <MenuItem key={r.id} value={r.id}>
              {published.plan.floors.find((f) => f.id === r.floorId)?.name} / {r.name}
            </MenuItem>
          ))}
        </TextField>
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 2, my: 2 }}>
          <svg
            aria-label="Gruplanacak setleri seç"
            viewBox={`${bounds.x - 10} ${bounds.z - 10} ${bounds.w + 20} ${bounds.d + 20}`}
            style={{ width: '100%', height: 240, background: '#f1f7f9', borderRadius: 8 }}
          >
            <polygon points={area.outline.map((p) => p.x + ',' + p.z).join(' ')} fill="white" stroke="#83a1ae" />
            {racks.map((r) => (
              <g
                key={r.id}
                role="button"
                tabIndex={busy ? -1 : 0}
                aria-label={rackLabels[r.id] || r.name}
                aria-pressed={selected.includes(r.id)}
                transform={`translate(${r.x} ${r.z}) rotate(${r.angle})`}
                onClick={() => !busy && toggle(r.id)}
                onKeyDown={(e) => {
                  if (!busy && (e.key === 'Enter' || e.key === ' ')) {
                    e.preventDefault();
                    toggle(r.id);
                  }
                }}
                style={{ cursor: 'pointer' }}
              >
                <rect
                  x={-r.w / 2}
                  y={-r.d / 2}
                  width={r.w}
                  height={r.d}
                  rx={3}
                  fill={selected.includes(r.id) ? '#ffdfae' : '#d8eaf0'}
                  stroke={selected.includes(r.id) ? '#e68a27' : '#267e99'}
                  strokeWidth={2}
                />
                <text
                  textAnchor="middle"
                  dominantBaseline="middle"
                  fontSize={Math.min(r.d * 0.5, (r.w / Math.max(3, (rackLabels[r.id] || r.name).length)) * 1.5, 22)}
                  fill="#13394e"
                >
                  {rackLabels[r.id] || r.name}
                </text>
              </g>
            ))}
          </svg>
          <Box sx={{ maxHeight: 240, overflow: 'auto' }}>
            <b>{selected.length} set seçili</b>
            {racks.map((r) => (
              <Box key={r.id}>
                <FormControlLabel
                  control={<Checkbox checked={selected.includes(r.id)} disabled={busy} onChange={() => toggle(r.id)} />}
                  label={
                    (rackLabels[r.id] || r.name) +
                    ' · ' +
                    published.plan.tanks
                      .filter((t) => t.rackId === r.id)
                      .reduce((n, t) => n + (tanks.find((a) => a.id === t.id)?.partitions?.length || 1), 0) +
                    ' bölüm'
                  }
                />
              </Box>
            ))}
          </Box>
        </Box>
        {selected.length > 0 && (
          <Box sx={{ display: 'flex', gap: 1, mb: 2 }}>
            <TextField
              fullWidth
              size="small"
              label="Grup adı"
              value={name}
              disabled={busy}
              onChange={(e) => {
                setName(e.target.value);
                reset();
              }}
            />
            <TextField
              size="small"
              label="Önek"
              value={prefix}
              disabled={busy}
              onChange={(e) => {
                setPrefix(e.target.value);
                reset();
              }}
              inputProps={{ maxLength: 5 }}
              sx={{ width: 120 }}
            />
          </Box>
        )}
        {issue && <Alert severity="warning">{issue}</Alert>}
        {preview && (
          <>
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mb: 1 }}>
              {groupingSummary(published.plan, preview.grouping.groups).map((g) => (
                <Box key={g.prefix} sx={{ border: '1px solid #c9dde4', borderRadius: 1, px: 1, py: 0.5 }}>
                  {g.name} · {g.rackIds.length} set /{' '}
                  {
                    preview?.rows.filter((row) =>
                      published.plan.tanks.some((t) => t.id === row.tankId && g.rackIds.includes(t.rackId)),
                    ).length
                  }{' '}
                  bölüm
                </Box>
              ))}
            </Box>
            <b>
              Numara önizlemesi · {preview.rows.length} bölüm · {changed.length} değişiklik
            </b>
            <div className="aq-section-rename-list">
              {preview.rows.map((r) => (
                <div key={r.tankId + '|' + r.sectionId}>
                  <span>{r.old}</span>
                  <b>→ {r.name}</b>
                </div>
              ))}
            </div>
            <FormControlLabel
              control={
                <Checkbox
                  checked={!!preview && confirmed === JSON.stringify(preview)}
                  disabled={busy}
                  onChange={(e) => setConfirmed(e.target.checked ? JSON.stringify(preview) : '')}
                />
              }
              label="Önizlemeyi kontrol ettim; numaraları uygulamayı onaylıyorum."
            />
          </>
        )}
        {error && <Alert severity="error">{error}</Alert>}
      </DialogContent>
      <DialogActions>
        <Button onClick={close} disabled={busy}>
          İptal
        </Button>
        <Button
          disabled={busy || !preview}
          onClick={() => {
            if (!preview) return;
            const blob = new Blob(
              [
                JSON.stringify(
                  {
                    inventoryId: published.inventoryId,
                    revision: published.revision,
                    previousGrouping: published.tankGrouping || null,
                    previousRoomNaming: published.sectionNaming || null,
                    preview,
                    tanks: tanks
                      .filter((t) => preview.rows.some((r) => r.tankId === t.id))
                      .map((t) => ({
                        id: t.id,
                        code: t.code,
                        name: t.name,
                        partitions: t.partitions || null,
                        partitionVersion: t.partitionVersion || 0,
                      })),
                  },
                  null,
                  2,
                ),
              ],
              { type: 'application/json' },
            );
            const url = URL.createObjectURL(blob),
              link = document.createElement('a');
            link.href = url;
            link.download = 'Bom-numara-eslestirmesi.json';
            link.click();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
          }}
        >
          Eşleştirmeyi indir
        </Button>
        <Button
          variant="contained"
          disabled={busy || !preview || confirmed !== JSON.stringify(preview)}
          onClick={async () => {
            if (!preview) return;
            setBusy(true);
            setError('');
            try {
              const n = await applyTankGrouping(
                published.revision,
                published.tankGrouping?.version || 0,
                selection,
                preview,
                author,
              );
              done(n + ' akvaryumun numaraları güncellendi.');
            } catch (e) {
              setError((e as Error).message);
              setBusy(false);
              setConfirmed('');
            }
          }}
        >
          Numaraları uygula
        </Button>
      </DialogActions>
    </Dialog>
  );
}
