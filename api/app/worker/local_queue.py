"""PC/Mac app: the Celery tasks run in background threads of the same process.

Same queues as the server: heavy video work one at a time (the computer stays usable),
live recordings in their own pool (they last hours), small jobs on the side.
"""
import logging
from concurrent.futures import ThreadPoolExecutor

log = logging.getLogger(__name__)

_POOLS = {
    "video": ThreadPoolExecutor(max_workers=1, thread_name_prefix="clipeo-video"),
    "live": ThreadPoolExecutor(max_workers=4, thread_name_prefix="clipeo-live"),
    "light": ThreadPoolExecutor(max_workers=2, thread_name_prefix="clipeo-light"),
}
LIVE = {"run_live"}
LIGHT = {"refresh_cover", "live_ai_review", "publish_post", "dispatch_due", "delete_expired_projects"}


def _run(name: str, args: list) -> None:
    from app.worker import tasks
    task = getattr(tasks, name.rsplit(".", 1)[-1])
    try:
        task.apply(args=args, throw=True)
    except Exception:
        log.exception("local task %s failed", name)


def submit(name: str, args: list) -> None:
    short = name.rsplit(".", 1)[-1]
    pool = "live" if short in LIVE else "light" if short in LIGHT else "video"
    _POOLS[pool].submit(_run, name, args)
