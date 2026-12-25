import { Alert, Box, CircularProgress } from '@mui/material';
import { authRedux } from '@store';
import { useEffect, useState } from 'react';
import { useDispatch } from 'react-redux';
import { useNavigate } from 'react-router-dom';

const Logout = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();

  const [error, setError] = useState('');
  useEffect(() => {
    if (import.meta.env.MODE === 'pages-firebase') {
      import('../../../preview/testAuth')
        .then(({ signOutTest }) => signOutTest())
        .then(() => {
          dispatch(authRedux.logout());
          navigate('/login', { replace: true });
        })
        .catch(() => setError('Test oturumu kapatılamadı. Tekrar deneyin.'));
      return;
    }
    dispatch(authRedux.logout());
    navigate({
      pathname: '/login',
      search: location.search,
    });
  }, [dispatch, navigate]);

  return (
    <Box sx={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      {error ? <Alert severity="error">{error}</Alert> : <CircularProgress />}
    </Box>
  );
};

export default Logout;
