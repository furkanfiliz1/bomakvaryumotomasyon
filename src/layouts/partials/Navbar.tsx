import { AppBar, Toolbar, Autocomplete, TextField, IconButton, Box } from '@mui/material';
import Menu from '@mui/icons-material/Menu';
import Search from '@mui/icons-material/Search';
import { useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Breadcrumb } from '@components';
import AccountPopover from './AccountPopover';
import { pages, drawerWidth } from './navigation';

export const APPBAR_HEIGHT = 60;
export default function Navbar({ onOpenSidebar }: { onOpenSidebar: () => void }) {
  const navigate = useNavigate();
  const search = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const focus = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k' && !document.querySelector('[role="dialog"]')) {
        e.preventDefault();
        search.current?.focus();
        search.current?.select();
      }
    };
    window.addEventListener('keydown', focus);
    return () => window.removeEventListener('keydown', focus);
  }, []);
  return (
    <AppBar
      position="fixed"
      color="inherit"
      elevation={0}
      sx={{ bgcolor: 'white', borderBottom: '1px solid #dce7f1', width: { lg: 'calc(100% - ' + drawerWidth + 'px)' } }}
    >
      <Toolbar sx={{ minHeight: { sm: APPBAR_HEIGHT }, height: APPBAR_HEIGHT, gap: 1.5 }}>
        <IconButton aria-label="Menüyü aç" sx={{ display: { lg: 'none' } }} onClick={onOpenSidebar}>
          <Menu />
        </IconButton>
        <Box sx={{ display: { xs: 'none', md: 'block' } }}>
          <Breadcrumb />
        </Box>
        <Autocomplete
          options={pages}
          noOptionsText="Sayfa bulunamadı"
          filterOptions={(options, { inputValue }) =>
            options.filter((x) => x.title.toLocaleLowerCase('tr-TR').includes(inputValue.toLocaleLowerCase('tr-TR')))
          }
          getOptionLabel={(p) => p.title}
          size="small"
          value={null}
          blurOnSelect
          sx={{ ml: 'auto', width: 245, maxWidth: '62vw' }}
          onChange={(_, page) => {
            if (page) navigate(page.path);
          }}
          renderInput={(params) => (
            <TextField
              {...params}
              inputRef={search}
              placeholder="Menüde ara"
              inputProps={{ ...params.inputProps, 'aria-label': 'Menüde ara', 'aria-keyshortcuts': 'Control+k Meta+k' }}
              InputProps={{
                ...params.InputProps,
                startAdornment: <Search fontSize="small" color="action" />,
                endAdornment: (
                  <Box component="small" sx={{ display: { xs: 'none', sm: 'block' }, whiteSpace: 'nowrap' }}>
                    Ctrl / ⌘ K
                  </Box>
                ),
              }}
            />
          )}
        />
        <AccountPopover />
      </Toolbar>
    </AppBar>
  );
}
