import pytest

from app.integrations.openai import _coerce_confidence, _coerce_result_count


@pytest.mark.parametrize(
    ("value", "expected"),
    [
        (0, 0),
        (5, 5),
        (7.0, 7),
        ("12", 12),
    ],
)
def test_coerce_result_count_accepts_valid_values(value, expected):
    assert _coerce_result_count(value) == expected


@pytest.mark.parametrize("value", [-1, -3.0, "abc", "3.5", None, True])
def test_coerce_result_count_rejects_invalid_values(value):
    with pytest.raises(ValueError):
        _coerce_result_count(value)


def test_coerce_confidence_handles_supported_values():
    assert _coerce_confidence(0.5) == 0.5
    assert _coerce_confidence("0.81234") == 0.8123
    assert _coerce_confidence(None) is None
    assert _coerce_confidence("invalid") is None
    assert _coerce_confidence(3) is None
