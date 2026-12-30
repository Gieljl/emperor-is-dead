import { Faction, HOME } from "../engine/data";
import { Theme } from "./theme";

const regions: Theme["regions"] = {
  moray: "Sietch Tabr",
  strathclyde: "The Great Flat",
  lancaster: "Hagga Basin",
  northumbria: "Wind Pass",
  gwynedd: "Carthag",
  warwick: "Imperial Basin",
  essex: "Arrakeen",
  devon: "Shield Wall",
};

const factions: Theme["factions"] = {
  scottish: { name: "Fremen", color: "#1f6f9c", ink: "#f7ecd2" },
  welsh: { name: "Harkonnen", color: "#8e2a22", ink: "#f7ecd2" },
  english: { name: "Atreides", color: "#3d7048", ink: "#f7ecd2" },
};

const support = (f: Faction) => ({
  name: `${factions[f].name} Support`,
  text: `Place 2 ${factions[f].name} in one region next to a region they control, or next to ${regions[HOME[f]]} while it is undecided.`,
});

/** The Emperor is Dead: three powers on Arrakis fight over the empty throne. */
export const DUNE: Theme = {
  id: "dune",
  world: "Arrakis",
  title: "The Emperor is Dead",
  tagline: "Three powers, one empty throne, and a desert that keeps score.",
  regions,
  factions,
  cards: {
    scottishSupport: support("scottish"),
    welshSupport: support("welsh"),
    englishSupport: support("english"),
    assemble: { name: "Assemble", text: "Place 1 follower of each faction from the supply, in the same region or in different ones." },
    negotiate: { name: "Negotiate", text: "Swap two regions in the order of the struggles. Mark one of them: it cannot be swapped again." },
    manoeuvre: { name: "Manoeuvre", text: "Swap a follower in one region with a follower in any other region." },
    outmanoeuvre: { name: "Outmanoeuvre", text: "Swap a follower in one region with two followers in a bordering region." },
  },
  invader: "The Great Houses",
  throne: "the Golden Lion Throne",
};
