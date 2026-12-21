/**
 * Real cities with approximate coordinates of real neighbourhoods. Homes,
 * people and street addresses built on them are invented.
 */
export type Place = {
  city: string;
  countryCode: string;
  timeZone: string;
  /** Neighbourhood name and its approximate centre. */
  areas: [name: string, lat: number, lng: number][];
};

export const PLACES: Record<string, Place> = {
  cluj: {
    city: "Cluj-Napoca",
    countryCode: "RO",
    timeZone: "Europe/Bucharest",
    areas: [
      ["Centru", 46.7712, 23.5897],
      ["Grigorescu", 46.7676, 23.5562],
      ["Andrei Mureșanu", 46.7616, 23.6077],
    ],
  },
  bucharest: {
    city: "București",
    countryCode: "RO",
    timeZone: "Europe/Bucharest",
    areas: [
      ["Cotroceni", 44.4322, 26.0758],
      ["Dorobanți", 44.4578, 26.0911],
    ],
  },
  brasov: {
    city: "Brașov",
    countryCode: "RO",
    timeZone: "Europe/Bucharest",
    areas: [["Șchei", 45.6368, 25.5838]],
  },
  lisbon: {
    city: "Lisbon",
    countryCode: "PT",
    timeZone: "Europe/Lisbon",
    areas: [
      ["Alfama", 38.7114, -9.1299],
      ["Príncipe Real", 38.7169, -9.1495],
      ["Arroios", 38.7311, -9.1347],
    ],
  },
  porto: {
    city: "Porto",
    countryCode: "PT",
    timeZone: "Europe/Lisbon",
    areas: [
      ["Cedofeita", 41.1546, -8.6188],
      ["Foz do Douro", 41.1527, -8.6748],
    ],
  },
  algarve: {
    city: "Lagos",
    countryCode: "PT",
    timeZone: "Europe/Lisbon",
    areas: [["Meia Praia", 37.1155, -8.6553]],
  },
  madeira: {
    city: "Funchal",
    countryCode: "PT",
    timeZone: "Atlantic/Madeira",
    areas: [["Zona Velha", 32.6489, -16.9047]],
  },
  barcelona: {
    city: "Barcelona",
    countryCode: "ES",
    timeZone: "Europe/Madrid",
    areas: [
      ["Gràcia", 41.4036, 2.1564],
      ["El Born", 41.3851, 2.1825],
    ],
  },
  valencia: {
    city: "Valencia",
    countryCode: "ES",
    timeZone: "Europe/Madrid",
    areas: [["Ruzafa", 39.4627, -0.3734]],
  },
  tenerife: {
    city: "Santa Cruz de Tenerife",
    countryCode: "ES",
    timeZone: "Atlantic/Canary",
    areas: [["Salamanca", 28.4747, -16.2547]],
  },
  berlin: {
    city: "Berlin",
    countryCode: "DE",
    timeZone: "Europe/Berlin",
    areas: [
      ["Kreuzberg", 52.4986, 13.4033],
      ["Prenzlauer Berg", 52.5389, 13.4245],
      ["Neukölln", 52.4811, 13.4354],
    ],
  },
  copenhagen: {
    city: "Copenhagen",
    countryCode: "DK",
    timeZone: "Europe/Copenhagen",
    areas: [["Nørrebro", 55.6941, 12.5492]],
  },
  amsterdam: {
    city: "Amsterdam",
    countryCode: "NL",
    timeZone: "Europe/Amsterdam",
    areas: [["De Pijp", 52.3533, 4.8936]],
  },
  paris: {
    city: "Paris",
    countryCode: "FR",
    timeZone: "Europe/Paris",
    areas: [["Le Marais", 48.859, 2.3622]],
  },
  lyon: {
    city: "Lyon",
    countryCode: "FR",
    timeZone: "Europe/Paris",
    areas: [["Croix-Rousse", 45.775, 4.832]],
  },
  milan: {
    city: "Milan",
    countryCode: "IT",
    timeZone: "Europe/Rome",
    areas: [["Isola", 45.4877, 9.1893]],
  },
  split: {
    city: "Split",
    countryCode: "HR",
    timeZone: "Europe/Zagreb",
    areas: [["Varoš", 43.5096, 16.4334]],
  },
  athens: {
    city: "Athens",
    countryCode: "GR",
    timeZone: "Europe/Athens",
    areas: [["Koukaki", 37.9655, 23.7244]],
  },
  istanbul: {
    city: "Istanbul",
    countryCode: "TR",
    timeZone: "Europe/Istanbul",
    areas: [["Kadıköy", 40.9906, 29.0286]],
  },
  tbilisi: {
    city: "Tbilisi",
    countryCode: "GE",
    timeZone: "Asia/Tbilisi",
    areas: [["Sololaki", 41.6894, 44.799]],
  },
  budapest: {
    city: "Budapest",
    countryCode: "HU",
    timeZone: "Europe/Budapest",
    areas: [["Erzsébetváros", 47.4979, 19.0647]],
  },
  krakow: {
    city: "Kraków",
    countryCode: "PL",
    timeZone: "Europe/Warsaw",
    areas: [["Kazimierz", 50.0517, 19.9449]],
  },
  tallinn: {
    city: "Tallinn",
    countryCode: "EE",
    timeZone: "Europe/Tallinn",
    areas: [["Kalamaja", 59.4436, 24.738]],
  },
  london: {
    city: "London",
    countryCode: "GB",
    timeZone: "Europe/London",
    areas: [["Hackney", 51.545, -0.0553]],
  },
  edinburgh: {
    city: "Edinburgh",
    countryCode: "GB",
    timeZone: "Europe/London",
    areas: [["Leith", 55.975, -3.173]],
  },
  mexicocity: {
    city: "Mexico City",
    countryCode: "MX",
    timeZone: "America/Mexico_City",
    areas: [
      ["Roma Norte", 19.4194, -99.1617],
      ["Condesa", 19.4126, -99.1733],
    ],
  },
  oaxaca: {
    city: "Oaxaca",
    countryCode: "MX",
    timeZone: "America/Mexico_City",
    areas: [["Jalatlaco", 17.0661, -96.7177]],
  },
  medellin: {
    city: "Medellín",
    countryCode: "CO",
    timeZone: "America/Bogota",
    areas: [["El Poblado", 6.2087, -75.5679]],
  },
  buenosaires: {
    city: "Buenos Aires",
    countryCode: "AR",
    timeZone: "America/Argentina/Buenos_Aires",
    areas: [["Palermo", -34.5889, -58.4302]],
  },
  newyork: {
    city: "New York",
    countryCode: "US",
    timeZone: "America/New_York",
    areas: [["Brooklyn Heights", 40.696, -73.9933]],
  },
  montreal: {
    city: "Montreal",
    countryCode: "CA",
    timeZone: "America/Toronto",
    areas: [["Plateau-Mont-Royal", 45.5225, -73.5826]],
  },
  capetown: {
    city: "Cape Town",
    countryCode: "ZA",
    timeZone: "Africa/Johannesburg",
    areas: [["Gardens", -33.9361, 18.4116]],
  },
  marrakech: {
    city: "Marrakech",
    countryCode: "MA",
    timeZone: "Africa/Casablanca",
    areas: [["Gueliz", 31.634, -8.0089]],
  },
  bali: {
    city: "Canggu",
    countryCode: "ID",
    timeZone: "Asia/Makassar",
    areas: [["Berawa", -8.6556, 115.1414]],
  },
  chiangmai: {
    city: "Chiang Mai",
    countryCode: "TH",
    timeZone: "Asia/Bangkok",
    areas: [["Nimman", 18.7987, 98.9676]],
  },
  tokyo: {
    city: "Tokyo",
    countryCode: "JP",
    timeZone: "Asia/Tokyo",
    areas: [["Shimokitazawa", 35.6613, 139.668]],
  },
  seoul: {
    city: "Seoul",
    countryCode: "KR",
    timeZone: "Asia/Seoul",
    areas: [["Mangwon", 37.556, 126.905]],
  },
  melbourne: {
    city: "Melbourne",
    countryCode: "AU",
    timeZone: "Australia/Melbourne",
    areas: [["Fitzroy", -37.7987, 144.9783]],
  },
};
