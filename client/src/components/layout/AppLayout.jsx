import { useState } from 'react';
import { AppNavbar } from './AppNavbar.jsx';
import { Sidebar } from './Sidebar.jsx';
import { ToastContainer } from '../ui/ToastContainer.jsx';
import { AssistantWidget } from '../ai/AssistantWidget.jsx';

/**
 * Shared application shell with skip link, sticky navbar, responsive sidebar, and footer.
 */
export function AppLayout({ children }) {
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  return (
    <div className="dc-app-shell">
      <a href="#main-content" className="dc-skip-link">
        Skip to main content
      </a>

      <AppNavbar onToggleMobileSidebar={() => setMobileSidebarOpen(true)} />

      <div className="dc-body-grid">
        <Sidebar
          mobileOpen={mobileSidebarOpen}
          onCloseMobile={() => setMobileSidebarOpen(false)}
        />

        <main id="main-content" className="dc-main" tabIndex={-1}>
          <div className="container-fluid px-0" style={{ maxWidth: 1200 }}>
            {children}
          </div>
        </main>
      </div>

      <footer className="dc-footer small d-flex flex-wrap justify-content-between gap-2">
        <span>Dev-Collab · Developer Collaboration &amp; Project Marketplace</span>
        <span className="dc-mono">Scaffold &amp; Design System v1.0</span>
      </footer>

      <ToastContainer />
      <AssistantWidget />
    </div>
  );
}
