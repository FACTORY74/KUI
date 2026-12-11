import unittest

from examples.chess import chess as chess_example
from kui_service.contract import event_allowed, validate_app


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


if __name__ == "__main__":
    unittest.main()
