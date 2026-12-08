#!/usr/bin/env python3
"""Build app/public/audio from a local VOICEVOX engine.

The site plays these MP3s with HTMLAudioElement. Nothing here calls a cloud
TTS API. Start VOICEVOX ENGINE yourself, then:

    python3 scripts/generate-speech.py

Defaults: http://127.0.0.1:50021, speaker 2 (四国めたん ノーマル).
Isolated 「は」 and 「へ」 are queried as 「ハ」 and 「ヘ」 so the engine
does not reduce them to the particles わ / え. A hiragana reading that
still loses ha/he (for example へあ from ヘア) is retried in katakana.
"""

from __future__ import annotations

import json
import re
import subprocess
import sys
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA_PATH = ROOT / "app" / "src" / "data.ts"
OUT_DIR = ROOT / "app" / "public" / "audio"
ENGINE = "http://127.0.0.1:50021"
SPEAKER = 2
CREDIT = "VOICEVOX:四国めたん"

NOTICE = f"""Pronunciation audio for gojuon-cards
=====================================

These MP3 clips are the kana cards and example-word readings used by the
app. They were synthesized offline with VOICEVOX ENGINE (speaker
四国めたん「ノーマル」) and encoded as mono 24 kHz MP3.

Credit: {CREDIT}

The 四国めたん voice library allows commercial and non-commercial use when
that credit is shown where a listener can find it. For an app, the
introduction screen is enough; this site also shows it on the start screen.

If you redistribute these clips or let someone else use them, you must
require them to keep the credit and to pass that requirement on.

Terms:
- https://voicevox.hiroshiba.jp/term/
- https://zunko.jp/con_ongen_kiyaku.html

Do not use the clips for public-order violations, political or religious
campaigning, misleading fakes, or the other uses those terms prohibit.
The voice is synthesized. It is not a recording of a real person.

Isolated は and へ were synthesized from ハ and ヘ so they stay ha and he,
which is how this deck teaches them. を is pronounced o, matching the card
romaji. ぢ and づ match じ and ず (ji / zu), also matching the card romaji.
"""


def to_hiragana(text: str) -> str:
    out: list[str] = []
    for char in unicodedata.normalize("NFC", text):
        code = ord(char)
        out.append(chr(code - 96) if 0x30A1 <= code <= 0x30F6 else char)
    return "".join(out)


def to_katakana(text: str) -> str:
    out: list[str] = []
    for char in text:
        code = ord(char)
        out.append(chr(code + 96) if 0x3041 <= code <= 0x3096 else char)
    return "".join(out)


def reading_of(display: str) -> str:
    matches = re.findall(r"（([^）]+)）", display)
    if matches:
        return matches[-1].strip()
    return display.strip()


def load_keys() -> tuple[set[str], set[str]]:
    text = DATA_PATH.read_text(encoding="utf-8")
    start = text.find("[", text.find("= ["))
    end = text.rfind("]")
    entries = json.loads(text[start : end + 1])
    morae: set[str] = set()
    keys: set[str] = set()
    for entry in entries:
        kana = to_hiragana(entry["kana"])
        morae.add(kana)
        keys.add(kana)
        for group in ("hiraganaWords", "katakanaWords"):
            for word in entry[group]:
                keys.add(to_hiragana(reading_of(word["word"])))
    return morae, keys


def request_json(url: str, payload: bytes | None = None, timeout: int = 120) -> object:
    last_error: Exception | None = None
    for _ in range(3):
        try:
            req = urllib.request.Request(
                url,
                data=payload,
                method="POST" if payload is not None else "GET",
                headers={"Content-Type": "application/json"} if payload is not None else {},
            )
            with urllib.request.urlopen(req, timeout=timeout) as response:
                return json.load(response)
        except (urllib.error.URLError, TimeoutError) as error:
            last_error = error
    raise RuntimeError(f"request failed: {url}") from last_error


def require_speaker() -> str:
    speakers = request_json(f"{ENGINE}/speakers", timeout=30)
    if not isinstance(speakers, list):
        raise RuntimeError("unexpected speakers payload")
    for speaker in speakers:
        if speaker.get("name") != "四国めたん":
            continue
        for style in speaker.get("styles", []):
            if style.get("id") == SPEAKER and style.get("name") == "ノーマル":
                version = request_json(f"{ENGINE}/version", timeout=30)
                return str(version).strip('"')
    raise RuntimeError("VOICEVOX speaker 2 is not 四国めたん ノーマル")


def query_text_for(key: str) -> str:
    # OpenJTalk reads a lone は / へ as the particles わ / え.
    if key == "は":
        return "ハ"
    if key == "へ":
        return "ヘ"
    return key


def expected_mora_text(key: str) -> str:
    # These three are pronounced as the deck's romaji, not as a distinct kana name.
    if key == "を":
        return "オ"
    if key == "ぢ":
        return "ジ"
    if key == "づ":
        return "ズ"
    return to_katakana(key)


def moras_of(query: dict) -> list[dict]:
    found: list[dict] = []
    for phrase in query["accent_phrases"]:
        found.extend(phrase["moras"])
        pause = phrase.get("pause_mora")
        if pause:
            found.append(pause)
    return found


def vowel_is(mora: dict, expected: str) -> bool:
    # Uppercase vowels are devoiced, not a different phoneme.
    return str(mora.get("vowel") or "").lower() == expected.lower()


def validate(key: str, query: dict, morae: set[str]) -> None:
    moras = moras_of(query)
    if not moras:
        raise RuntimeError(f"{key}: no moras")
    if any(mora.get("consonant") == "w" and vowel_is(mora, "o") for mora in moras):
        raise RuntimeError(f"{key}: pronounced を as wo")
    if any(mora.get("text") == "ワ" for mora in moras) and "わ" not in key:
        raise RuntimeError(f"{key}: は collapsed to わ")
    if "は" in key and not any(mora.get("consonant") == "h" and vowel_is(mora, "a") for mora in moras):
        raise RuntimeError(f"{key}: missing ha")
    if "へ" in key and not any(mora.get("consonant") == "h" and vowel_is(mora, "e") for mora in moras):
        raise RuntimeError(f"{key}: missing he")
    if "っ" in key and not any(vowel_is(mora, "cl") for mora in moras):
        raise RuntimeError(f"{key}: missing sokuon")
    if "ん" in key and not any(vowel_is(mora, "N") for mora in moras):
        raise RuntimeError(f"{key}: missing ん")
    if key in morae:
        if len(moras) != 1:
            raise RuntimeError(f"{key}: expected one mora, got {len(moras)}")
        mora = moras[0]
        if mora.get("text") != expected_mora_text(key):
            raise RuntimeError(f"{key}: mora text {mora.get('text')} != {expected_mora_text(key)}")
        if key == "は" and (mora.get("consonant") != "h" or not vowel_is(mora, "a")):
            raise RuntimeError(f"{key}: not ha")
        if key == "へ" and (mora.get("consonant") != "h" or not vowel_is(mora, "e")):
            raise RuntimeError(f"{key}: not he")
        if key == "を" and (mora.get("consonant") is not None or not vowel_is(mora, "o")):
            raise RuntimeError(f"{key}: not o")


def audio_query_text(text: str) -> dict:
    quoted = urllib.parse.quote(text)
    # audio_query reads its arguments from the query string and expects POST.
    url = f"{ENGINE}/audio_query?speaker={SPEAKER}&text={quoted}"
    last_error: Exception | None = None
    for _ in range(3):
        try:
            req = urllib.request.Request(url, data=b"", method="POST")
            with urllib.request.urlopen(req, timeout=60) as response:
                payload = json.load(response)
            break
        except (urllib.error.URLError, TimeoutError) as error:
            last_error = error
    else:
        raise RuntimeError(f"{text}: audio_query failed") from last_error
    if not isinstance(payload, dict):
        raise RuntimeError(f"{text}: bad audio_query")
    return payload


def resolve_query(key: str, morae: set[str]) -> dict:
    primary_text = query_text_for(key)
    primary = audio_query_text(primary_text)
    try:
        validate(key, primary, morae)
        return primary
    except RuntimeError as primary_error:
        alternate_text = to_katakana(key)
        if alternate_text == primary_text:
            raise
        alternate = audio_query_text(alternate_text)
        try:
            validate(key, alternate, morae)
        except RuntimeError as alternate_error:
            raise RuntimeError(f"{key}: {primary_error}; katakana fallback: {alternate_error}") from alternate_error
        print(f"katakana fallback {key}", flush=True)
        return alternate


def synthesize(key: str, query: dict, wav_path: Path) -> None:
    body = json.dumps(query).encode("utf-8")
    url = f"{ENGINE}/synthesis?speaker={SPEAKER}"
    last_error: Exception | None = None
    for _ in range(3):
        try:
            req = urllib.request.Request(url, data=body, method="POST", headers={"Content-Type": "application/json"})
            with urllib.request.urlopen(req, timeout=120) as response:
                wav_path.write_bytes(response.read())
            return
        except (urllib.error.URLError, TimeoutError) as error:
            last_error = error
    raise RuntimeError(f"{key}: synthesis failed") from last_error


def measure(wav_path: Path) -> tuple[float, float]:
    duration = float(
        subprocess.check_output(
            ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(wav_path)],
            text=True,
        ).strip()
    )
    report = subprocess.check_output(
        ["ffmpeg", "-hide_banner", "-i", str(wav_path), "-af", "volumedetect", "-f", "null", "-"],
        stderr=subprocess.STDOUT,
        text=True,
    )
    max_volume = None
    for line in report.splitlines():
        if "max_volume:" in line:
            max_volume = float(line.rsplit("max_volume:", 1)[1].replace("dB", "").strip())
    if max_volume is None:
        raise RuntimeError(f"{wav_path.name}: no volume")
    return duration, max_volume


def encode(key: str, wav_path: Path, mp3_path: Path) -> None:
    subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-hide_banner",
            "-loglevel",
            "error",
            "-i",
            str(wav_path),
            "-ac",
            "1",
            "-ar",
            "24000",
            "-codec:a",
            "libmp3lame",
            "-b:a",
            "64k",
            "-metadata",
            f"title={key}",
            "-metadata",
            f"artist={CREDIT}",
            "-metadata",
            f"comment={CREDIT}. Bundled pronunciation for gojuon-cards. See NOTICE.txt.",
            "-id3v2_version",
            "3",
            str(mp3_path),
        ],
        check=True,
    )


def main() -> None:
    version = require_speaker()
    morae, keys = load_keys()
    ordered = sorted(keys)
    print(f"engine {version}; {len(morae)} morae; {len(ordered)} clips", flush=True)
    queries: dict[str, dict] = {}
    for index, key in enumerate(ordered, start=1):
        queries[key] = resolve_query(key, morae)
        if index % 100 == 0:
            print(f"queried {index}/{len(ordered)}", flush=True)
    print("phonemes ok", flush=True)

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    for stale in OUT_DIR.glob("*.mp3"):
        stale.unlink()
    wav_path = OUT_DIR / "_tmp.wav"
    shortest = 99.0
    longest = 0.0
    quietest = 0.0
    try:
        for index, key in enumerate(ordered, start=1):
            synthesize(key, queries[key], wav_path)
            duration, max_volume = measure(wav_path)
            if duration < 0.25 or duration > 6:
                raise RuntimeError(f"{key}: duration {duration:.3f}s")
            if max_volume < -36:
                raise RuntimeError(f"{key}: max volume {max_volume:.1f} dB")
            encode(key, wav_path, OUT_DIR / f"{key}.mp3")
            shortest = min(shortest, duration)
            longest = max(longest, duration)
            quietest = min(quietest, max_volume) if index > 1 else max_volume
            if index % 50 == 0 or index == len(ordered):
                print(f"encoded {index}/{len(ordered)}", flush=True)
    finally:
        wav_path.unlink(missing_ok=True)

    notice = NOTICE + f"\nEngine version: {version}\nClips: {len(ordered)}\n"
    (OUT_DIR / "NOTICE.txt").write_text(notice, encoding="utf-8")
    total = sum(path.stat().st_size for path in OUT_DIR.glob("*.mp3"))
    print(
        f"done clips={len(ordered)} bytes={total} "
        f"duration={shortest:.3f}-{longest:.3f}s quietest_max={quietest:.1f}dB",
        flush=True,
    )


if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        print(f"error: {error}", file=sys.stderr)
        sys.exit(1)
