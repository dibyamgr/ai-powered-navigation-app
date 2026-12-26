export interface LocalNote {
  id: string;
  title: string;
  text: string;
  publisher: string;
  url: string;
  /** Date of the source document, or the day an undated page was read. */
  asOf: string;
  /** How long the note may be used: rules and prices change sooner than buildings. */
  freshForDays: number;
}

const RULES = 120;
const BUILDINGS = 365;

/**
 * Passages about parking and access in St. John's, each written from one official page.
 * Read the page again before changing `asOf`.
 */
export const LOCAL_NOTES: LocalNote[] = [
  {
    id: 'street-parking-hours',
    title: 'Paid street parking: hours and price',
    text: "Paid on-street parking in St. John's is enforced Monday to Friday, 8 am to 6 pm. It is free after 6 pm on weekdays, all day Saturday and Sunday, and on listed holidays such as Christmas Day, Boxing Day and New Year's Day. The price is $1.75 per hour downtown and in the surrounding areas, and $1 per hour in Churchill Square. Parking is not allowed on streets scheduled for snow removal, street cleaning or a special event.",
    publisher: "City of St. John's",
    url: 'https://stjohns.ca/resident-services/parking/paid-on-street-parking/',
    asOf: '2026-12-23',
    freshForDays: RULES,
  },
  {
    id: 'street-parking-payment',
    title: 'Paid street parking: how to pay and time limits',
    text: 'Pay for on-street parking with the PayByPhone app or at a pay station. Pay stations accept credit cards, debit cards by tap, and mobile pay. Time limits depend on the zone and range from 2 to 8 hours. Most downtown zones on Water Street and Duckworth Street allow 3 hours. Unused time is not refunded.',
    publisher: "City of St. John's",
    url: 'https://stjohns.ca/resident-services/parking/paid-on-street-parking/',
    asOf: '2026-12-23',
    freshForDays: RULES,
  },
  {
    id: 'accessible-parking-permits',
    title: 'Accessible parking spaces: permits and rules',
    text: "The City honours valid accessible parking permits from Newfoundland and Labrador and from other Canadian provinces and territories. The permit must be displayed. Accessible spaces in paid areas must still be paid for, and the posted time limit applies. If you cannot move the vehicle in time, ask Access St. John's for an extension at 311 or 709-754-2489. The fine for parking without a permit on a street or in a City lot is at least $700.",
    publisher: "City of St. John's",
    url: 'https://stjohns.ca/resident-services/parking/accessible-parking/',
    asOf: '2026-12-23',
    freshForDays: RULES,
  },
  {
    id: 'winter-overnight-ban',
    title: 'Winter overnight parking ban, 2027',
    text: 'The overnight on-street parking ban runs from January 4 to April 10, 2027. Downtown, it applies daily from 4 am to 6 am on Water Street between Waldegrave Street and Prescott Street, and on Duckworth Street between New Gower Street and Cochrane Street. Outside the downtown business district it applies daily from 12:30 am to 7:30 am. It applies whatever the snow conditions. The fine is $75 and vehicles may be towed. The City can change the dates.',
    publisher: "City of St. John's",
    url: 'https://www.stjohns.ca/en/streets-parking/winter-parking.aspx',
    asOf: '2026-12-23',
    freshForDays: RULES,
  },
  {
    id: 'winter-weather-ban',
    title: 'Winter weather parking ban and no-parking routes',
    text: 'When the City declares a weather-related parking ban, on-street parking outside the downtown is prohibited 24 hours a day until the ban is lifted. The fine is $75. Separately, some listed streets allow no parking at any time from December 1 to March 31, with a $60 fine. The City announces whether a weather-related ban is in effect.',
    publisher: "City of St. John's",
    url: 'https://www.stjohns.ca/en/streets-parking/winter-parking.aspx',
    asOf: '2026-12-23',
    freshForDays: RULES,
  },
  {
    id: 'the-rooms-parking',
    title: 'The Rooms: parking',
    text: 'The Rooms has visitor lots on Bonaventure Avenue and at Fort Townshend, off Harvey Road. Parking costs $3 per hour, 24 hours a day, seven days a week. Members park free after validating at Visitor Services. Blue zone parking in front of the building is free. More blue zone spaces are in the Fort Townshend lot for $3 per hour. The lot terminals take credit cards only; the terminal in the lobby also takes debit and cash.',
    publisher: 'The Rooms',
    url: 'https://www.therooms.ca/visitor-information/accessibility',
    asOf: '2026-12-23',
    freshForDays: RULES,
  },
  {
    id: 'the-rooms-access',
    title: 'The Rooms: access inside',
    text: 'All floors of The Rooms are accessible. The elevators are to the right of the Visitor Services desk, which is near the main entrance on Level 1. Accessible washrooms are on all levels. Wheelchairs, walkers and strollers can be borrowed free of charge at the Visitor Services desk.',
    publisher: 'The Rooms',
    url: 'https://www.therooms.ca/visitor-information/accessibility',
    asOf: '2026-12-23',
    freshForDays: BUILDINGS,
  },
  {
    id: 'airport-waiting',
    title: "St. John's airport: picking someone up",
    text: "St. John's International Airport has a free cell phone waiting lot, with Wi-Fi, for drivers waiting for arriving passengers. Short-term parking costs $2.50 per half hour, up to $40 for 24 hours. After paying in the terminal you have 30 minutes to leave the lot.",
    publisher: "St. John's International Airport",
    url: 'https://stjohnsairport.com/to-from-airport/parking/',
    asOf: '2026-12-23',
    freshForDays: RULES,
  },
  {
    id: 'airport-charging',
    title: "St. John's airport: electric vehicle charging",
    text: "St. John's International Airport has 24 Level 2 chargers for electric vehicles. Charging is free with regular paid parking.",
    publisher: "St. John's International Airport",
    url: 'https://stjohnsairport.com/to-from-airport/parking/',
    asOf: '2026-12-23',
    freshForDays: RULES,
  },
  {
    id: 'health-sciences-centre',
    title: 'Health Sciences Centre: parking and access',
    text: 'The Health Sciences Centre at 300 Prince Philip Drive is open 24 hours. It has pay-per-use parking, accessible parking spaces, a ramp and accessible entrances. Visiting hours are 11 am to 9 pm and vary by unit.',
    publisher: 'NL Health Services',
    url: 'https://nlhealthservices.ca/facility/health-sciences-centre/',
    asOf: '2026-12-15',
    freshForDays: RULES,
  },
  {
    id: 'janeway',
    title: "Janeway children's hospital: parking and access",
    text: "The Janeway Children's Health and Rehabilitation Centre at 300 Prince Philip Drive has pay-per-use parking. Wheelchair parking spaces are free of charge. It has a ramp and accessible entrances. A pay station is outside the Play Garden.",
    publisher: 'NL Health Services',
    url: 'https://nlhealthservices.ca/facility/janeway-childrens-health-and-rehabilitation-centre/',
    asOf: '2026-12-03',
    freshForDays: RULES,
  },
  {
    id: 'signal-hill-access',
    title: 'Signal Hill: accessible parking, washrooms and trails',
    text: 'Signal Hill has accessible parking in both site lots and accessible washrooms in the visitor centre. Burma Road is a mostly flat gravel trail of about 1.4 km. The North Head Trail and Gibbet Hill are uneven and steep, with stairs.',
    publisher: 'Parks Canada',
    url: 'https://pcweb2.azureedge.net/-/media/lhn-nhs/nl/spear/PDF/Signal-Hill-Access-EN-FR.pdf',
    asOf: '2024-04-11',
    freshForDays: BUILDINGS,
  },
];
