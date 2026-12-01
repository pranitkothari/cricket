export type BowlType = 'fast' | 'medium' | 'offspin' | 'legspin';
export interface Player { name: string; hi: string; bat: number; bowl?: BowlType; }
export interface Team {
  id: string; name: string; hi: string; short: string;
  shirt: number; trim: number; trousers: number; helmet: number; skin: number[];
  players: Player[];
}

// All player names are fictional.
function P(name: string, hi: string, bat: number, bowl?: BowlType): Player { return { name, hi, bat, bowl }; }

export const TEAMS: Team[] = [
  { id: 'ind', name: 'India', hi: 'भारत', short: 'IND', shirt: 0x1f5bd6, trim: 0xff8a1f, trousers: 0x13307a, helmet: 0x0d2a6b, skin: [0x8d5a3b, 0xa06a45, 0x7a4b30],
    players: [P('Arjun Mehra', 'अर्जुन मेहरा', 82), P('Kabir Sethi', 'कबीर सेठी', 80), P('Vihaan Rao', 'विहान राव', 86), P('Rudra Bhatia', 'रुद्र भाटिया', 78),
      P('Ishaan Malhotra', 'ईशान मल्होत्रा', 75), P('Dev Chauhan', 'देव चौहान', 70, 'medium'), P('Aarav Joshi', 'आरव जोशी', 62, 'offspin'),
      P('Siddharth Nair', 'सिद्धार्थ नायर', 45, 'legspin'), P('Manav Gill', 'मानव गिल', 30, 'fast'), P('Yash Thakur', 'यश ठाकुर', 25, 'fast'), P('Omkar Pillai', 'ओमकार पिल्लई', 20, 'fast')] },
  { id: 'aus', name: 'Australia', hi: 'ऑस्ट्रेलिया', short: 'AUS', shirt: 0xf2c418, trim: 0x0f6b3a, trousers: 0xd9a90f, helmet: 0x0f5132, skin: [0xf1c6a4, 0xe8b48f, 0xd9a07a],
    players: [P('Jack Mallory', 'जैक मैलोरी', 81), P('Liam Crowther', 'लियाम क्रोथर', 79), P('Noah Pendleton', 'नोआ पेंडलटन', 84), P('Riley Ashworth', 'राइली ऐशवर्थ', 80),
      P('Cooper Blain', 'कूपर ब्लेन', 74), P('Harvey Quinlan', 'हार्वी क्विनलन', 69, 'medium'), P('Toby Marsden', 'टोबी मार्सडन', 58, 'legspin'),
      P('Flynn Docherty', 'फ्लिन डोहर्टी', 44, 'offspin'), P('Mason Carver', 'मेसन कार्वर', 30, 'fast'), P('Archie Rendell', 'आर्ची रेंडल', 26, 'fast'), P('Ethan Brookes', 'एथन ब्रुक्स', 18, 'fast')] },
  { id: 'eng', name: 'England', hi: 'इंग्लैंड', short: 'ENG', shirt: 0x1d3f8f, trim: 0xd7263d, trousers: 0x13285e, helmet: 0x0b1d45, skin: [0xf1c6a4, 0xe0b090, 0x9b6a48],
    players: [P('Oliver Hartley', 'ओलिवर हार्टली', 80), P('George Pembury', 'जॉर्ज पेम्बरी', 78), P('Henry Saltash', 'हेनरी सॉल्टाश', 84), P('Alfie Thornbury', 'अल्फ़ी थॉर्नबरी', 79),
      P('Freddie Lusk', 'फ़्रेडी लस्क', 73, 'medium'), P('Samuel Ockley', 'सैमुअल ओकली', 70), P('Callum Wrenfield', 'कैलम रेनफ़ील्ड', 57, 'offspin'),
      P('Rory Fenwick', 'रोरी फ़ेनविक', 42, 'legspin'), P('Ben Hollis', 'बेन हॉलिस', 32, 'fast'), P('Max Tregarth', 'मैक्स ट्रेगार्थ', 24, 'fast'), P('Lewis Durrant', 'लुईस डुरैंट', 20, 'fast')] },
  { id: 'pak', name: 'Pakistan', hi: 'पाकिस्तान', short: 'PAK', shirt: 0x0f7a3d, trim: 0xa8e063, trousers: 0x0b5a2c, helmet: 0x084220, skin: [0xc08a63, 0xb37a52, 0xd29c74],
    players: [P('Faraz Qureshi', 'फ़राज़ क़ुरैशी', 81), P('Zain Abbasi', 'ज़ैन अब्बासी', 78), P('Hamza Siddiqui', 'हमज़ा सिद्दीक़ी', 85), P('Usman Raja', 'उस्मान राजा', 77),
      P('Bilal Durrani', 'बिलाल दुर्रानी', 73), P('Saad Mirza', 'साद मिर्ज़ा', 66, 'medium'), P('Taimur Lodhi', 'तैमूर लोधी', 55, 'legspin'),
      P('Asif Kazmi', 'आसिफ़ काज़मी', 44, 'offspin'), P('Junaid Rehan', 'जुनैद रेहान', 30, 'fast'), P('Imad Kharal', 'इमाद खरल', 26, 'fast'), P('Rizwan Tareen', 'रिज़वान तरीन', 18, 'fast')] },
  { id: 'rsa', name: 'South Africa', hi: 'दक्षिण अफ़्रीका', short: 'RSA', shirt: 0x0b6e4f, trim: 0xffc72c, trousers: 0x07513a, helmet: 0x064030, skin: [0x5a3825, 0xf1c6a4, 0x7a4b30],
    players: [P('Thabo Mokoena', 'थाबो मोकोएना', 80), P('Pieter Joubert', 'पीटर जूबर्ट', 79), P('Sipho Dlamini', 'सिपो द्लामिनी', 83), P('Ruan Steyl', 'रुआन स्टेल', 80),
      P('Kagiso Mahlangu', 'कागिसो महलांगु', 72), P('Werner Botha', 'वर्नर बोथा', 68, 'medium'), P('Keshav Naidoo', 'केशव नायडू', 52, 'legspin'),
      P('Lungile Zulu', 'लुंगिले ज़ुलु', 42, 'offspin'), P('Andile Khumalo', 'अंडिले खुमालो', 30, 'fast'), P('Dewald Kruger', 'डेवाल्ड क्रूगर', 25, 'fast'), P('Bongani Ndlovu', 'बोंगानी न्दलोवु', 18, 'fast')] },
  { id: 'nzl', name: 'New Zealand', hi: 'न्यूज़ीलैंड', short: 'NZ', shirt: 0x1a1a1a, trim: 0x9fe870, trousers: 0x111111, helmet: 0x0a0a0a, skin: [0xf1c6a4, 0xc8946c, 0xe8b48f],
    players: [P('Hamish Tolland', 'हैमिश टोलैंड', 80), P('Logan Whitcombe', 'लोगन व्हिटकॉम्ब', 78), P('Tane Ruawai', 'ताने रुआवाई', 82), P('Blair Kinnear', 'ब्लेयर किनियर', 79),
      P('Corey Mathieson', 'कोरी मैथिसन', 74), P('Finn Arkwright', 'फ़िन आर्कराइट', 68, 'medium'), P('Ravi Patelson', 'रवि पटेलसन', 54, 'offspin'),
      P('Jono Hagley', 'जोनो हैगली', 43, 'legspin'), P('Kieran Batt', 'कीरन बैट', 30, 'fast'), P('Mitch Dunstall', 'मिच डनस्टॉल', 24, 'fast'), P('Sam Kerrigan', 'सैम केरिगन', 18, 'fast')] },
  { id: 'sri', name: 'Sri Lanka', hi: 'श्रीलंका', short: 'SL', shirt: 0x14348f, trim: 0xf6c90e, trousers: 0x0e2460, helmet: 0x0a1a48, skin: [0x8d5a3b, 0x7a4b30, 0x9b6a48],
    players: [P('Kasun Weerasekara', 'कसुन वीरसेकरा', 79), P('Dinuka Perera', 'दिनुका परेरा', 77), P('Charith Bandara', 'चरित बंडारा', 83), P('Nuwan Jayasuriya', 'नुवान जयसुरिया', 78),
      P('Lahiru Fernando', 'लहिरु फ़र्नांडो', 72), P('Sahan Rajapakse', 'सहन राजपक्से', 66, 'medium'), P('Tharindu Silva', 'थारिंदु सिल्वा', 55, 'offspin'),
      P('Pathum Herath', 'पथुम हेरथ', 44, 'legspin'), P('Isuru Dissanayake', 'इसुरु दिसानायके', 30, 'fast'), P('Chamika Ranatunga', 'चमिका रणतुंगा', 24, 'fast'), P('Asela Gunaratne', 'असेला गुणरत्ने', 18, 'fast')] },
  { id: 'wi', name: 'West Indies', hi: 'वेस्ट इंडीज़', short: 'WI', shirt: 0x7a1530, trim: 0xf2b705, trousers: 0x5a0f22, helmet: 0x450b1a, skin: [0x4a2d1c, 0x5a3825, 0x6b4229],
    players: [P('Marlon Grant', 'मार्लन ग्रांट', 81), P('Shai Thompson', 'शाई थॉम्पसन', 77), P('Devon Baptiste', 'डेवॉन बैप्टिस्ट', 84), P('Kemar Joseph', 'केमार जोसेफ़', 80),
      P('Andre Lashley', 'आंद्रे लैशली', 76, 'medium'), P('Rovman Clarke', 'रोवमैन क्लार्क', 70), P('Sunil Ramdin', 'सुनील रामदीन', 54, 'legspin'),
      P('Akeal Mohammed', 'अकील मोहम्मद', 44, 'offspin'), P('Jerome Holder', 'जेरोम होल्डर', 32, 'fast'), P('Obed Charles', 'ओबेड चार्ल्स', 26, 'fast'), P('Alzarri King', 'अलज़ारी किंग', 20, 'fast')] },
];

export const BOWL_TYPE_HI: Record<BowlType, string> = { fast: 'तेज़', medium: 'मध्यम गति', offspin: 'ऑफ़ स्पिन', legspin: 'लेग स्पिन' };
export function bowlersOf(t: Team): number[] { return t.players.map((p, i) => (p.bowl ? i : -1)).filter((i) => i >= 0); }
