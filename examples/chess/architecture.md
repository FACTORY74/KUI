# KUI Chess architecture

## Purpose

KUI Chess is a complete local example application for graphic rendering, accessible
drag/drop, and a host-owned interactive domain. It is deliberately a client of KUI,
not an alternate implementation of the shell or a reason to add chess rules to KUI.

## Boundaries

KUI owns only generic workspace services: declarative layout, data binding, named
actions, pointer events, extension loading, and local static assets. This example
declares two app-owned controls in `uiExtension`, then loads their renderer and styles
through `examples/chess/chess-ui-v2.js`. This entry point gives the board with move
history a separate module URL for tabs that already loaded the earlier board.
The renderer and styles live in `chess-ui.js` and `chess-ui.css`. The board owns
the chess coordinate system, piece names, asset mapping, drag/drop, click-to-move,
and computer-move animation. The clock owns its presentation and local countdown.

`examples/chess/chess.py` owns `python-chess`, legal move validation, SAN notation,
promotion to queen, the move stack, authoritative clock accounting, game reset, and
the application callback. The clock setup includes a `Play as White` switch; the
opponent plays the other colour. `python-chess` supplies legal moves for the built-in
lightweight opponent, which prioritises mate, captures, promotion and check. It is not
a full analysis engine. The example installs `python-chess` under its current package
name, `chess`. The KUI server remains dependency-free.

The game service also publishes legal destinations for the active human side. The
extension uses that view data to enable only legal source pieces and destinations;
the service still validates every submitted move authoritatively.

The example assets stay in `examples/chess/assets/`. The generic KUI development
server serves local example assets and extension modules; the Chess UI extension
accepts only its own example asset-directory shape, not arbitrary remote piece URLs.

## Event flow

```text
piece drag / square selection
        -> KUI chessBoard onMove
        -> POST /api/apps/chess/events
        -> chess.py + python-chess
        -> legal move, clock settlement, new model
        -> KUI rerenders board and clock
```

The full model response keeps this example easy to inspect. A production game should
return `modelPatch` for narrow updates, persist games separately, and use a server-side
clock or event stream for multiplayer play.

## Accessibility and limits

Squares are buttons in a labelled grid. A player can click a source square and then a
destination square, so dragging is never required. The initial implementation covers
standard legal moves through `python-chess`, auto-promotes pawns to queens, and reports
game outcomes. It is a local two-player example: it has no engine, persistence,
network opponent, or reconnect protocol.
