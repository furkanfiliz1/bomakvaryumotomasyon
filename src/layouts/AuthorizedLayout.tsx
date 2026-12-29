import { SaleCartProvider } from '../components/sales/SaleCartProvider';
import { PeriodProvider } from '../components/Workspace';
import './bom.css';
import { useAppSelector, useResponsive } from '@hooks';
import { Alert, Box } from '@mui/material';
import { useCallback, useEffect, useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import Navbar, { APPBAR_HEIGHT } from './partials/Navbar';
import Sidebar, { DRAWER_WIDTH } from './partials/Sidebar';

export default function AuthorizedLayout() {
  const [open, setOpen] = useState(false);
  const [desktopCollapsed, setDesktopCollapsed] = useState(false);
  const isDesktop = useResponsive('up', 'lg');

  const { token, user } = useAppSelector((state) => state.auth);
  const navigate = useNavigate();
  const location = useLocation();

  const onCloseSideBar = useCallback(() => setOpen(false), []);

  useEffect(() => {
    if (!token) {
      const haveReturnUrl = () => {
        switch (location.pathname) {
          case '/':
          case '/404':
            return false;
          case '/error-page':
            return false;

          default:
            return true;
        }
      };

      navigate({
        pathname: `/login`,
        search: haveReturnUrl() ? `?returnUrl=${location.pathname}` : location.search,
      });
    }
  }, [location, navigate, token]);

  if (import.meta.env.MODE === 'pages-firebase' && !token) return null;

  const cartKey = 'bom-sale-cart:' + import.meta.env.MODE + ':' + encodeURIComponent(user?.userName || 'local');
  return (
    <SaleCartProvider key={cartKey} storageKey={cartKey} enabled={!!token}>
      <Sidebar isOpenSidebar={open} onCloseSidebar={onCloseSideBar} desktopCollapsed={desktopCollapsed} />

      <Navbar
        sidebarVisible={isDesktop ? !desktopCollapsed : open}
        desktopCollapsed={desktopCollapsed}
        onToggleSidebar={() => {
          if (isDesktop) setDesktopCollapsed((value) => !value);
          else setOpen((value) => !value);
        }}
      />

      <Box
        className="bom-main"
        sx={{
          ml: isDesktop && !desktopCollapsed ? `${DRAWER_WIDTH}px` : 0,
          mt: `${APPBAR_HEIGHT}px`,
          pb: 10,
          backgroundColor: '#f2f2f2',
        }}
      >
        {import.meta.env.MODE === 'pages-firebase' && (
          <Alert severity="info" sx={{ borderRadius: 0 }}>
            TEST ORTAMI · bomakvaryum-test · Yalnız örnek veri girin.
          </Alert>
        )}
        {import.meta.env.MODE === 'pages' && (
          <Alert severity="info" sx={{ borderRadius: 0 }}>
            TEST ORTAMI · Bu tarayıcıdaki kayıtlar canlı sisteme gönderilmez.
          </Alert>
        )}
        <PeriodProvider>
          <Outlet />
        </PeriodProvider>
      </Box>
    </SaleCartProvider>
  );
}
