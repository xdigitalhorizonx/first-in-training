// Single source of truth for business facts. Only facts shown on the client's current site.
// Anything not confirmed is null and renders as an honest gap (see GAPS.md), never invented.
export const site = {
  url: 'https://www.firstintraininglv.com',
  name: 'First in Training (F.I.T.)',
  short: 'F.I.T. Las Vegas',
  email: 'inquiries@firstintraininglv.com',
  phone: null, // set from the site's "Text us" widget once confirmed
  get textHref() { return this.phone ? `sms:${this.phone.replace(/[^\d+]/g, '')}` : '/contact#text'; },
  instagram: 'https://www.instagram.com/firstintraininglv',
  tiktok: 'https://www.tiktok.com/@firstintraininglv',
  area: 'Las Vegas Valley, Nevada',
};

export const business = () => ({
  '@type': ['EducationalOrganization', 'LocalBusiness'],
  '@id': site.url + '/#business',
  name: site.name,
  alternateName: ['F.I.T.', 'First In Training (FIT) LV', 'F.I.T LLC'],
  url: site.url + '/',
  email: site.email,
  ...(site.phone ? { telephone: site.phone } : {}),
  description:
    'Firefighter candidate preparation in Las Vegas, founded by three local firefighters: academy-style group workouts, classroom sessions, study support, interview preparation and 1:1 personal training.',
  disambiguatingDescription: 'Firefighter academy and hiring-process preparation for aspiring firefighters in Southern Nevada.',
  additionalType: 'https://en.wikipedia.org/wiki/Firefighter',
  image: site.url + '/og.jpg',
  logo: site.url + '/logo.png',
  areaServed: { '@type': 'City', name: 'Las Vegas', containedInPlace: { '@type': 'State', name: 'Nevada' } },
  priceRange: '$0–$50',
  sameAs: [site.instagram, site.tiktok],
  contactPoint: { '@type': 'ContactPoint', contactType: 'customer service', email: site.email, ...(site.phone ? { telephone: site.phone } : {}), areaServed: 'US-NV' },
});
