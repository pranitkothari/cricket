// Hindi commentary: line bank + Web Speech API (hi-IN) with on-screen captions.
export type CEvent =
  | 'welcome' | 'tossWin' | 'electBat' | 'electBowl' | 'inningsStart' | 'overStart' | 'runup'
  | 'dot' | 'defend' | 'beaten' | 'leave' | 'single' | 'two' | 'three' | 'four' | 'six' | 'bigSix'
  | 'edgeSafe' | 'dropped' | 'wide'
  | 'bowled' | 'lbw' | 'caught' | 'caughtBehind' | 'runout' | 'closeRun'
  | 'newBatsman' | 'overEnd' | 'fifty' | 'hundred' | 'inningsEnd' | 'chaseUpdate' | 'win' | 'tie' | 'lastOver' | 'hatTrickBall' | 'maiden';

const L: Record<CEvent, string[]> = {
  welcome: [
    'नमस्कार दोस्तों, आप सभी का स्वागत है! आज का मुकाबला है {a} और {b} के बीच। स्टेडियम खचाखच भरा हुआ है!',
    'क्रिकेट प्रेमियों को मेरा नमस्कार! {a} बनाम {b}, {overs} ओवर का रोमांचक मैच, और माहौल एकदम ज़बरदस्त है!',
  ],
  tossWin: ['टॉस {team} ने जीता है।', 'सिक्का उछला... और टॉस जीता है {team} ने!'],
  electBat: ['{team} ने पहले बल्लेबाज़ी करने का फ़ैसला किया है।', 'कप्तान का फ़ैसला साफ़ है, {team} पहले बल्लेबाज़ी करेगी।'],
  electBowl: ['{team} ने पहले गेंदबाज़ी चुनी है।', '{team} पहले गेंदबाज़ी करेगी, लक्ष्य का पीछा करना पसंद करेगी।'],
  inningsStart: ['{team} की पारी शुरू होती है। क्रीज़ पर हैं {bat1} और {bat2}।', 'तो चलिए शुरू करते हैं! {bat1} और {bat2} ओपनिंग करने उतरे हैं।'],
  overStart: ['गेंद {bowler} के हाथ में, {type} गेंदबाज़।', 'अब ओवर डालेंगे {bowler}।', '{bowler} गेंदबाज़ी के लिए तैयार।', 'नया ओवर, नया गेंदबाज़, {bowler}।'],
  runup: ['{bowler} दौड़ना शुरू करते हैं...', 'रन-अप पर {bowler}...', 'और ये आई गेंद...'],
  dot: ['कोई रन नहीं।', 'डॉट बॉल।', 'बढ़िया गेंद, कोई रन नहीं।', 'सीधे फ़ील्डर के पास, रन नहीं मिलेगा।', 'दबाव बना हुआ है, एक और डॉट बॉल।'],
  defend: ['सधा हुआ डिफ़ेंस।', 'बल्ले का पूरा चेहरा दिखाया, शानदार डिफ़ेंस।', 'सम्मान के साथ रोका गया।', 'बिल्कुल ठोस तकनीक, गेंद को रोक दिया।'],
  beaten: ['ओह! बीट हो गए!', 'बाल-बाल बचे! गेंद बल्ले को छकाती हुई निकल गई।', 'क्या गेंद है! बल्लेबाज़ पूरी तरह से चकमा खा गए।', 'स्टंप्स के बेहद क़रीब से निकली गेंद!'],
  leave: ['गेंद को छोड़ दिया।', 'समझदारी भरा फ़ैसला, गेंद को जाने दिया।', 'कोई शॉट नहीं खेला।'],
  single: ['एक रन लिया।', 'आराम से एक रन।', 'हल्के हाथों से खेला और एक रन चुरा लिया।', 'स्ट्राइक बदल दी, एक रन।', 'गैप में धकेला, एक रन मिलेगा।'],
  two: ['दो रन! तेज़ दौड़ लगाई।', 'शानदार रनिंग बिटवीन द विकेट्स, दो रन।', 'गैप ढूँढा और दो रन ले लिए।'],
  three: ['तीन रन! बेहतरीन दौड़।', 'फ़ील्डर ने बाउंड्री बचाई, लेकिन तीन रन मिल गए।'],
  four: [
    'चौका! क्या शानदार शॉट है!', 'और गेंद सीमा रेखा के पार! चार रन!', 'बेहतरीन टाइमिंग! गेंद गोली की तरह बाउंड्री पर!',
    'फ़ील्डर सिर्फ़ देखते रह गए! चार रन!', 'कमाल का शॉट, गैप को चीरती हुई गेंद, चौका!', 'क्लास! शुद्ध क्लास! चार रन!',
  ],
  six: [
    'छक्का! गेंद हवा में और सीधा दर्शकों के बीच!', 'ये गया! ये गया! छक्का!', 'विशाल छक्का! क्या ताक़त है!', 'गेंद आसमान में... और सीमा रेखा के पार! छह रन!',
    'उठा के मारा और छक्का! भीड़ झूम उठी है!',
  ],
  bigSix: ['ये तो स्टेडियम की छत तक गया! {dist} मीटर का गगनचुंबी छक्का!', 'अद्भुत! {dist} मीटर लंबा छक्का! गेंद ढूँढनी पड़ेगी!'],
  edgeSafe: ['बाहरी किनारा! लेकिन गेंद फ़ील्डर से दूर।', 'किनारा लगा, क़िस्मत ने साथ दिया।', 'बल्ले का किनारा, पर कैच की पहुँच से बाहर।'],
  dropped: ['ओह! कैच छूट गया! ये महँगा पड़ सकता है!', 'हाथ में आई गेंद टपक गई! जीवनदान मिला है!', 'अरे! आसान सा कैच छोड़ दिया!'],
  wide: ['वाइड बॉल! अतिरिक्त रन।', 'लाइन भटकी, अंपायर ने वाइड दिया।', 'बहुत बाहर, वाइड।'],
  bowled: ['बोल्ड! गिल्लियाँ बिखर गईं!', 'क्लीन बोल्ड! स्टंप्स उखड़ गए!', 'बोल्ड! क्या गेंद डाली है! बल्लेबाज़ के पास कोई जवाब नहीं था!', 'ऑफ़ स्टंप उड़ गया! शानदार गेंदबाज़ी!'],
  lbw: ['पैड पर लगी... ज़ोरदार अपील... और अंपायर ने उंगली उठा दी! एलबीडब्ल्यू!', 'एलबीडब्ल्यू! गेंद सीधी स्टंप्स पर जा रही थी!'],
  caught: ['कैच! और आउट! {fielder} ने कोई ग़लती नहीं की!', 'हवा में गेंद... और लपक ली गई! {fielder} का शानदार कैच!', 'आउट! {fielder} के सुरक्षित हाथों में गेंद!', 'ऊँचा शॉट... नीचे खड़े हैं {fielder}... और कैच! बल्लेबाज़ को जाना होगा!'],
  caughtBehind: ['किनारा और कैच! विकेटकीपर ने कोई मौक़ा नहीं छोड़ा!', 'बाहरी किनारा... कीपर के दस्तानों में! आउट!', 'हल्का सा किनारा और पीछे लपक लिया गया!'],
  runout: ['रन आउट! डायरेक्ट थ्रो और बल्लेबाज़ क्रीज़ से बाहर!', 'ग़लतफ़हमी और रन आउट! ये विकेट तोहफ़े में मिला है!', 'रन आउट! तेज़ फ़ील्डिंग का कमाल!'],
  closeRun: ['बाल-बाल बचे! बहुत क़रीबी रन था।', 'डाइव लगाकर क्रीज़ में पहुँचे, सुरक्षित!'],
  newBatsman: ['नए बल्लेबाज़ आए हैं {bat}।', 'अब क्रीज़ पर आ रहे हैं {bat}।'],
  overEnd: ['ओवर समाप्त। इस ओवर में आए {runs} रन। स्कोर {score}।', 'ओवर ख़त्म, {score}।', '{runs} रन इस ओवर से। कुल स्कोर {score}।'],
  maiden: ['मेडन ओवर! एक भी रन नहीं! शानदार गेंदबाज़ी!'],
  fifty: ['अर्धशतक! {bat} ने पूरे किए पचास रन! बल्ला उठाकर अभिवादन!', 'पचास रन पूरे! {bat} की बेहतरीन पारी!'],
  hundred: ['शतक! {bat} का शानदार शतक! पूरा स्टेडियम खड़ा होकर तालियाँ बजा रहा है!'],
  inningsEnd: ['पारी समाप्त। {team} ने बनाए {runs} रन। जीत के लिए लक्ष्य {target} रन।', '{team} की पारी {runs} रन पर ख़त्म। अब {target} रन का पीछा होगा।'],
  chaseUpdate: ['जीत के लिए चाहिए {need} रन, {balls} गेंदों में।', 'समीकरण: {balls} गेंद, {need} रन।'],
  lastOver: ['आख़िरी ओवर! रोमांच अपने चरम पर है!', 'मैच का आख़िरी ओवर, सबकी साँसें थमी हुई हैं!'],
  hatTrickBall: ['हैट्रिक बॉल! क्या {bowler} इतिहास रचेंगे?'],
  win: ['और ये मैच ख़त्म! {winner} ने जीत हासिल की! {margin}!', 'क्या मुक़ाबला था! {winner} विजयी! {margin}!'],
  tie: ['अविश्वसनीय! मैच टाई हो गया है!'],
};

export interface Speaker { speak(text: string, prio: number, excite: number): void; }

export class Commentary {
  enabled = true;
  voiceOn = true;
  voice: SpeechSynthesisVoice | null = null;
  hasHindiVoice = false;
  private recent = new Map<CEvent, number[]>();
  private curPrio = 0;
  private busyUntil = 0;
  onCaption: (text: string) => void = () => {};

  constructor() {
    if ('speechSynthesis' in window) {
      const pick = () => {
        const vs = speechSynthesis.getVoices();
        const hi = vs.filter((v) => v.lang.toLowerCase().startsWith('hi'));
        const rank = (v: SpeechSynthesisVoice) => (/neural|natural|online/i.test(v.name) ? 3 : 0) + (/google/i.test(v.name) ? 2 : 0) + (/male|madhur|hemant/i.test(v.name) ? 1 : 0);
        hi.sort((a, b) => rank(b) - rank(a));
        this.voice = hi[0] ?? null;
        this.hasHindiVoice = !!this.voice;
      };
      pick();
      speechSynthesis.onvoiceschanged = pick;
    }
  }

  line(ev: CEvent, vars: Record<string, string | number> = {}): string {
    const opts = L[ev];
    const used = this.recent.get(ev) ?? [];
    let i = Math.floor(Math.random() * opts.length);
    for (let tries = 0; tries < 6 && used.includes(i) && opts.length > used.length; tries++) i = Math.floor(Math.random() * opts.length);
    used.push(i); if (used.length > Math.min(3, opts.length - 1)) used.shift();
    this.recent.set(ev, used);
    return opts[i].replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ''));
  }

  /** prio: 0 filler, 1 normal, 2 important (boundaries), 3 wickets/results */
  say(ev: CEvent, vars: Record<string, string | number> = {}, prio = 1, excite = 0) {
    if (!this.enabled) return;
    const text = this.line(ev, vars);
    this.sayText(text, prio, excite);
  }

  private queue: { text: string; prio: number; excite: number; at: number }[] = [];

  sayText(text: string, prio = 1, excite = 0) {
    if (!this.enabled) return;
    const now = performance.now();
    const busy = now < this.busyUntil;
    if (busy) {
      if (prio > this.curPrio && prio >= 2) { if (prio >= 3) this.queue.length = 0; this.speakNow(text, prio, excite); return; }
      if (prio >= 2) { this.queue.push({ text, prio, excite, at: now }); if (this.queue.length > 3) this.queue.shift(); }
      return;
    }
    this.speakNow(text, prio, excite);
  }

  private speakNow(text: string, prio: number, excite: number) {
    const now = performance.now();
    this.onCaption(text);
    this.busyUntil = now + 900 + text.length * 75;
    this.curPrio = prio;
    if (!this.voiceOn || !this.voice || !('speechSynthesis' in window)) { this.scheduleNext(); return; }
    if (speechSynthesis.speaking || speechSynthesis.pending) speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'hi-IN';
    if (this.voice) u.voice = this.voice;
    u.rate = 1.02 + excite * 0.14;
    u.pitch = 1.0 + excite * 0.22;
    u.volume = 1;
    u.onend = () => { if (this.cur === u) { this.busyUntil = 0; this.curPrio = 0; this.next(); } };
    this.cur = u;
    speechSynthesis.speak(u);
  }
  private cur: SpeechSynthesisUtterance | null = null;
  private nextTimer = 0;
  private scheduleNext() {
    clearTimeout(this.nextTimer);
    this.nextTimer = window.setTimeout(() => { this.busyUntil = 0; this.curPrio = 0; this.next(); }, Math.max(0, this.busyUntil - performance.now()));
  }
  private next() {
    const now = performance.now();
    while (this.queue.length) {
      const q = this.queue.shift()!;
      if (now - q.at < 9000) { this.speakNow(q.text, q.prio, q.excite); return; }
    }
  }

  stop() { this.queue.length = 0; this.cur = null; clearTimeout(this.nextTimer); if ('speechSynthesis' in window) speechSynthesis.cancel(); this.busyUntil = 0; this.curPrio = 0; }
}
export const commentary = new Commentary();
