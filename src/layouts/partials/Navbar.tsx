import { AppBar, Toolbar, Autocomplete, TextField, IconButton, Box } from '@mui/material';
import Menu from '@mui/icons-material/Menu';
import MenuOpen from '@mui/icons-material/MenuOpen';
import Search from '@mui/icons-material/Search';
import { useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Breadcrumb } from '@components';
import AccountPopover from './AccountPopover';
import { pages, drawerWidth } from './navigation';

export const APPBAR_HEIGHT = 60;
export default function Navbar({
  onToggleSidebar,
  sidebarVisible,
  desktopCollapsed,
}: {
  onToggleSidebar: () => void;
  sidebarVisible: boolean;
  desktopCollapsed: boolean;
}) {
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
      sx={{
        bgcolor: 'white',
        borderBottom: '1px solid #dce7f1',
        width: { lg: desktopCollapsed ? '100%' : 'calc(100% - ' + drawerWidth + 'px)' },
      }}
    >
      <Toolbar sx={{ minHeight: { sm: APPBAR_HEIGHT }, height: APPBAR_HEIGHT, gap: 1.5 }}>
        <IconButton
          aria-label={sidebarVisible ? 'Ana menüyü kapat' : 'Ana menüyü aç'}
          title={sidebarVisible ? 'Ana menüyü kapat' : 'Ana menüyü aç'}
          aria-expanded={sidebarVisible}
          aria-controls="bom-main-menu"
          onClick={onToggleSidebar}
        >
          {sidebarVisible ? <MenuOpen /> : <Menu />}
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
