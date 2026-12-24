import { IRouteObject } from 'src/router';
import ExpensesPage from './index';
import ExpenseCategoriesPage from './ExpenseCategoriesPage';

export const expensesRouter = [
  { path: '/expense-categories', Component: ExpenseCategoriesPage },
  {
    path: '/expenses',
    Component: ExpensesPage,
  },
] as IRouteObject[];
