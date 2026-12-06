import json

import pytest

from app.integrations.openai import _checked_count
from app.models.ai import AiCountRun, AiCountRunStatus
from app.services.ai_count_service import AiCountService


@pytest.mark.parametrize(("photos", "check", "clear", "expected"), [
    (["upper left", "upper middle", "upper right", "lower left"], 4, True, 4),
    (["left", "right"], 3, True, None),
    (["left", " Left "], 2, True, None),
    (["left", "right"], 2, False, None),
    (["left"], True, True, None),
    ([], 0, True, 0),
])
def test_count_requires_clear_distinct_objects_and_consistent_cross_check(photos, check, clear, expected):
    assert _checked_count(json.dumps({"object_locations": photos, "cross_check_count": check, "clear": clear})) == expected


@pytest.mark.parametrize("provider", ["opencv", "count_ml", "openai"])
def test_legacy_and_experimental_runs_cannot_change_stock(provider):
    run = AiCountRun(status=AiCountRunStatus.COMPLETED, result_count=33, grouped_result_json={"provider": provider})
    assert not AiCountService.serialize_run(run)["can_apply"]
