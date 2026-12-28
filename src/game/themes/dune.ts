import { Theme } from "./theme";

/** The Emperor is Dead: three powers on Arrakis fight over the empty throne. */
export const DUNE: Theme = {
  title: "The Emperor is Dead",
  regions: {
    moray: "Sietch Tabr",
    strathclyde: "The Great Flat",
    lancaster: "Hagga Basin",
    northumbria: "Wind Pass",
    gwynedd: "Carthag",
    warwick: "Imperial Basin",
    essex: "Arrakeen",
    devon: "Shield Wall",
  },
  factions: {
    scottish: { name: "Fremen", color: "#1f6f9c", ink: "#f7ecd2" },
    welsh: { name: "Harkonnen", color: "#8e2a22", ink: "#f7ecd2" },
    english: { name: "Atreides", color: "#3d7048", ink: "#f7ecd2" },
  },
  invader: "The Great Houses",
};
