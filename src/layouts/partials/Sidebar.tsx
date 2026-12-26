import { Drawer, IconButton } from '@mui/material';
import { useResponsive } from '@hooks';
import { useEffect, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { Icon } from '@components';
import ExpandMore from '@mui/icons-material/ExpandMore';
import Close from '@mui/icons-material/Close';
import { groups, pages, drawerWidth } from './navigation';

export const DRAWER_WIDTH = drawerWidth;
interface Props {
  isOpenSidebar: boolean;
  desktopCollapsed: boolean;
  onCloseSidebar: () => void;
}

export default function Sidebar({ isOpenSidebar, onCloseSidebar, desktopCollapsed }: Props) {
  const desktop = useResponsive('up', 'lg');
  const { pathname } = useLocation();
  const [expanded, setExpanded] = useState([true, true, true, false]);
  useEffect(() => {
    const current = groups.findIndex((group) =>
      group.paths.some((p) => pathname === p || pathname.startsWith(p + '/')),
    );
    if (current >= 0) setExpanded((old) => old.map((value, index) => index === current || value));
    onCloseSidebar();
  }, [pathname, onCloseSidebar]);
  const link = (path: string) => {
    const page = pages.find((item) => item.path === path);
    if (!page) return null;
    return (
      <NavLink
        key={path}
        to={path}
        onClick={onCloseSidebar}
        className={({ isActive }) => 'bom-link' + (isActive ? ' active' : '')}
      >
        {page.icon && <Icon icon={page.icon} size={18} />}
        {path === '/home' ? 'Genel bakış' : page.title}
      </NavLink>
    );
  };
  return (
    <Drawer
      variant={desktop ? 'permanent' : 'temporary'}
      open={desktop || isOpenSidebar}
      onClose={onCloseSidebar}
      sx={{ display: desktop && desktopCollapsed ? 'none' : undefined }}
      PaperProps={{ className: 'bom-side', sx: { width: drawerWidth, maxWidth: '95vw' } }}
    >
      <div className="bom-brand">
        <img src={import.meta.env.BASE_URL + 'assets/logos/bom.webp'} alt="" width="46" height="46" />
        Bom Akvaryum
        {!desktop && (
          <IconButton aria-label="Menüyü kapat" color="inherit" onClick={onCloseSidebar}>
            <Close />
          </IconButton>
        )}
      </div>
      <nav id="bom-main-menu" aria-label="Ana menü">
        {link('/home')}
        {groups.map(({ title, paths }, index) => (
          <section key={title}>
            <button
              aria-expanded={expanded[index]}
              onClick={() => setExpanded((old) => old.map((v, i) => (index === i ? !v : v)))}
            >
              {title}
              <ExpandMore fontSize="small" />
            </button>
            {expanded[index] && paths.map(link)}
          </section>
        ))}
      </nav>
    </Drawer>
  );
}
