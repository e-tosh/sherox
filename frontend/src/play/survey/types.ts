export type Rule =
  | { all: Rule[] }
  | { any: Rule[] }
  | { field: string; eq?: unknown; ne?: unknown; in?: unknown[]; includesAny?: string[] };

export interface Option {
  value: string;
  label: string;
  hint?: string;
  icon?: string;
  color?: string;
  exclusive?: boolean;
  short?: string; // crate / card label
  other?: string; // answer key for the typed "Other" detail
}

export type FieldType =
  | 'cards' | 'chips' | 'tiles' | 'swatch' | 'smash' | 'flags' | 'city' | 'price' | 'text';

export interface Field {
  key: string;
  type: FieldType;
  label?: string;
  required?: boolean;
  multi?: boolean;
  max?: number;
  options?: Option[];
  layout?: 'grid' | 'grid3';
  shuffle?: boolean;
  correct?: string;
  maxLength?: number;
  hideIfAttributed?: boolean;
  // flags (S13): items + how many green / red flags
  items?: Option[];
  green?: number;
  red?: number;
  // price
  price?: string;
  art?: string;
}

export type Next = string | { if?: Rule; to: string }[];

export type ScreenKind = 'intro' | 'question' | 'avatar' | 'payoff' | 'allyPass' | 'lead' | 'end';

export interface Screen {
  id: string;
  chapter: string;
  kind: ScreenKind;
  stage: 1 | 2;
  segment?: string;
  branch?: string;
  eyebrow?: string;
  title: string;
  subtitle?: string;
  body?: string;
  note?: string;
  cta?: string;
  game?: 'smash' | 'flags';
  mode?: 'honest' | 'calm';
  hud?: string;
  lead?: boolean; // shows the optional WhatsApp / email block (saved to a separate table)
  check?: 'attention';
  sensitive?: boolean;
  fields?: Field[];
  variantFrom?: { field: string; priority: string[] };
  variants?: Record<string, { key: string; options: Option[] }>;
  completesStage?: 1 | 2;
  next?: Next;
}

export interface Persona {
  id: string;
  name: string;
  tagline: string;
  superpower: string;
  outfit: string;
  rule: Rule;
}

export interface Survey {
  id: string;
  version: string;
  chapters: { id: string; backdrop: string; label: string; world: string }[];
  screens: Screen[];
  personas: Persona[];
  defaultPersona: string;
}

export type Answers = Record<string, any>;
