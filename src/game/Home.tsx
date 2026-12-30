import * as React from "react";
import { BOARD_ASPECT, Board } from "./Board";
import { FACTIONS, HOME as HOMES } from "./engine/data";
import { newGame } from "./engine/engine";
import { isStandalone } from "./device";
import { PieceIcon, Sign } from "./pieces";
import { Theme } from "./themes/theme";

/**
 * The homepage: what the game is, with its map as it lies at the start, and the way in.
 * Every game starts in the camp behind Play; a game that is going on is one tap away.
 */
export function Home({ theme, going, onPlay, onContinue, onLearn, onLessons, onRules, onSettings, onInstall }: { theme: Theme; /** What goes on, in a few words, if anything does. */ going: string | null; onPlay: () => void; /** Someone who never finished a lesson is offered the tutorial first: this starts it. */ onLearn: (() => void) | null; onLessons: () => void; onContinue: () => void; onRules: () => void; onSettings: () => void; onInstall: () => void }) {
  const start = React.useMemo(() => newGame(2, 7), []);
  return (
    <main className="home" data-home-page>
      <header className="home-head">
        <img className="home-logo" src={`${import.meta.env.BASE_URL}logo.svg`} alt="" />
        <div>
          <h1>{theme.title}</h1>
          <p className="note">{theme.tagline}</p>
        </div>
      </header>
      <div className="home-map" style={{ aspectRatio: String(BOARD_ASPECT) }} aria-hidden="true" {...{ inert: "" }}>
        <Board theme={theme} state={start} choices={[]} chosen={[]} onPick={() => undefined} seat={0} />
      </div>
      <nav className="home-play" aria-label="Play">
        {going ? (
          <>
            <button className="btn btn-main btn-sign" onClick={onContinue} data-continue>
              <Sign name="play" /> Continue
            </button>
            <p className="note home-going">{going}</p>
            <button className="btn btn-sign" onClick={onPlay} data-play>
              <Sign name="games" /> All games, or a new one
            </button>
          </>
        ) : onLearn ? (
          <>
            <button className="btn btn-main btn-sign" onClick={onLearn} data-learn>
              <Sign name="learn" /> Learn to play
            </button>
            <p className="note home-going">Two short lessons on the map teach you the game.</p>
            <button className="btn btn-sign" onClick={onPlay} data-play>
              <Sign name="play" /> Play
            </button>
          </>
        ) : (
          <button className="btn btn-main btn-sign" onClick={onPlay} data-play>
            <Sign name="play" /> Play
          </button>
        )}
        <div className="home-tools">
          {(going || !onLearn) && (
            <button className="btn tool" onClick={onLessons} data-lessons>
              <Sign name="learn" />
              <span>Tutorial</span>
            </button>
          )}
          <button className="btn tool" onClick={onRules} data-rules>
            <Sign name="book" />
            <span>Rulebook</span>
          </button>
          <button className="btn tool" onClick={onSettings} data-settings>
            <Sign name="gear" />
            <span>Settings</span>
          </button>
          {!isStandalone() && (
            <button className="btn tool" onClick={onInstall} data-install-guide>
              <Sign name="install" />
              <span>Home Screen</span>
            </button>
          )}
        </div>
      </nav>
      <section className="home-brief" aria-label="The game in brief">
        <p>
          Three factions fight over the eight regions of {theme.world}. You lead none of them: you win with the most followers at your court of the faction that ends up holding the most regions.
        </p>
        <p className="rules-pieces">
          {FACTIONS.map((f) => (
            <span key={f}>
              <PieceIcon theme={theme} faction={f} size={22} /> {theme.factions[f].name}, at home in {theme.regions[HOMES[f]]}
            </span>
          ))}
        </p>
      </section>
    </main>
  );
}
