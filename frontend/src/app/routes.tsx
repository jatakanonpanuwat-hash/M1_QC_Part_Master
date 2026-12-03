import { createBrowserRouter } from 'react-router';
import { AppLayout } from './components/AppLayout';
import { RequireAuth } from './auth/RequireAuth';
import { DashboardPage } from './pages/DashboardPage';
import { PartsPage } from './pages/PartsPage';
import { PartFormPage } from './pages/PartFormPage';
import { PartDetailPage } from './pages/PartDetailPage';
import { PrintPage } from './pages/PrintPage';
import { ImportPage } from './pages/ImportPage';
import { AboutPage } from './pages/AboutPage';
import { LoginPage } from './pages/LoginPage';
import { PrintHistoryPage } from './pages/PrintHistoryPage';
import { LogsPage } from './pages/LogsPage';
import { ManualPage } from './pages/ManualPage';
import { TrashPage } from './pages/TrashPage';
import { UsersPage } from './pages/UsersPage';

const routeConfig = [
  { path: 'login', Component: LoginPage },
  {
    path: '/',
    Component: RequireAuth,
    children: [
      {
        Component: AppLayout,
        children: [
          { index: true, Component: DashboardPage },
          { path: 'parts', Component: PartsPage },
          { path: 'parts/new', Component: PartFormPage },
          { path: 'parts/:partNo', Component: PartDetailPage },
          { path: 'parts/:partNo/edit', Component: PartFormPage },
          { path: 'print', Component: PrintPage },
          { path: 'print-history', Component: PrintHistoryPage },
          { path: 'logs', Component: LogsPage },
          { path: 'manual', Component: ManualPage },
          { path: 'import', Component: ImportPage },
          { path: 'users', Component: UsersPage },
          { path: 'trash', Component: TrashPage },
          { path: 'about', Component: AboutPage },
        ],
      },
    ],
  },
];

export const router = createBrowserRouter(routeConfig, {
  basename: '/pastmaster',
});
