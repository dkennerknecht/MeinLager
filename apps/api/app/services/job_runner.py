import asyncio
import logging
from collections.abc import Callable


logger = logging.getLogger(__name__)


async def run_job_worker(stop: asyncio.Event, process_next: Callable[[], bool], label: str) -> None:
    while not stop.is_set():
        try:
            if await asyncio.to_thread(process_next):
                continue
        except Exception:
            logger.exception("Queue unavailable: %s.", label)
        try:
            await asyncio.wait_for(stop.wait(), timeout=3)
        except TimeoutError:
            pass
