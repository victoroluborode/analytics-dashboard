// import { Component, OnInit, OnDestroy } from '@angular/core';
// import { DashboardService } from './dashboard.service';
// import {
//   Observable,
//   Subject,
//   catchError,
//   combineLatest,
//   debounceTime,
//   distinctUntilChanged,
//   of,
//   map,
//   take,
//   takeUntil,
//   shareReplay,
//   tap,
//   startWith,
// } from 'rxjs';
// import {
//   DashboardEvent,
//   DashboardStats,
//   DashboardFilters,
//   Organization,
// } from './dashboard.interfaces';
// import { AsyncPipe, CommonModule } from '@angular/common';
// import { FormsModule, ReactiveFormsModule } from '@angular/forms';
// import { BaseChartDirective } from 'ng2-charts';
// import { ChartConfiguration, ChartType } from 'chart.js';
// import { Chart, registerables } from 'chart.js';

// // Register Chart.js components
// Chart.register(...registerables);

// @Component({
//   selector: 'app-dashboard',
//   templateUrl: './dashboard.component.html',
//   styleUrls: ['./dashboard.component.css'],
//   standalone: true,
//   imports: [AsyncPipe, FormsModule, CommonModule, ReactiveFormsModule, BaseChartDirective],
// })
// export class DashboardComponent implements OnInit, OnDestroy {
//   private destroy$ = new Subject<void>();
//   private filterSubject = new Subject<DashboardFilters>();

//   stats$: Observable<DashboardStats>;
//   events$: Observable<DashboardEvent[]>;
//   loading$: Observable<boolean>;
//   error$: Observable<boolean>;
//   organizations$: Observable<Organization[]>;

//   // Initialize with proper default values
//   filters: DashboardFilters = {
//     timeRange: 'all',
//     eventName: '',
//     platform: '',
//     organizationId: '',
//     searchQuery: '',
//   };

//   timeRangeOptions = [
//     { value: 'all', label: 'All Time' },
//     { value: '1h', label: 'Last Hour' },
//     { value: '24h', label: 'Last 24 Hours' },
//     { value: '7d', label: 'Last 7 Days' },
//     { value: '30d', label: 'Last 30 Days' },
//   ];

//   platformOptions: string[] = [];
//   eventNameOptions: string[] = [];

//   // Store all available options (not filtered)
//   private allPlatformOptions: string[] = [];
//   private allEventNameOptions: string[] = [];

//   public barChartData: ChartConfiguration['data'] = {
//     datasets: [
//       {
//         data: [],
//         label: 'Top Events',
//         // 🚀 FIX: Updated to a professional brand color
//         backgroundColor: '#4E79A7',
//         borderColor: '#3a5c7f',
//       },
//     ],
//     labels: [],
//   };

//   public barChartOptions: ChartConfiguration['options'] = {
//     responsive: true,
//     maintainAspectRatio: false,
//     plugins: {
//       legend: {
//         display: false,
//       },
//     },
//   };

//   public barChartType: ChartType = 'bar';

//   constructor(private dashboardService: DashboardService) {
//     this.events$ = this.dashboardService.events$.pipe(shareReplay(1));
//     this.loading$ = this.dashboardService.loading$;

//     this.stats$ = this.events$.pipe(
//       map((events) => this.dashboardService.getStatsFromEvents(events)),
//       shareReplay(1)
//     );

//     // Improved error detection
//     this.error$ = combineLatest([this.events$, this.loading$]).pipe(
//       map(([events, loading]) => {
//         // Now only show error if loading is false AND events array is empty.
//         // This prevents the error message from flashing while waiting for data.
//         return !loading && events.length === 0 && this.hasActiveFilters();
//       }),
//       startWith(false),
//       catchError(() => of(false))
//     );

//     this.organizations$ = this.dashboardService.getOrganizations().pipe(shareReplay(1));
//   }

//   ngOnInit(): void {
//     // 1. Set up filter subscription with proper debouncing
//     this.filterSubject
//       .pipe(
//         debounceTime(1000),
//         distinctUntilChanged((prev, curr) => this.deepEqual(prev, curr)),
//         takeUntil(this.destroy$)
//       )
//       .subscribe((filters) => {
//         console.log('Filter change triggered:', filters);
//         this.loadEvents(filters);
//       });

//     // 2. Load all possible dropdown options (only happens once)
//     this.loadInitialOptions();

//     // 3. Update chart when stats change
//     this.stats$.pipe(takeUntil(this.destroy$)).subscribe((stats) => {
//       this.updateChart(stats);
//     });

//     // 4. Trigger initial data load with default filters
//     this.loadEvents(this.filters);
//   }

//   private loadInitialOptions(): void {
//     // Load all events first to populate dropdown options
//     this.dashboardService
//       .getEvents({
//         timeRange: 'all',
//         eventName: '',
//         platform: '',
//         organizationId: '',
//         searchQuery: '',
//       })
//       .pipe(take(1))
//       .subscribe({
//         next: (allEvents) => {
//           console.log('Initial data loaded for options:', allEvents.length);

//           const allPlatforms = allEvents.map((e) => e.platform).filter((p) => p && p.trim());
//           this.allPlatformOptions = [...new Set(allPlatforms)].sort();

//           const allEventNames = allEvents.map((e) => e.eventName).filter((e) => e && e.trim());
//           this.allEventNameOptions = [...new Set(allEventNames)].sort();

//           this.platformOptions = [...this.allPlatformOptions];
//           this.eventNameOptions = [...this.allEventNameOptions];

//           console.log('All available options loaded:', {
//             platforms: this.allPlatformOptions,
//             events: this.allEventNameOptions,
//           });
//         },
//       });
//   }

//   private hasActiveFilters(): boolean {
//     return !!(
//       (this.filters.timeRange && this.filters.timeRange !== 'all') ||
//       (this.filters.eventName && this.filters.eventName.trim()) ||
//       (this.filters.platform && this.filters.platform.trim()) ||
//       (this.filters.organizationId && this.filters.organizationId.trim()) ||
//       (this.filters.searchQuery && this.filters.searchQuery.trim())
//     );
//   }

//   ngOnDestroy(): void {
//     this.destroy$.next();
//     this.destroy$.complete();
//   }

//   onFilterChange(): void {
//     console.log('Filter changed:', this.filters);
//     this.filterSubject.next({ ...this.filters });
//   }

//   resetFilters(): void {
//     this.filters = {
//       timeRange: 'all',
//       eventName: '',
//       platform: '',
//       organizationId: '',
//       searchQuery: '',
//     };
//     this.onFilterChange();
//   }

//   trackByEventId(index: number, event: DashboardEvent): string {
//     return event.timestamp + event.userId + index;
//   }

//   private loadEvents(filters: DashboardFilters): void {
//     this.dashboardService
//       .getEvents(filters)
//       .pipe(take(1))
//       .subscribe({
//         next: (events) => {
//           console.log('Events loaded:', events.length);
//         },
//         error: (error) => {
//           console.error('Error loading events:', error);
//         },
//       });
//   }

//   private updateChart(stats: DashboardStats): void {
//     if (stats.topEvents.length > 0) {
//       this.barChartData = {
//         ...this.barChartData,
//         labels: stats.topEvents.slice(0, 10).map((e: any) => e.name),
//         datasets: [
//           {
//             ...this.barChartData.datasets[0],
//             data: stats.topEvents.slice(0, 10).map((e: any) => e.count),
//           },
//         ],
//       };
//     }
//   }

//   private deepEqual(prev: DashboardFilters, curr: DashboardFilters): boolean {
//     return JSON.stringify(prev) === JSON.stringify(curr);
//   }
// }










import { ChangeDetectionStrategy, Component, OnInit, OnDestroy, Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import {
  Observable,
  Subject,
  catchError,
  combineLatest,
  debounceTime,
  distinctUntilChanged,
  of,
  map,
  take,
  takeUntil,
  shareReplay,
  tap,
  startWith,
  BehaviorSubject,
  finalize,
} from 'rxjs';
import { AsyncPipe, CommonModule, DecimalPipe, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { BaseChartDirective } from 'ng2-charts';
import { ChartConfiguration, ChartType } from 'chart.js';
import { Chart, registerables } from 'chart.js';

// Register Chart.js components
Chart.register(...registerables);

// --- Interfaces ---
// Mock interfaces for demonstration purposes
interface DashboardEvent {
  eventName: string;
  userId: string;
  platform: string;
  timestamp: number;
  organizationId?: string;
}

interface DashboardStats {
  totalEvents: number;
  uniqueUsers: number;
  topEvents: { name: string; count: number }[];
  topPlatforms: { name: string; count: number }[];
}

interface DashboardFilters {
  timeRange: string;
  eventName: string;
  platform: string;
  organizationId: string;
  searchQuery: string;
}

interface Organization {
  organizationId: string;
  name: string;
}

interface DashboardUser {
  userId: string;
  name?: string;
  email?: string;
  createdAt: number;
}

// --- Dashboard Service (now in the same file) ---
@Injectable({
  providedIn: 'root',
})
export class DashboardService {
  private readonly apiEndpoint = 'http://127.0.0.1:3000';

  private eventsSubject = new BehaviorSubject<DashboardEvent[]>([]);
  private usersSubject = new BehaviorSubject<DashboardUser[]>([]);
  private loadingSubject = new BehaviorSubject<boolean>(false);
  private allEventsCache: DashboardEvent[] = [];

  public events$ = this.eventsSubject.asObservable();
  public users$ = this.usersSubject.asObservable();
  public loading$ = this.loadingSubject.asObservable();

  constructor(private http: HttpClient) {}

  getEvents(filters?: DashboardFilters, limit: number = 1000): Observable<DashboardEvent[]> {
    const shouldUseCache = this.canUseCache(filters);

    if (shouldUseCache && this.allEventsCache.length > 0) {
      const filteredEvents = this.applyClientSideFilters(this.allEventsCache, filters);
      this.eventsSubject.next(filteredEvents);
      return of(filteredEvents);
    }

    this.loadingSubject.next(true);
    let params = this.buildHttpParams(filters, limit);

    return this.http.get<{ events: any[] }>(`${this.apiEndpoint}/events`, { params }).pipe(
      map((response) => {
        return response.events || response || [];
      }),
      map((events: any[]) => {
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
        if (
          !filters ||
          (!filters.eventName &&
            !filters.platform &&
            filters.timeRange === 'all' &&
            !filters.searchQuery)
        ) {
          this.allEventsCache = [...events];
        }
        return this.applyClientSideFilters(events, filters);
      }),
      catchError((error) => {
        console.error('Failed to fetch events:', error);
        this.eventsSubject.next([]);
        return of([]);
      }),
      tap((events) => {
        this.eventsSubject.next(events);
      }),
      finalize(() => {
        this.loadingSubject.next(false);
      })
    );
  }

  private canUseCache(filters?: DashboardFilters): boolean {
    if (!filters || this.allEventsCache.length === 0) return false;
    return filters.timeRange === 'all' && !filters.eventName && !filters.platform;
  }

  private applyClientSideFilters(
    events: DashboardEvent[],
    filters?: DashboardFilters
  ): DashboardEvent[] {
    if (!filters) return events;
    let filteredEvents = [...events];
    if (filters.organizationId && filters.organizationId.trim()) {
      filteredEvents = filteredEvents.filter(
        (event) => event.organizationId === filters.organizationId
      );
    }
    if (filters.platform && filters.platform.trim()) {
      const platformFilter = filters.platform.toLowerCase();
      filteredEvents = filteredEvents.filter(
        (event) => event.platform && event.platform.toLowerCase() === platformFilter
      );
    }
    if (filters.eventName && filters.eventName.trim()) {
      const eventNameFilter = filters.eventName.toLowerCase();
      filteredEvents = filteredEvents.filter(
        (event) => event.eventName && event.eventName.toLowerCase() === eventNameFilter
      );
    }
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
        const fromTimestampMs = Date.now() - timeRangeMs;
        params = params.set('from', fromTimestampMs.toString());
      }
    }
    if (filters?.organizationId && filters.organizationId.trim()) {
      params = params.set('organizationId', filters.organizationId);
    }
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

// --- Dashboard Component (now contains all views and logic) ---
@Component({
  selector: 'app-dashboard',
  template: `
    <style>
      .dashboard-container {
        font-family: 'Inter', sans-serif;
        background: linear-gradient(135deg, #f0f2f5 0%, #e7e9ed 100%);
        margin: 0;
        padding: 24px;
        color: #2c3e50;
        font-size: 14px;
        line-height: 1.5;
        max-width: 1400px;
        margin: 0 auto;
        border-radius: 12px;
        box-shadow: 0 10px 30px rgba(44, 62, 80, 0.08);
      }
      h1 {
        font-size: 28px;
        font-weight: 700;
        color: #34495e;
        margin: 0 0 32px 0;
        border-bottom: 2px solid #3498db;
        padding-bottom: 16px;
      }
      h2 {
        font-size: 20px;
        font-weight: 600;
        color: #34495e;
        margin: 24px 0 16px 0;
      }
      h3 {
        font-size: 16px;
        font-weight: 600;
        color: #495057;
        margin: 0 0 12px 0;
      }
      .state-message {
        padding: 20px;
        border-radius: 8px;
        text-align: center;
        margin: 20px 0;
        font-weight: 500;
      }
      .state-message.loading {
        background-color: #f0f8ff;
        color: #3498db;
      }
      .state-message.error {
        background-color: #fdeaea;
        color: #c0392b;
      }
      .filter-bar {
        display: flex;
        flex-wrap: wrap;
        gap: 10px;
        align-items: center;
        padding: 10px;
        background-color: #f8f9fa;
        border-radius: 8px;
        margin-bottom: 20px;
      }
      .filter-bar select,
      .filter-bar input {
        padding: 8px 12px;
        border: 1px solid #ced4da;
        border-radius: 6px;
        background-color: #fff;
        font-size: 14px;
        flex: 1;
        min-width: 120px;
      }
      .filter-bar button {
        padding: 8px 12px;
        background-color: #3498db;
        color: white;
        border: none;
        border-radius: 6px;
        cursor: pointer;
        transition: background-color 0.2s;
      }
      .filter-bar button:hover {
        background-color: #2980b9;
      }
      .stats-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
        gap: 20px;
        margin-bottom: 32px;
      }
      .stat-card {
        padding: 20px;
        background-color: #ffffff;
        border-radius: 12px;
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.08);
      }
      .stat-card h3 {
        color: #6c757d;
        font-size: 14px;
        text-transform: uppercase;
      }
      .stat-card p {
        font-size: 24px;
        font-weight: bold;
        margin: 5px 0 0 0;
      }
      .chart-container {
        margin-top: 20px;
        background-color: #ffffff;
        padding: 20px;
        border-radius: 12px;
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.08);
        height: 400px;
      }
      .events-log-container {
        margin-top: 20px;
      }
      .summary-count {
        font-size: 14px;
        color: #6c757d;
        margin-top: -10px;
        margin-bottom: 15px;
      }
      .table-wrapper {
        overflow-x: auto;
      }
      .event-log-table {
        width: 100%;
        border-collapse: collapse;
      }
      .event-log-table th,
      .event-log-table td {
        text-align: left;
        padding: 12px 15px;
        border-bottom: 1px solid #dee2e6;
      }
      .event-log-table th {
        background-color: #f8f9fa;
        font-weight: 600;
        text-transform: uppercase;
        letter-spacing: 0.5px;
        font-size: 12px;
        color: #495057;
      }
      .event-log-table tbody tr:nth-child(odd) {
        background-color: #fefefe;
      }
      .event-log-table tbody tr:hover {
        background-color: #f1f3f5;
      }
      .no-results-cell {
        text-align: center;
        color: #6c757d;
        font-style: italic;
        padding: 20px;
      }
      hr {
        border: 0;
        border-top: 1px solid #e9ecef;
        margin: 2rem 0;
      }
      .clickable-link {
        color: #3498db;
        cursor: pointer;
        text-decoration: underline;
      }
      .clickable-link:hover {
        color: #2980b9;
      }
      .back-button {
        background-color: #34495e;
        color: white;
        padding: 10px 15px;
        border-radius: 8px;
        border: none;
        cursor: pointer;
        font-size: 14px;
        transition: background-color 0.2s;
        margin-bottom: 20px;
      }
      .back-button:hover {
        background-color: #2c3e50;
      }
      .user-detail-card,
      .org-detail-card {
        background-color: white;
        padding: 24px;
        border-radius: 12px;
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.08);
      }
    </style>
    <div class="dashboard-container">
      @switch (currentView) { @case ('dashboard') {
      <h1>Dashboard</h1>
      @if (loading$ | async) {
      <div class="state-message loading">
        <p>Loading data... please wait.</p>
      </div>
      } @else if ((error$ | async)) {
      <div class="state-message error">
        <p>Error loading data or no events found matching the current filters.</p>
        <button (click)="resetFilters()" style="margin-top: 10px;">Reset Filters</button>
      </div>
      } @else {
      <div class="filter-bar">
        <select
          [(ngModel)]="filters.timeRange"
          (ngModelChange)="onFilterChange()"
          title="Time Range"
        >
          @for (option of timeRangeOptions; track option.value) {
          <option [value]="option.value">{{ option.label }}</option>
          }
        </select>
        <select [(ngModel)]="filters.platform" (ngModelChange)="onFilterChange()" title="Platform">
          <option value="">All Platforms</option>
          @if (platformOptions && platformOptions.length > 0) { @for (platform of platformOptions;
          track platform) {
          <option [value]="platform">{{ platform }}</option>
          } } @else {
          <option disabled>No platforms found</option>
          }
        </select>
        <select
          [(ngModel)]="filters.eventName"
          (ngModelChange)="onFilterChange()"
          title="Event Name"
        >
          <option value="">All Events</option>
          @if (eventNameOptions && eventNameOptions.length > 0) { @for (name of eventNameOptions;
          track name) {
          <option [value]="name">{{ name }}</option>
          } } @else {
          <option disabled>No events found</option>
          }
        </select>
        <select
          title="Organization"
          [(ngModel)]="filters.organizationId"
          (ngModelChange)="onFilterChange()"
        >
          <option value="">All Organizations</option>
          @if (organizations$ | async; as organizations) { @if (organizations &&
          organizations.length > 0) { @for (org of organizations; track org.organizationId) {
          <option [value]="org.organizationId">{{ org.name || org.organizationId }}</option>
          } } }
        </select>
        <input
          type="text"
          placeholder="Search User ID, Event, or Platform..."
          [(ngModel)]="filters.searchQuery"
          (ngModelChange)="onFilterChange()"
        />
        <button (click)="resetFilters()" style="margin-left: 10px;">Reset All</button>
      </div>
      <hr />
      @if (stats$ | async; as stats) {
      <div class="stats-grid">
        <div class="stat-card">
          <h3>Total Events</h3>
          <p>{{ stats.totalEvents | number }}</p>
        </div>
        <div class="stat-card">
          <h3>Unique Users</h3>
          <p>{{ stats.uniqueUsers | number }}</p>
        </div>
        <div class="stat-card">
          <h3>Top Event</h3>
          <p>
            {{ stats.topEvents && stats.topEvents.length > 0 ? stats.topEvents[0].name : 'N/A' }}
          </p>
        </div>
        <div class="stat-card">
          <h3>Events Per User</h3>
          <p>
            {{
              stats.totalEvents && stats.uniqueUsers
                ? (stats.totalEvents / stats.uniqueUsers | number : '1.0-1')
                : 'N/A'
            }}
          </p>
        </div>
      </div>
      <div class="chart-container">
        <h3>Top Events</h3>
        <canvas
          baseChart
          [data]="barChartData"
          [options]="barChartOptions"
          [type]="barChartType"
        ></canvas>
      </div>
      }
      <hr />
      @if (events$ | async; as events) {
      <div class="events-log-container">
        <h2>Recent Activity Log</h2>
        <p class="summary-count">
          Showing {{ events.length }} result{{ events.length !== 1 ? 's' : '' }}.
        </p>
        <div class="table-wrapper">
          <table class="event-log-table">
            <thead>
              <tr>
                <th>Event Name</th>
                <th>Time</th>
                <th>User ID</th>
                <th>Platform</th>
                <th>Organization</th>
              </tr>
            </thead>
            <tbody>
              @if (events && events.length > 0) { @for (event of events; track
              trackByEventId($index, event)) {
              <tr>
                <td>{{ event.eventName }}</td>
                <td>{{ event.timestamp | date : 'short' }}</td>
                <td>
                  <a class="clickable-link" (click)="navigateToUser(event.userId)">
                    {{ event.userId }}
                  </a>
                </td>
                <td>{{ event.platform }}</td>
                <td>
                  @if (event.organizationId) {
                  <a class="clickable-link" (click)="navigateToOrganization(event.organizationId)">
                    {{ event.organizationId }}
                  </a>
                  } @else { N/A }
                </td>
              </tr>
              } } @else {
              <tr>
                <td colspan="5" class="no-results-cell">
                  No events found matching the current filters.
                </td>
              </tr>
              }
            </tbody>
          </table>
        </div>
      </div>
      } } } @case ('user-detail') {
      <div class="user-detail-card">
        <button class="back-button" (click)="currentView = 'dashboard'">
          &lt; Back to Dashboard
        </button>
        <h1 class="font-bold text-3xl mb-4">User Details</h1>
        <p><strong>User ID:</strong> {{ selectedUserId }}</p>
        <p><strong>Total Events:</strong> {{ selectedUserEvents.length }}</p>
        <hr />
        <h2>User Activity Log</h2>
        <div class="table-wrapper">
          <table class="event-log-table">
            <thead>
              <tr>
                <th>Event Name</th>
                <th>Time</th>
                <th>Platform</th>
                <th>Organization</th>
              </tr>
            </thead>
            <tbody>
              @if (selectedUserEvents && selectedUserEvents.length > 0) { @for (event of
              selectedUserEvents; track trackByEventId($index, event)) {
              <tr>
                <td>{{ event.eventName }}</td>
                <td>{{ event.timestamp | date : 'short' }}</td>
                <td>{{ event.platform }}</td>
                <td>
                  @if (event.organizationId) {
                  <a class="clickable-link" (click)="navigateToOrganization(event.organizationId)">
                    {{ event.organizationId }}
                  </a>
                  } @else { N/A }
                </td>
              </tr>
              } } @else {
              <tr>
                <td colspan="4" class="no-results-cell">No events found for this user.</td>
              </tr>
              }
            </tbody>
          </table>
        </div>
      </div>
      } @case ('organization-detail') {
      <div class="org-detail-card">
        <button class="back-button" (click)="currentView = 'dashboard'">
          &lt; Back to Dashboard
        </button>
        <h1 class="font-bold text-3xl mb-4">Organization Details</h1>
        <p><strong>Organization ID:</strong> {{ selectedOrgId }}</p>
        <p><strong>Total Events:</strong> {{ selectedOrgEvents.length }}</p>
        <hr />
        <h2>Organization Activity Log</h2>
        <div class="table-wrapper">
          <table class="event-log-table">
            <thead>
              <tr>
                <th>Event Name</th>
                <th>Time</th>
                <th>User ID</th>
                <th>Platform</th>
              </tr>
            </thead>
            <tbody>
              @if (selectedOrgEvents && selectedOrgEvents.length > 0) { @for (event of
              selectedOrgEvents; track trackByEventId($index, event)) {
              <tr>
                <td>{{ event.eventName }}</td>
                <td>{{ event.timestamp | date : 'short' }}</td>
                <td>
                  <a class="clickable-link" (click)="navigateToUser(event.userId)">
                    {{ event.userId }}
                  </a>
                </td>
                <td>{{ event.platform }}</td>
              </tr>
              } } @else {
              <tr>
                <td colspan="4" class="no-results-cell">No events found for this organization.</td>
              </tr>
              }
            </tbody>
          </table>
        </div>
      </div>
      } }
    </div>
  `,
  styleUrls: [],
  standalone: true,
  imports: [AsyncPipe, FormsModule, CommonModule, DecimalPipe, DatePipe, BaseChartDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DashboardComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();
  private filterSubject = new Subject<DashboardFilters>();

  stats$: Observable<DashboardStats>;
  events$: Observable<DashboardEvent[]>;
  loading$: Observable<boolean>;
  error$: Observable<boolean>;
  organizations$: Observable<Organization[]>;

  currentView: 'dashboard' | 'user-detail' | 'organization-detail' = 'dashboard';
  selectedUserId: string = '';
  selectedOrgId: string = '';
  selectedUserEvents: DashboardEvent[] = [];
  selectedOrgEvents: DashboardEvent[] = [];

  filters: DashboardFilters = {
    timeRange: 'all',
    eventName: '',
    platform: '',
    organizationId: '',
    searchQuery: '',
  };

  timeRangeOptions = [
    { value: 'all', label: 'All Time' },
    { value: '1h', label: 'Last Hour' },
    { value: '24h', label: 'Last 24 Hours' },
    { value: '7d', label: 'Last 7 Days' },
    { value: '30d', label: 'Last 30 Days' },
  ];

  platformOptions: string[] = [];
  eventNameOptions: string[] = [];
  private allPlatformOptions: string[] = [];
  private allEventNameOptions: string[] = [];

  public barChartData: ChartConfiguration['data'] = {
    datasets: [
      {
        data: [],
        label: 'Top Events',
        backgroundColor: '#4E79A7',
        borderColor: '#3a5c7f',
      },
    ],
    labels: [],
  };

  public barChartOptions: ChartConfiguration['options'] = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        display: false,
      },
    },
  };

  public barChartType: ChartType = 'bar';

  constructor(private dashboardService: DashboardService) {
    this.events$ = this.dashboardService.events$.pipe(shareReplay(1));
    this.loading$ = this.dashboardService.loading$;

    this.stats$ = this.events$.pipe(
      map((events) => this.dashboardService.getStatsFromEvents(events)),
      shareReplay(1)
    );

    this.error$ = combineLatest([this.events$, this.loading$]).pipe(
      map(([events, loading]) => {
        return !loading && events.length === 0 && this.hasActiveFilters();
      }),
      startWith(false),
      catchError(() => of(false))
    );

    this.organizations$ = this.dashboardService.getOrganizations().pipe(shareReplay(1));
  }

  ngOnInit(): void {
    this.filterSubject
      .pipe(
        debounceTime(1000),
        distinctUntilChanged((prev, curr) => this.deepEqual(prev, curr)),
        takeUntil(this.destroy$)
      )
      .subscribe((filters) => {
        this.loadEvents(filters);
      });

    this.loadInitialOptions();
    this.loadEvents(this.filters);

    // Update chart when stats change
    this.stats$.pipe(takeUntil(this.destroy$)).subscribe((stats) => {
      this.updateChart(stats);
    });
  }
    private updateChart(stats: DashboardStats): void {
    if (stats.topEvents.length > 0) {
      this.barChartData = {
        ...this.barChartData,
        labels: stats.topEvents.slice(0, 10).map((e: any) => e.name),
        datasets: [
          {
            ...this.barChartData.datasets[0],
            data: stats.topEvents.slice(0, 10).map((e: any) => e.count),
          },
        ],
      };
    }
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  onFilterChange(): void {
    this.filterSubject.next({ ...this.filters });
  }

  resetFilters(): void {
    this.filters = {
      timeRange: 'all',
      eventName: '',
      platform: '',
      organizationId: '',
      searchQuery: '',
    };
    this.onFilterChange();
  }

  hasActiveFilters(): boolean {
    return !!(
      (this.filters.timeRange && this.filters.timeRange !== 'all') ||
      (this.filters.eventName && this.filters.eventName.trim()) ||
      (this.filters.platform && this.filters.platform.trim()) ||
      (this.filters.organizationId && this.filters.organizationId.trim()) ||
      (this.filters.searchQuery && this.filters.searchQuery.trim())
    );
  }

  trackByEventId(index: number, event: DashboardEvent): string {
    return event.timestamp + event.userId + index;
  }

  private loadEvents(filters: DashboardFilters): void {
    this.dashboardService
      .getEvents(filters)
      .pipe(take(1))
      .subscribe({
        next: (events) => {
          if (events.length === 0 && filters.timeRange && filters.timeRange !== 'all') {
          }
        },
        error: (error) => {
          console.error('Error loading events:', error);
        },
      });
  }

  private loadInitialOptions(): void {
    this.dashboardService
      .getEvents({
        timeRange: 'all',
        eventName: '',
        platform: '',
        organizationId: '',
        searchQuery: '',
      })
      .pipe(take(1))
      .subscribe({
        next: (allEvents) => {
          const allPlatforms = allEvents.map((e) => e.platform).filter((p) => p && p.trim());
          this.allPlatformOptions = [...new Set(allPlatforms)].sort();
          this.platformOptions = [...this.allPlatformOptions];

          const allEventNames = allEvents.map((e) => e.eventName).filter((e) => e && e.trim());
          this.allEventNameOptions = [...new Set(allEventNames)].sort();
          this.eventNameOptions = [...this.allEventNameOptions];
        },
      });
  }

  private deepEqual(prev: DashboardFilters, curr: DashboardFilters): boolean {
    return JSON.stringify(prev) === JSON.stringify(curr);
  }

  navigateToUser(userId: string): void {
    this.selectedUserId = userId;
    this.currentView = 'user-detail';
    this.events$.pipe(take(1)).subscribe((events) => {
      this.selectedUserEvents = events.filter((e) => e.userId === userId);
    });
  }

  navigateToOrganization(orgId: string): void {
    this.selectedOrgId = orgId;
    this.currentView = 'organization-detail';
    this.events$.pipe(take(1)).subscribe((events) => {
      this.selectedOrgEvents = events.filter((e) => e.organizationId === orgId);
    });
  }
}

