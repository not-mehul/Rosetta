import { navigate } from 'dusk-dawn';
import { t } from '../i18n/index.svelte';
import type { IconName } from '../components/ui/icons';
import type { HighlightColour } from './db';
// Transient UI state: the open sheet, the toast, confirm requests and
// the overlay stack that Android's back button unwinds.

export type ToastKind = 'success' | 'error' | 'info' | 'celebrate';

export interface ToastAction {
  label: string;
  run: () => void;
  /** Called when the toast goes away without the action being taken. */
  dismissed?: () => void;
}

export interface Toast {
  message: string;
  kind: ToastKind;
  key: number;
  action?: ToastAction;
  /** Fading out. */
  leaving?: boolean;
}

export interface ConfirmRequest {
  title: string;
  message: string;
  /** The verb on the committing button: "Clear library", not "OK". */
  action: string;
  danger?: boolean;
  resolve: (ok: boolean) => void;
}

export interface PromptRequest {
  title: string;
  message: string;
  label: string;
  action: string;
  value?: string;
  /** A password field. */
  secret?: boolean;
  resolve: (value: string | null) => void;
}

export interface Action {
  id: string;
  label: string;
  /** Written out as a quoted literal, so npm run icons picks it up. */
  icon?: IconName;
  /** A highlight colour's dot, in place of an icon. */
  swatch?: HighlightColour;
  /** The one in effect now, of a set (the colour a highlight has). */
  current?: boolean;
  danger?: boolean;
}

export interface ActionsRequest {
  /** What the actions act on: the collection's name, say. */
  title: string;
  actions: Action[];
  resolve: (id: string | null) => void;
}

/** Overlays the app opens; one at a time per kind. */
export type Overlay = 'contents' | 'search' | 'type' | 'details' | 'edit' | 'storage' | null;

/** Settings' tabs. */
export type SettingsTab = 'general' | 'reading' | 'listen' | 'data' | 'about';

/** The reader's Aa panel tabs. */
export type PanelTab = 'text' | 'page' | 'light' | 'listen';

/** The top-level sections, under the header as icon tabs (style.md §8.5.1). */
export type Section = 'library' | 'notes' | 'stats';

/** How long a toast stays (style.md §8.12): longer when it offers an action. */
export const TOAST_MS = 4000;
export const TOAST_ACTION_MS = 6000;
/** --dur-exit */
const TOAST_EXIT_MS = 160;

class UiState {
  overlay = $state<Overlay>(null);
  /** The top-level section on screen; the library is home. */
  section = $state<Section>('library');
  /** The Aa panel's tab last used, so it opens where it was left. */
  panelTab = $state<PanelTab>('text');
  /** Settings' tab last used. */
  settingsTab = $state<SettingsTab>('general');
  /** Settings is a screen of its own over Home (style.md §8.17), not a sheet: a sheet (Storage) can open over it. */
  settingsOpen = $state(false);
  /** The document the details sheet is about. */
  detailsId = $state<string | null>(null);
  toast = $state.raw<Toast | null>(null);
  confirmRequest = $state.raw<ConfirmRequest | null>(null);
  promptRequest = $state.raw<PromptRequest | null>(null);
  actionsRequest = $state.raw<ActionsRequest | null>(null);
  /** Called by back when no overlay is open: closes the reader. False when there is nothing to close. */
  onBack: (() => boolean) | null = null;

  private closers: (() => void)[] = [];
  private drafts = new Map<string, unknown>();
  private toastTimer: ReturnType<typeof setTimeout> | undefined;
  private toastKey = 0;

  /** Shows one toast, replacing any current one. */
  notify(message: string, kind: ToastKind = 'info', action?: ToastAction): void {
    if (!this.toast?.leaving) this.toast?.action?.dismissed?.();
    this.toast = { message, kind, key: ++this.toastKey, action };
    this.resumeToast();
  }

  /** A toast with Undo. */
  undoable(message: string, undo: () => void): void {
    this.notify(message, 'success', { label: t('action.undo'), run: undo });
  }

  /**
   * A half-filled form closed without saving (style.md §8.12): it goes, with
   * Undo, which keeps the draft for the form to take and reopens it.
   */
  discarded(key: string, draft: unknown, reopen: () => void): void {
    this.undoable(t('draft.discarded'), () => {
      this.drafts.set(key, draft);
      reopen();
    });
  }

  /** The draft Undo brought back for this form, once. */
  takeDraft<T>(key: string): T | undefined {
    const draft = this.drafts.get(key) as T | undefined;
    this.drafts.delete(key);
    return draft;
  }

  /** Holds the toast on screen while it is touched or hovered. */
  pauseToast(): void {
    clearTimeout(this.toastTimer);
  }

  resumeToast(): void {
    clearTimeout(this.toastTimer);
    const toast = this.toast;
    if (!toast) return;
    this.toastTimer = setTimeout(() => this.dismissToast(toast.key), toast.action ? TOAST_ACTION_MS : TOAST_MS);
  }

  dismissToast(key: number): void {
    const toast = this.toast;
    if (toast?.key !== key || toast.leaving) return;
    clearTimeout(this.toastTimer);
    toast.action?.dismissed?.();
    this.toast = { ...toast, action: undefined, leaving: true };
    setTimeout(() => {
      if (this.toast?.key === key) this.toast = null;
    }, TOAST_EXIT_MS);
  }

  /** Runs the toast's action and closes it. */
  actOnToast(): void {
    const toast = this.toast;
    if (!toast?.action) return;
    clearTimeout(this.toastTimer);
    this.toast = null;
    toast.action.run();
  }

  /** Asks in a confirm modal (style.md §8.10). Only for what can't be undone. */
  confirm(request: Omit<ConfirmRequest, 'resolve'>): Promise<boolean> {
    this.confirmRequest?.resolve(false);
    return new Promise((resolve) => {
      this.confirmRequest = {
        ...request,
        resolve: (ok) => {
          this.confirmRequest = null;
          resolve(ok);
        },
      };
    });
  }

  /** Offers what can be done to one thing, as a long press does. Null when dismissed. */
  actions(request: Omit<ActionsRequest, 'resolve'>): Promise<string | null> {
    this.actionsRequest?.resolve(null);
    return new Promise((resolve) => {
      this.actionsRequest = {
        ...request,
        resolve: (id) => {
          this.actionsRequest = null;
          resolve(id);
        },
      };
    });
  }

  /** Asks for a line of text (a password, a name). Null when cancelled. */
  prompt(request: Omit<PromptRequest, 'resolve'>): Promise<string | null> {
    this.promptRequest?.resolve(null);
    return new Promise((resolve) => {
      this.promptRequest = {
        ...request,
        resolve: (value) => {
          this.promptRequest = null;
          resolve(value);
        },
      };
    });
  }

  /** Goes to a top-level section, closing any sheet over the one before. */
  go(section: Section): void {
    this.overlay = null;
    this.settingsOpen = false;
    this.section = section;
    globalThis.scrollTo?.({ top: 0 });
  }

  open(overlay: Exclude<Overlay, null>): void {
    this.overlay = overlay;
  }

  /** Settings slides in from the right, a screen deeper (style.md §11.2). */
  openSettings(): void {
    void navigate('forward', () => {
      this.overlay = null;
      this.settingsOpen = true;
      globalThis.scrollTo?.({ top: 0 });
    });
  }

  closeSettings(): void {
    if (this.settingsOpen) void navigate('back', () => (this.settingsOpen = false));
  }

  close(): void {
    this.overlay = null;
  }

  /** Registers an open overlay; the returned function unregisters it. */
  pushOverlay(close: () => void): () => void {
    this.closers.push(close);
    return () => {
      this.closers = this.closers.filter((c) => c !== close);
    };
  }

  /**
   * Android back (style.md §14): the topmost overlay first, then out of the
   * reader, then from another section home to the library. False when the
   * app should exit.
   */
  back(): boolean {
    const close = this.closers.at(-1);
    if (close) {
      close();
      return true;
    }
    if (this.onBack?.()) return true;
    if (this.settingsOpen) {
      this.closeSettings();
      return true;
    }
    if (this.section !== 'library') {
      this.go('library');
      return true;
    }
    return false;
  }
}

export const ui = new UiState();
