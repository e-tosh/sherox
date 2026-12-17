import '@fontsource-variable/baloo-2';
import './twin/game.css';
import { api } from './api';
import { lang } from './i18n';
import { deviceToken, REF, store, UTM } from './state';
import { icon } from './ui/icons';
import { back, play, soundButton, tap } from './twin/story';
import { start } from './twin/stage';
import { layout } from './twin/talk';

const $ = (id: string) => document.getElementById(id)!;
document.documentElement.lang = lang() === 'hi' ? 'hi-Latn' : 'en';
$('back').append(icon('back', 22)); $('back').onclick = back;
$('top').append(soundButton()); $('more').append(icon('down', 20));
$('stage').onpointerdown = tap; $('say').onclick = tap; $('hint').onclick = tap;
addEventListener('keydown', (e) => {
  if ((e.target as HTMLElement).closest?.('button,a,input,textarea,dialog') || !['Enter', ' ', 'ArrowUp'].includes(e.key)) return;
  e.preventDefault(); tap();
});

start(layout);
void play();
void store.sync();
// Top of the dashboard funnel. The server keeps one per device per day, so reloads don't inflate it.
api.open({ device_token: deviceToken, ref: REF, utm: UTM }).catch(() => {});

// Offline mode is for trying the game without touching real data. Make it impossible to mistake for the real thing.
if (import.meta.env.VITE_OFFLINE === '1') document.body.append(Object.assign(document.createElement('div'), { className: 'test-banner', textContent: 'TEST MODE — answers are not saved' }));
