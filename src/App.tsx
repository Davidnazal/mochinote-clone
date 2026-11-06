import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { ThemeProvider } from './context/ThemeContext';
import { DeviceProvider } from './context/DeviceContext';
import { Navbar } from './components/layout/Navbar';
import { DemoBar } from './components/layout/DemoBar';
import { DashboardView } from './views/DashboardView';
import { LiveMeetingView } from './views/LiveMeetingView';
import { MeetingDetailView } from './views/MeetingDetailView';

export default function App() {
  return (
    <ThemeProvider>
      <BrowserRouter>
        <DeviceProvider>
          <div className="min-h-screen bg-surface text-on-surface font-sans flex flex-col antialiased transition-colors duration-200">
            <Navbar />
            <DemoBar />

            <main className="flex-1 w-full bg-surface transition-colors duration-200">
              <Routes>
                <Route path="/" element={<DashboardView />} />
                <Route path="/meeting/live" element={<LiveMeetingView />} />
                <Route path="/meeting/:id" element={<MeetingDetailView />} />
              </Routes>
            </main>

            <footer className="w-full bg-surface-container-lowest border-t border-surface-container-highest transition-colors duration-200">
              <div className="max-w-[1520px] mx-auto px-margin md:px-margin-lg lg:px-gutter-lg py-space-md flex flex-col sm:flex-row items-center justify-between gap-space-sm text-on-surface-variant text-sm">
                <div className="flex items-center gap-space-xs">
                  <span className="material-symbols-outlined text-primary text-[18px]">smart_toy</span>
                  <span className="font-medium text-on-surface">Mochi</span>
                  <span>— Asisten Catatan Rapat Otomatis</span>
                </div>
                <span className="text-xs text-outline">
                  Ringkasan &amp; tindak lanjut rapat tercatat otomatis
                </span>
              </div>
            </footer>
          </div>
        </DeviceProvider>
      </BrowserRouter>
    </ThemeProvider>
  );
}
