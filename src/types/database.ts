export type DeviceState = 'idle' | 'listening' | 'muted' | 'processing';
export type MeetingStatus = 'recording' | 'processing' | 'completed' | 'cancelled';
export type UrgencyLevel = 'Low' | 'Normal' | 'Urgent';

export interface DeviceStatus {
  id: string;
  is_online: boolean;
  state: DeviceState;
  wifi_rssi: number;
  active_meeting_id: string | null;
  updated_at: string;
}

export interface Meeting {
  id: string;
  title: string;
  started_at: string;
  ended_at: string | null;
  duration_seconds: number;
  status: MeetingStatus;
  summary: string | null;
  sentiment: string | null;
  urgency: UrgencyLevel;
  transcript: string | null;
  created_at: string;
}

export interface MeetingWithCounts extends Meeting {
  task_count: number;
  completed_task_count: number;
  decision_count: number;
}

export interface ActionItem {
  id: string;
  meeting_id: string;
  task: string;
  assignee: string;
  is_completed: boolean;
  created_at: string;
}

export interface Decision {
  id: string;
  meeting_id: string;
  content: string;
  created_at: string;
}
