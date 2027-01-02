export const intro = {
  title: 'The wallet with a fake PIN',
  text: 'If someone forces you to unlock your wallet, enter your fake PIN. It opens a decoy account with a small balance.',
  more: 'Your real balance stays encrypted.',
};

/** How the robbery on the first screen ends, by the PIN that was entered. */
export const endings = {
  fake: {
    title: 'They leave with $48',
    text: 'Your fake PIN opened the decoy account. Nothing on the screen or the blockchain shows that another one exists.',
  },
  real: {
    title: 'They get $1,000, not $184,300',
    text: 'Your real PIN pays out up to your daily limit. Raising the limit takes 3 days and you can cancel it at any time.',
  },
  empty: {
    title: 'They see an empty account',
    text: 'Any other PIN opens an empty account. There is no error message, so they cannot tell that it was wrong.',
  },
} as const;

export interface Line {
  from: number;
  to: number;
  title: string;
  text: string;
  light?: boolean;
}
export const story: Line[] = [
  {
    from: 0.7,
    to: 1.6,
    title: 'Someone forces you to unlock it',
    text: 'In a robbery, saying no can put you in danger.',
  },
  {
    from: 1.75,
    to: 2.5,
    title: 'Enter your fake PIN',
    text: 'It works on the same screen as your real one.',
  },
  {
    from: 2.62,
    to: 3.3,
    title: 'They see a $48 balance',
    text: 'Your decoy account has its own payment history.',
  },
  {
    from: 3.45,
    to: 4.7,
    title: 'Your real account stays hidden',
    text: 'Only your real PIN opens it.',
  },
  {
    from: 5.3,
    to: 6.85,
    title: '55 years to try every PIN',
    text: 'There are one million PINs and the contract allows 50 tries a day.',
    light: true,
  },
  {
    from: 7.35,
    to: 8.75,
    title: 'You fund the decoy account',
    text: 'Choose an amount that looks real and that you can afford to lose.',
    light: true,
  },
  {
    from: 9.75,
    to: 13,
    title: 'Any other PIN shows an empty account',
    text: 'Guessing PINs reveals nothing about your real one.',
    light: true,
  },
];
export const night: Line[] = [
  {
    from: 0.25,
    to: 1.65,
    title: 'Alert someone you trust',
    text: 'With silent alarm on, your fake PIN warns your contact and hides your real account for 24 hours.',
    light: true,
  },
  {
    from: 2.2,
    to: 3.15,
    title: 'Proof of funds',
    text: 'Show a landlord that you hold at least $100,000 without sharing your balance.',
    light: true,
  },
  {
    from: 3.4,
    to: 4.35,
    title: 'Private payments',
    text: 'Amounts are encrypted. Each payment lists four possible recipients.',
    light: true,
  },
  {
    from: 4.6,
    to: 5.55,
    title: 'Second fake PIN',
    text: 'A backup in case an attacker asks for another PIN.',
    light: true,
  },
  {
    from: 5.8,
    to: 9,
    title: 'Fingerprint sign in',
    text: 'Create a wallet with your fingerprint. No seed phrase to store.',
    light: true,
  },
];
export const tries = {
  title: 'What a robber can try',
  list: [
    {
      try: 'Look you up on the blockchain',
      get: 'Your balance is encrypted. Both PINs look identical there.',
    },
    {
      try: 'Guess your PIN',
      get: 'The contract allows 50 tries a day. Trying all one million PINs takes almost 55 years.',
    },
    { try: 'Take your phone', get: 'It stores no PIN and no balance.' },
    { try: 'Demand another PIN', get: 'Give them your second fake PIN.' },
    {
      try: 'Force out your real PIN',
      get: 'They get up to your daily limit. $1,000 is the default and you can lower it to $0.',
    },
    {
      try: 'Raise your daily limit',
      get: 'It takes 3 days. You can cancel it from your wallet, even if they changed your PIN.',
    },
  ],
} as const;

export const closing = 'Try it with demo funds';

export const film: { title: string; text: string }[] = [
  {
    title: 'Someone forces you to unlock it',
    text: 'In a robbery, saying no can put you in danger.',
  },
  { title: 'Enter your fake PIN', text: 'It works on the same screen as your real one.' },
  {
    title: 'They see a $48 balance',
    text: 'Your decoy account has its own payment history. Your real balance stays encrypted.',
  },
];

export const attacks = {
  title: 'Crypto robberies are rising',
  text: 'CertiK verified 52 physical attacks on crypto holders in the first half of 2026, up from 39. Losses reached about $124 million. Home invasions rose from 1 to 20.',
  source: 'https://www.certik.com/certik-report/intel3d/intel3d-wrench-h1-2026',
  cases: [
    {
      place: 'New York',
      time: 'May 2025',
      text: 'A man says he was held in a townhouse for almost three weeks by people who wanted his bitcoin password.',
      paper: 'AP News',
      link: 'https://www.boston.com/news/crime/2025/05/27/a-second-crypto-investor-is-charged-with-kidnapping-and-torturing-a-man-in-a-posh-nyc-townhouse/',
    },
    {
      place: 'San Francisco',
      time: 'November 2025',
      text: 'A man posing as a courier tied up a homeowner and forced a login. About $13 million was stolen.',
      paper: 'SFist',
      link: 'https://sfist.com/2026/04/03/three-tennessee-men-arrested-in-connection-with-crypto-heist-near-dolores-park/',
    },
    {
      place: 'Scottsdale, Arizona',
      time: 'January 2026',
      text: 'Police say two teenagers drove 600 miles and used delivery uniforms to target $66 million.',
      paper: 'Cryptonews',
      link: 'https://cryptonews.com/news/two-high-schoolers-charged-in-arizona-home-invasion-targeting-66m-in-crypto/',
    },
  ],
} as const;

export const boxes: { title: string; text: string }[] = [
  {
    title: '55 years to try every PIN',
    text: 'There are one million PINs and the contract allows 50 tries a day.',
  },
  { title: 'Real account', text: 'Opens with your real PIN and holds your main balance.' },
  { title: 'Decoy account', text: 'Opens with your fake PIN and holds an amount you choose.' },
  { title: 'Empty account', text: 'Opens with any other PIN, so guessing reveals nothing.' },
];

export const marks: { what: string; both?: string; real?: string; fake?: string }[] = [
  { what: 'Action', both: 'Visit' },
  { what: 'Addresses listed', both: '4' },
  { what: 'Gas used', both: '3,082,518' },
  { what: 'Events', both: '107' },
  { what: 'Encrypted data', real: '0x9f31…', fake: '0x41d8…' },
];

export const more = [
  {
    id: 'letter',
    size: [1400, 1750],
    title: 'Proof of funds',
    text: 'Share a letter that confirms you hold at least a set amount. Your exact balance stays private.',
    alt: 'A letter on a table in sunlight. It says that the owner of this account had at least $100,000 on 24 December 2026.',
  },
  {
    id: 'envelopes',
    size: [1900, 1400],
    title: 'Private payments',
    text: 'Share a payment link and get paid from any BNB Chain wallet. Each payment lists four possible recipients.',
    alt: 'Four closed envelopes with the names Nina, Omar, Lena and Theo',
  },
  {
    id: 'tags',
    size: [1600, 1450],
    title: 'Second fake PIN',
    text: 'A backup in case an attacker asks for another PIN. It opens a separate decoy account.',
    alt: 'Three brass keys with number tags: 111 111, 404 404 and 258 013',
  },
  {
    id: 'words',
    size: [1400, 1600],
    title: 'Fingerprint sign in',
    text: 'Create a wallet with your fingerprint. No seed phrase to store and no app to install.',
    alt: 'A phone that asks for a fingerprint and beside it a crushed sheet of paper with 12 words',
  },
] as const;

export const steps = [
  {
    title: 'Connect a wallet',
    text: 'Use MetaMask, Trust Wallet, Rabby or another browser wallet. You can also create one with your fingerprint.',
  },
  {
    title: 'Set two PINs',
    text: 'Choose a real PIN for your main balance and a fake PIN for your decoy account.',
  },
  {
    title: 'Fund both accounts',
    text: 'Deposit from your wallet, then move a small amount to your decoy account.',
  },
] as const;

export const statement: { what: string; open?: string; seen?: string }[] = [
  { what: 'Account', open: '0x7F3c…A91C' },
  { what: 'Last activity', open: '24 December 2026, 17:02' },
  { what: 'PIN used', seen: '258 013' },
  { what: 'Fake PIN', seen: '111 111' },
  { what: 'Balance', seen: '$184,300' },
  { what: 'Recipient', open: 'Nina, Omar, Lena or Theo', seen: 'Lena' },
  { what: 'Amount', seen: '$2,500' },
];

export const facts = [
  {
    title: 'No admin access',
    text: 'The contract has no owner and cannot be changed. Nobody else can move your funds, including us.',
  },
  {
    title: 'PIN recovery takes 7 days',
    text: 'We never see your PIN. If you forget it, request a new one from your wallet. Entering your current PIN stops the request.',
  },
  { title: 'Not audited yet', text: 'Use test funds only until an independent audit is complete.' },
] as const;

export const questions = (live: boolean): [question: string, answer: string][] => [
  [
    'How is this different from a hidden wallet on Ledger or Trezor?',
    'A hidden wallet is separate on your device, but its balance is still public on the blockchain. Innerfold encrypts balances on the blockchain itself. It also gives your decoy account its own history and can alert someone you trust.',
  ],
  [
    'What if an attacker knows about fake PINs?',
    'You can set a second fake PIN with a separate balance. Every account has the same three slots on the blockchain, so nobody can see how many you use.',
  ],
  [
    'Is a 6 digit PIN enough?',
    'Yes. PINs are checked by the contract, not on your phone, so nobody can copy your data and guess on their own computer. The contract allows 50 tries a day, so trying all one million PINs takes almost 55 years.',
  ],
  [
    'What if someone forces out my real PIN?',
    'They can only take your daily limit. Raising it takes 3 days and you can cancel it at any time, even if they changed your PIN.',
  ],
  [
    'Can people see my deposits?',
    'Yes. Deposits from a regular wallet are public, including their amount. The recipient is hidden among four addresses. Your decoy account shows the deposit as a payment from your connected wallet.',
  ],
  [
    'What happens when silent alarm is triggered?',
    'Your real account appears empty for 24 hours, even with your real PIN. Your alert contact sees a warning on their private page. Full access returns after 24 hours.',
  ],
  [
    'Do I need a new wallet?',
    'No. You can connect a browser wallet you already use. If you do not have one, create one with your fingerprint.',
  ],
  [
    'Which currency does it use?',
    live
      ? 'Innerfold uses test dollars on BNB testnet. They have no real value.'
      : 'This demo uses dollar amounts with no real value. The testnet version will use test dollars on BNB Chain.',
  ],
  [
    'Can Innerfold see my balance or move my funds?',
    'No. Your PIN and balance are encrypted and the contract gives us no special access. Encryption keys are held by a network run by Zama and its partners. Privacy depends on them not working together to decrypt your data.',
  ],
  [
    'Can I use it with real money?',
    live
      ? 'Not yet. Innerfold runs on BNB testnet. It needs an independent audit before it can hold real money.'
      : 'Not yet. This is a demo. Innerfold will launch on BNB testnet first and needs an independent audit before it can hold real money.',
  ],
];
