// Answers come from the client's own site copy and from department pages (see hiring.js for sources).
export const faqFit = [
  ['What happens at a F.I.T. session?', 'Group sessions are 2 hours of high intensity, academy-style training outdoors in Las Vegas parks. Each month there are 3 to 4 group sessions plus 1 classroom session, which covers topics like interview prep, fitness, nutrition, fire science and EMS.'],
  ['Is my first session free?', 'Yes. Your first F.I.T. session is free if you\'re new, one per person.'],
  ['How much does F.I.T. cost?', 'Group sessions are $10 each. The monthly membership is $25 and gets you up to 4 group sessions at 50% off plus one EMS, fire prep or mock interview session each month. 1:1 training is $50 an hour.'],
  ['What should I bring?', 'Water, work gloves, sunscreen and any workout gear you like. Turnouts are fine. Sign the waiver before you arrive, or fill it out on site before the workout starts.'],
  ['Who runs F.I.T.?', 'F.I.T. was founded by three local firefighters. The team is Nicholas Deluca, Jimi Vargas and Phillip Shamburger.'],
  ['Do you offer 1:1 training or study help?', 'Yes. 1:1 personal training, study sessions and personalized programs are $50 an hour. There are also personal workout and nutrition plans for 1, 6 or 12 months. Reach out first to set up a time.'],
  ['Can I cancel the membership?', 'Yes, the monthly membership can be cancelled at any time.'],
];
export const faqHiring = [
  ['Does Las Vegas Fire & Rescue require the CPAT?', 'No. LVFR runs its own Firefighter Physical Assessment: hex-bar deadlift, power throw, hand-release push-ups, sprint-drag-carry, leg tucks and a 1.5 mile run. Henderson and North Las Vegas ask for the CPAT, and Clark County uses its Candidate Ability Test.'],
  ['When do Las Vegas-area fire departments hire?', 'LVFR and Clark County each recruit about once a year. LVFR\'s last window was 14 April to 17 May 2026 and Clark County\'s was 1 to 30 September 2026. Check each department for the next dates.'],
  ['Where can I take the CPAT in Las Vegas?', 'CSN\'s Division of Workforce runs a licensed CPAT at LVFR Fire Station 6 for $150.'],
  ['Do I need my EMT to become a firefighter in Las Vegas?', 'Not to apply to LVFR or Clark County, but both value it. Clark County requires AEMT by the end of your rookie year.'],
];
export const faqSchema = (id, list) => ({ '@type': 'FAQPage', '@id': id, mainEntity: list.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) });
