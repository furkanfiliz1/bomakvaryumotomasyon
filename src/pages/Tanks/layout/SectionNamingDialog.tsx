import { useState } from 'react';
import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, TextField } from '@mui/material';
import type { Published, Room } from '../../../types/layout';
import type { Tank } from '../../../types/tank';
import { nameRoomSections } from '../../../services/layoutService';
import { sectionRenamePreview } from '../../../utils/sectionNaming';

export function SectionNamingDialog({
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
  const [prefix, setPrefix] = useState(
    published.sectionNaming?.[room.id]?.prefix || published.plan.racks.find((r) => r.roomId === room.id)?.prefix || 'D',
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  let preview: ReturnType<typeof sectionRenamePreview> | undefined;
  let issue = '';
  try {
    preview = sectionRenamePreview(published, tanks, room.id, prefix);
  } catch (e) {
    issue = (e as Error).message;
  }
  return (
    <Dialog open fullWidth maxWidth="sm" onClose={busy ? undefined : close}>
      <DialogTitle>{room.name} · Bölme numaraları</DialogTitle>
      <DialogContent>
        <TextField
          fullWidth
          size="small"
          label="Numara öneki"
          value={prefix}
          disabled={busy || !!published.sectionNaming?.[room.id]}
          onChange={(e) => setPrefix(e.target.value)}
          sx={{ mt: 1, mb: 2 }}
        />
        <Alert severity="info" sx={{ mb: 1 }}>
          Yalnız görünen isimler değişir; balık, çift ve geçmiş kayıtları aynı bölmede kalır.
        </Alert>
        {issue && <Alert severity="warning">{issue}</Alert>}
        {preview && (
          <div className="aq-section-rename-list">
            {preview.rows.map((r) => (
              <div key={r.tankId + r.sectionId}>
                <span>{r.old}</span>
                <b>→ {r.name}</b>
              </div>
            ))}
          </div>
        )}
        {error && <Alert severity="error">{error}</Alert>}
      </DialogContent>
      <DialogActions>
        <Button disabled={busy} onClick={close}>
          İptal
        </Button>
        <Button
          variant="contained"
          disabled={
            busy || !preview || (preview.rows.every((r) => r.old === r.name) && !!published.sectionNaming?.[room.id])
          }
          onClick={async () => {
            if (!preview) return;
            setBusy(true);
            setError('');
            try {
              const n = await nameRoomSections(room.id, preview.prefix, published.revision, preview.rows, author);
              done(n + ' bölüm isimlendirildi.');
            } catch (e) {
              setError((e as Error).message);
              setBusy(false);
            }
          }}
        >
          İsimleri uygula
        </Button>
      </DialogActions>
    </Dialog>
  );
}
