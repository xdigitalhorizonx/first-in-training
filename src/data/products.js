// Real products, prices and wording from the client's current Square store (crawled 2026-11-28).
// Prices are in cents. Nothing here is invented: where the store gives no detail, the field is null.
export const products = [
  {
    id: 'monthly-membership',
    slug: 'monthly-membership',
    name: 'Monthly membership',
    kicker: 'The team',
    price: 2500,
    recurring: 'month',
    img: '/img/group-majestic-park.webp',
    short: 'Up to 4 group sessions a month at 50% off, plus one EMS, fire prep or mock interview session.',
    body: [
      'Get up to 4 group training sessions a month at 50% off, plus 1 Zoom or in-person EMS, fire prep or mock interview session every month.',
      'Members join the F.I.T. community group, where you can network, ask questions and book 1:1 training.',
      'Cancel at any time.',
    ],
    includes: ['Up to 4 group sessions a month at 50% off', '1 EMS, fire prep or mock interview session a month', 'Community group chat', 'Book 1:1 training'],
    category: 'Membership',
  },
  {
    id: 'personal-plan',
    slug: 'personal-workout-nutrition-plan',
    name: 'Personal workout + nutrition plan',
    kicker: '1, 6 or 12 months',
    price: 20000,
    variants: [
      { name: '1 month plan', price: 20000 },
      { name: '6 month plan', price: 100000 },
      { name: '12 month plan', price: 180000 },
    ],
    img: '/img/farmer-carry.webp',
    short: 'Personalized weekly workouts, nutrition guidance and weekly check-ins with a trainer.',
    body: [
      '100% personalized weekly workout plans with strength training, cardio, stretching and recovery.',
      'Paired with nutritional guidance and weekly personal training check-ins.',
      'Please get in touch with the team before you buy, and fill out the PAR-Q health form after your purchase.',
    ],
    includes: ['Weekly personalized workouts', 'Strength, cardio, stretch and recovery', 'Nutrition guidance', 'Weekly check-ins'],
    contactFirst: true,
    parq: 'https://forms.gle/yLuECgam3SxLAmcv6',
    category: 'Plans & 1:1',
  },
  {
    id: 'one-on-one',
    slug: 'one-on-one-training',
    name: '1:1 personal training',
    kicker: 'Per hour',
    price: 5000,
    unit: 'hour',
    img: '/img/coach-grey.webp',
    short: 'One hour with the trainer of your choice, warm-up and cool-down included. Study sessions too.',
    body: [
      'A 1 on 1 session with the trainer or trainers of your choice. One hour in total, including warm-up and cool-down.',
      'F.I.T. also offers 1:1 study sessions and personalized training programs.',
      'Arrange the time, date and location with your trainer before you buy.',
    ],
    includes: ['1 hour with your trainer', 'Training or study session', 'You pick the time and place'],
    contactFirst: true,
    category: 'Plans & 1:1',
  },
];

// Group sessions as published on the current store. All three dates have passed; the store shows no newer ones.
export const sessionInfo = {
  price: 1000,
  length: '2 hours',
  what: '2 hours of high intensity, high stress, inclusive academy-style training.',
  bring: ['Water', 'Work gloves', 'Sunscreen', 'Any workout gear you like (turnouts are fine)'],
  waiver: 'Sign the waiver before you arrive. If you can\'t, there\'s time to fill it out before the workout starts.',
  firstFree: 'Your first session is free if you\'re new to F.I.T. One per person.',
  sales: 'All sales final.',
};
export const pastSessions = [
  { id: 'event-2026-11-21', name: 'Group workout', date: '2026-11-21', time: '8:00 AM', place: 'Majestic Park' },
  { id: 'event-2026-11-14', name: 'Group workout', date: '2026-11-14', time: '8:00 AM', place: 'Bill Briare Park' },
  { id: 'event-2026-11-07', name: 'Group training', date: '2026-11-07', time: '8:00 to 10:00 AM', place: 'Majestic Park' },
];
// Upcoming sessions: add real dates here (same shape as pastSessions, plus start/end as ISO times with offset,
// e.g. start: '2026-12-05T08:00:00-08:00', end: '2026-12-05T10:00:00-08:00', and an optional address). Empty means the site
// says no dates are posted yet, rather than showing anything made up.
export const upcomingSessions = [];

export const money = (c) => (c / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: c % 100 ? 2 : 0 });
export const bySlug = (s) => products.find((p) => p.slug === s);
export const dollars = (c) => (c / 100).toFixed(2);
