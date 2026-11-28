// Southern Nevada hiring facts. Every entry is sourced to the department's own page or document.
// "verified" is the date someone last read the source. Anything not published is null and the page
// says so instead of guessing. Re-verify before each hiring season.
export const verified = '2026-11-28';

export const depts = [
  {
    slug: 'las-vegas-fire-rescue',
    short: 'LVFR',
    name: 'Las Vegas Fire & Rescue',
    written: 'NTN Candidate Firefighter written exam. You need 70% to move on, and it counts for half of your score.',
    physical: 'LVFR\'s own Firefighter Physical Assessment, not the CPAT. Pass/fail, one attempt, worth the other half of your score.',
    physicalEvents: [
      ['Hex-bar deadlift', '170 lb × 3'],
      ['Power throw (10 lb slam ball, 2 tries)', '15 ft'],
      ['Hand-release push-ups', '20'],
      ['Sprint-drag-carry', '2:00 or faster'],
      ['Leg tucks', '2'],
      ['1.5 mile run', '15:00 or faster'],
    ],
    cpat: false,
    emt: 'EMT is "desirable, not required". AEMT is also listed as desirable.',
    steps: 'Written exam and physical, eligibility list in score bands, virtual interview, in-person interview with the Chief, suitability assessment, background, drug test and medical.',
    window: 'Last window: applications 14 Apr to 17 May 2026, written testing 18 May to 17 Jun 2026.',
    cadence: 'Spring',
    extra: 'Academy fitness checks are harder than the hiring test: 220 lb × 3 deadlift, 20 ft throw, 30 push-ups, 1:50 sprint-drag-carry, 10 leg tucks and a 13:30 1.5 mile run. LVFR tells recruits to arrive already fit.',
    prep: ['Academy-style workouts built around the six LVFR events', 'NTN study sessions', 'Mock interviews in the format LVFR describes'],
    source: 'https://www.lasvegasnevada.gov/Government/Departments/Fire-Rescue/Fire-Recruitment',
  },
  {
    slug: 'clark-county-fire',
    short: 'CCFD',
    name: 'Clark County Fire Department',
    written: 'PSA (Public Safety Answers) online assessment and video interview.',
    physical: 'Candidate Ability Test (CAT), pass/fail. Clark County does not require the CPAT.',
    physicalEvents: null,
    cpat: false,
    emt: 'Not required to apply, but strongly encouraged. You must hold AEMT by the end of your rookie year.',
    steps: 'Online assessment and video interview, CAT, oral interview, suitability exam, background, medical and drug test. The paid academy runs about 20 weeks.',
    window: 'Last window: applications 1 to 30 Sep 2026, for 2027 academy classes. Clark County recruits once a year.',
    cadence: 'September',
    extra: null,
    prep: ['Functional strength and conditioning for the CAT', 'Video-interview practice on camera', 'A plan for EMT and AEMT'],
    source: 'https://www.clarkcountynv.gov/government/departments/fire/become-a-firefighter',
  },
  {
    slug: 'henderson-fire',
    short: 'HFD',
    name: 'Henderson Fire Department',
    written: 'NTN written exam.',
    physical: 'CPAT is required: eight events in 10:20 or less. You need your CPAT card by the Chief\'s selection interview.',
    physicalEvents: null,
    cpat: true,
    emt: null,
    steps: 'Written exam, oral board and selection interviews, background, psych and medical. The city-paid trainee academy runs 18 to 22 weeks.',
    window: null,
    cadence: null,
    extra: null,
    prep: ['CPAT event practice and pacing for the 10:20 limit', 'NTN study sessions', 'Oral board practice'],
    source: 'https://henderson-nv.prod.govaccess.org/government/departments/fire/join-henderson-fire/cpat',
  },
  {
    slug: 'north-las-vegas-fire',
    short: 'NLVFD',
    name: 'North Las Vegas Fire Department',
    written: 'NTN written exam. Your score is valid for a year and you can retake it.',
    physical: 'A valid CPAT is required before a conditional offer. It is valid for a year.',
    physicalEvents: null,
    cpat: true,
    emt: null,
    steps: 'Written exam, video interview, then a Chiefs panel interview.',
    window: null,
    cadence: null,
    extra: null,
    prep: ['CPAT event practice', 'NTN study sessions', 'Video and panel interview practice'],
    source: 'https://www.cityofnorthlasvegas.com/residents/fire/join-nlvfd/how-to-prepare-to-join-nlvfd',
  },
];

// The CPAT in Las Vegas (for Henderson and North Las Vegas candidates).
export const cpatLocal = {
  where: 'CSN\'s Division of Workforce runs a licensed CPAT at LVFR Fire Station 6.',
  cost: '$150',
  next: 'Next date CSN listed: Tue 15 Dec 2026, check in by 7:30 AM.',
  notes: 'It is outdoors, so weather can cancel it. No shorts, and you must watch the orientation video first.',
};

// LVFR's published numbers, used by the readiness check. Lower-is-better for timed events.
export const lvfrStandards = [
  { id: 'dl', label: 'Hex-bar deadlift, 3 reps', unit: 'lb', hire: 170, academy: 220, better: 'higher', hint: 'Heaviest weight you can pull for 3 clean reps.' },
  { id: 'throw', label: 'Power throw', unit: 'ft', hire: 15, academy: 20, better: 'higher', hint: 'Best of 2 throws with a 10 lb slam ball.' },
  { id: 'pu', label: 'Hand-release push-ups', unit: 'reps', hire: 20, academy: 30, better: 'higher', hint: 'Chest to the floor and hands off each rep.' },
  { id: 'sdc', label: 'Sprint-drag-carry', unit: 'm:ss', hire: 120, academy: 110, better: 'lower', hint: 'Your time, as minutes:seconds.' },
  { id: 'lt', label: 'Leg tucks', unit: 'reps', hire: 2, academy: 10, better: 'higher', hint: 'Full reps hanging from a bar.' },
  { id: 'run', label: '1.5 mile run', unit: 'm:ss', hire: 900, academy: 810, better: 'lower', hint: 'Your time, as minutes:seconds.' },
];

// LVFR's suggested 1.5 mile times for firefighters (guidance from its academy fitness document, not pass/fail).
export const runBands = [
  { label: 'Optimal', max: 619, text: 'under 10:20' },
  { label: 'Recommended', max: 689, text: '10:20 to 11:29' },
  { label: 'Marginal', max: 794, text: '11:30 to 13:14' },
  { label: 'Inadequate', max: Infinity, text: '13:15 or slower' },
];
export const lvfrDocs = {
  process: 'https://files.lasvegasnevada.gov/fire-rescue/2026/Firefighter-Trainee-Recruitment-Process-April2026.pdf',
  academy: 'https://files.lasvegasnevada.gov/fire-rescue/2026/Recruit-Academy-Physical-Fitness-Requirements-April-2026.pdf',
};
