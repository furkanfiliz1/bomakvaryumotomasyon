import { useEffect, useState, type ReactNode } from 'react';
import { Box, Button, Popover, Typography } from '@mui/material';

type Props = {
  label: string;
  count?: number;
  icon: ReactNode;
  urgent?: boolean;
  title?: string;
  children: (close: () => void) => ReactNode;
};

export function TaskChip({ label, count, icon, urgent, title, children }: Props) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const close = () => setAnchor(null);
  useEffect(() => { if (count === 0) setAnchor(null); }, [count]);
  if (count === 0) return null;
  return (
    <>
      <Button
        size="small"
        startIcon={icon}
        aria-label={count === undefined ? label : label + ' ' + count}
        aria-haspopup="dialog"
        aria-expanded={!!anchor}
        onClick={(e) => setAnchor(e.currentTarget)}
        sx={{
          flexShrink: 0,
          whiteSpace: 'nowrap',
          minHeight: 34,
          px: 1.25,
          gap: 0.5,
          bgcolor: urgent ? '#fff0ed' : '#fff8eb',
          color: urgent ? '#a13b29' : '#81550d',
          border: '1px solid',
          borderColor: urgent ? '#f6c7bc' : '#f1dfb9',
          '&:hover': { bgcolor: urgent ? '#ffe6e0' : '#fff0d2' },
        }}
      >
        {label}
        {count !== undefined && (
          <Box component="span" sx={{ fontWeight: 800, px: 0.5, borderRadius: 1, bgcolor: 'rgba(158, 100, 15, 0.1)' }}>
            {count}
          </Box>
        )}
      </Button>
      <Popover
        open={!!anchor}
        anchorEl={anchor}
        onClose={close}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
        transformOrigin={{ vertical: 'top', horizontal: 'left' }}
        PaperProps={{ sx: { mt: 0.5, p: 1.5, width: 420, maxWidth: 'calc(100vw - 32px)', maxHeight: '65vh' } }}
      >
        <Typography variant="subtitle2" fontWeight={700} mb={1}>
          {title || label}
        </Typography>
        {children(close)}
      </Popover>
    </>
  );
}
