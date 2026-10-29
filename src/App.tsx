import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { DeviceProvider } from './context/DeviceContext';
import { Navbar } from './components/layout/Navbar';
import { DemoBar } from './components/layout/DemoBar';
import { DashboardView } from './views/DashboardView';
import { LiveMeetingView } from './views/LiveMeetingView';
import { MeetingDetailView } from './views/MeetingDetailView';

export default function App() {
  return (
    <BrowserRouter>
      <DeviceProvider>
        <div className="min-h-screen bg-base text-primary font-sans flex flex-col">
          <Navbar />
          <DemoBar />

          <main className="flex-1 max-w-6xl w-full mx-auto p-4 sm:p-6 lg:p-8">
            <Routes>
              <Route path="/" element={<DashboardView />} />
              <Route path="/meeting/live" element={<LiveMeetingView />} />
              <Route path="/meeting/:id" element={<MeetingDetailView />} />
            </Routes>
          </main>

          <footer className="border-t border-border/80 bg-card/60 py-6 text-center text-xs text-secondary">
            <div className="max-w-6xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-2">
              <span>Mochi: Ambient Meeting and Standup Assistant</span>
              <span className="text-tertiary">ESP32-S3 and Groq LLaMA 3 Architecture</span>
            </div>
          </footer>
        </div>
      </DeviceProvider>
    </BrowserRouter>
  );
}
