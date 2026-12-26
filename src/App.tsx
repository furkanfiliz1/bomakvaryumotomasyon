import { Fragment, lazy, Suspense } from 'react';
import { store } from '@store';
import Router from './router';
import { Provider } from 'react-redux';
import ThemeProvider from './theme';
import { SnackbarProvider } from 'notistack';
import { NoticeServiceProvider } from './components/common/NoticeModal/NoticeService';
import ErrorBoundary from './ErrorBoundary';

const TestAuthGate =
  import.meta.env.MODE === 'pages-firebase' ? lazy(() => import('./preview/TestAuthGate')) : Fragment;

function App() {
  return (
    <ErrorBoundary>
      <Provider store={store}>
        <SnackbarProvider
          autoHideDuration={3500}
          maxSnack={3}
          anchorOrigin={{
            vertical: 'top',
            horizontal: 'center',
          }}
        >
          <ThemeProvider>
            <NoticeServiceProvider>
              <Suspense fallback={null}>
                <TestAuthGate>
                  <Router />
                </TestAuthGate>
              </Suspense>
            </NoticeServiceProvider>
          </ThemeProvider>
        </SnackbarProvider>
      </Provider>
    </ErrorBoundary>
  );
}

export default App;
