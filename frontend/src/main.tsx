import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter, Navigate, RouterProvider } from 'react-router';
import '@fontsource-variable/atkinson-hyperlegible-next/wght.css';
import './styles/tokens.css';
import './styles/base.css';
import './styles/layout.css';
import './styles/components.css';
import './styles/pages.css';
import './styles/print.css';
import { AuthProvider } from './app/auth';
import { AppLayout, RequireAuth } from './app/Layout';
import { ThemeProvider } from './app/theme';
import { ClosingPage } from './pages/ClosingPage';
import { GradesPage } from './pages/grades/GradesPage';
import { HelpPage, NotFoundPage } from './pages/HelpPage';
import { HomePage } from './pages/HomePage';
import { LoginPage, LogoutPage } from './pages/LoginPage';
import { ClassReportPage, StudentReportPage } from './pages/ReportPages';

const router = createBrowserRouter([
  { path: '/entrar', element: <LoginPage /> },
  { path: '/sair', element: <LogoutPage /> },
  {
    element: (
      <RequireAuth>
        <AppLayout />
      </RequireAuth>
    ),
    children: [
      { path: '/', element: <Navigate to="/inicio" replace /> },
      { path: '/inicio', element: <HomePage /> },
      { path: '/lancar-notas', element: <GradesPage /> },
      { path: '/fechamento', element: <ClosingPage /> },
      { path: '/ajuda', element: <HelpPage /> },
      { path: '/relatorios/turma/:turmaId', element: <ClassReportPage /> },
      { path: '/relatorios/aluno/:alunoId', element: <StudentReportPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);

const root = document.getElementById('root');
if (!root) throw new Error('Elemento #root não encontrado');

createRoot(root).render(
  <StrictMode>
    <ThemeProvider>
      <AuthProvider>
        <RouterProvider router={router} />
      </AuthProvider>
    </ThemeProvider>
  </StrictMode>,
);
