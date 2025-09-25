export interface DashboardEvent {
  eventId: string;
  eventName: string;
  userId: string;
  sessionId: string;
  organizationId: string;
  timestamp: string;
  properties?: Record<string, any>;
  platform: string;
  page?: string;
  batchId?: string; 
  receivedAt: string; 
  serverTimestamp?: string; 
  createdAt: string; 
  updatedAt: string; 
}

export interface Organization {
  organizationId: string;
  name?: string;
  isActive: boolean;
  createdAt: string; 
}

export interface DashboardUser {
    userId: string;
    email?: string;
    name?: string;
    customProperties?: Record<string, any>; 
    identifiedAt: string;
    lastSeenAt: string;
    organizationId?: string;
    eventCount: number;
    city?: string;
    country?: string;
    platform?: string;
}

export interface DashboardFilters {
  timeRange: '1h' | '24h' | '7d' | '30d' | 'all';
  eventName?: string;
  platform?: string;
  organizationId?: string;
  searchQuery?: string;
}

export interface DashboardStats {
  totalEvents: number;
  uniqueUsers: number;
  topEvents: { name: string; count: number }[];
  topPlatforms: { name: string; count: number }[];
}