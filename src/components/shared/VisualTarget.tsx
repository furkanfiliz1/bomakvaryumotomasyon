import { useEffect, useState } from 'react';
import { Box, Button, MenuItem, TextField, Typography } from '@mui/material';
import type { Plan } from '../../types/layout';
import type { Tank, TankStock } from '../../types/tank';
import { getLayout } from '../../services/layoutService';
import { targetFront, targetRoomBounds } from '../../utils/targetGeometry';
import { destination } from '../../utils/partitions';

export function VisualTarget({
  tanks,
  options,
  value,
  onChange,
  source,
  initiallyOpen = true,
  occupancy,
  stepByStep = false,
}: {
  tanks: Tank[];
  options: { id: string; name: string }[];
  value: string;
  onChange: (id: string) => void;
  source?: string;
  initiallyOpen?: boolean;
  occupancy?: TankStock[];
  stepByStep?: boolean;
}) {
  const [plan, setPlan] = useState<Plan>();
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(initiallyOpen);
  const [floorId, setFloor] = useState('');
  const [roomId, setRoom] = useState('');
  const [rackId, setRack] = useState('');
  useEffect(() => {
    let alive = true;
    getLayout()
      .then((p) => {
        if (alive) {
          setPlan(p?.plan);
          setFailed(!p);
        }
      })
      .catch(() => {
        if (alive) setFailed(true);
      });
    return () => {
      alive = false;
    };
  }, []);
  const sourceTank = plan?.tanks.find((t) => t.id === destination(source || value).tankId);
  const sourceRack = plan?.racks.find((r) => r.id === sourceTank?.rackId);
  const sourceRoom = plan?.rooms.find((r) => r.id === sourceRack?.roomId);
  const floor = plan?.floors.find((f) => f.id === (floorId || sourceRoom?.floorId)) || plan?.floors[0];
  const rooms = plan?.rooms.filter((r) => r.kind === 'room' && r.floorId === floor?.id) || [];
  const room = rooms.find((r) => r.id === (roomId || sourceRoom?.id)) || rooms[0];
  const racks = plan?.racks.filter((r) => r.roomId === room?.id) || [];
  const rack = racks.find((r) => r.id === rackId);
  const front = plan && rack ? targetFront(plan, rack, tanks, options, occupancy) : undefined;
  const selected = options.find((o) => o.id === value);
  function choose(id: string) {
    onChange(id);
    setOpen(false);
  }
  return (
    <Box sx={{ display: 'grid', gap: 1, my: 1 }}>
      <Button type="button" variant="outlined" onClick={() => setOpen(!open)}>
        {open ? 'Planı kapat' : '2D plandan hedef seç'}
        {selected ? ' · ' + selected.name : ''}
      </Button>
      {open &&
        (failed ? (
          <Typography variant="caption">Yayımlanmış plan bulunamadı. Listeden hedef seçebilirsin.</Typography>
        ) : !plan ? (
          <Typography variant="caption">Plan yükleniyor…</Typography>
        ) : (
          <>
            <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1 }}>
              <TextField
                select
                size="small"
                label="Kat"
                value={floor?.id || ''}
                onChange={(e) => {
                  setFloor(e.target.value);
                  setRoom('');
                  setRack('');
                }}
              >
                {plan.floors.map((f) => (
                  <MenuItem key={f.id} value={f.id}>
                    {f.name}
                  </MenuItem>
                ))}
              </TextField>
              <TextField
                select
                size="small"
                label="Oda"
                value={room?.id || ''}
                onChange={(e) => {
                  setRoom(e.target.value);
                  setRack('');
                }}
              >
                {rooms.map((r) => (
                  <MenuItem key={r.id} value={r.id}>
                    {r.name}
                  </MenuItem>
                ))}
              </TextField>
            </Box>
            {room && (!stepByStep || !rack) && (
              <div className="bom-target-preview">
                <svg viewBox={targetRoomBounds(room)} aria-label="2D oda planı">
                  <polygon
                    points={room.outline.map((p) => p.x + ',' + p.z).join(' ')}
                    fill="#fff"
                    stroke="#777"
                    strokeWidth="2"
                  />
                  {racks.map((r) => (
                    <g
                      key={r.id}
                      role="button"
                      tabIndex={0}
                      aria-label={r.name + ' önden seç'}
                      onClick={() => setRack(r.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setRack(r.id);
                        }
                      }}
                      transform={'translate(' + r.x + ' ' + r.z + ') rotate(' + r.angle + ')'}
                    >
                      <rect
                        width={r.w}
                        height={r.d}
                        x={-r.w / 2}
                        y={-r.d / 2}
                        rx={3}
                        stroke="#595959"
                        fill={r.id === rackId ? '#23574b' : '#dedede'}
                      />
                      <text
                        textAnchor="middle"
                        dominantBaseline="central"
                        fontSize={Math.min(17, Math.max(7, r.d / 3))}
                        fill={r.id === rackId ? 'white' : '#171717'}
                      >
                        {r.name || r.prefix}
                      </text>
                    </g>
                  ))}
                </svg>
              </div>
            )}
            {(!stepByStep || !rack) ? (
              <TextField
                select
                label="Önden seçilecek set"
                size="small"
                value={rack?.id || ''}
                onChange={(e) => setRack(e.target.value)}
              >
                <MenuItem value="">Set seç</MenuItem>
                {racks.map((r) => (
                  <MenuItem key={r.id} value={r.id}>
                    {r.name}
                  </MenuItem>
                ))}
              </TextField>
            ) : (
              <Button type="button" variant="outlined" onClick={() => setRack('')}>
                {rack.name} · Seti değiştir
              </Button>
            )}
            {front && rack && (
              <>
                <Typography variant="caption">Önden görünüm · Akvaryum veya bölümü seç{occupancy ? " · Dolu bölümler turuncu" : ""}</Typography>
                <div className="bom-target-preview">
                  <svg viewBox={[-5, -5, rack.w + 10, front.height + 10].join(' ')} aria-label="Önden akvaryum seçimi">
                    {front.parts.map((p) => (
                      <g
                        key={p.id}
                        role={p.enabled ? 'button' : undefined}
                        tabIndex={p.enabled ? 0 : undefined}
                        aria-label={p.name + (occupancy ? (p.occupied ? ' · Dolu' : ' · Boş') + (p.enabled ? '' : ' · Seçilemez') : '')}
                        onClick={() => p.enabled && choose(p.id)}
                        onKeyDown={(e) => {
                          if (p.enabled && (e.key === 'Enter' || e.key === ' ')) {
                            e.preventDefault();
                            choose(p.id);
                          }
                        }}
                      >
                        <rect
                          x={p.x}
                          y={p.y}
                          width={p.w}
                          height={p.h}
                          rx={1}
                          fill={p.id === value ? '#23574b' : p.occupied ? '#f7d6ae' : p.enabled ? '#e9f2ed' : '#dedede'}
                          stroke={p.occupied && !p.enabled ? '#a35417' : '#595959'}
                          strokeDasharray={p.occupied && !p.enabled ? '2 1' : undefined}
                          strokeWidth={0.8}
                        />
                        <text
                          x={p.x + p.w / 2}
                          y={p.y + p.h / 2}
                          textAnchor="middle"
                          dominantBaseline="central"
                          fontSize={Math.min(13, Math.max(4, p.w / (p.name.length * 0.65)))}
                          fill={p.id === value ? 'white' : '#171717'}
                        >
                          {p.name}
                        </text>
                      </g>
                    ))}
                  </svg>
                </div>
              </>
            )}
          </>
        ))}
    </Box>
  );
}
