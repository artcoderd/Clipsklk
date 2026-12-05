from functools import lru_cache

import redis

from app.config import get_settings


@lru_cache
def get_redis() -> redis.Redis:
    s = get_settings()
    if s.local_mode:     # PC/Mac app: an in-process Redis shared by the API and the worker threads
        import fakeredis
        return fakeredis.FakeRedis(server=_local_server(), decode_responses=True)
    return redis.Redis.from_url(s.redis_url, decode_responses=True)


@lru_cache
def _local_server():
    import fakeredis
    return fakeredis.FakeServer()
