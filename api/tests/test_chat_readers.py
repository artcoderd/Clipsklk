"""Chat readers without the network: YouTube's polling, Kick's chatroom lookup,
giving up ("unavailable") when a chat can't be reached, and the author names."""
import json
import threading

from app.live import chat as chat_mod


def test_parse_youtube_chat():
    data = {"continuationContents": {"liveChatContinuation": {
        "actions": [
            {"addChatItemAction": {"item": {"liveChatTextMessageRenderer": {
                "authorName": {"simpleText": "Ana"},
                "message": {"runs": [{"text": "JAJAJA "}, {"emoji": {"emojiId": "😂"}}]}}}}},
            {"addChatItemAction": {"item": {"liveChatPaidMessageRenderer": {
                "authorName": {"simpleText": "Leo"}, "message": {"runs": [{"text": "pelea!!"}]}}}}},
            {"addChatItemAction": {"item": {"liveChatViewerEngagementMessageRenderer": {}}}},
            {"markChatItemAsDeletedAction": {}},
        ],
        "continuations": [{"timedContinuationData": {"continuation": "NEXT", "timeoutMs": 3500}}],
    }}}
    msgs, cont, wait = chat_mod.parse_youtube_chat(data)
    assert msgs == [("Ana", "JAJAJA 😂"), ("Leo", "pelea!!")]
    assert cont == "NEXT" and wait == 3.5
    assert chat_mod.parse_youtube_chat({}) == ([], None, 2.0)


def test_youtube_reader_polls_the_page(monkeypatch):
    stop = threading.Event()
    got, statuses, calls = [], [], []
    page = '{"INNERTUBE_API_KEY":"K1","INNERTUBE_CLIENT_VERSION":"2.2026","continuation":"C0"}'

    def fake_get(url, headers=None, timeout=15, data=None):
        calls.append(url)
        if "live_chat?is_popout" in url:
            return page.encode()
        body = json.loads(data)
        assert body["continuation"] in ("C0", "C1") and "key=K1" in url
        if body["continuation"] == "C1":
            stop.set()
        return json.dumps({"continuationContents": {"liveChatContinuation": {
            "actions": [{"addChatItemAction": {"item": {"liveChatTextMessageRenderer": {
                "authorName": {"simpleText": "u"}, "message": {"runs": [{"text": "hola"}]}}}}}],
            "continuations": [{"invalidationContinuationData": {"continuation": "C1", "timeoutMs": 10}}]}}}).encode()

    monkeypatch.setattr(chat_mod, "http_get", fake_get)
    r = chat_mod.YouTubeChat("https://www.youtube.com/watch?v=abcdefghijk",
                             lambda w, t, a="": got.append((a, t)), statuses.append, stop)
    r.run()
    assert got[:2] == [("u", "hola"), ("u", "hola")]
    assert statuses[0] == "connected" and "v=abcdefghijk" in calls[0]


def test_kick_chatroom_falls_back_to_v1(monkeypatch):
    def fake_get(url, headers=None, timeout=15, data=None):
        if "/api/v2/" in url:
            raise ConnectionError("HTTP 403")
        return json.dumps({"chatroom": {"id": 4242}}).encode()

    monkeypatch.setattr(chat_mod, "http_get", fake_get)
    k = chat_mod.KickChat("canal", lambda *a: None, lambda s: None, threading.Event())
    assert k._chatroom_id() == 4242


def test_unreachable_chat_becomes_unavailable(monkeypatch):
    monkeypatch.setattr(chat_mod, "RETRY_UNAVAILABLE", 0.01)
    stop = threading.Event()
    statuses = []

    def once(status):
        raise ConnectionError("blocked")

    def on_status(s):
        statuses.append(s)
        if s == "unavailable":
            stop.set()

    monkeypatch.setattr(threading.Event, "wait", lambda self, t=None: self.is_set())
    chat_mod._backoff_loop("x", stop, on_status, once)
    assert statuses == ["reconnecting"] * (chat_mod.GIVE_UP_AFTER - 1) + ["unavailable"]
