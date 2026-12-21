import { Activity, BadgeCheck, BatteryLow, Bell, Building, Building2, CalendarCheck, CalendarDays, Clock, Coins, Dices, Frown, Gift, Globe, HandHeart, Handshake, Hand, HeartPulse, Laptop, MapPin, MessageSquare, Moon, Package, PersonStanding, Repeat, Ribbon, Ruler, Scale, ShieldCheck, Shirt, ShoppingBag, Sofa, Sprout, Star, Store, Sun, Tag, ThumbsDown, ThumbsUp, Trees, Truck, Wind, CircleHelp, Baby, Bone, Droplets, Feather, Layers, ArrowDown, ArrowLeft, Camera, Download, Dumbbell, Flower2, Footprints, Heart, House, MessageCircle, Music, RotateCcw, Shuffle, Sparkles, Trophy, Users, Volume2, VolumeX, Weight, Lock, Flag, Check, Shirt as ShirtIcon, Share2, ShoppingCart, Rotate3d, Mail, X, createElement, type IconNode } from 'lucide';

const MAP: Record<string, IconNode> = {
  dumbbell: Dumbbell, run: Footprints, yoga: Flower2, pilates: Activity, dance: Music, racket: Trophy, home: House, kettlebell: Weight, ad_real: Heart, ad_athlete: Trophy, ad_community: Users, ad_product: Camera, back: ArrowLeft, down: ArrowDown, download: Download, shuffle: Shuffle, sound: Volume2, mute: VolumeX, chat: MessageCircle, again: RotateCcw, lock: Lock, flag: Flag, check: Check, shirt: ShirtIcon, share: Share2, cart: ShoppingCart, turn: Rotate3d, mail: Mail, close: X,
};

/** A small picture for an answer, by its value in the survey file. Answers without one (prices, ages, brands) stay plain. */
const ANSWER: Record<string, IconNode> = {
  self: Sparkles, ally: Gift, t1: Building2, t2: Building, t3: House, small_town: Sprout,
  most_days: CalendarCheck, '2_4_week': CalendarDays, few_month: Moon, rarely: Sofa, few_week: CalendarDays, never: ThumbsDown, always: ThumbsUp, sometimes: Dices,
  home: House, gym: Dumbbell, studio: Flower2, outdoors: Trees, sports_facility: Trophy, society_gym: Building, other: MessageSquare,
  time: Clock, energy: BatteryLow, dont_enjoy: Frown, self_conscious: HandHeart, gym_access: MapPin, where_start: CircleHelp, no_clothes: Shirt, health: HeartPulse,
  buddy: Users, beginner: Sprout, clothes: Shirt, reminders: Bell, none: Hand,
  more: Shirt, fitted: PersonStanding, mix: Shuffle, depends: MapPin, comfort: Heart, place: MapPin, family: House, culture: Star, weather: Sun, dont_think: Wind,
  periods: Droplets, pregnancy: Baby, heat: Sun, joints: Bone, skin: Feather, adjust_waist: Ruler, nursing_bra: Baby, core: ShieldCheck, modest_layers: Layers, mesh: Wind, quick_dry: Droplets, zero_cling: Feather, zip_layers: Layers,
  front_zip: Shirt, compression: ShieldCheck, wide_waist: Ruler, zero_dig: Ribbon, longer_tops: Shirt, dark_bottoms: Moon, loose: Wind, skip: Hand, flatlock: Ribbon, tagless: Tag, soft_natural: Feather, anti_chafe: ShieldCheck,
  parents: Users, partner: Heart, shared: Coins, gifted: Gift, brand_site: Globe, myntra_ajio: ShoppingBag, amazon_nykaa: Package, stores: Store, local: Store, instagram: Camera,
  price: Tag, friend: Users, ig_creator: Camera, size_range: Ruler, fabric_claims: BadgeCheck, trusted_store: Store, city_runs: Footprints, pilates: Activity, online: Laptop, not_my_thing: Hand, whatsapp: MessageCircle,
  sister: Users, mother: HandHeart, curious: Sparkles, yes: ThumbsUp, maybe: Scale, no: ThumbsDown, size: Ruler, coverage: Shirt, brand_trust: Handshake, exchange: Repeat, never_thought: CircleHelp,
  gift_link: Gift, coverage_photos: Camera, packaging: Package, cod_reviews: Truck, safe_spaces: ShieldCheck, already: Star,
};
export const answerIcon = (value: string) => (ANSWER[value] ? draw(ANSWER[value], 17) : null);

export const icon = (name: string, size = 22) => draw(MAP[name] ?? Sparkles, size);
function draw(node: IconNode, size: number): SVGElement {
  const el = createElement(node);
  el.setAttribute('width', String(size));
  el.setAttribute('height', String(size));
  el.setAttribute('aria-hidden', 'true');
  el.setAttribute('focusable', 'false');
  return el;
}
