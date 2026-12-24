import unittest
from unittest.mock import patch

import chess
from examples.chess import chess as chess_example
from examples.chess import opponent
from kui_service.contract import controls, event_allowed, extension_controls, validate_app


class ChessExampleTests(unittest.TestCase):
    def setUp(self):
        self.game = chess_example.ChessGame(minutes=5)

    def test_definition_registers_the_graphic_controls(self):
        definition = chess_example.load_definition(self.game)
        definition["callbackUrl"] = "http://127.0.0.1:4176/events"
        validate_app(definition)
        self.assertTrue(event_allowed(definition, {
            "pageId": "game", "controlId": "board", "action": "chess.move"
        }))

    def test_legal_moves_update_position_and_turn(self):
        self.assertTrue(self.game.move("e2", "e4").startswith("e4; computer played "))
        model = self.game.model()["chess"]
        self.assertEqual(model["position"]["e4"], "wp")
        self.assertNotIn("e2", model["position"])
        self.assertEqual(model["turn"], "white")
        self.assertTrue(model["lastMove"]["computer"])
        self.assertEqual(model["lastMove"]["piece"][0], "b")
        with self.assertRaisesRegex(ValueError, "legal"):
            self.game.move("e4", "e6")

    def test_new_game_uses_requested_clock_length(self):
        result = chess_example.handle_event({"action": "chess.new", "values": {"minutes": 12}}, self.game)
        self.assertEqual(result["model"]["chess"]["clock"]["white"], 12 * 60)
        self.assertEqual(result["model"]["chess"]["position"]["d1"], "wq")
        self.assertIn("e4", result["model"]["chess"]["legalMoves"]["e2"])

    def test_strength_selection_and_reset(self):
        definition = chess_example.load_definition(self.game)
        nodes = controls(definition["pages"][0], extension_controls(definition))
        strength = next(node for node in nodes if node.get("name") == "strength")
        self.assertEqual((strength["min"], strength["max"], strength["step"]), (500, 1500, 50))
        self.assertEqual(definition["model"]["chess"]["strength"], 1200)
        self.assertEqual(definition["model"]["chess"]["opponentLabel"], "Club ~1200 Elo")
        chess_example.handle_event({
            "action": "chess.new", "values": {"strength": "950", "playAsWhite": False}
        }, self.game)
        result = chess_example.handle_event({"action": "chess.reset"}, self.game)
        self.assertEqual(result["model"]["chess"]["strength"], 950)
        self.assertEqual(self.game.board.turn, chess.BLACK)
        for invalid in ("Unknown", 450, "1550", 925, 950.5):
            with self.assertRaisesRegex(ValueError, "strength"):
                self.game.new_game(5, chess.WHITE, invalid)
        self.assertEqual(self.game.strength, 950)

    def test_rating_steps_progress_between_the_named_levels(self):
        self.assertEqual(set(opponent.RATINGS), set(opponent.LEVELS))
        for name, rating in opponent.RATINGS.items():
            self.assertEqual(opponent.rating_for(name), rating)
            self.assertEqual(opponent.level_for(rating), name)
        levels = list(opponent.RATINGS.items())
        for (lower, start), (upper, end) in zip(levels, levels[1:]):
            for rating in range(start + 50, end, 50):
                with patch.object(opponent.random, "randrange", side_effect=[rating - start - 1, rating - start]):
                    self.assertEqual(opponent.level_for(rating), upper)
                    self.assertEqual(opponent.level_for(rating), lower)

    def test_search_avoids_losing_the_queen_for_a_defended_rook(self):
        board = chess.Board("3q2k1/8/8/8/8/8/3R4/3K4 b - - 0 1")
        trap  = chess.Move.from_uci("d8d2")
        self.assertEqual(opponent.choose_move(board, "Beginner"), trap)
        for level in ("Casual", "Club"):
            self.assertNotEqual(opponent.choose_move(board, level), trap)
        self.assertFalse(board.move_stack)

    def test_club_finds_mate_in_two(self):
        board = chess.Board("7k/8/5K2/8/8/8/8/3Q4 w - - 0 1")
        board.push(opponent.choose_move(board, "Club"))
        self.assertFalse(board.is_game_over())
        for reply in list(board.legal_moves):
            board.push(reply)
            board.push(opponent.choose_move(board, "Club"))
            self.assertTrue(board.is_checkmate())
            board.pop()
            board.pop()

    def test_timeout_inside_search_restores_live_position(self):
        board = self.game.board
        start = board.fen()
        with patch.object(opponent.time, "monotonic", side_effect=[0, 0, 3]):
            move = opponent.choose_move(board, "Strong")
        self.assertEqual(board.fen(), start)
        self.assertFalse(board.move_stack)
        self.assertIn(move, board.legal_moves)

    def test_computer_search_uses_its_own_clock(self):
        self.game.board.push_san("e4")
        self.game.remaining[chess.BLACK] = 1
        self.game.started_at = 10
        with patch.object(opponent, "choose_move", return_value=chess.Move.from_uci("e7e5")), \
             patch.object(chess_example.time, "monotonic", return_value=11.5):
            self.assertIsNone(self.game.play_computer_turn())
            model = self.game.model()["chess"]
        self.assertEqual(model["status"], "White wins on time")
        self.assertIsNone(model["clock"]["active"])
        self.assertEqual(model["clock"]["white"], 300)
        self.assertEqual(model["history"], "e4")


if __name__ == "__main__":
    unittest.main()
