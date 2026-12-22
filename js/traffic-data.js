/* Bangalore traffic model used by the game. Each number notes where it came from; "estimate" means no solid public figure was found.
   Sources (2024-2026): TomTom Traffic Index 2025 (Bengaluru); Bengaluru Traffic Police (BTP) ASTraM data and junction studies as reported by
   Deccan Herald; Outlook Business and Business Today on vehicle registrations; Asianet on signal cycle times; BBMP on cattle and potholes. */
window.BLR_TRAFFIC = {
  /* Speeds. TomTom 2025: 36 min 09 s per 10 km over the year (about 16.6 km/h), 14.6 km/h in the morning rush, 13.2 km/h in the evening rush.
     BTP's own counters put rush hour at about 18.2 km/h. Peak is roughly 2x slower than the yearly average. */
  speedKmh: { average: 16.6, morningPeak: 14.6, eveningPeak: 13.2, btpPeak: 18.2 },

  /* Peak windows used by BTP when it measures congestion: 08:00-12:00 and 17:00-21:00 IST. Night factor is an estimate. */
  peak: [[8, 12], [17, 21]], peakMult: 1.3, nightHours: [23, 6], nightMult: 0.7,

  /* Vehicle mix for spawned traffic. Registrations: 12.8M vehicles, two-wheelers ~68-70%, cars ~20% (2026).
     No on-road classified count was public, so the on-road split is an estimate: two-wheelers lead, autos and buses are
     over-represented on roads compared with registrations, and back streets have carts, cattle and potholes.
     Two-wheelers are split between scooters and motorbikes. Nationally motorcycles outsell scooters roughly 6 to 4 (SIAM sales),
     while city riders lean to scooters, so this uses an even-ish split. That split is an estimate. */
  mix: {
    /* cars are whatever share is left over after these. Delivery riders, cabs, Volvo AC buses, tempo travellers, school buses,
       garbage trucks, water tankers, milk vans and lorries are a small slice each (estimates for variety, not measured shares). */
    /* potholes and speed breakers are game tuning, cut to a quarter so they don't keep slowing you down */
    main: { scooter: 0.15, delivery: 0.08, bike: 0.15, cab: 0.06, auto: 0.12, bus: 0.05, volvo: 0.03, tempo: 0.03, schoolbus: 0.015, garbage: 0.01, tanker: 0.015, milkvan: 0.015, lorry: 0.02, cow: 0.02, cart: 0.02, pothole: 0.015, bump: 0.01 },
    back: { scooter: 0.14, delivery: 0.08, bike: 0.12, auto: 0.10, cab: 0.02, tempo: 0.01, garbage: 0.01, tanker: 0.01, milkvan: 0.02, cow: 0.08, cart: 0.12, pothole: 0.04, bump: 0.02 }
  },

  /* Density multipliers (1 = the game's normal). Arterial demand runs 2-3x design capacity on ORR and Sarjapur Road (BTP PCU counts),
     so arterials are busier than local roads. The exact scaling to game density is an estimate. */
  cong: { arterial: 1.15, local: 0.9, back: 0.85 },
  arterialNames: /ring road|hosur|bellary|tumkur|mysore|bannerghatta|old airport|old madras|sarjapur|whitefield|itpl|kanakapura|airport|hennur|thanisandra|highway|flyover|elevated|100 feet|80 feet|nh ?\d|sh ?\d/i,

  /* Signals. IRC caps peak cycles at 180 s, yet 30+ Bengaluru junctions exceed 200 s and Silk Board peaks at 285 s (Asianet, BTP).
     The game compresses these: a normal red waits 2.6-4 s, a hotspot red waits up to about 8 s. */
  signal: { normalS: [2.6, 4.0], hotspotS: [5.0, 8.0] },

  /* Congestion hotspots. Coordinates are approximate. cong is the density multiplier near the junction; notes are what BTP or press reported. */
  hotspots: [
    { name: 'Silk Board', la: 12.9177, lo: 77.6228, r: 0.7, cong: 1.6, note: '17,800 vehicles in the peak hour; signal cycle up to 285 s.' },
    { name: 'Veerannapalya', la: 13.040, lo: 77.570, r: 0.7, cong: 1.5, note: 'BTP logged a 15.8 km evening queue here.' },
    { name: 'Ibblur', la: 12.923, lo: 77.668, r: 0.8, cong: 1.5, note: 'Ibblur to Bellandur carries 10,657 PCU against a 4,800 design capacity.' },
    { name: 'Bellandur', la: 12.926, lo: 77.676, r: 0.7, cong: 1.45, note: 'Outer Ring Road demand runs 2-3x capacity.' },
    { name: 'Hebbal', la: 13.036, lo: 77.597, r: 0.8, cong: 1.45, note: 'Congested almost round the clock, with 4-5 km peak queues.' },
    { name: 'KR Puram', la: 13.004, lo: 77.696, r: 0.8, cong: 1.4, note: 'The hanging bridge backs up both ways.' },
    { name: 'Tin Factory', la: 13.000, lo: 77.667, r: 0.6, cong: 1.4, note: 'Old Madras Road meets the metro works here.' },
    { name: 'Goraguntepalya', la: 13.040, lo: 77.520, r: 0.7, cong: 1.4, note: 'Tumkur Road traffic piles up at the flyover.' },
    { name: 'Marathahalli', la: 12.957, lo: 77.701, r: 0.7, cong: 1.35, note: 'The bridge on Outer Ring Road is a daily bottleneck.' },
    { name: 'Trinity Circle', la: 12.973, lo: 77.617, r: 0.5, cong: 1.3, note: 'Congested almost round the clock.' },
    { name: 'Jayadeva', la: 12.918, lo: 77.598, r: 0.6, cong: 1.3, note: 'Metro and flyover works squeeze Bannerghatta Road.' },
    { name: 'Sarakki', la: 12.900, lo: 77.580, r: 0.5, cong: 1.3, note: 'Congested almost round the clock.' },
    { name: 'Agara', la: 12.922, lo: 77.649, r: 0.5, cong: 1.3, note: 'Outer Ring Road slows before the lake.' },
    { name: 'Bommanahalli', la: 12.906, lo: 77.624, r: 0.5, cong: 1.3, note: 'Hosur Road crawl south of Silk Board.' },
    { name: 'Mekhri Circle', la: 13.015, lo: 77.580, r: 0.5, cong: 1.25, note: 'The underpass jams at peak.' }
  ]
};
