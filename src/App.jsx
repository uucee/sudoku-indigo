import { useState, useEffect, useRef, useCallback } from "react";

/* ---------- Sudoku engine ---------- */

const ALL = [1, 2, 3, 4, 5, 6, 7, 8, 9];

const PEERS = (() => {
  const peers = [];
  for (let i = 0; i < 81; i++) {
    const r = Math.floor(i / 9), c = i % 9;
    const br = Math.floor(r / 3) * 3, bc = Math.floor(c / 3) * 3;
    const s = new Set();
    for (let k = 0; k < 9; k++) {
      s.add(r * 9 + k);
      s.add(k * 9 + c);
      s.add((br + Math.floor(k / 3)) * 9 + bc + (k % 3));
    }
    s.delete(i);
    peers.push([...s]);
  }
  return peers;
})();

const shuffle = (arr) => {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

const candList = (g, i) => {
  const used = new Set();
  for (const p of PEERS[i]) if (g[p]) used.add(g[p]);
  return ALL.filter((v) => !used.has(v));
};

function generateSolved() {
  const g = new Array(81).fill(0);
  function fill(pos) {
    if (pos === 81) return true;
    if (g[pos]) return fill(pos + 1);
    for (const v of shuffle(candList(g, pos))) {
      g[pos] = v;
      if (fill(pos + 1)) return true;
      g[pos] = 0;
    }
    return false;
  }
  fill(0);
  return g;
}

function countSolutions(grid, limit = 2) {
  const g = grid.slice();
  let count = 0;
  function bt() {
    if (count >= limit) return;
    let best = -1, bestC = null;
    for (let i = 0; i < 81; i++) {
      if (g[i] === 0) {
        const c = candList(g, i);
        if (c.length === 0) return;
        if (bestC === null || c.length < bestC.length) {
          best = i; bestC = c;
          if (c.length === 1) break;
        }
      }
    }
    if (best === -1) { count++; return; }
    for (const v of bestC) {
      g[best] = v;
      bt();
      if (count >= limit) return;
      g[best] = 0;
    }
  }
  bt();
  return count;
}

const CLUES = { Easy: 42, Medium: 34, Hard: 29, Expert: 25 };

function generatePuzzle(difficulty) {
  const solution = generateSolved();
  const puzzle = solution.slice();
  let clues = 81;
  const target = CLUES[difficulty];
  const order = shuffle([...Array(81).keys()]);
  for (const i of order) {
    if (clues <= target) break;
    const j = 80 - i; // rotational symmetry
    const cells = i === j ? [i] : [i, j];
    if (cells.every((c) => puzzle[c] !== 0)) {
      const saved = cells.map((c) => puzzle[c]);
      cells.forEach((c) => (puzzle[c] = 0));
      if (countSolutions(puzzle) === 1) {
        clues -= cells.length;
      } else {
        cells.forEach((c, k) => (puzzle[c] = saved[k]));
      }
    }
  }
  return { puzzle, solution };
}

/* ---------- helpers ---------- */

const fmtTime = (s) => {
  const m = Math.floor(s / 60), sec = s % 60;
  return `${m}:${String(sec).padStart(2, "0")}`;
};

const freshCells = (puzzle) =>
  puzzle.map((v) => ({ v, given: v !== 0, notes: [] }));

const cloneCells = (cells) =>
  cells.map((c) => ({ v: c.v, given: c.given, notes: c.notes.slice() }));

const emptyStats = () => ({
  Easy: { played: 0, won: 0, best: null },
  Medium: { played: 0, won: 0, best: null },
  Hard: { played: 0, won: 0, best: null },
  Expert: { played: 0, won: 0, best: null },
});

/* ---------- persistence (localStorage, safe-wrapped) ---------- */

const STATS_KEY = "sudoku-indigo:stats";

const loadStats = () => {
  try {
    const raw = window.localStorage.getItem(STATS_KEY);
    if (raw) return { ...emptyStats(), ...JSON.parse(raw) };
  } catch (e) {
    /* private browsing or storage blocked — fall back to memory */
  }
  return emptyStats();
};

const persistStats = (stats) => {
  try {
    window.localStorage.setItem(STATS_KEY, JSON.stringify(stats));
  } catch (e) {
    /* storage unavailable; stats stay in memory for this session */
  }
};

/* ---------- component ---------- */

export default function App() {
  const [difficulty, setDifficulty] = useState("Medium");
  const [cells, setCells] = useState(null);
  const [solution, setSolution] = useState(null);
  const [selected, setSelected] = useState(null);
  const [notesMode, setNotesMode] = useState(false);
  const [time, setTime] = useState(0);
  const [paused, setPaused] = useState(false);
  const [mistakes, setMistakes] = useState(0);
  const [hintsUsed, setHintsUsed] = useState(0);
  const [undoStack, setUndoStack] = useState([]);
  const [redoStack, setRedoStack] = useState([]);
  const [won, setWon] = useState(false);
  const [showStats, setShowStats] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [stats, setStats] = useState(loadStats);
  const [settings, setSettings] = useState({
    highlightSame: true,
    highlightPeers: true,
    autoCheck: true,
    autoCleanNotes: true,
  });
  const wonRef = useRef(false);
  const startedRef = useRef(false);

  const saveStats = useCallback((next) => {
    setStats(next);
    persistStats(next);
  }, []);

  /* ----- new game ----- */
  const newGame = useCallback((diff) => {
    const { puzzle, solution: sol } = generatePuzzle(diff);
    setDifficulty(diff);
    setCells(freshCells(puzzle));
    setSolution(sol);
    setSelected(null);
    setTime(0);
    setPaused(false);
    setMistakes(0);
    setHintsUsed(0);
    setUndoStack([]);
    setRedoStack([]);
    setWon(false);
    wonRef.current = false;
    setStats((prev) => {
      const next = {
        ...prev,
        [diff]: { ...prev[diff], played: prev[diff].played + 1 },
      };
      persistStats(next);
      return next;
    });
  }, []);

  useEffect(() => {
    // StrictMode double-invokes effects in dev; guard so "played" isn't counted twice
    if (startedRef.current) return;
    startedRef.current = true;
    newGame("Medium");
  }, [newGame]);

  /* ----- timer ----- */
  useEffect(() => {
    if (paused || won || !cells) return;
    const id = setInterval(() => setTime((t) => t + 1), 1000);
    return () => clearInterval(id);
  }, [paused, won, cells]);

  /* ----- win detection ----- */
  useEffect(() => {
    if (!cells || !solution || wonRef.current) return;
    if (cells.every((c, i) => c.v === solution[i])) {
      wonRef.current = true;
      setWon(true);
      setSelected(null);
      setStats((prev) => {
        const d = prev[difficulty];
        const best = d.best === null ? time : Math.min(d.best, time);
        const next = { ...prev, [difficulty]: { ...d, won: d.won + 1, best } };
        persistStats(next);
        return next;
      });
    }
  }, [cells, solution, difficulty, time]);

  /* ----- mutations ----- */
  const pushUndo = useCallback((snapshot) => {
    setUndoStack((s) => [...s.slice(-99), snapshot]);
    setRedoStack([]);
  }, []);

  const placeValue = useCallback(
    (idx, value) => {
      if (won || paused) return;
      setCells((prev) => {
        if (!prev) return prev;
        const cell = prev[idx];
        if (cell.given) return prev;
        const next = cloneCells(prev);
        pushUndo(cloneCells(prev));
        if (notesMode && value !== 0) {
          const n = next[idx].notes;
          const pos = n.indexOf(value);
          if (pos >= 0) n.splice(pos, 1);
          else n.push(value);
          next[idx].v = 0;
        } else {
          if (value !== 0 && cell.v === value) {
            next[idx].v = 0; // tap same digit to clear
          } else {
            next[idx].v = value;
            next[idx].notes = [];
            if (value !== 0) {
              if (solution && value !== solution[idx]) {
                setMistakes((m) => m + 1);
              }
              if (settings.autoCleanNotes) {
                for (const p of PEERS[idx]) {
                  const n = next[p].notes;
                  const pos = n.indexOf(value);
                  if (pos >= 0) n.splice(pos, 1);
                }
              }
            }
          }
        }
        return next;
      });
    },
    [won, paused, notesMode, solution, settings.autoCleanNotes, pushUndo]
  );

  const undo = useCallback(() => {
    setUndoStack((s) => {
      if (!s.length) return s;
      const snap = s[s.length - 1];
      setCells((cur) => {
        setRedoStack((r) => [...r, cloneCells(cur)]);
        return snap;
      });
      return s.slice(0, -1);
    });
  }, []);

  const redo = useCallback(() => {
    setRedoStack((r) => {
      if (!r.length) return r;
      const snap = r[r.length - 1];
      setCells((cur) => {
        setUndoStack((s) => [...s, cloneCells(cur)]);
        return snap;
      });
      return r.slice(0, -1);
    });
  }, []);

  const giveHint = useCallback(() => {
    if (!cells || !solution || won || paused) return;
    let idx = selected;
    if (idx === null || cells[idx].given || cells[idx].v === solution[idx]) {
      const empties = cells
        .map((c, i) => ({ c, i }))
        .filter(({ c, i }) => !c.given && c.v !== solution[i])
        .map(({ i }) => i);
      if (!empties.length) return;
      idx = empties[Math.floor(Math.random() * empties.length)];
    }
    pushUndo(cloneCells(cells));
    setCells((prev) => {
      const next = cloneCells(prev);
      next[idx].v = solution[idx];
      next[idx].notes = [];
      if (settings.autoCleanNotes) {
        for (const p of PEERS[idx]) {
          const n = next[p].notes;
          const pos = n.indexOf(solution[idx]);
          if (pos >= 0) n.splice(pos, 1);
        }
      }
      return next;
    });
    setSelected(idx);
    setHintsUsed((h) => h + 1);
  }, [cells, solution, selected, won, paused, settings.autoCleanNotes, pushUndo]);

  const autoNotes = useCallback(() => {
    if (!cells || won || paused) return;
    pushUndo(cloneCells(cells));
    setCells((prev) => {
      const grid = prev.map((c) => c.v);
      const next = cloneCells(prev);
      for (let i = 0; i < 81; i++) {
        if (next[i].v === 0) next[i].notes = candList(grid, i);
      }
      return next;
    });
  }, [cells, won, paused, pushUndo]);

  /* ----- keyboard ----- */
  useEffect(() => {
    const onKey = (e) => {
      if (won) return;
      if (e.key === " ") {
        e.preventDefault();
        setPaused((p) => !p);
        return;
      }
      if (paused) return;
      if (e.key >= "1" && e.key <= "9") {
        if (selected !== null) placeValue(selected, parseInt(e.key, 10));
      } else if (e.key === "Backspace" || e.key === "Delete" || e.key === "0") {
        if (selected !== null) placeValue(selected, 0);
      } else if (e.key === "n" || e.key === "N") {
        setNotesMode((m) => !m);
      } else if (e.key === "h" || e.key === "H") {
        giveHint();
      } else if (e.key === "z" || e.key === "Z") {
        undo();
      } else if (e.key === "y" || e.key === "Y") {
        redo();
      } else if (e.key.startsWith("Arrow")) {
        e.preventDefault();
        setSelected((cur) => {
          const c = cur === null ? 40 : cur;
          if (e.key === "ArrowUp") return c >= 9 ? c - 9 : c;
          if (e.key === "ArrowDown") return c < 72 ? c + 9 : c;
          if (e.key === "ArrowLeft") return c % 9 > 0 ? c - 1 : c;
          if (e.key === "ArrowRight") return c % 9 < 8 ? c + 1 : c;
          return c;
        });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selected, placeValue, giveHint, undo, redo, paused, won]);

  if (!cells || !solution) {
    return <div className="sk-loading">Setting the board…</div>;
  }

  /* ----- derived ----- */
  const selVal = selected !== null ? cells[selected].v : 0;
  const counts = {};
  ALL.forEach((d) => (counts[d] = 0));
  cells.forEach((c) => { if (c.v) counts[c.v]++; });

  const isPeer = (i) => selected !== null && PEERS[selected].includes(i);

  const conflict = (i) => {
    const c = cells[i];
    if (!c.v || c.given) return false;
    return settings.autoCheck && c.v !== solution[i];
  };

  const dStats = stats[difficulty];

  /* ----- render ----- */
  return (
    <div className="sk-root">
      <style>{CSS}</style>

      <header className="sk-header">
        <div className="sk-brand">
          <h1>Sudoku</h1>
          <span className="sk-sub">indigo edition</span>
        </div>
        <div className="sk-diffs" role="tablist" aria-label="Difficulty">
          {Object.keys(CLUES).map((d) => (
            <button
              key={d}
              role="tab"
              aria-selected={difficulty === d}
              className={`sk-diff ${difficulty === d ? "on" : ""}`}
              onClick={() => newGame(d)}
            >
              {d}
            </button>
          ))}
        </div>
      </header>

      <div className="sk-statusbar">
        <div className="sk-status">
          <span className="lbl">Time</span>
          <span className="val">{fmtTime(time)}</span>
        </div>
        <div className="sk-status">
          <span className="lbl">Mistakes</span>
          <span className={`val ${mistakes ? "bad" : ""}`}>{mistakes}</span>
        </div>
        <div className="sk-status">
          <span className="lbl">Hints</span>
          <span className="val">{hintsUsed}</span>
        </div>
        <button
          className="sk-icon-btn"
          onClick={() => setPaused((p) => !p)}
          aria-label={paused ? "Resume" : "Pause"}
        >
          {paused ? "▶ Resume" : "❚❚ Pause"}
        </button>
      </div>

      <div className="sk-boardwrap">
        <div className={`sk-board ${won ? "won" : ""}`} role="grid" aria-label="Sudoku board">
          {cells.map((cell, i) => {
            const r = Math.floor(i / 9), c = i % 9;
            const boxAlt = (Math.floor(r / 3) + Math.floor(c / 3)) % 2 === 1;
            const same =
              settings.highlightSame && selVal !== 0 && cell.v === selVal;
            const cls = [
              "sk-cell",
              boxAlt ? "alt" : "",
              selected === i ? "sel" : "",
              settings.highlightPeers && isPeer(i) && selected !== i ? "peer" : "",
              same && selected !== i ? "same" : "",
              cell.given ? "given" : "user",
              conflict(i) ? "err" : "",
              r % 3 === 0 ? "bt" : "",
              c % 3 === 0 ? "bl" : "",
              r === 8 ? "bb" : "",
              c === 8 ? "br" : "",
            ].join(" ");
            return (
              <button
                key={i}
                className={cls}
                role="gridcell"
                aria-label={`Row ${r + 1} column ${c + 1}${cell.v ? `, ${cell.v}` : ", empty"}`}
                onClick={() => setSelected(i)}
              >
                {cell.v !== 0 ? (
                  <span className="digit">{cell.v}</span>
                ) : cell.notes.length ? (
                  <span className="notes">
                    {ALL.map((d) => (
                      <i key={d}>{cell.notes.includes(d) ? d : ""}</i>
                    ))}
                  </span>
                ) : null}
              </button>
            );
          })}

          {paused && !won && (
            <div className="sk-veil">
              <p>Paused</p>
              <button className="sk-btn primary" onClick={() => setPaused(false)}>
                Resume
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="sk-tools">
        <button className="sk-btn" onClick={undo} disabled={!undoStack.length}>
          ↶ Undo
        </button>
        <button className="sk-btn" onClick={redo} disabled={!redoStack.length}>
          ↷ Redo
        </button>
        <button
          className={`sk-btn ${notesMode ? "active" : ""}`}
          onClick={() => setNotesMode((m) => !m)}
        >
          ✎ Notes {notesMode ? "on" : "off"}
        </button>
        <button
          className="sk-btn"
          onClick={() => selected !== null && placeValue(selected, 0)}
        >
          ⌫ Erase
        </button>
        <button className="sk-btn" onClick={giveHint}>
          ◈ Hint
        </button>
      </div>

      <div className="sk-pad">
        {ALL.map((d) => {
          const left = 9 - counts[d];
          return (
            <button
              key={d}
              className="sk-key"
              disabled={left <= 0}
              onClick={() => selected !== null && placeValue(selected, d)}
            >
              <span className="kd">{d}</span>
              <span className="kc">{left > 0 ? left : "✓"}</span>
            </button>
          );
        })}
      </div>

      <div className="sk-footer">
        <button className="sk-link" onClick={autoNotes}>Auto-fill notes</button>
        <button className="sk-link" onClick={() => setShowStats(true)}>Statistics</button>
        <button className="sk-link" onClick={() => setShowSettings(true)}>Settings</button>
        <button className="sk-link" onClick={() => newGame(difficulty)}>New game</button>
      </div>

      <p className="sk-hintline">
        Keys: 1–9 place · N notes · H hint · Z/Y undo/redo · arrows move · space pause
      </p>

      {won && (
        <div className="sk-modal-back" onClick={() => setWon(false)}>
          <div className="sk-modal" onClick={(e) => e.stopPropagation()}>
            <h2>Solved</h2>
            <p className="sk-modal-sub">{difficulty} · {fmtTime(time)}</p>
            <div className="sk-modal-grid">
              <div><span className="lbl">Mistakes</span><span className="val">{mistakes}</span></div>
              <div><span className="lbl">Hints</span><span className="val">{hintsUsed}</span></div>
              <div>
                <span className="lbl">Best time</span>
                <span className="val">{dStats.best !== null ? fmtTime(dStats.best) : "—"}</span>
              </div>
            </div>
            {dStats.best === time && (
              <p className="sk-record">New personal best</p>
            )}
            <div className="sk-modal-actions">
              <button className="sk-btn primary" onClick={() => newGame(difficulty)}>
                Play again
              </button>
              <button className="sk-btn" onClick={() => setWon(false)}>
                Admire the board
              </button>
            </div>
          </div>
        </div>
      )}

      {showStats && (
        <div className="sk-modal-back" onClick={() => setShowStats(false)}>
          <div className="sk-modal" onClick={(e) => e.stopPropagation()}>
            <h2>Statistics</h2>
            <table className="sk-table">
              <thead>
                <tr><th>Level</th><th>Played</th><th>Won</th><th>Best</th></tr>
              </thead>
              <tbody>
                {Object.keys(CLUES).map((d) => (
                  <tr key={d}>
                    <td>{d}</td>
                    <td>{stats[d].played}</td>
                    <td>{stats[d].won}</td>
                    <td>{stats[d].best !== null ? fmtTime(stats[d].best) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="sk-modal-actions">
              <button className="sk-btn" onClick={() => saveStats(emptyStats())}>
                Reset stats
              </button>
              <button className="sk-btn primary" onClick={() => setShowStats(false)}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {showSettings && (
        <div className="sk-modal-back" onClick={() => setShowSettings(false)}>
          <div className="sk-modal" onClick={(e) => e.stopPropagation()}>
            <h2>Settings</h2>
            {[
              ["autoCheck", "Show wrong entries", "Wrong digits are marked in red as you play"],
              ["highlightSame", "Highlight matching digits", "All copies of the selected digit glow"],
              ["highlightPeers", "Highlight row, column and box", "Shade the cells the selection touches"],
              ["autoCleanNotes", "Tidy notes automatically", "Placing a digit removes it from nearby notes"],
            ].map(([key, label, desc]) => (
              <label key={key} className="sk-toggle">
                <input
                  type="checkbox"
                  checked={settings[key]}
                  onChange={(e) =>
                    setSettings((s) => ({ ...s, [key]: e.target.checked }))
                  }
                />
                <span>
                  <strong>{label}</strong>
                  <em>{desc}</em>
                </span>
              </label>
            ))}
            <div className="sk-modal-actions">
              <button className="sk-btn primary" onClick={() => setShowSettings(false)}>
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ---------- styles ---------- */

const CSS = `
@import url('https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,400;9..144,600;9..144,700&family=Inter:wght@400;500;600&display=swap');

.sk-root {
  --bg: #10141f;
  --panel: #181e2e;
  --cell: #141927;
  --cell-alt: #171d2e;
  --line: #2a3247;
  --line-strong: #4a5475;
  --paper: #e9e4d6;
  --gold: #e8b44c;
  --gold-dim: rgba(232,180,76,0.16);
  --blue: #8fb8e8;
  --err: #e0584e;
  --muted: #8e97b3;
  min-height: 100vh;
  background:
    radial-gradient(1200px 600px at 50% -10%, #1a2238 0%, var(--bg) 60%);
  color: var(--paper);
  font-family: 'Inter', system-ui, sans-serif;
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 20px 14px 36px;
  box-sizing: border-box;
}
.sk-loading {
  min-height: 100vh; display: grid; place-items: center;
  background: #10141f; color: #8e97b3; font-family: 'Inter', sans-serif;
}

.sk-header {
  width: min(560px, 100%);
  display: flex; align-items: flex-end; justify-content: space-between;
  gap: 12px; flex-wrap: wrap; margin-bottom: 14px;
}
.sk-brand h1 {
  font-family: 'Fraunces', serif;
  font-weight: 700; font-size: 2rem; margin: 0; line-height: 1;
  letter-spacing: 0.01em;
}
.sk-sub {
  display: block; color: var(--gold); font-size: 0.72rem;
  letter-spacing: 0.28em; text-transform: uppercase; margin-top: 5px;
}
.sk-diffs { display: flex; gap: 6px; flex-wrap: wrap; }
.sk-diff {
  background: transparent; color: var(--muted);
  border: 1px solid var(--line); border-radius: 999px;
  padding: 6px 13px; font: 500 0.8rem 'Inter', sans-serif;
  cursor: pointer; transition: all .18s ease;
}
.sk-diff:hover { color: var(--paper); border-color: var(--line-strong); }
.sk-diff.on {
  color: #10141f; background: var(--gold); border-color: var(--gold);
  font-weight: 600;
}

.sk-statusbar {
  width: min(560px, 100%);
  display: flex; align-items: center; gap: 18px;
  background: var(--panel); border: 1px solid var(--line);
  border-radius: 12px; padding: 9px 16px; margin-bottom: 14px;
}
.sk-status { display: flex; flex-direction: column; }
.sk-status .lbl, .sk-modal-grid .lbl {
  font-size: 0.62rem; text-transform: uppercase; letter-spacing: 0.16em;
  color: var(--muted);
}
.sk-status .val, .sk-modal-grid .val {
  font-family: 'Fraunces', serif; font-size: 1.15rem; font-weight: 600;
  font-variant-numeric: tabular-nums;
}
.sk-status .val.bad { color: var(--err); }
.sk-icon-btn {
  margin-left: auto; background: transparent; color: var(--paper);
  border: 1px solid var(--line); border-radius: 8px; padding: 7px 12px;
  font: 500 0.78rem 'Inter', sans-serif; cursor: pointer;
  transition: border-color .18s ease;
}
.sk-icon-btn:hover { border-color: var(--gold); }

.sk-boardwrap { width: min(560px, 100%); }
.sk-board {
  position: relative;
  display: grid; grid-template-columns: repeat(9, 1fr);
  width: 100%; aspect-ratio: 1;
  border: 2px solid var(--line-strong); border-radius: 10px;
  overflow: hidden; background: var(--cell);
  box-shadow: 0 18px 50px rgba(0,0,0,0.45);
}
.sk-board.won { animation: sk-glow 1.2s ease; }
@keyframes sk-glow {
  0% { box-shadow: 0 0 0 rgba(232,180,76,0); }
  40% { box-shadow: 0 0 60px rgba(232,180,76,0.45); }
  100% { box-shadow: 0 18px 50px rgba(0,0,0,0.45); }
}
.sk-cell {
  position: relative; border: 0; margin: 0; padding: 0;
  background: var(--cell); cursor: pointer;
  border-right: 1px solid var(--line); border-bottom: 1px solid var(--line);
  display: grid; place-items: center;
  transition: background .12s ease;
  -webkit-tap-highlight-color: transparent;
}
.sk-cell.alt { background: var(--cell-alt); }
.sk-cell.bt { border-top: 2px solid var(--line-strong); }
.sk-cell.bl { border-left: 2px solid var(--line-strong); }
.sk-cell.bb { border-bottom: 0; }
.sk-cell.br { border-right: 0; }
.sk-cell.peer { background: rgba(255,255,255,0.05); }
.sk-cell.same { background: rgba(143,184,232,0.16); }
.sk-cell.sel {
  background: var(--gold-dim);
  box-shadow: inset 0 0 0 2px var(--gold);
}
.sk-cell:focus-visible { outline: 2px solid var(--gold); outline-offset: -2px; }
.sk-cell .digit {
  font-family: 'Fraunces', serif; font-size: clamp(1.1rem, 4.4vw, 1.7rem);
  line-height: 1; animation: sk-pop .15s ease;
}
@keyframes sk-pop { from { transform: scale(0.6); } to { transform: scale(1); } }
.sk-cell.given .digit { color: var(--paper); font-weight: 600; }
.sk-cell.user .digit { color: var(--blue); font-weight: 400; }
.sk-cell.err .digit { color: var(--err); }
.sk-cell.err { background: rgba(224,88,78,0.12); }
.sk-cell .notes {
  display: grid; grid-template-columns: repeat(3, 1fr);
  width: 86%; height: 86%;
}
.sk-cell .notes i {
  font-style: normal; font-size: clamp(0.42rem, 1.7vw, 0.62rem);
  color: var(--muted); display: grid; place-items: center; line-height: 1;
}

.sk-veil {
  position: absolute; inset: 0; backdrop-filter: blur(7px);
  background: rgba(16,20,31,0.72);
  display: grid; place-items: center; align-content: center; gap: 14px;
}
.sk-veil p {
  font-family: 'Fraunces', serif; font-size: 1.6rem; margin: 0;
  letter-spacing: 0.04em;
}

.sk-tools {
  width: min(560px, 100%);
  display: flex; gap: 8px; margin-top: 14px; flex-wrap: wrap;
}
.sk-btn {
  flex: 1; min-width: 88px;
  background: var(--panel); color: var(--paper);
  border: 1px solid var(--line); border-radius: 10px;
  padding: 10px 8px; font: 500 0.8rem 'Inter', sans-serif;
  cursor: pointer; transition: all .15s ease; white-space: nowrap;
}
.sk-btn:hover:not(:disabled) { border-color: var(--gold); }
.sk-btn:disabled { opacity: 0.35; cursor: default; }
.sk-btn.active {
  background: var(--gold-dim); border-color: var(--gold); color: var(--gold);
}
.sk-btn.primary {
  background: var(--gold); color: #10141f; border-color: var(--gold);
  font-weight: 600;
}
.sk-btn.primary:hover { filter: brightness(1.07); }

.sk-pad {
  width: min(560px, 100%);
  display: grid; grid-template-columns: repeat(9, 1fr);
  gap: 6px; margin-top: 10px;
}
.sk-key {
  background: var(--panel); border: 1px solid var(--line);
  border-radius: 10px; cursor: pointer; padding: 8px 0 6px;
  display: flex; flex-direction: column; align-items: center; gap: 2px;
  transition: all .15s ease;
}
.sk-key:hover:not(:disabled) { border-color: var(--gold); transform: translateY(-1px); }
.sk-key:disabled { opacity: 0.3; cursor: default; }
.sk-key .kd {
  font-family: 'Fraunces', serif; font-size: 1.25rem; color: var(--paper);
  line-height: 1;
}
.sk-key .kc { font-size: 0.6rem; color: var(--muted); }

.sk-footer {
  width: min(560px, 100%);
  display: flex; gap: 18px; justify-content: center;
  margin-top: 16px; flex-wrap: wrap;
}
.sk-link {
  background: none; border: none; color: var(--muted);
  font: 500 0.78rem 'Inter', sans-serif; cursor: pointer;
  border-bottom: 1px solid transparent; padding: 2px 0;
  transition: color .15s ease;
}
.sk-link:hover { color: var(--gold); border-bottom-color: var(--gold); }

.sk-hintline {
  color: var(--muted); font-size: 0.68rem; margin-top: 14px;
  text-align: center; opacity: 0.8;
}

.sk-modal-back {
  position: fixed; inset: 0; background: rgba(8,10,17,0.7);
  backdrop-filter: blur(4px); display: grid; place-items: center;
  z-index: 50; padding: 16px;
}
.sk-modal {
  background: var(--panel); border: 1px solid var(--line);
  border-radius: 16px; padding: 26px 26px 22px;
  width: min(380px, 100%); box-shadow: 0 30px 80px rgba(0,0,0,0.6);
  animation: sk-rise .22s ease;
}
@keyframes sk-rise { from { transform: translateY(14px); opacity: 0; } }
.sk-modal h2 {
  font-family: 'Fraunces', serif; margin: 0 0 4px; font-size: 1.5rem;
}
.sk-modal-sub { color: var(--muted); margin: 0 0 16px; font-size: 0.85rem; }
.sk-modal-grid {
  display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px;
  margin-bottom: 14px;
}
.sk-modal-grid > div {
  background: var(--cell); border: 1px solid var(--line);
  border-radius: 10px; padding: 10px; display: flex;
  flex-direction: column; gap: 3px;
}
.sk-record {
  color: var(--gold); font-size: 0.85rem; font-weight: 600;
  margin: 0 0 12px;
}
.sk-modal-actions { display: flex; gap: 8px; margin-top: 14px; }
.sk-modal-actions .sk-btn { flex: 1; }

.sk-table { width: 100%; border-collapse: collapse; font-size: 0.85rem; }
.sk-table th {
  text-align: left; color: var(--muted); font-weight: 500;
  font-size: 0.68rem; text-transform: uppercase; letter-spacing: 0.12em;
  padding: 6px 4px; border-bottom: 1px solid var(--line);
}
.sk-table td {
  padding: 9px 4px; border-bottom: 1px solid var(--line);
  font-variant-numeric: tabular-nums;
}
.sk-table td:first-child { font-family: 'Fraunces', serif; }

.sk-toggle {
  display: flex; gap: 12px; align-items: flex-start;
  padding: 10px 0; cursor: pointer;
  border-bottom: 1px solid var(--line);
}
.sk-toggle:last-of-type { border-bottom: 0; }
.sk-toggle input { margin-top: 3px; accent-color: var(--gold); }
.sk-toggle strong { display: block; font-size: 0.87rem; font-weight: 600; }
.sk-toggle em {
  display: block; font-style: normal; color: var(--muted);
  font-size: 0.75rem; margin-top: 2px;
}

@media (prefers-reduced-motion: reduce) {
  .sk-root *, .sk-board.won { animation: none !important; transition: none !important; }
}
@media (max-width: 430px) {
  .sk-brand h1 { font-size: 1.6rem; }
  .sk-btn { min-width: 0; font-size: 0.72rem; padding: 9px 4px; }
  .sk-statusbar { gap: 12px; }
}
`;
