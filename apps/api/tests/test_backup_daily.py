import hashlib
import os
import subprocess
from pathlib import Path

import pytest


SCRIPT = Path(__file__).resolve().parents[3] / "infra/scripts/backup_daily.sh"
ARTIFACT = "2026/12/05/snapshot_20261205_010203_scheduled_aabbccdd.tar"
PAYLOAD = b"synthetic backup artifact"


@pytest.mark.parametrize("outcome", ["success", "failed-backup", "wrong-sha", "missing-destination"])
def test_daily_offhost_publishes_only_verified_artifacts(tmp_path, outcome):
    destination = tmp_path / "offhost"
    if outcome != "missing-destination":
        destination.mkdir()
    docker = tmp_path / "docker"
    docker.write_text(
        '#!/bin/sh\n'
        'case "$*" in\n'
        '  *backup_daily*)\n'
        '    if [ "$TEST_OUTCOME" = failed-backup ]; then exit 7; fi\n'
        '    printf "%s\\t%s\\n" "$TEST_ARTIFACT" "$TEST_SHA" ;;\n'
        '  *"cat --"*) printf "%s" "$TEST_PAYLOAD" ;;\n'
        '  *) exit 99 ;;\n'
        'esac\n',
        encoding="utf-8",
    )
    docker.chmod(0o700)
    env = os.environ | {
        "PATH": f"{tmp_path}:{os.environ['PATH']}",
        "BACKUP_OFFHOST_DIR": str(destination),
        "TEST_ARTIFACT": ARTIFACT,
        "TEST_OUTCOME": outcome,
        "TEST_PAYLOAD": PAYLOAD.decode(),
        "TEST_SHA": "0" * 64 if outcome == "wrong-sha" else hashlib.sha256(PAYLOAD).hexdigest(),
    }

    result = subprocess.run(["bash", str(SCRIPT)], env=env, capture_output=True, check=False)
    if outcome == "success":
        assert result.returncode == 0, result.stderr.decode()
        published = destination / Path(ARTIFACT).name
        assert list(destination.iterdir()) == [published]
        assert published.read_bytes() == PAYLOAD
    else:
        assert result.returncode != 0
        assert list(destination.glob("*")) == []
