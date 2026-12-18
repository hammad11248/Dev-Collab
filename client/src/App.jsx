import { createBrowserRouter, Outlet, RouterProvider } from 'react-router-dom';
import { ThemeProvider } from './context/ThemeContext.jsx';
import { ToastProvider } from './context/ToastContext.jsx';
import { AuthProvider } from './context/AuthContext.jsx';
import { AppLayout } from './components/layout/AppLayout.jsx';
import { ProtectedRoute } from './components/auth/ProtectedRoute.jsx';
import { HomePage } from './pages/HomePage.jsx';
import { StyleguidePage } from './pages/StyleguidePage.jsx';
import { LoginPage } from './pages/LoginPage.jsx';
import { RegisterPage } from './pages/RegisterPage.jsx';
import { SettingsPage } from './pages/SettingsPage.jsx';
import { PublicProfilePage } from './pages/PublicProfilePage.jsx';
import { EditProfilePage } from './pages/EditProfilePage.jsx';
import { ProjectWizardPage } from './pages/ProjectWizardPage.jsx';
import { MyProjectsPage } from './pages/MyProjectsPage.jsx';
import { ProjectDetailsPage } from './pages/ProjectDetailsPage.jsx';
import { BrowseProjectsPage } from './pages/BrowseProjectsPage.jsx';
import { NotFoundPage } from './pages/NotFoundPage.jsx';

function RootLayout() {
  return (
    <AppLayout>
      <Outlet />
    </AppLayout>
  );
}

const router = createBrowserRouter([
  {
    element: <RootLayout />,
    children: [
      { path: '/', element: <HomePage /> },
      { path: '/styleguide', element: <StyleguidePage /> },
      { path: '/login', element: <LoginPage /> },
      { path: '/register', element: <RegisterPage /> },
      { path: '/u/:username', element: <PublicProfilePage /> },
      { path: '/projects', element: <BrowseProjectsPage /> },
      {
        path: '/projects/new',
        element: (
          <ProtectedRoute>
            <ProjectWizardPage />
          </ProtectedRoute>
        ),
      },
      {
        path: '/projects/mine',
        element: (
          <ProtectedRoute>
            <MyProjectsPage />
          </ProtectedRoute>
        ),
      },
      {
        path: '/projects/:id/edit',
        element: (
          <ProtectedRoute>
            <ProjectWizardPage />
          </ProtectedRoute>
        ),
      },
      { path: '/projects/:id', element: <ProjectDetailsPage /> },
      {
        path: '/profile/edit',
        element: (
          <ProtectedRoute>
            <EditProfilePage />
          </ProtectedRoute>
        ),
      },
      {
        path: '/settings',
        element: (
          <ProtectedRoute>
            <SettingsPage />
          </ProtectedRoute>
        ),
      },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);

export default function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <RouterProvider router={router} />
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}
