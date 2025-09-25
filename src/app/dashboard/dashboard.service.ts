import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { BehaviorSubject, Observable, of } from 'rxjs';
import { map, catchError, finalize, tap } from 'rxjs/operators';
import {
  DashboardEvent,
  DashboardFilters,
  DashboardStats,
  DashboardUser,
  Organization,
} from './dashboard.interfaces';

@Injectable({
  providedIn: 'root',
})
export class DashboardService {
  private readonly apiEndpoint = 'http://127.0.0.1:3000';

  private eventsSubject = new BehaviorSubject<DashboardEvent[]>([]);
  private usersSubject = new BehaviorSubject<DashboardUser[]>([]);
  private loadingSubject = new BehaviorSubject<boolean>(false);
  private allEventsCache: DashboardEvent[] = []; // Cache all events

  public events$ = this.eventsSubject.asObservable();
  public users$ = this.usersSubject.asObservable();
  public loading$ = this.loadingSubject.asObservable();

  constructor(private http: HttpClient) {}

  getEvents(filters?: DashboardFilters, limit: number = 1000): Observable<DashboardEvent[]> {
    // Check if we can use cached data (only search query is different)
    const shouldUseCache = this.canUseCache(filters);

    if (shouldUseCache && this.allEventsCache.length > 0) {
      console.log('Using cached data for search/client-side filtering');
      const filteredEvents = this.applyClientSideFilters(this.allEventsCache, filters);
      this.eventsSubject.next(filteredEvents);
      return of(filteredEvents);
    }

    // Make API call for new data
    this.loadingSubject.next(true);
    let params = this.buildHttpParams(filters, limit);

    return this.http.get<{ events: any[] }>(`${this.apiEndpoint}/events`, { params }).pipe(
      map((response) => {
        console.log('Raw API response:', response);
        return response.events || response || [];
      }),
      map((events: any[]) => {
        console.log('Events before mapping:', events);
        return events.map(
          (event) =>
            ({
              ...event,
              organizationId: event.orgId || event.organizationId || '',
              timestamp: new Date(event.timestamp).getTime(),
            } as DashboardEvent)
        );
      }),
      map((events: DashboardEvent[]) => {
        // Cache all events if we got a full dataset (no backend filters applied)
        if (!filters || (!filters.eventName && !filters.platform && filters.timeRange === 'all')) {
          this.allEventsCache = [...events];
          console.log('Cached all events:', this.allEventsCache.length);
        }

        // Apply client-side filtering
        return this.applyClientSideFilters(events, filters);
      }),
      catchError((error) => {
        console.error('Failed to fetch events:', error);
        this.eventsSubject.next([]);
        return of([]);
      }),
      tap((events) => {
        console.log('Final filtered events:', events);
        this.eventsSubject.next(events);
      }),
      finalize(() => {
        this.loadingSubject.next(false);
      })
    );
  }

  private canUseCache(filters?: DashboardFilters): boolean {
    if (!filters || this.allEventsCache.length === 0) return false;

    // Can use cache if only search query or organization filter is different
    // (these are handled client-side)
    return filters.timeRange === 'all' && !filters.eventName && !filters.platform;
  }

  private applyClientSideFilters(
    events: DashboardEvent[],
    filters?: DashboardFilters
  ): DashboardEvent[] {
    if (!filters) return events;

    let filteredEvents = [...events];

    // Filter by organization ID
    if (filters.organizationId && filters.organizationId.trim()) {
      filteredEvents = filteredEvents.filter(
        (event) => event.organizationId === filters.organizationId
      );
    }

    // Client-side platform filtering (in case backend doesn't handle it properly)
    if (filters.platform && filters.platform.trim()) {
      filteredEvents = filteredEvents.filter(
        (event) => event.platform && event.platform.toLowerCase() === filters.platform!.toLowerCase()
      );
    }

    // Client-side event name filtering (in case backend doesn't handle it properly)
    if (filters.eventName && filters.eventName.trim()) {
      filteredEvents = filteredEvents.filter(
        (event) =>
          event.eventName &&
          filters?.eventName &&
          event.eventName.toLowerCase() === filters.eventName.toLowerCase()
      );
    }

    // Filter by search query (searches in userId, eventName, platform)
    if (filters.searchQuery && filters.searchQuery.trim()) {
      const query = filters.searchQuery.toLowerCase().trim();
      filteredEvents = filteredEvents.filter(
        (event) =>
          (event.userId && event.userId.toLowerCase().includes(query)) ||
          (event.eventName && event.eventName.toLowerCase().includes(query)) ||
          (event.platform && event.platform.toLowerCase().includes(query))
      );
    }

    return filteredEvents;
  }

  getUsers(filters?: DashboardFilters): Observable<DashboardUser[]> {
    this.loadingSubject.next(true);
    const params = this.buildHttpParams(filters);

    return this.http
      .get<{ users: DashboardUser[] }>(`${this.apiEndpoint}/identify`, { params })
      .pipe(
        map((response) => response.users || []),
        catchError((error) => {
          console.error('Failed to fetch users:', error);
          return of([]);
        }),
        tap((users) => this.usersSubject.next(users)),
        finalize(() => this.loadingSubject.next(false))
      );
  }

  getOrganizations(): Observable<Organization[]> {
    return this.http.get<Organization[]>(`${this.apiEndpoint}/organizations`).pipe(
      catchError((error) => {
        console.error('Failed to fetch organizations:', error);
        return of([]);
      })
    );
  }

  public getStatsFromEvents(events: DashboardEvent[]): DashboardStats {
    const totalEvents = events.length;
    const uniqueUsers = new Set(events.map((e) => e.userId)).size;

    const eventCounts = events.reduce((acc, event) => {
      acc[event.eventName] = (acc[event.eventName] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    const platformCounts = events.reduce((acc, event) => {
      acc[event.platform] = (acc[event.platform] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    const topEvents = Object.keys(eventCounts)
      .sort((a, b) => eventCounts[b] - eventCounts[a])
      .map((name) => ({ name, count: eventCounts[name] }));

    const topPlatforms = Object.keys(platformCounts)
      .sort((a, b) => platformCounts[b] - platformCounts[a])
      .map((name) => ({ name, count: platformCounts[name] }));

    return { totalEvents, uniqueUsers, topEvents, topPlatforms };
  }

  private buildHttpParams(filters?: DashboardFilters, limit?: number): HttpParams {
    let params = new HttpParams();

    if (limit) {
      params = params.set('limit', limit.toString());
    }

    if (filters?.timeRange && filters.timeRange !== 'all') {
      const timeRangeMs = this.getTimeRangeInMs(filters.timeRange);
      if (timeRangeMs > 0) {
        // Try both milliseconds and seconds to see which your API expects
        const fromTimestampMs = Date.now() - timeRangeMs;
        const fromTimestampSec = Math.floor(fromTimestampMs / 1000);

        // Use milliseconds first (more common)
        params = params.set('from', fromTimestampMs.toString());
        console.log(`Time filter applied: ${filters.timeRange}`);
        console.log(`From (ms): ${fromTimestampMs} = ${new Date(fromTimestampMs)}`);
        console.log(`From (sec): ${fromTimestampSec} = ${new Date(fromTimestampSec * 1000)}`);
      }
    }

    // Don't send platform and eventName to backend - handle client-side
    // This ensures we get all data and filter it properly on the frontend

    console.log('HTTP params:', params.toString()); // Debug log
    return params;
  }

  private getTimeRangeInMs(timeRange: string): number {
    switch (timeRange) {
      case '1h':
        return 60 * 60 * 1000;
      case '24h':
        return 24 * 60 * 60 * 1000;
      case '7d':
        return 7 * 24 * 60 * 60 * 1000;
      case '30d':
        return 30 * 24 * 60 * 60 * 1000;
      default:
        return 0;
    }
  }
}
