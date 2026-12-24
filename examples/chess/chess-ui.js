import { element } from "../../src/controls/dom.js";

const files = ["a", "b", "c", "d", "e", "f", "g", "h"];
const ranks = [8, 7, 6, 5, 4, 3, 2, 1];
const pieceNames      = { b: "bishop", k: "king", n: "knight", p: "pawn", q: "queen", r: "rook" };
const states          = new WeakMap();
const animationStates = new Map();

export const stylesheet = "/examples/chess/chess-ui.css";
export const workspaceClass = "kui-chess-extension";

export const controls = Object.freeze({
  chessBoard: {
    properties: ["label", "position", "turn", "humanSide", "lastMove", "history", "legalMoves", "onMove", "pieceAssets", "disabled"],
    render:     renderChessBoard,
    validate:   validateChessBoard
  },
  chessClock: {
    properties: ["label", "clock"],
    render:     renderChessClock,
    validate:   validateChessClock
  }
});

function validateChessBoard(node, path, { actionNames, errors }) {
  if (typeof node.label !== "string" || !node.label.trim()) errors.push(`${path}.label must be text.`);
  if (typeof node.onMove !== "string" || !actionNames.has(node.onMove)) errors.push(`${path}.onMove must name an action.`);
  if (typeof node.pieceAssets !== "string" || !/^\/examples\/[a-z0-9-]+\/assets$/i.test(node.pieceAssets)) {
    errors.push(`${path}.pieceAssets must identify this example's asset directory.`);
  }
  if (node.disabled !== undefined && typeof node.disabled !== "boolean") errors.push(`${path}.disabled must be a boolean.`);
}

function validateChessClock(node, path, { errors }) {
  if (typeof node.label !== "string" || !node.label.trim()) errors.push(`${path}.label must be text.`);
}

function playerStrip(colour, humanSide, moves, assets, opponentLabel) {
  const strip  = element("div", "kui-chess-player kui-chess-player--" + colour);
  const avatar = element("img", "kui-chess-player__avatar");
  const name   = element("div", "kui-chess-player__name", colour === humanSide ? "You" : "Computer");
  const side   = colour === "white" ? 0 : 1;
  const index  = moves.length - (moves.length % 2 === side ? 2 : 1);
  avatar.src = pieceAssetUrl(assets, colour[0] + "n");
  avatar.alt = "";
  const detail = colour !== humanSide && opponentLabel ? `${colour} · ${opponentLabel}` : colour;
  name.append(element("span", "kui-chess-player__side", detail));
  strip.append(avatar, name);
  if (index >= 0) {
    const number = Math.floor(index / 2) + 1;
    strip.append(element("span", "kui-chess-player__number", number + (side ? "..." : ".")),
                 element("strong", "kui-chess-player__move", moves[index]));
  }
  return strip;
}

function renderMoveLog(moves, humanSide, opponentLabel, registerCleanup) {
  const log      = element("section", "kui-chess-log");
  const header   = element("header", "kui-chess-log__header");
  const copy     = element("button", "kui-button", "Copy moves");
  const scroll   = element("div", "kui-chess-log__scroll");
  const table    = element("table");
  const headings = table.createTHead().insertRow();
  const body     = table.createTBody();
  const lines    = [];
  log.setAttribute("aria-label", "Move log");
  copy.type = "button";
  copy.disabled = !moves.length;
  header.append(element("h2", "", "Move log"), copy);
  scroll.tabIndex = 0;
  table.setAttribute("aria-label", "Moves in standard algebraic notation");
  for (const label of ["#", "White", "Black"]) {
    const heading = element("th", "", label);
    heading.scope = "col";
    if (label !== "#") {
      const human = label.toLowerCase() === humanSide;
      heading.append(element("span", "", human ? "You" : "Computer"));
    }
    headings.append(heading);
  }
  for (let i = 0; i < moves.length; i += 2) {
    const row    = body.insertRow();
    const number = String(i / 2 + 1) + ".";
    const index  = element("th", "", number);
    index.scope = "row";
    row.append(index);
    for (const ply of [i, i + 1]) {
      const cell = row.insertCell();
      cell.textContent = moves[ply] ?? "";
      if (ply === moves.length - 1) cell.setAttribute("aria-current", "true");
    }
    lines.push([number, ...moves.slice(i, i + 2)].join(" "));
  }
  if (!moves.length) {
    const empty = body.insertRow().insertCell();
    empty.colSpan = 3;
    empty.textContent = "No moves yet";
  }
  scroll.append(table);
  log.append(header, scroll);

  const frame = requestAnimationFrame(() => { scroll.scrollTop = scroll.scrollHeight; });
  let timer;
  copy.addEventListener("click", async () => {
    const computer = opponentLabel ? "Computer (" + opponentLabel + ")" : "Computer";
    const white    = humanSide === "white" ? "You" : computer;
    const black    = humanSide === "black" ? "You" : computer;
    try {
      await navigator.clipboard.writeText(`White: ${white}\nBlack: ${black}\n\n${lines.join("\n")}`);
      copy.textContent = "Copied";
    } catch {
      const selection = window.getSelection();
      selection.selectAllChildren(table);
      copy.textContent = "Press Ctrl+C";
    }
    clearTimeout(timer);
    timer = setTimeout(() => { copy.textContent = "Copy moves"; }, 2500);
  });
  registerCleanup(() => {
    cancelAnimationFrame(frame);
    clearTimeout(timer);
  });
  return log;
}

function renderChessBoard(node, { invokeAction, resolveValue, registerCleanup }) {
    const position = resolveValue(node.position);
    const humanSide = resolveValue(node.humanSide);
    const turn = resolveValue(node.turn);
    const lastMove = resolveValue(node.lastMove);
    const history  = resolveValue(node.history);
    const moves    = history && history !== "No moves yet" ? history.split(" ") : [];
    const legalMoves = resolveValue(node.legalMoves) ?? {};
    const disabled = Boolean(resolveValue(node.disabled)) || (humanSide && turn !== humanSide);
    const previousMoveId = animationStates.get(node.id);
    const animateComputerMove = Boolean(
      lastMove?.computer && previousMoveId !== undefined && previousMoveId !== lastMove.id,
    );
    animationStates.set(node.id, lastMove?.id ?? null);
    const board = element("section", "kui-chess-board");
    board.setAttribute("aria-label", node.label);
    const grid = element("div", "kui-chess-board__grid");
    grid.setAttribute("role", "grid");
    grid.setAttribute("aria-label", `${node.label}; ${turn ?? "white"} to move`);
    const state = states.get(node) ?? { selected: null };
    states.set(node, state);

    const move = async (from, to) => {
      if (grid.inert) return;
      state.selected = null;
      const computer = board.querySelector(humanSide === "white"
        ? ".kui-chess-player--black .kui-chess-player__side"
        : ".kui-chess-player--white .kui-chess-player__side");
      const side = computer.textContent;
      grid.inert = true;
      grid.setAttribute("aria-busy", "true");
      computer.textContent = "Thinking…";
      try {
        await invokeAction({ action: node.onMove, id: node.id }, { from, to });
      } finally {
        grid.inert = false;
        grid.removeAttribute("aria-busy");
        computer.textContent = side;
      }
    };

    const squares = new Map();
    for (const rank of ranks) {
      for (const file of files) {
        const square = `${file}${rank}`;
        const piece = position?.[square];
        const isAnimationDestination = animateComputerMove && square === lastMove.to;
        const squareButton = element("button", "kui-chess-board__square");
        squareButton.type = "button";
        squareButton.disabled = disabled;
        squareButton.draggable = false;
        squareButton.classList.toggle("is-dark", (files.indexOf(file) + rank) % 2 === 1);
        squareButton.classList.toggle("is-last-move", square === lastMove?.from || square === lastMove?.to);
        squareButton.classList.toggle("is-selected", state.selected === square);
        squareButton.dataset.square = square;
        squareButton.setAttribute("role", "gridcell");
        squareButton.setAttribute("aria-label", squareLabel(square, piece));
        squares.set(square, squareButton);
        if (file === "a") squareButton.append(element("span", "kui-chess-board__rank", String(rank)));
        if (rank === 1) squareButton.append(element("span", "kui-chess-board__file", file));
        if (piece && !isAnimationDestination) {
          const image = document.createElement("img");
          image.className = "kui-chess-board__piece";
          image.src = pieceAssetUrl(node.pieceAssets, piece);
          image.alt = "";
          image.draggable = false;
          if (!disabled && legalMoves[square]?.length) enablePieceDrag(image, square, board, state, move);
          squareButton.append(image);
        }
        squareButton.addEventListener("click", () => {
          if (state.ignoreClick) {
            state.ignoreClick = false;
            return;
          }
          if (state.selected && state.selected !== square && legalMoves[square]?.length) {
            state.selected = square;
          } else if (state.selected && state.selected !== square && legalMoves[state.selected]?.includes(square)) {
            move(state.selected, square);
          } else state.selected = legalMoves[square]?.length ? square : null;
          grid.querySelectorAll(".is-selected").forEach((item) => item.classList.remove("is-selected"));
          if (state.selected === square) squareButton.classList.add("is-selected");
        });
        grid.append(squareButton);
      }
    }
    const opponentLabel = resolveValue("$chess.opponentLabel");
    board.append(playerStrip("black", humanSide, moves, node.pieceAssets, opponentLabel), grid,
                 playerStrip("white", humanSide, moves, node.pieceAssets, opponentLabel));
    if (animateComputerMove) {
      animateMove(grid, squares.get(lastMove.to), node.pieceAssets, lastMove, position?.[lastMove.to]);
    }
  const game = element("div", "kui-chess-game");
  game.append(board, renderMoveLog(moves, humanSide, opponentLabel, registerCleanup));
  return game;
}

function animateMove(grid, destination, pieceAssets, move, destinationPiece) {
  if (!destination || !destinationPiece) return;
  const fromFile = files.indexOf(move.from[0]);
  const fromRank = ranks.indexOf(Number(move.from[1]));
  const toFile = files.indexOf(move.to[0]);
  const toRank = ranks.indexOf(Number(move.to[1]));
  if ([fromFile, fromRank, toFile, toRank].includes(-1)) return;

  const movingPiece = document.createElement("img");
  movingPiece.className = "kui-chess-board__move-piece";
  movingPiece.src = pieceAssetUrl(pieceAssets, move.piece);
  movingPiece.alt = "";
  movingPiece.draggable = false;
  movingPiece.style.left = `${fromFile * 12.5}%`;
  movingPiece.style.top = `${fromRank * 12.5}%`;
  grid.append(movingPiece);

  window.requestAnimationFrame(() => {
    movingPiece.style.left = `${toFile * 12.5}%`;
    movingPiece.style.top = `${toRank * 12.5}%`;
  });
  window.setTimeout(() => {
    movingPiece.remove();
    const image = document.createElement("img");
    image.className = "kui-chess-board__piece";
    image.src = pieceAssetUrl(pieceAssets, destinationPiece);
    image.alt = "";
    image.draggable = false;
    destination.append(image);
  }, 1_000);
}

function pieceAssetUrl(pieceAssets, piece) {
  return `${pieceAssets}/${piece[0] === "w" ? "white" : "black"}_${pieceNames[piece[1]]}.svg`;
}

function enablePieceDrag(image, source, board, state, move) {
  image.addEventListener("pointerdown", (startEvent) => {
    if (startEvent.button !== 0) return;
    const startX = startEvent.clientX;
    const startY = startEvent.clientY;
    let dragging = false;
    let ghost = null;
    image.setPointerCapture(startEvent.pointerId);

    const moveGhost = (event) => {
      if (!dragging && Math.hypot(event.clientX - startX, event.clientY - startY) < 5) return;
      if (!dragging) {
        dragging = true;
        image.classList.add("is-dragging");
        ghost = image.cloneNode();
        ghost.className = "kui-chess-board__drag-piece";
        ghost.width = image.clientWidth;
        ghost.height = image.clientHeight;
        document.body.append(ghost);
      }
      event.preventDefault();
      ghost.style.left = `${event.clientX - image.clientWidth / 2}px`;
      ghost.style.top = `${event.clientY - image.clientHeight / 2}px`;
    };

    const finishDrag = (event) => {
      image.removeEventListener("pointermove", moveGhost);
      image.removeEventListener("pointerup", finishDrag);
      image.removeEventListener("pointercancel", finishDrag);
      if (image.hasPointerCapture(startEvent.pointerId)) image.releasePointerCapture(startEvent.pointerId);
      image.classList.remove("is-dragging");
      ghost?.remove();
      if (!dragging) return;
      state.ignoreClick = true;
      const destination = document.elementFromPoint(event.clientX, event.clientY)?.closest(".kui-chess-board__square");
      if (destination && board.contains(destination) && destination.dataset.square !== source) {
        move(source, destination.dataset.square);
      }
    };

    image.addEventListener("pointermove", moveGhost);
    image.addEventListener("pointerup", finishDrag);
    image.addEventListener("pointercancel", finishDrag);
  });
}

function renderChessClock(node, { resolveValue, registerCleanup }) {
  const clock = resolveValue(node.clock) ?? {};
  const clockElement = element("section", "kui-chess-clock");
  clockElement.setAttribute("aria-label", node.label);
  const white = clockRow("White", "white");
  const black = clockRow("Black", "black");
  clockElement.append(white.row, black.row);

  const draw = () => {
    const elapsed = clock.active && Number.isFinite(clock.startedAt) ? Math.max(0, Math.floor((Date.now() - clock.startedAt) / 1000)) : 0;
    white.value.textContent = formatTime(Math.max(0, Number(clock.white ?? 0) - (clock.active === "white" ? elapsed : 0)));
    black.value.textContent = formatTime(Math.max(0, Number(clock.black ?? 0) - (clock.active === "black" ? elapsed : 0)));
    white.row.classList.toggle("is-active", clock.active === "white");
    black.row.classList.toggle("is-active", clock.active === "black");
  };
  draw();
  const timer = window.setInterval(draw, 250);
  registerCleanup(() => window.clearInterval(timer));
  return clockElement;
}

function clockRow(label, colour) {
  const row = element("div", `kui-chess-clock__player kui-chess-clock__player--${colour}`);
  const value = element("output", "kui-chess-clock__time", "00:00");
  row.append(element("span", "kui-chess-clock__name", label), value);
  return { row, value };
}

function squareLabel(square, piece) {
  if (!piece) return square;
  const colour = piece[0] === "w" ? "white" : "black";
  return `${square}, ${colour} ${pieceNames[piece[1]]}`;
}

function formatTime(seconds) {
  const minutes = Math.floor(seconds / 60);
  return `${String(minutes).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
}
