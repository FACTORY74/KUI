import unittest

from kui_service.contract import validate_app


class InputContractTests(unittest.TestCase):
    def definition(self, node):
        return {
            "schemaVersion": 1, "name": "Test", "callbackUrl": "http://127.0.0.1:9999/events",
            "actions": [], "model": {"resources": {}},
            "pages": [{"type": "page", "id": "home", "children": [node]}],
        }

    def test_native_number_inputs_are_rejected(self):
        for node in (
            {"type": "textField", "id": "number", "label": "Number", "inputType": "number"},
            {"type": "form", "id": "form", "fields": [{"id": "number", "name": "number", "label": "Number", "inputType": "number"}]},
            {"type": "fieldRow", "id": "row", "fields": [{"id": "number", "name": "number", "label": "Number", "type": "number"}]},
        ):
            with self.subTest(node=node), self.assertRaisesRegex(ValueError, "numberStepper"):
                validate_app(self.definition(node))

    def test_standard_number_stepper_is_accepted(self):
        node = {"type": "form", "id": "form", "fields": [
            {"id": "number", "name": "number", "label": "Number", "control": "numberStepper", "value": 5},
        ]}
        validate_app(self.definition(node))


if __name__ == "__main__":
    unittest.main()
