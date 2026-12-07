import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, useLocation } from 'react-router-dom';
import { ThemeProvider } from './context/ThemeContext';
import { AuthProvider } from './context/AuthContext';
import { DeviceProvider } from './context/DeviceContext';
import { ProtectedRoute } from './components/layout/ProtectedRoute';
import { Navbar } from './components/layout/Navbar';
import { DemoBar } from './components/layout/DemoBar';
import { DashboardView } from './views/DashboardView';

const LiveMeetingView = lazy(() =>
  import('./views/LiveMeetingView').then((m) => ({ default: m.LiveMeetingView }))
);
const MeetingDetailView = lazy(() =>
  import('./views/MeetingDetailView').then((m) => ({ default: m.MeetingDetailView }))
);
const LoginView = lazy(() =>
  import('./views/LoginView').then((m) => ({ default: m.LoginView }))
);

function AppLayout() {
  const location = useLocation();
  const isLoginPage = location.pathname === '/login';

  return (
    <div className="relative min-h-screen text-on-surface font-sans flex flex-col antialiased transition-colors duration-200 selection:bg-primary/20 overflow-x-hidden">
      {/* Background Image (/img/v996-012.jpg) + Adaptive Theme Overlay */}
      <div
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-cover bg-center"
        style={{ backgroundImage: "url('/img/v996-012.jpg')" }}
        aria-hidden="true"
      >
        {/* Subtle warm-glass tint in Light Mode, deep slate tint in Dark Mode */}
        <div className="absolute inset-0 bg-amber-50/35 dark:bg-[#0b111a]/85 transition-colors duration-300" />
      </div>

      <Navbar />
      {!isLoginPage && <DemoBar />}

      <main className="relative z-10 flex-1 w-full bg-transparent transition-colors duration-200">
        <Suspense fallback={null}>
          <Routes>
            <Route path="/login" element={<LoginView />} />
            <Route
              path="/"
              element={
                <ProtectedRoute>
                  <DashboardView />
                </ProtectedRoute>
              }
            />
            <Route
              path="/meeting/live"
              element={
                <ProtectedRoute>
                  <LiveMeetingView />
                </ProtectedRoute>
              }
            />
            <Route
              path="/meeting/:id"
              element={
                <ProtectedRoute>
                  <MeetingDetailView />
                </ProtectedRoute>
              }
            />
          </Routes>
        </Suspense>
      </main>

      <footer className="relative z-10 w-full glass-subtle border-t border-white/60 dark:border-white/10 transition-colors duration-200">
        <div className="max-w-[1520px] mx-auto px-margin md:px-margin-lg lg:px-gutter-lg py-space-md flex flex-col sm:flex-row items-center justify-between gap-space-sm text-on-surface-variant text-sm">
          <div className="flex items-center gap-space-xs">
            <span className="material-symbols-outlined text-primary text-[18px]">graphic_eq</span>
            <span className="font-medium text-on-surface">Mochi</span>
            <span>• Asisten Catatan Rapat Otomatis</span>
          </div>
          <span className="text-xs text-outline">
            Ringkasan &amp; tindak lanjut rapat tercatat otomatis
          </span>
        </div>
      </footer>
    </div>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <BrowserRouter>
        <AuthProvider>
          <DeviceProvider>
            <AppLayout />
          </DeviceProvider>
        </AuthProvider>
      </BrowserRouter>
    </ThemeProvider>
  );
}
