import {
  AfterViewChecked,
  ChangeDetectorRef,
  Component,
  ElementRef,
  HostListener,
  OnInit,
  ViewChild,
} from '@angular/core';
import { Title } from '@angular/platform-browser';
import { KyhService } from '@features/know-your-hazards/services/kyh.service';

/**
 * The gap between the map attribution and whatever covers the bottom of the
 * map.
 */
const ATTRIBUTION_GAP = 10;

/**
 * The room the buttons at the bottom of the screen take when the sidebar
 * panel is hidden: the button that opens the panel and the margin below it.
 */
const LEGEND_BUTTON_SPACE = 68;

/** Where the width the user dragged the sidebar to is kept. */
export const SIDEBAR_WIDTH_STORAGE_KEY = 'noah.kyh.sidebarWidth';

/** The sidebar's own width (`md:w-136`, 37.5rem), and the narrowest it gets. */
export const SIDEBAR_MIN_WIDTH = 600;

/** How far one arrow key press moves the sidebar's edge. */
const SIDEBAR_KEY_STEP = 32;

@Component({
  standalone: false,
  selector: 'noah-know-your-hazards',
  templateUrl: './know-your-hazards.component.html',
  styleUrls: ['./know-your-hazards.component.scss'],
})
export class KnowYourHazardsComponent implements OnInit, AfterViewChecked {
  sideBarMobile: boolean = true;
  desktopView: boolean = false;
  btnShowSideBar: boolean = false;

  /**
   * The width the user dragged the desktop sidebar to, or `null` for its
   * own width. It is kept in the browser for the next visit.
   */
  sidebarWidth: number | null = readSidebarWidth();

  /** True while the sidebar's edge is being dragged. */
  resizing = false;

  private resizeFrame: number | null = null;

  /** The sidebar panel that covers the bottom of the map on a phone. */
  @ViewChild('mobilePanel') mobilePanel?: ElementRef<HTMLElement>;

  /**
   * Set when the position of the sidebar panel has to be measured again.
   */
  private panelPositionDirty = true;

  /**
   * The part of the map the sidebar panel covers, in pixels from the bottom of
   * the map.
   *
   * The last measurement is kept: the panel is pinned to the bottom of the
   * screen, so hiding and showing it does not move it, and the credits must
   * know where it is before the template has re-created it.
   */
  private panelCoveredHeight: number | null = null;

  constructor(
    private kyhService: KyhService,
    private title: Title,
    private elementRef: ElementRef<HTMLElement>,
    private changeDetector: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.title.setTitle('NOAH - Know Your Hazards');
    this.kyhService.init();
    this.kyhService.setCurrentView('all');
    this.updateSideBarState();
  }

  @HostListener('window:resize', ['$event'])
  onResize(event: Event) {
    this.updateSideBarState();
    this.panelPositionDirty = true;
  }

  /**
   * The desktop sidebar's width in pixels: from its own width up to half the
   * screen. `null` on a phone, where the panel keeps its own size.
   */
  get sidebarWidthPx(): number | null {
    if (!this.desktopView || this.sidebarWidth === null) {
      return null;
    }
    return this.clampWidth(this.sidebarWidth);
  }

  get sidebarMaxWidth(): number {
    return Math.max(SIDEBAR_MIN_WIDTH, Math.floor(window.innerWidth / 2));
  }

  get sidebarMinWidth(): number {
    return SIDEBAR_MIN_WIDTH;
  }

  /** Starts dragging the sidebar's left edge. */
  startResize(event: PointerEvent): void {
    if (!this.desktopView || event.button !== 0) {
      return;
    }
    event.preventDefault();
    const handle = event.currentTarget as HTMLElement;
    const sidebar = handle.parentElement as HTMLElement;
    const right = sidebar.getBoundingClientRect().right;
    handle.setPointerCapture(event.pointerId);
    this.resizing = true;

    const move = (e: PointerEvent) => this.setSidebarWidth(right - e.clientX);
    const stop = () => {
      handle.removeEventListener('pointermove', move);
      handle.removeEventListener('pointerup', stop);
      handle.removeEventListener('pointercancel', stop);
      this.resizing = false;
      this.saveSidebarWidth();
    };
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', stop);
    handle.addEventListener('pointercancel', stop);
  }

  /** Arrow keys move the edge; Home and End go to the narrowest and widest. */
  onResizeKey(event: KeyboardEvent): void {
    const current = this.sidebarWidthPx ?? SIDEBAR_MIN_WIDTH;
    const widths: Record<string, number> = {
      ArrowLeft: current + SIDEBAR_KEY_STEP,
      ArrowRight: current - SIDEBAR_KEY_STEP,
      Home: SIDEBAR_MIN_WIDTH,
      End: this.sidebarMaxWidth,
    };
    if (!(event.key in widths)) {
      return;
    }
    event.preventDefault();
    this.setSidebarWidth(widths[event.key]);
    this.saveSidebarWidth();
  }

  /** A double click on the edge goes back to the sidebar's own width. */
  resetSidebarWidth(): void {
    this.setSidebarWidth(SIDEBAR_MIN_WIDTH);
    this.sidebarWidth = null;
    this.saveSidebarWidth();
  }

  private setSidebarWidth(width: number): void {
    this.sidebarWidth = this.clampWidth(width);
    this.changeDetector.detectChanges();
    this.resizeMap();
  }

  private clampWidth(width: number): number {
    return Math.round(
      Math.min(this.sidebarMaxWidth, Math.max(SIDEBAR_MIN_WIDTH, width))
    );
  }

  /**
   * The map only follows the window's size, so a resize event tells it that
   * its room changed. Once per frame is enough while dragging.
   */
  private resizeMap(): void {
    if (this.resizeFrame !== null) {
      return;
    }
    this.resizeFrame = requestAnimationFrame(() => {
      this.resizeFrame = null;
      window.dispatchEvent(new Event('resize'));
    });
  }

  private saveSidebarWidth(): void {
    try {
      if (this.sidebarWidth === null) {
        localStorage.removeItem(SIDEBAR_WIDTH_STORAGE_KEY);
      } else {
        localStorage.setItem(
          SIDEBAR_WIDTH_STORAGE_KEY,
          String(this.sidebarWidth)
        );
      }
    } catch {
      // Without storage the width lasts until the page is closed.
    }
  }

  hideSideBar() {
    this.sideBarMobile = false;
    this.btnShowSideBar = true;
    this.panelPositionDirty = true;
  }

  showSideBarMobile() {
    this.sideBarMobile = true;
    this.btnShowSideBar = false;
    this.panelPositionDirty = true;
  }

  /**
   * Publishes where the sidebar panel sits so that the map overlays can
   * follow it.
   *
   * The panel is a sheet whose size comes from the stylesheet, so it is
   * measured here instead of being hard-coded. The hazard legend of the map
   * moves to the left of the panel, with its bottom edge level with the map
   * credits that sit above the panel.
   */
  private publishPanelPosition(): void {
    const host = this.elementRef.nativeElement;
    const panel = this.mobilePanel?.nativeElement;

    // The panel is off screen on wide screens and whenever the user closes
    // it, and then the legend keeps its place at the bottom of the map.
    if (!this.sideBarMobile || !panel || panel.offsetParent === null) {
      host.style.removeProperty('--noah-kyh-panel-left');
      host.style.removeProperty('--noah-kyh-legend-bottom');
      return;
    }

    const rect = panel.getBoundingClientRect();
    // The overlays are positioned against the bottom of the map, not against
    // the viewport: the browser chrome of a phone can shrink the visible
    // viewport (and `window.innerHeight` with it) while the map keeps the
    // height of the page, so the two numbers drift apart.
    const mapBottom =
      panel.parentElement?.getBoundingClientRect().bottom ?? rect.bottom;
    this.panelCoveredHeight = Math.round(mapBottom - rect.top);

    host.style.setProperty(
      '--noah-kyh-panel-left',
      `${Math.round(rect.left)}px`
    );
    host.style.setProperty(
      '--noah-kyh-legend-bottom',
      `${this.panelCoveredHeight + ATTRIBUTION_GAP}px`
    );
  }

  ngAfterViewChecked(): void {
    if (!this.panelPositionDirty) {
      return;
    }

    this.panelPositionDirty = false;
    this.publishPanelPosition();

    // The credits are placed from a measurement taken after this view was
    // checked, so check it once more for the new offset to reach the map.
    this.changeDetector.detectChanges();
  }

  private updateSideBarState() {
    this.desktopView = window.innerWidth < 768 ? false : true;
  }

  /**
   * How high the shared map attribution has to sit on this page.
   *
   * On a phone the sidebar panel covers the bottom of the map, so the
   * credits move above it. When the panel is hidden, the button that opens
   * the panel is at the bottom of the screen instead.
   */
  get attributionBottomOffset(): number | null {
    if (this.desktopView) {
      return null;
    }

    if (this.sideBarMobile && this.panelCoveredHeight !== null) {
      return this.panelCoveredHeight + ATTRIBUTION_GAP;
    }

    return LEGEND_BUTTON_SPACE + ATTRIBUTION_GAP;
  }
}

/** The saved sidebar width, or `null` when there is none or storage is blocked. */
function readSidebarWidth(): number | null {
  try {
    const width = Number(localStorage.getItem(SIDEBAR_WIDTH_STORAGE_KEY));
    return width >= SIDEBAR_MIN_WIDTH ? width : null;
  } catch {
    return null;
  }
}
