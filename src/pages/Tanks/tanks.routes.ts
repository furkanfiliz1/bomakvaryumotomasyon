import LayoutPage from './LayoutPage';
import React from 'react';
import { IRouteObject } from 'src/router';
import TanksPage from './index';
import BreedingPage from './BreedingPage';
import TankStocksPage from './TankStocksPage';

export const tanksRouter = [
  { path: '/production-tasks', Component: () => React.createElement(BreedingPage, { view: 'work' }) },
  { path: '/layout', Component: LayoutPage },
  { path: '/breeding-pairs', Component: () => React.createElement(BreedingPage, { view: 'pairs' }) },
  { path: '/fry-batches', Component: () => React.createElement(BreedingPage, { view: 'fry' }) },
  {
    path: '/tanks',
    Component: TanksPage,
  },
  {
    path: '/tank-stocks',
    Component: TankStocksPage,
  },
] as IRouteObject[];
