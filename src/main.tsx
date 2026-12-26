import ReactDOM from 'react-dom/client';
import React from 'react';
import App from './App.tsx';
import './index.css';
import { BrowserRouter, HashRouter } from 'react-router-dom';
import 'dayjs/locale/tr';

//CSS
import dayjs from 'dayjs';
import Head from './components/Head.tsx';

const container = document.getElementById('root');

dayjs.locale('tr');

const Router =
  import.meta.env.MODE === 'pages' || import.meta.env.MODE === 'pages-firebase' ? HashRouter : BrowserRouter;

ReactDOM.createRoot(container!).render(
  <React.Fragment>
    <Head />
    <Router>
      <App />
    </Router>
  </React.Fragment>,
);
