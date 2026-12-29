import { useAppSelector, useResponsive } from '@hooks';
import { Box, styled } from '@mui/material';
import { useEffect } from 'react';
import { Outlet, useNavigate } from 'react-router-dom';

const RootStyle = styled('div')(({ theme }) => ({
  height: '100%',
  [theme.breakpoints.up('md')]: {
    display: 'flex',
  },
}));

export default function UnauthorizedLayout() {
  const smDown = useResponsive('down', 'sm');
  const navigate = useNavigate();
  const { token } = useAppSelector((state) => state.auth);

  const ContentStyle = styled(Box)(() => ({
    backgroundColor: '#fff',
    width: '100%',
    padding: smDown ? '24px 20px' : '36px',
    border: '1px solid #dce6f1',
    borderRadius: 16,
    boxShadow: '0 14px 46px #09274510',
    display: 'flex',
    alignItems: 'center',
    justifyContent: smDown ? 'flex-start' : 'space-between',
    flexDirection: 'column',
    maxWidth: '450px',
  }));

  useEffect(() => {
    if (token) navigate('/home');
  }, [token, navigate]);

  return (
    <RootStyle>
      <Box
        sx={{
          flex: 1,
          p: smDown ? 2 : 4,
          backgroundColor: '#f3f7fb',
          minHeight: '100dvh',
          justifyContent: 'center',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%' }}>
          <ContentStyle>
            <Outlet />
          </ContentStyle>
        </Box>
      </Box>
    </RootStyle>
  );
}
