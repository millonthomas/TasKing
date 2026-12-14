export interface CalendarSettings {
  useDedicatedCalendar: boolean;
  dedicatedCalendarName: string;
  bidirectionalSyncEnabled: boolean;
}

export interface CalendarConnectionStatus {
  connected: boolean;
  calendarId: string | null;
  calendarSummary: string | null;
  useDedicatedCalendar: boolean;
  bidirectionalSyncEnabled: boolean;
  lastSyncedAt: string | null;
}

export interface GoogleCalendarEventPayload {
  summary: string;
  description: string;
  start: { date?: string; dateTime?: string; timeZone?: string };
  end: { date?: string; dateTime?: string; timeZone?: string };
  recurrence?: string[];
  extendedProperties: {
    private: {
      taskingTaskId: string;
      taskingTaskType: string;
    };
  };
}

export interface CalendarSyncSummary {
  pushedToCalendar: number;
  pulledFromCalendar: number;
  deletedFromCalendar: number;
  errors: number;
  syncedAt: string;
}
