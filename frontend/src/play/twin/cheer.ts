/**
 * The encouraging bits between questions: true stories, little reminders and words of praise.
 * They come after the question they could otherwise influence, and praise is the same whatever you answer.
 */
import type { L } from './talk';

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
