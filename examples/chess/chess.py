"""A local chess application demonstrating KUI graphics and drag/drop events.

Install its optional example dependency with:
    python -m pip install -r examples/chess/requirements.txt
"""

import argparse
import copy
import json
import threading
import time
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

if __name__ == "__main__":
    example_directory = Path(__file__).resolve().parent
    sys.path = [item for item in sys.path if Path(item or ".").resolve() != example_directory]

try:
    import chess
except ModuleNotFoundError as exc:
    raise SystemExit(
        "The chess package is not installed for this interpreter. Install it with "
        f'"{sys.executable}" -m pip install -r examples\\chess\\requirements.txt.'
    ) from exc


APP_ID = "chess"
DEFINITION = Path(__file__).with_name("chess.json")
PIECE_VALUE = {
    chess.PAWN:   100,
    chess.KNIGHT: 320,
    chess.BISHOP: 330,
    chess.ROOK:   500,
    chess.QUEEN:  900,
    chess.KING:   20_000,
}


class ChessGame:
    def __init__(self, minutes=5):
        self.lock        = threading.Lock()
        self.last_move   = None
        self.move_number = 0
        self.new_game(minutes, chess.WHITE)

    def new_game(self, minutes, human_side):
        minutes = max(1, min(60, int(minutes)))
        self.board = chess.Board()
        self.initial_seconds = minutes * 60
        self.remaining = {chess.WHITE: self.initial_seconds, chess.BLACK: self.initial_seconds}
        self.human_side = human_side
        self.computer_side = not human_side
        self.started_at = time.monotonic()
        self.last_move = None
        self.play_computer_turn()

    def settle_clock(self):
        if self.started_at is None or self.board.is_game_over():
            return
        active = self.board.turn
        elapsed = max(0, int(time.monotonic() - self.started_at))
        self.remaining[active] = max(0, self.remaining[active] - elapsed)
        self.started_at = time.monotonic()

    def model(self):
        self.settle_clock()
        position = {}
        for square, piece in self.board.piece_map().items():
            position[chess.square_name(square)] = ("w" if piece.color else "b") + piece.symbol().lower()
        outcome = self.board.outcome(claim_draw=True)
        if outcome:
            status = "Draw" if outcome.winner is None else f"{'White' if outcome.winner else 'Black'} wins"
        elif self.remaining[self.board.turn] == 0:
            status = f"{'Black' if self.board.turn else 'White'} wins on time"
        else:
            status = f"{'White' if self.board.turn else 'Black'} to move"
        legal_moves = {}
        if self.board.turn == self.human_side and not self.board.is_game_over():
            for move in self.board.legal_moves:
                source = chess.square_name(move.from_square)
                legal_moves.setdefault(source, set()).add(chess.square_name(move.to_square))
        return {
            "chess": {
                "position": position,
                "turn": "white" if self.board.turn else "black",
                "humanSide": "white" if self.human_side else "black",
                "lastMove": self.last_move,
                "legalMoves": {source: sorted(targets) for source, targets in legal_moves.items()},
                "status": status,
                "history": self._history(),
                "clock": {
                    "white": self.remaining[chess.WHITE],
                    "black": self.remaining[chess.BLACK],
                    "active": None if self.started_at is None or self.board.is_game_over() else ("white" if self.board.turn else "black"),
                    "startedAt": int(time.time() * 1000),
                },
            }
        }

    def _history(self):
        replay = chess.Board()
        history = []
        for move in self.board.move_stack:
            history.append(replay.san(move))
            replay.push(move)
        return " ".join(history) or "No moves yet"

    def move(self, source, target):
        if not isinstance(source, str) or not isinstance(target, str):
            raise ValueError("A move needs source and destination squares.")
        self.settle_clock()
        try:
            move = chess.Move.from_uci(f"{source}{target}")
        except ValueError as exc:
            raise ValueError("Squares must use chess notation, for example e2 and e4.") from exc
        piece = self.board.piece_at(move.from_square)
        if self.board.turn != self.human_side or not piece or piece.color != self.human_side:
            raise ValueError("Wait for the computer to move.")
        if piece and piece.piece_type == chess.PAWN and chess.square_rank(move.to_square) in {0, 7}:
            move.promotion = chess.QUEEN
        if move not in self.board.legal_moves:
            raise ValueError("That is not a legal move.")
        notation = self.board.san(move)
        self._record_move(move, piece, computer=False)
        self.board.push(move)
        self.started_at = time.monotonic()
        reply = self.play_computer_turn()
        return f"{notation}; computer played {reply}." if reply else notation

    def play_computer_turn(self):
        if self.board.turn != self.computer_side or self.board.is_game_over():
            return None
        choices = list(self.board.legal_moves)
        if not choices:
            return None
        move = max(choices, key=self.move_score)
        notation = self.board.san(move)
        self._record_move(move, self.board.piece_at(move.from_square), computer=True)
        self.board.push(move)
        self.started_at = time.monotonic()
        return notation

    def _record_move(self, move, piece, computer):
        self.move_number += 1
        self.last_move = {
            "id": self.move_number,
            "from": chess.square_name(move.from_square),
            "to": chess.square_name(move.to_square),
            "piece": ("w" if piece.color else "b") + piece.symbol().lower(),
            "computer": computer,
        }

    def move_score(self, move):
        captured = self.board.piece_at(move.to_square)
        if captured is None and self.board.is_en_passant(move):
            captured = chess.Piece(chess.PAWN, not self.board.turn)
        score = PIECE_VALUE.get(captured.piece_type, 0) if captured else 0
        score += PIECE_VALUE.get(move.promotion, 0)
        self.board.push(move)
        if self.board.is_checkmate():
            score += 100_000
        elif self.board.is_check():
            score += 25
        self.board.pop()
        return score, move.uci()

    def undo(self):
        if not self.board.move_stack:
            raise ValueError("There is no move to undo.")
        previous_move_was_computer = self.board.turn == self.human_side
        self.board.pop()
        if previous_move_was_computer and self.board.move_stack:
            self.board.pop()
        self.started_at = time.monotonic()
        self.last_move = None


def load_definition(game):
    with DEFINITION.open(encoding="utf-8") as file:
        definition = json.load(file)
    definition["model"] = game.model()
    return definition


def handle_event(event, game):
    with game.lock:
        action = event["action"]
        if action == "chess.move":
            notation = game.move(event.get("from"), event.get("to"))
            message = f"Played {notation}."
        elif action == "chess.new":
            human_side = chess.WHITE if event["values"].get("playAsWhite", True) else chess.BLACK
            game.new_game(event["values"].get("minutes", 5), human_side)
            message = f"New game ready. You play {'White' if human_side else 'Black'}."
        elif action == "chess.reset":
            game.new_game(game.initial_seconds // 60, game.human_side)
            message = "Board and clock reset."
        elif action == "chess.undo":
            game.undo()
            message = "Last move undone."
        else:
            raise ValueError("Unknown chess action.")
        return {"state": "success", "message": message, "model": game.model()}


class ChessHandler(BaseHTTPRequestHandler):
    def do_HEAD(self):
        if self.path != "/events":
            self.send_error(404)
            return
        self.send_response(200)
        self.send_header("Content-Length", "0")
        self.end_headers()

    def log_request(self, code="-", size="-"):
        if self.command != "HEAD":
            super().log_request(code, size)

    def do_POST(self):
        if self.path != "/events":
            self.send_error(404)
            return
        try:
            if self.headers.get_content_type() != "application/json":
                raise ValueError("Content-Type must be application/json.")
            length = int(self.headers.get("Content-Length", ""))
            if length < 1 or length > 8 * 1024 * 1024:
                raise ValueError("Invalid request length.")
            event = json.loads(self.rfile.read(length))
            if event.get("appId") != APP_ID:
                raise ValueError("Unexpected AppID.")
            result = handle_event(event, self.server.game)
            body = json.dumps(result).encode("utf-8")
        except (ValueError, KeyError, TypeError, json.JSONDecodeError) as exc:
            self.send_error(400, str(exc))
            return
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)


def create_server(port, game):
    server = ThreadingHTTPServer(("127.0.0.1", port), ChessHandler)
    server.game = game
    return server


def register(kui_url, server, definition):
    app = {**copy.deepcopy(definition), "callbackUrl": f"http://127.0.0.1:{server.server_port}/events"}
    request = Request(f"{kui_url.rstrip('/')}/api/apps/{APP_ID}", json.dumps(app).encode("utf-8"),
                      {"Content-Type": "application/json"}, method="PUT")
    with urlopen(request, timeout=10) as response:
        return json.load(response)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--kui-url", default="http://127.0.0.1:4173")
    parser.add_argument("--port", type=int, default=4176)
    parser.add_argument("--minutes", type=int, default=5)
    args = parser.parse_args()
    game = ChessGame(args.minutes)
    server = create_server(args.port, game)
    try:
        register(args.kui_url, server, load_definition(game))
        print(f"KUI Chess registered with {args.kui_url}; callback listening on 127.0.0.1:{server.server_port}.", flush=True)
        server.serve_forever()
    except HTTPError as exc:
        with exc:
            try:
                detail = json.load(exc).get("error", str(exc))
            except (json.JSONDecodeError, UnicodeDecodeError):
                detail = str(exc)
        raise SystemExit(
            f"Could not register chess with KUI: {detail}. "
            "Restart KUI after pulling the Chess control changes."
        ) from exc
    except URLError as exc:
        raise SystemExit(f"Could not register chess with KUI: {exc}") from exc
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
