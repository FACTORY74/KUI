"""Time-bounded chess search. All scores are from the side to move's perspective."""

import random
import time

import chess


# Maximum depth in half-moves, extra tactical plies, seconds per reply.
LEVELS = {
    "Beginner": (1, 0, 0.0),
    "Casual":   (2, 0, 0.20),
    "Club":     (3, 3, 0.75),
    "Strong":   (6, 5, 2.00),
}
# Practice targets only. These have not been calibrated against rated players.
RATINGS = {"Beginner": 500, "Casual": 900, "Club": 1200, "Strong": 1500}
STEP    = 50
DEFAULT = RATINGS["Club"]
MATE    = 100_000
VALUE   = (0, 100, 320, 330, 500, 900, 20_000)


def rating_for(value):
    if isinstance(value, str):
        if value in RATINGS:
            return RATINGS[value]
        if value.isdecimal() and len(value) <= 4:
            value = int(value)
    if type(value) is not int or value not in range(min(RATINGS.values()), max(RATINGS.values()) + 1, STEP):
        raise ValueError("Choose a computer strength from 500 to 1500 in steps of 50.")
    return value


def level_for(rating):
    # At 1250, for example, one move in six uses Strong instead of Club on average.
    lower = None
    for level, target in RATINGS.items():
        if rating == target:
            return level
        if rating < target and lower is not None:
            start = RATINGS[lower]
            return level if random.randrange(target - start) < rating - start else lower
        lower = level
    raise ValueError("Computer rating outside supported range.")


def captured_value(board, move):
    if board.is_en_passant(move):
        return VALUE[chess.PAWN]
    return VALUE[board.piece_type_at(move.to_square) or 0]


def beginner_score(board, move):
    score = captured_value(board, move) + VALUE[move.promotion or 0]
    board.push(move)
    try:
        if board.is_checkmate():
            score += MATE
        elif board.is_check():
            score += 25
        return score, move.uci()
    finally:
        board.pop()


def square_bonus(piece, square, endgame):
    # Rank is relative to the player's home rank. Prefer central minor pieces,
    # advanced pawns, a sheltered king early and an active king in the endgame.
    file = chess.square_file(square)
    rank = chess.square_rank(square)
    centre = 14 - abs(2 * file - 7) - abs(2 * rank - 7)
    if piece == chess.PAWN:
        return 6 * rank + (15 if file in (3, 4) and rank in (3, 4) else 0) + rank ** 2
    if piece == chess.KNIGHT:
        return 5 * centre
    if piece == chess.BISHOP:
        return 3 * centre
    if piece == chess.ROOK:
        return 20 if rank == 6 else 0
    if piece == chess.KING:
        if endgame:
            return 4 * centre
        return 35 if rank == 0 and file in (2, 6) else -5 * centre
    return centre


def evaluate(board):
    endgame = not board.queens and chess.popcount(board.rooks | board.bishops | board.knights) <= 4
    score = 0
    for colour in (chess.WHITE, chess.BLACK):
        occupied = board.occupied_co[colour]
        total = 25 if chess.popcount(board.bishops & occupied) >= 2 else 0
        for square in chess.scan_forward(occupied):
            piece = board.piece_type_at(square)
            relative = square if colour == chess.WHITE else chess.square_mirror(square)
            total += VALUE[piece] + square_bonus(piece, relative, endgame)
        score += total if board.turn == colour else -total
    return score


def search(board, depth, extra, alpha, beta, ply, deadline, preferred=None):
    if time.monotonic() >= deadline:
        raise TimeoutError
    in_check = board.is_check()
    if not any(board.generate_legal_moves()):
        return (-MATE + ply if in_check else 0), None
    if board.is_insufficient_material() or board.is_fifty_moves() or board.is_repetition(3):
        return 0, None

    best, choice = -MATE, None
    if depth <= 0:
        if not extra:
            return evaluate(board), None
        extra -= 1
        if not in_check:
            # Decline a bad exchange. In check, every legal escape must be considered.
            best = evaluate(board)
            if best >= beta:
                return best, None
            alpha = max(alpha, best)

    def priority(move):
        gain = captured_value(board, move) + VALUE[move.promotion or 0]
        cost = VALUE[board.piece_type_at(move.from_square)] if gain else 0
        return move == preferred, gain * 100 - cost

    moves = board.generate_legal_moves()
    if depth <= 0 and not in_check:
        moves = (move for move in moves if move.promotion or board.is_capture(move))
    for move in sorted(moves, key=priority, reverse=True):
        board.push(move)
        try:
            reply, _ = search(board, depth - 1, extra, -beta, -alpha, ply + 1, deadline)
        finally:
            board.pop()
        if -reply > best:
            best, choice = -reply, move
        alpha = max(alpha, best)
        if alpha >= beta:
            break
    return best, choice


def choose_move(board, level):
    depth, extra, seconds = LEVELS[level]
    if level == "Beginner":
        return max(board.legal_moves, key=lambda move: beginner_score(board, move))

    deadline = time.monotonic() + seconds
    best = next(iter(board.legal_moves))
    for limit in range(1, depth + 1):
        try:
            score, move = search(board, limit, extra, -MATE, MATE, 0, deadline, best)
        except TimeoutError:
            break  # Keep the best move from the last complete depth.
        if move is not None:
            best = move
        if score >= MATE - limit:
            break
    return best
