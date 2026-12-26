/**
 * The encouraging bits between questions: true stories, little reminders and words of praise.
 * They come after the question they could otherwise influence, and praise is the same whatever you answer.
 */
import type { Move } from './stage';
import type { L } from './ui';

/** pep: a kind reminder instead of a fact. */
export interface Fact { says: L; ok: L; pep?: boolean }
/** Told once, after this screen is answered. Sources: WHO physical-activity guidelines (2020), Olympic, IFAB and ICC records, NPR / USPTO on the 1977 Jogbra. */
export const FACTS: Record<string, Fact> = {
  S05: { pep: true, says: ['Daily or once in a while, it doesn’t matter. *Showing up for yourself is already a win!*', 'Daily karo ya kabhi kabhi, koi tension nahi. *Apne liye time nikaala, wahi badi baat hai!*'], ok: ['True that!', 'Sahi baat hai!'] },
  S07B: { pep: true, says: ['Five minutes today beats an hour “someday”. *Small steps count. I’m with you!*', '“Kal se pakka” wale ek ghante se, aaj ke 5 minute better hain. *Chhote steps bhi count hote hain. Main hoon na saath!*'], ok: ['Let’s do it!', 'Chalo, karte hain!'] },
  S08A: { says: ['Karnam Malleswari lifted her way to bronze in Sydney 2000. *She was the first Indian woman to win an Olympic medal!*', 'Sydney 2000 mein Karnam Malleswari ne weightlifting mein bronze jeeta. *Woh Olympic medal jeetne wali pehli Indian woman thi!*'], ok: ['What a queen!', 'Queen hai woh!'] },
  S10b: { says: ['Football’s rule-makers officially approved head covers in 2014. *Sport is for every one of us, dressed our way.*', '2014 mein football mein head cover pehen ke khelna official ho gaya. *Sport sabka hai, jo pehenna hai pehno!*'], ok: ['Love that!', 'Yeh hui na baat!'] },
  S12: { says: ['The WHO suggests 150 active minutes a week for adults. *That’s only about 22 minutes a day. A brisk walk counts!*', 'WHO kehta hai adults ko week mein 150 minute active rehna chahiye. *Matlab din ke bas 22 minute! Tez walk bhi count hoti hai.*'], ok: ['I can do that!', 'Itna toh ho jayega!'] },
  S12c: { pep: true, says: ['Some days you run, some days you rest. *Both are you taking care of yourself.*', 'Kisi din full energy, kisi din bas rest. *Dono hi apna khayal rakhna hai, guilt mat lena!*'], ok: ['Needed that', 'Yeh sunna zaroori tha'] },
  S14: { says: ['India’s women won their first cricket World Cup in November 2025. *Every champion had a day one.*', 'November 2025 mein hamari ladkiyon ne pehli baar cricket World Cup jeeta! *Har champion ka bhi ek day one tha.*'], ok: ['Goosebumps!', 'Goosebumps aa gaye!'] },
  S16: { says: ['The first sports bra, in 1977, began as two jockstraps sewn together. *Three women fixed their own problem!*', '1977 mein pehli sports bra do jockstraps ko sil ke bani thi. *Teen ladkiyon ne apni problem khud solve kar li!*'], ok: ['No way!', 'Kya baat kar rahi ho!'] },
  S17c: { says: ['Moving your body can lift your mood and help you sleep better. *Even a little is better than none.*', 'Thoda sa bhi move karo, toh mood aur neend dono better ho sakte hain. *Kuch nahi se thoda hamesha better hai!*'], ok: ['Let’s move!', 'Chalo, move karte hain!'] },
  M4: { says: ['The WHO suggests 150 active minutes a week for adults. *That’s about 22 minutes a day. Walk with her!*', 'WHO kehta hai adults ko week mein 150 minute active rehna chahiye. *Din ke bas 22 minute! Unke saath walk pe chale jao.*'], ok: ['Good idea!', 'Mast idea hai!'] },
};
export const PRAISE: L[] = [['Nice!', 'Mast!'], ['Got it!', 'Okay, samajh aa gaya!'], ['Love this chat!', 'Maza aa raha hai!'], ['Thank you!', 'Thank you yaar!'], ['Noted!', 'Note kar liya!']];
/** Shouted while she runs. */
export const RUN: L[] = [['Every step counts!', 'Har step count hota hai!'], ['You’ve got this!', 'Ho jayega, chalo!'], ['Feeling strong!', 'Full power!']];
/** Private or tender questions: she simply listens. */
export const QUIET = ['S06B', 'S07B', 'S12b', 'S12c', 'M5'];
export const MILESTONES: [number, L][] = [[0.25, ['All warmed up!', 'Warm-up done!']], [0.5, ['Halfway there!', 'Aadha ho gaya, mast!']], [0.75, ['Almost at the finish!', 'Bas thoda sa aur!']]];

/** How she acts a line out: a wave, a rattle of the trolley, a puff of lights, or a look. */
export type Act = 'wave' | 'rattle' | 'spark' | 'nod';
/**
 * A quick line from her after an answer, by field and by what was picked. Every answer of a question has one, all in the same
 * friendly tone, so none reads as the "right" one; they come after the answer is in, never before. Nothing here for prices,
 * private or tender questions, or brands. With several picks she answers the last one.
 */
export const QUIPS: Record<string, Record<string, [string, string, Act?]>> = {
  q1_mode: { self: ['Player one, ready.', 'Player one, ready!', 'wave'], ally: ['Side quest unlocked.', 'Side quest unlock ho gaya!', 'spark'] },
  q0_length: { short: ['Speed run. Respect.', 'Speed run! Respect.', 'spark'], full: ['The full tour. I like you already.', 'Full tour! Tum toh apni nikli.', 'wave'] },
  av_hair: { ponytail: ['Swish, swish.', 'Swish, swish!', 'nod'], bun: ['Messy bun, serious business.', 'Messy bun, kaam serious.', 'nod'], braid: ['Braid game: strong.', 'Braid game: strong!', 'nod'], open: ['Hair flip unlocked.', 'Hair flip unlock!', 'nod'], bob: ['Short, sharp, sorted.', 'Short, sharp, sorted!', 'nod'], hijab: ['Pinned, set, unstoppable.', 'Pin lagi, set hui, ab rukna nahi.', 'nod'] },
  q3b_tier: { t1: ['Big city, bigger traffic.', 'Bada sheher, usse bada traffic.', 'rattle'], t2: ['Growing fast. Like my cart.', 'Tezi se badh raha hai. Mere cart ki tarah.', 'rattle'], t3: ['Small city, big plans.', 'Chhota sheher, bade plans.', 'spark'], small_town: ['Where everyone knows your walking route.', 'Jahan sabko tumhara walk route pata hai.', 'wave'] },
  q5_freq: { most_days: ['Okay, athlete.', 'Achha ji, athlete!', 'spark'], '2_4_week': ['That’s a rhythm.', 'Yeh hui na rhythm.', 'nod'], few_month: ['Some weeks yes, some weeks life.', 'Kabhi haan, kabhi life.', 'nod'], rarely: ['Honesty: ten on ten.', 'Honesty: 10 on 10!', 'wave'] },
  q7_activities: { run_walk: ['Shoes on, world off.', 'Joote pehno, duniya mute.', 'spark'], yoga: ['Inhale. Exhale. Add to cart.', 'Saans andar. Saans bahar. Cart mein daalo.', 'rattle'], pilates: ['Core: activated.', 'Core: activate ho gaya!', 'spark'], dance: ['The kitchen counts as a dance floor.', 'Kitchen bhi dance floor hai.', 'wave'], sports: ['Game face on.', 'Game face on!', 'nod'], home: ['Living room, level: gym.', 'Living room hi gym hai.', 'rattle'], strength: ['Strong looks good on you.', 'Strong tum pe jachta hai.', 'spark'], weights: ['Heavy things, light mood.', 'Bhaari weights, halka mood.', 'rattle'] },
  q8_venue: { home: ['Commute: zero steps.', 'Commute: zero kadam.', 'nod'], gym: ['Mirror selfie, obviously.', 'Mirror selfie toh banti hai.', 'wave'], studio: ['Namaste, good lighting.', 'Namaste, mast lighting.', 'nod'], outdoors: ['Free air conditioning.', 'Free ka AC!', 'spark'], sports_facility: ['Court is in session.', 'Court chalu hai!', 'spark'], society_gym: ['Lift down, then lift up.', 'Lift se neeche, phir weights upar.', 'rattle'], other: ['A mystery venue. Intriguing.', 'Mystery jagah. Interesting!', 'nod'] },
  q12_vibe: { covered: ['Covered and killing it.', 'Covered bhi, killer bhi.', 'wave'], athleisure: ['Gym or brunch? Yes.', 'Gym ya brunch? Dono.', 'wave'], classic: ['Classic never asks permission.', 'Classic ko permission nahi chahiye.', 'wave'], studio: ['Studio now, coffee in ten.', 'Abhi studio, das minute mein coffee.', 'wave'] },
  q13_coverage: { more: ['More fabric, more freedom.', 'Zyada fabric, zyada freedom.', 'nod'], fitted: ['Sculpted and sorted.', 'Sculpted aur sorted.', 'nod'], mix: ['Why choose? Exactly.', 'Chunna kyun? Bilkul.', 'spark'], depends: ['Read the room. Smart.', 'Jagah dekh ke. Smart!', 'nod'] },
  q17_colours: { neutrals: ['Beige is a personality.', 'Beige bhi ek personality hai.', 'nod'], pastels: ['Soft colours, strong opinions.', 'Soft colours, strong opinions.', 'nod'], bold: ['Sunglasses on, everyone.', 'Sab log chashma pehen lo!', 'spark'], earthy: ['Grounded. Literally.', 'Zameen se judi. Sach mein.', 'nod'], prints: ['More is more.', 'Jitna zyada, utna achha.', 'spark'], mix: ['A rainbow, but make it laundry day.', 'Rainbow, laundry day wala.', 'rattle'] },
  q11_outside: { few_week: ['Activewear is just wear.', 'Activewear hi toh wear hai.', 'wave'], rarely: ['Saved for the main event.', 'Special din ke liye bachaya hai.', 'nod'], never: ['Gym clothes stay in the gym. Noted.', 'Gym ke kapde gym mein. Noted!', 'nod'] },
  q18_size: { always: ['Lucky you. Truly.', 'Lucky ho tum, sach mein.', 'wave'], sometimes: ['Ah, the size lottery.', 'Oho, size ki lottery.', 'rattle'], rarely: ['The hunt is real. Noted.', 'Dhoondhna padta hai. Note kar liya.', 'nod'] },
  q24_channels: { brand_site: ['Straight to the source.', 'Seedha source se!', 'nod'], myntra_ajio: ['Cart full, wishlist fuller.', 'Cart full, wishlist usse bhi full.', 'rattle'], amazon_nykaa: ['Arriving tomorrow. Probably.', 'Kal aa jayega. Shayad.', 'rattle'], stores: ['Trial room loyalist.', 'Trial room ki pakki fan.', 'wave'], local: ['Bargaining is cardio.', 'Bargaining bhi cardio hai!', 'spark'], instagram: ['Scrolled, saw, shopped.', 'Scroll kiya, dekha, le liya.', 'rattle'] },
  q30_meetups: { city_runs: ['Save me a spot at the start line.', 'Start line pe meri jagah rakhna!', 'wave'], pilates: ['Mats out!', 'Mats bichha lo!', 'spark'], gym: ['Spot me?', 'Spot karogi?', 'wave'], online: ['Camera off, effort on.', 'Camera off, mehnat on.', 'nod'], not_my_thing: ['Solo mode. Respect.', 'Solo mode. Respect!', 'nod'] },
  q29_adhook: { real_women: ['Real recognises real.', 'Real ko real pehchaanta hai.', 'wave'], athlete: ['Sweat sells.', 'Paseena bikta hai!', 'spark'], community: ['Squad goals.', 'Squad goals!', 'wave'], product: ['Show me the fabric.', 'Pehle kapda dikhao!', 'nod'] },
  m1_women: { partner: ['Lucky her.', 'Lucky hai woh!', 'wave'], sister: ['Sibling of the year.', 'Sibling of the year!', 'spark'], mother: ['Favourite child alert.', 'Favourite bachcha alert!', 'spark'], friend: ['Friend goals.', 'Dost ho toh aisa!', 'wave'], curious: ['Curiosity counts.', 'Curious hona bhi count hota hai.', 'nod'] },
  m7_mens_line: { yes: ['Noted, in bold.', 'Bold mein note kar liya!', 'spark'], maybe: ['A solid maybe.', 'Pakka wala maybe.', 'nod'], no: ['Fair. Honest.', 'Theek hai. Honest!', 'nod'] },
};

/**
 * What she does and feels about an answer: a move, and a little picture that floats up from her. As with her lines, every
 * answer of a question gets one and all of them are glad, so none is the "right" one. Nothing here for prices or private questions.
 */
export const FEEL: Record<string, Record<string, [Move | '', string]>> = {
  q1_mode: { self: ['namaste', '👋'], ally: ['cheer', '🎮'] },
  q0_length: { short: ['run', '⚡'], full: ['cheer', '✨'] },
  q5_freq: { most_days: ['press', '🔥'], '2_4_week': ['dance', '🎵'], few_month: ['stretch', '🌤️'], rarely: ['namaste', '💛'] },
  q7_activities: { run_walk: ['', '👟'], yoga: ['', '🧘‍♀️'], pilates: ['', '🤸‍♀️'], dance: ['', '💃'], sports: ['', '🏸'], home: ['', '🏠'], strength: ['', '💪'], weights: ['', '🏋️‍♀️'] },
  q8_venue: { home: ['jacks', '🏠'], gym: ['press', '💪'], studio: ['yoga', '🧘‍♀️'], outdoors: ['run', '🌳'], sports_facility: ['swing', '🏸'], society_gym: ['squat', '🏢'], other: ['think', '💭'] },
  q12_vibe: { covered: ['cheer', '✨'], athleisure: ['cheer', '✨'], classic: ['cheer', '✨'], studio: ['cheer', '✨'] },
  q17_colours: { neutrals: ['dance', '🤍'], pastels: ['dance', '🌸'], bold: ['dance', '💥'], earthy: ['dance', '🍂'], prints: ['dance', '🎨'], mix: ['dance', '🌈'] },
  q30_meetups: { city_runs: ['run', '🏃‍♀️'], pilates: ['stretch', '🤸‍♀️'], gym: ['press', '🏋️‍♀️'], online: ['phone', '📱'], not_my_thing: ['namaste', '🙏'] },
  q29_adhook: { real_women: ['heart', '💗'], athlete: ['press', '🔥'], community: ['cheer', '🫶'], product: ['think', '🧵'] },
  m1_women: { partner: ['heart', '💗'], sister: ['heart', '💗'], mother: ['heart', '💗'], friend: ['heart', '💗'], curious: ['think', '💭'] },
  m7_mens_line: { yes: ['cheer', '🙌'], maybe: ['think', '🤔'], no: ['namaste', '👍'] },
};
/** The move she shows as each activity is ticked. */
export const ACT: Record<string, Move> = { run_walk: 'run', yoga: 'yoga', pilates: 'stretch', dance: 'dance', sports: 'swing', home: 'jacks', strength: 'squat', weights: 'press' };

/** A postcard for the city she lives in: its skyline and a line about it. Any other town gets a skyline of its own and a plain hello. */
export const TOWNS: Record<string, { sky: string; says: L; ride: 'train' | 'auto' | 'metro' | 'tram' }> = {
  mumbai: { sky: 'mumbai', ride: 'train', says: ['Where the local train is the real cardio.', 'Jahan local train hi asli cardio hai.'] },
  delhi: { sky: 'delhi', ride: 'metro', says: ['Winter runs, summer excuses.', 'Sardi mein run, garmi mein bahane.'] },
  bengaluru: { sky: 'bengaluru', ride: 'auto', says: ['Perfect weather. Shame about the traffic.', 'Weather mast. Bas traffic ka kya karein.'] },
  hyderabad: { sky: 'hyderabad', ride: 'auto', says: ['Biryani first, burpees later.', 'Pehle biryani, phir burpees.'] },
  kolkata: { sky: 'kolkata', ride: 'tram', says: ['City of joy, and long evening walks.', 'City of joy, aur shaam ki lambi walks.'] },
  chennai: { sky: 'chennai', ride: 'auto', says: ['Beach runs before the sun wins.', 'Suraj ke jeetne se pehle beach run.'] },
  pune: { sky: 'pune', ride: 'auto', says: ['Hills on one side, cafés on the other.', 'Ek taraf hills, doosri taraf cafés.'] },
  jaipur: { sky: 'jaipur', ride: 'auto', says: ['The pink city. Obviously our kind of place.', 'Pink city. Bilkul apni wali jagah.'] },
};
export const ALIAS: Record<string, string> = { bombay: 'mumbai', 'navi mumbai': 'mumbai', thane: 'mumbai', 'new delhi': 'delhi', gurgaon: 'delhi', gurugram: 'delhi', noida: 'delhi', bangalore: 'bengaluru', secunderabad: 'hyderabad', calcutta: 'kolkata', howrah: 'kolkata', madras: 'chennai', 'pimpri-chinchwad': 'pune' };
