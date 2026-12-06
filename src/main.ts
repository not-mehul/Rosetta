// Rosetta: loads settings and the library, applies the theme, mounts the
// Svelte UI, and wires the native shell (back button, splash, open-with).

import { App as CapacitorApp } from '@capacitor/app';
import { SplashScreen } from '@capacitor/splash-screen';
import { dismissOverlay } from 'dusk-dawn';
import { mount } from 'svelte';
import App from './App.svelte';
import { prefetchParts } from './components/parts';
import { setLocale, t } from './i18n/index.svelte';
import { canOpen, parseRosettaUrl, sendToBookShelf } from './platform/handoff';
import { listenForFiles } from './platform/intake';
import { listenForSharedText, sharedDocument } from './platform/shared';
import { isNative } from './platform/native';
import { applyTheme } from './platform/theme';
import { addFiles } from './state/intake';
import { library } from './state/library.svelte';
import { reader } from './state/reader.svelte';
import { settings } from './state/settings.svelte';
import { stats } from './state/stats.svelte';
import { autoBackup, syncNow, whenMerged } from './state/sync';
import { db } from './state/db';
import { refreshReminders } from './state/reminders';
import { ui } from './state/ui.svelte';
import { followForWidget } from './state/widget.svelte';
import './styles/app.css';
import './styles/motion.css';
import { startFitting } from './lib/fit';
import { cheer } from './lib/delight';
import { setFeel, startFeel, startIconMotion } from 'dusk-dawn';
import { selectTick, successTick, tick } from './platform/device';

async function start(): Promise<void> {
  await Promise.all([settings.load(), library.load(), stats.load()]).catch((err) => console.error('Loading saved data failed:', err));
  applyTheme(settings.value.theme, settings.value.oled);
  // A font file of one's own was kept here before typefaces became Serif and Sans.
  void db.settings.delete('customFont' as 'settings').catch(() => undefined);
  await setLocale(settings.value.locale).catch(() => undefined);
  // A sync that brings the open document a newer place lets the reader follow it.
  whenMerged((result) => {
    for (const { id, patch } of result.docs) reader.followRemote(id, patch);
  });

  // The library shows first; the sync folder is read after, and what it
  // brings in (a newer place, another device's notes) arrives on screen as it
  // merges. Then a backup, when one is due: into the sync folder, or
  // Documents/Rosetta/backups on a phone.
  mount(App, { target: document.getElementById('app')! });
  // The reader and the sheets, fetched ahead while nothing else is happening.
  prefetchParts();
  void syncNow()
    .catch((err) => console.warn('Sync failed:', err))
    .then(() => autoBackup());
  // Icons answer a tap with their own small motion (dusk-dawn, style.md §11.5).
  startIconMotion();
  // Haptics through Capacitor, while the setting allows them; a light tick as
  // tabs, switches and choices change (dusk-dawn, style.md §11.4).
  setFeel({ driver: { select: selectTick, tick, success: successTick }, enabled: () => settings.value.haptics });
  startFeel();
  // Tabs and segmented controls that adjust to large text (src/lib/fit.ts).
  startFitting();

  // Back into the document that was open, at the same place.
  const last = settings.value.lastDocId;
  if (last && library.get(last)) await reader.open(last);

  // A finished book can go to BookShelf, offered once.
  reader.onFinished = async (doc) => {
    if (!isNative || !(await canOpen('bookshelf'))) return;
    ui.notify(t('handoff.finished'), 'success', { label: t('handoff.logIt'), run: () => void sendToBookShelf(doc) });
  };

  // The Continue Reading widget follows the library: the book last opened and not finished.
  followForWidget();

  // Today's goal, met while reading: said once, with a small burst from the
  // place it shows (the page's footer) and a tick to feel.
  stats.onGoal = (minutes) => {
    if (!ui.toast?.action) ui.notify(t('stats.goalMet', { count: minutes }), 'success');
    cheer(document.querySelector('.reader-foot, #goalToday'), { count: 28, spread: 0.45 });
  };
  // A week, a month, a hundred days, a year of reading in a row.
  stats.onStreak = (days) => {
    ui.notify(t('stats.streakMet', { count: days }), 'celebrate');
    cheer(null, { count: days >= 100 ? 90 : 50 });
  };

  ui.onBack = () => {
    if (!reader.doc) return false;
    reader.leave();
    return true;
  };

  if (isNative) {
    // Android back: overlays, then the reader, then exit.
    void CapacitorApp.addListener('backButton', () => {
      if (dismissOverlay()) return;
      if (!ui.back()) void CapacitorApp.exitApp();
    });
    void CapacitorApp.addListener('pause', () => {
      reader.flush();
      void syncNow().catch(() => undefined);
      void refreshReminders();
    });
    void CapacitorApp.addListener('resume', () => {
      void syncNow().catch(() => undefined);
      void autoBackup();
      void refreshReminders();
    });
    void listenForFiles(
      (file) => void addFiles([file], { openSingle: true }),
      (err) => ui.notify(t('intake.openFailed', { reason: err instanceof Error ? err.message : String(err) }), 'error'),
      (url) => {
        const link = parseRosettaUrl(url);
        if (!link) return;
        const doc = link.id ? library.get(link.id) : library.items.find((d) => d.title.toLowerCase() === link.title?.toLowerCase());
        if (doc) void reader.open(doc.id);
        else ui.notify(t('intake.notInLibrary'), 'info');
      },
    );
    void listenForSharedText((text, subject) => {
      const doc = sharedDocument(text, subject);
      if (doc) void addFiles([doc], { openSingle: true });
      else ui.notify(t('intake.sharedLink'), 'info');
    });
    void refreshReminders();
    await SplashScreen.hide({ fadeOutDuration: 200 }).catch(() => undefined);
  } else {
    // Escape closes the reader in a browser, after any sheet.
    addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !e.defaultPrevented && !document.querySelector('dialog[open]')) ui.back();
    });
  }
  addEventListener('pagehide', () => reader.flush());
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') reader.flush();
  });
}

void start();
