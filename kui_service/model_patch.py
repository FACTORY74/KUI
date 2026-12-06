"""JSON Merge Patch support for efficient application model updates."""

import copy


def apply_model_patch(model, patch):
    """Apply an RFC 7396-style patch without mutating the registered model."""
    if not isinstance(model, dict) or not isinstance(patch, dict):
        raise ValueError("Model patches must be JSON objects.")
    result = copy.deepcopy(model)
    for key, value in patch.items():
        if value is None:
            result.pop(key, None)
        elif isinstance(value, dict) and isinstance(result.get(key), dict):
            result[key] = apply_model_patch(result[key], value)
        else:
            result[key] = copy.deepcopy(value)
    return result
