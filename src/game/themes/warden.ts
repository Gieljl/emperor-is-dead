import { Faction, HOME } from "../engine/data";
import { Theme } from "./theme";

const regions: Theme["regions"] = {
  moray: "Deepwell",
  strathclyde: "Glass Plain",
  lancaster: "Cinder Hollow",
  northumbria: "Storm Reach",
  gwynedd: "Anvil",
  warwick: "First Landing",
  essex: "Arbor",
  devon: "Tether Point",
};

const factions: Theme["factions"] = {
  scottish: { name: "Keepers", color: "#1f6f9c", ink: "#f7ecd2" },
  welsh: { name: "Smelters", color: "#8e2a22", ink: "#f7ecd2" },
  english: { name: "Growers", color: "#3d7048", ink: "#f7ecd2" },
};

const backing = (f: Faction) => ({
  name: `${factions[f].name} Backing`,
  text: `Place 2 ${factions[f].name} in one region next to a region they control, or next to ${regions[HOME[f]]} while it is undecided.`,
});

/**
 * The Warden's Seat: a setting of our own. Vesper is a cold colony moon whose Warden is dead; the guilds of the
 * ice, the foundries and the greenhouses want the seat, and the fleet from home steps in if the moon stays divided.
 */
export const WARDEN: Theme = {
  id: "warden",
  world: "Vesper",
  title: "The Warden's Seat",
  tagline: "Three guilds, one empty seat, and a moon a long way from home.",
  regions,
  factions,
  cards: {
    scottishSupport: backing("scottish"),
    welshSupport: backing("welsh"),
    englishSupport: backing("english"),
    assemble: { name: "Muster", text: "Place 1 follower of each faction from the supply, in the same region or in different ones." },
    negotiate: { name: "Parley", text: "Swap two regions in the order of the struggles. Mark one of them: it cannot be swapped again." },
    manoeuvre: { name: "Transfer", text: "Swap a follower in one region with a follower in any other region." },
    outmanoeuvre: { name: "Displace", text: "Swap a follower in one region with two followers in a bordering region." },
  },
  invader: "The Home Fleet",
  throne: "the Warden's Seat",
};
