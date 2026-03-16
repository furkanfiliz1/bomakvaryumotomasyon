import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Box, BottomNavigation, BottomNavigationAction, Drawer, Paper, Typography } from '@mui/material';
import { Icon } from '@components';
import { isActive } from '@utils';
import navConfig from '../../nav-config';
import NavSection from './NavSection';
import { IconTypes } from '../../components/common/Icon/types';

export const BOTTOM_NAV_HEIGHT = 64;

const COLOR_INACTIVE = '#6B7280';
const COLOR_ACTIVE = '#12163a';
const COLOR_DIVIDER = '#e8edf6';

interface BottomNavItem {
  label: string;
  path: string;
  icon: keyof typeof IconTypes;
}

const mainNavItems: BottomNavItem[] = [
  { label: 'Ana Sayfa', path: '/home', icon: 'home-02' },
  { label: 'Satışlar', path: '/sales', icon: 'currency-dollar' },
  { label: 'Kasa', path: '/cash', icon: 'wallet-01' },
  { label: 'Stok', path: '/tank-stocks', icon: 'package' },
];

const OTHER_VALUE = 4;

export default function BottomNav() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [otherOpen, setOtherOpen] = useState(false);

  const getActiveValue = () => {
    const foundIndex = mainNavItems.findIndex((item) => isActive(item.path, pathname));
    if (foundIndex >= 0) return foundIndex;
    return OTHER_VALUE;
  };

  const handleChange = (_: React.SyntheticEvent, newValue: number) => {
    if (newValue === OTHER_VALUE) {
      setOtherOpen(true);
    } else if (newValue >= 0 && newValue < mainNavItems.length) {
      navigate(mainNavItems[newValue].path);
    }
  };

  return (
    <>
      <Paper
        sx={{ position: 'fixed', bottom: 0, left: 0, right: 0, zIndex: 1200 }}
        elevation={4}>
        <BottomNavigation
          value={getActiveValue()}
          onChange={handleChange}
          sx={{
            height: BOTTOM_NAV_HEIGHT,
            '& .MuiBottomNavigationAction-root': {
              color: COLOR_INACTIVE,
              minWidth: 0,
              '&.Mui-selected': {
                color: COLOR_ACTIVE,
              },
            },
            '& .MuiBottomNavigationAction-label': {
              fontSize: '0.65rem',
              '&.Mui-selected': {
                fontSize: '0.65rem',
              },
            },
          }}>
          {mainNavItems.map((item, index) => (
            <BottomNavigationAction
              key={item.path}
              label={item.label}
              value={index}
              icon={<Icon icon={item.icon} size={22} color="inherit" />}
            />
          ))}
          <BottomNavigationAction
            label="Diğer"
            value={OTHER_VALUE}
            icon={<Icon icon="menu-03" size={22} color="inherit" />}
          />
        </BottomNavigation>
      </Paper>

      <Drawer
        anchor="bottom"
        open={otherOpen}
        onClose={() => setOtherOpen(false)}
        PaperProps={{
          sx: {
            maxHeight: '75vh',
            borderRadius: '16px 16px 0 0',
            overflow: 'hidden',
            display: 'flex',
            flexDirection: 'column',
          },
        }}>
        <Box
          sx={{
            px: 2,
            pt: 1.5,
            pb: 1,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderBottom: `1px solid ${COLOR_DIVIDER}`,
          }}>
          <Typography variant="subtitle1" fontWeight={600} color={COLOR_ACTIVE}>
            Menü
          </Typography>
          <Box
            onClick={() => setOtherOpen(false)}
            sx={{ cursor: 'pointer', display: 'flex', alignItems: 'center', color: COLOR_INACTIVE }}>
            <Icon icon="x-close" size={20} color="inherit" />
          </Box>
        </Box>
        <Box sx={{ overflowY: 'auto', pb: 2 }} onClick={() => setOtherOpen(false)}>
          <NavSection navConfig={navConfig} />
        </Box>
      </Drawer>
    </>
  );
}
