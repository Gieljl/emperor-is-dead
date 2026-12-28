import { Plan } from "./geometry";

/**
 * Arrakis. The Imperial Basin lies in the middle of five regions; the Great
 * Flat runs along the top of two of them, and Sietch Tabr stands off beyond
 * it, across a bay of open sand. It has the borders the rules ask for and no
 * others, each long enough to see.
 */
export const ARRAKIS: Plan = {
  size: [1000, 1280],
  corners: {
    tabrN: [640, 116],
    tabrS: [690, 330],
    bay: [640, 452],
    flatW: [125, 480],
    top: [400, 500],
    hubN: [440, 660],
    hubE: [640, 760],
    hubSE: [622, 938],
    hubSW: [388, 970],
    hubW: [306, 780],
    east: [915, 700],
    southE: [862, 1075],
    southW: [240, 1160],
    west: [45, 740],
  },
  lines: {
    tabrCoast: { from: "tabrN", to: "tabrS", via: [[782, 56], [944, 150], [956, 330], [872, 440]], coast: true },
    flatBay: { from: "tabrS", to: "bay", coast: true },
    windCoast: { from: "bay", to: "east", via: [[842, 545]], coast: true },
    arrakeenCoast: { from: "east", to: "southE", via: [[962, 900]], coast: true },
    wallCoast: { from: "southE", to: "southW", via: [[732, 1212], [450, 1238]], coast: true },
    carthagCoast: { from: "southW", to: "west", via: [[62, 990]], coast: true },
    haggaCoast: { from: "west", to: "flatW", coast: true },
    flatCoast: { from: "flatW", to: "tabrN", via: [[218, 250], [420, 122]], coast: true },
    tabrFlat: { from: "tabrN", to: "tabrS" },
    haggaFlat: { from: "flatW", to: "top" },
    windFlat: { from: "top", to: "bay" },
    haggaWind: { from: "top", to: "hubN" },
    basinHagga: { from: "hubW", to: "hubN" },
    basinWind: { from: "hubN", to: "hubE" },
    basinArrakeen: { from: "hubE", to: "hubSE" },
    basinWall: { from: "hubSE", to: "hubSW" },
    basinCarthag: { from: "hubSW", to: "hubW" },
    haggaCarthag: { from: "west", to: "hubW" },
    windArrakeen: { from: "hubE", to: "east" },
    arrakeenWall: { from: "hubSE", to: "southE" },
    carthagWall: { from: "southW", to: "hubSW" },
  },
  regions: {
    moray: ["tabrCoast", "-tabrFlat"],
    strathclyde: ["tabrFlat", "flatBay", "-windFlat", "-haggaFlat", "flatCoast"],
    lancaster: ["haggaFlat", "haggaWind", "-basinHagga", "-haggaCarthag", "haggaCoast"],
    northumbria: ["windFlat", "windCoast", "-windArrakeen", "-basinWind", "-haggaWind"],
    gwynedd: ["haggaCarthag", "-basinCarthag", "-carthagWall", "carthagCoast"],
    warwick: ["basinHagga", "basinWind", "basinArrakeen", "basinWall", "basinCarthag"],
    essex: ["windArrakeen", "arrakeenCoast", "-arrakeenWall", "-basinArrakeen"],
    devon: ["carthagWall", "-basinWall", "arrakeenWall", "wallCoast"],
  },
  coast: ["tabrCoast", "flatBay", "windCoast", "arrakeenCoast", "wallCoast", "carthagCoast", "haggaCoast", "flatCoast"],
  spots: {
    moray: { name: [818, 204], followers: [818, 268] },
    strathclyde: { name: [420, 270], followers: [420, 334] },
    lancaster: { name: [250, 582], followers: [250, 646] },
    northumbria: { name: [680, 566], followers: [680, 630] },
    gwynedd: { name: [205, 902], followers: [205, 966] },
    warwick: { name: [476, 806], followers: [476, 870] },
    essex: { name: [786, 842], followers: [786, 906] },
    devon: { name: [540, 1062], followers: [540, 1126] },
  },
};
