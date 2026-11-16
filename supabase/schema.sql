-- Mochi Web Dashboard — Supabase Database Schema
-- Generated per SRS.md and Context7 best practices for Realtime CDC

-- 1. Meetings Table
CREATE TABLE IF NOT EXISTS public.meetings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL DEFAULT 'Daily Standup',
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ended_at TIMESTAMPTZ,
  duration_seconds INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'recording' CHECK (status IN ('recording', 'processing', 'completed', 'cancelled')),
  summary TEXT,
  sentiment TEXT,
  urgency TEXT NOT NULL DEFAULT 'Normal' CHECK (urgency IN ('Low', 'Normal', 'Urgent')),
  transcript TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Device Status Table (Single Mochi ESP32-S3 unit)
CREATE TABLE IF NOT EXISTS public.device_status (
  id TEXT PRIMARY KEY DEFAULT 'mochi-01',
  is_online BOOLEAN NOT NULL DEFAULT false,
  state TEXT NOT NULL DEFAULT 'idle' CHECK (state IN ('idle', 'listening', 'muted', 'processing')),
  wifi_rssi INTEGER NOT NULL DEFAULT -65,
  active_meeting_id UUID REFERENCES public.meetings(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Decisions Table
CREATE TABLE IF NOT EXISTS public.decisions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  meeting_id UUID NOT NULL REFERENCES public.meetings(id) ON DELETE CASCADE,
  content TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Action Items Table
CREATE TABLE IF NOT EXISTS public.action_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  meeting_id UUID NOT NULL REFERENCES public.meetings(id) ON DELETE CASCADE,
  task TEXT NOT NULL,
  assignee TEXT NOT NULL,
  is_completed BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Foreign Key & Performance Indexes
CREATE INDEX IF NOT EXISTS idx_decisions_meeting_id ON public.decisions(meeting_id);
CREATE INDEX IF NOT EXISTS idx_action_items_meeting_id ON public.action_items(meeting_id);
CREATE INDEX IF NOT EXISTS idx_meetings_status ON public.meetings(status);
CREATE INDEX IF NOT EXISTS idx_meetings_started_at ON public.meetings(started_at DESC);

-- 6. Replica Identity Full for Realtime CDC (Context7 best practice)
ALTER TABLE public.device_status REPLICA IDENTITY FULL;
ALTER TABLE public.meetings REPLICA IDENTITY FULL;
ALTER TABLE public.action_items REPLICA IDENTITY FULL;
ALTER TABLE public.decisions REPLICA IDENTITY FULL;

-- 7. Add Tables to supabase_realtime publication
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    CREATE PUBLICATION supabase_realtime;
  END IF;
END $$;

ALTER PUBLICATION supabase_realtime ADD TABLE public.device_status;
ALTER PUBLICATION supabase_realtime ADD TABLE public.meetings;
ALTER PUBLICATION supabase_realtime ADD TABLE public.action_items;
ALTER PUBLICATION supabase_realtime ADD TABLE public.decisions;

-- 8. Enable Row Level Security (RLS)
ALTER TABLE public.device_status ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.meetings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.action_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.decisions ENABLE ROW LEVEL SECURITY;

-- 9. RLS Policies
CREATE POLICY "Allow public read on device_status" ON public.device_status FOR SELECT USING (true);
CREATE POLICY "Allow public insert on device_status" ON public.device_status FOR INSERT WITH CHECK (true);
CREATE POLICY "Allow public update on device_status" ON public.device_status FOR UPDATE USING (true) WITH CHECK (true);

INSERT INTO public.device_status (id, is_online, state, wifi_rssi, updated_at)
VALUES ('mochi-01', false, 'idle', -65, NOW())
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Allow public read on meetings" ON public.meetings FOR SELECT USING (true);
CREATE POLICY "Allow public insert on meetings" ON public.meetings FOR INSERT WITH CHECK (true);
CREATE POLICY "Allow public update on meetings" ON public.meetings FOR UPDATE USING (true) WITH CHECK (true);
CREATE POLICY "Allow public delete on meetings" ON public.meetings FOR DELETE USING (true);

CREATE POLICY "Allow public read on decisions" ON public.decisions FOR SELECT USING (true);
CREATE POLICY "Allow public insert on decisions" ON public.decisions FOR INSERT WITH CHECK (true);
CREATE POLICY "Allow public delete on decisions" ON public.decisions FOR DELETE USING (true);

CREATE POLICY "Allow public read on action_items" ON public.action_items FOR SELECT USING (true);
CREATE POLICY "Allow public insert on action_items" ON public.action_items FOR INSERT WITH CHECK (true);
CREATE POLICY "Allow public update on action_items" ON public.action_items FOR UPDATE USING (true) WITH CHECK (true);
CREATE POLICY "Allow public delete on action_items" ON public.action_items FOR DELETE USING (true);
