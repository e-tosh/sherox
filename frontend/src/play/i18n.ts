/**
 * EN | Hinglish. Every player-facing string goes through t(): English is the key, i18n/hinglish.json the
 * Hinglish copy (content team edits that file; a missing entry simply shows the English).
 * Answers are always stored as option values, never as translated labels.
 */
import hinglish from './i18n/hinglish.json';
import { store } from './state';

const HI = hinglish as Record<string, string>;
export const t = (s: string): string => (store.prefs.lang === 'hi' && HI[s]) || s;
export const lang = () => store.prefs.lang;
