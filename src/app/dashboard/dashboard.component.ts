import { Component, OnInit, OnDestroy } from '@angular/core';
import { DashboardService } from './dashboard.service';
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
} from 'rxjs';
import {
  DashboardEvent,
  DashboardStats,
  DashboardFilters,
  Organization,
} from './dashboard.interfaces';
import { AsyncPipe, CommonModule } from '@angular/common';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { BaseChartDirective } from 'ng2-charts';
import { ChartConfiguration, ChartType } from 'chart.js';
import { Chart, registerables } from 'chart.js';

// Register Chart.js components
Chart.register(...registerables);

@Component({
  selector: 'app-dashboard',
  templateUrl: './dashboard.component.html',
  styleUrls: ['./dashboard.component.css'],
  standalone: true,
  imports: [AsyncPipe, FormsModule, CommonModule, ReactiveFormsModule, BaseChartDirective],
})
export class DashboardComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();
  private filterSubject = new Subject<DashboardFilters>();

  stats$: Observable<DashboardStats>;
  events$: Observable<DashboardEvent[]>;
  loading$: Observable<boolean>;
  error$: Observable<boolean>;
  organizations$: Observable<Organization[]>;

  // Initialize with proper default values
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

  // Store all available options (not filtered)
  private allPlatformOptions: string[] = [];
  private allEventNameOptions: string[] = [];
  private previousFilters: DashboardFilters = {
    timeRange: 'all',
    eventName: '',
    platform: '',
    organizationId: '',
    searchQuery: '',
  };

  // Track if we have initial data
  private hasInitialData = false;

  public barChartData: ChartConfiguration['data'] = {
    datasets: [
      { data: [], label: 'Top Events', backgroundColor: '#4CAF50', borderColor: '#45a049' },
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

    // Improved error detection
    this.error$ = combineLatest([this.events$, this.loading$]).pipe(
      map(([events, loading]) => {
        // Never show error - we'll handle empty results in the template
        return false;
      }),
      startWith(false),
      catchError(() => of(false))
    );

    this.organizations$ = this.dashboardService.getOrganizations().pipe(shareReplay(1));
  }

  ngOnInit(): void {
    // Set up filter subscription
    this.filterSubject
      .pipe(
        debounceTime(300),
        distinctUntilChanged((prev, curr) => this.deepEqual(prev, curr)),
        takeUntil(this.destroy$)
      )
      .subscribe((filters) => {
        console.log('Filter change triggered:', filters);
        this.loadEvents(filters);
      });

    // Load initial data with all events (no filters) to populate dropdowns
    this.loadInitialData();

    // Update dropdown options when stats change
    this.stats$.pipe(takeUntil(this.destroy$)).subscribe((stats) => {
      this.updateDropdownOptions(stats);
      this.updateChart(stats);
    });

    // Track that we've attempted initial data load
    this.loading$.pipe(take(2), takeUntil(this.destroy$)).subscribe((loading) => {
      if (!loading) {
        this.hasInitialData = true;
      }
    });
  }

  private loadInitialData(): void {
    // Load all events first to populate dropdown options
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
          console.log('Initial data loaded:', allEvents.length);

          // Store ALL available options (never changes once loaded)
          const allPlatforms = allEvents.map((e) => e.platform).filter((p) => p && p.trim());
          this.allPlatformOptions = [...new Set(allPlatforms)].sort();

          const allEventNames = allEvents.map((e) => e.eventName).filter((e) => e && e.trim());
          this.allEventNameOptions = [...new Set(allEventNames)].sort();

          // Set dropdown options to show all available options
          this.platformOptions = [...this.allPlatformOptions];
          this.eventNameOptions = [...this.allEventNameOptions];

          console.log('All available options loaded:', {
            platforms: this.allPlatformOptions,
            events: this.allEventNameOptions,
          });

          // Then apply current filters if any
          if (this.hasActiveFilters()) {
            this.loadEvents(this.filters);
          }
        },
      });
  }

  private hasActiveFilters(): boolean {
    return !!(
      (this.filters.timeRange && this.filters.timeRange !== 'all') ||
      (this.filters.eventName && this.filters.eventName.trim()) ||
      (this.filters.platform && this.filters.platform.trim()) ||
      (this.filters.organizationId && this.filters.organizationId.trim()) ||
      (this.filters.searchQuery && this.filters.searchQuery.trim())
    );
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  onFilterChange(): void {
    console.log('Filter changed:', this.filters);
    this.filterSubject.next({ ...this.filters }); // Create new object reference
  }

  // Reset filters method
  resetFilters(): void {
    this.filters = {
      timeRange: 'all',
      eventName: '',
      platform: '',
      organizationId: '',
      searchQuery: '',
    };

    // Restore all dropdown options
    this.platformOptions = [...this.allPlatformOptions];
    this.eventNameOptions = [...this.allEventNameOptions];

    this.onFilterChange();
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
          console.log('Events loaded:', events.length);

          // Optional: Auto-expand time range if no results found
          if (events.length === 0 && filters.timeRange && filters.timeRange !== 'all') {
            console.log('No events found for time range:', filters.timeRange);
            // You could implement auto-expansion here if desired
            // this.autoExpandTimeRange(filters);
          }
        },
        error: (error) => {
          console.error('Error loading events:', error);
        },
      });
  }

  // Optional method to automatically expand time range when no results
  private autoExpandTimeRange(currentFilters: DashboardFilters): void {
    const timeRangeOrder = ['1h', '24h', '7d', '30d', 'all'];
    const currentIndex = timeRangeOrder.indexOf(currentFilters.timeRange || '');

    if (currentIndex < timeRangeOrder.length - 1) {
      const nextTimeRange = timeRangeOrder[currentIndex + 1];
      console.log(`Auto-expanding time range from ${currentFilters.timeRange} to ${nextTimeRange}`);

      // Uncomment to enable auto-expansion:
      // this.filters.timeRange = nextTimeRange;
      // this.onFilterChange();
    }
  }

  private updateDropdownOptions(stats: DashboardStats): void {
    // Don't update dropdown options based on filtered results
    // Keep the original options loaded from all data
    if (this.allPlatformOptions.length === 0 || this.allEventNameOptions.length === 0) {
      // Only update if we haven't loaded all options yet
      this.events$.pipe(take(1)).subscribe((events) => {
        if (this.allPlatformOptions.length === 0) {
          const allPlatforms = events.map((e) => e.platform).filter((p) => p && p.trim());
          this.allPlatformOptions = [...new Set(allPlatforms)].sort();
          this.platformOptions = [...this.allPlatformOptions];
        }

        if (this.allEventNameOptions.length === 0) {
          const allEventNames = events.map((e) => e.eventName).filter((e) => e && e.trim());
          this.allEventNameOptions = [...new Set(allEventNames)].sort();
          this.eventNameOptions = [...this.allEventNameOptions];
        }

        console.log('Dropdown options preserved:', {
          platforms: this.platformOptions,
          events: this.eventNameOptions,
          totalEvents: events.length,
        });
      });
    }
  }

  private updateChart(stats: DashboardStats): void {
    if (stats.topEvents.length > 0) {
      this.barChartData = {
        ...this.barChartData,
        labels: stats.topEvents.slice(0, 10).map((e: any) => e.name), // Limit to top 10
        datasets: [
          {
            ...this.barChartData.datasets[0],
            data: stats.topEvents.slice(0, 10).map((e: any) => e.count),
          },
        ],
      };
    }
  }

  private deepEqual(prev: DashboardFilters, curr: DashboardFilters): boolean {
    return JSON.stringify(prev) === JSON.stringify(curr);
  }
}
