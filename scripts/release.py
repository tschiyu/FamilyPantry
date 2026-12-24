"""FamilyPantry release manifest. Normalise text line endings across platforms."""
from pathlib import Path
import hashlib, json, re

ROOT = Path(__file__).resolve().parents[1]
VERSION = "1.0.2"
LOCK = "release.json"
FILES = (ROOT / "tools/release-files.txt").read_text(encoding="utf-8").splitlines()
BINARY = {".png", ".webp", ".pdf"}


def normalized(name, root=ROOT):
    path = root / name
    if path.is_symlink() or not path.is_file() or path.resolve() != path.absolute():
        raise ValueError("Missing or redirected file: " + name)
    raw = path.read_bytes()
    if path.suffix not in BINARY:
        raw = raw.replace(b"\r\n", b"\n")
    return raw


def digest(name, root=ROOT):
    return hashlib.sha256(normalized(name, root)).hexdigest()


def manifest():
    return {"version": VERSION, "sha256": {name: digest(name) for name in FILES}}


def validate(seal=False):
    names = set(FILES)
    if len({n.lower() for n in FILES}) != len(FILES) or not {
        "scripts/update.py", "scripts/release.py", "update.bat", "tools/release-files.txt",
        "package.json", "package-lock.json", ".family-pantry", ".github/workflows/deploy.yml"
    } <= names:
        raise ValueError("Incomplete or duplicate release file list.")
    for name in names:
        if (not re.fullmatch(r"[a-zA-Z0-9_.][a-zA-Z0-9_./-]*", name)
                or any(x in {"", ".", "..", ".git", LOCK} or x.lower().startswith(".env")
                       or x.endswith(".") for x in name.lower().split("/"))):
            raise ValueError("Invalid release path: " + name)
    migrations = {p.relative_to(ROOT).as_posix() for p in (ROOT / "supabase/migrations").glob("*.sql")}
    if not migrations or migrations != {p for p in FILES if p.startswith("supabase/migrations/")}:
        raise ValueError("Check migration list.")
    lock = json.loads(normalized("package-lock.json"))
    if ({VERSION, json.loads(normalized("package.json"))["version"], lock["version"],
         lock["packages"][""]["version"]} != {VERSION}
         or normalized(".family-pantry").decode().strip() != "V" + VERSION
         or ("V" + VERSION).encode() not in normalized("update.bat")
         or ("version: '" + VERSION + "'").encode() not in normalized("web/config.js")):
        raise ValueError("Release version mismatch.")
    if seal:
        (ROOT / LOCK).write_text(json.dumps(manifest(), indent=2) + "\n", encoding="utf8")
    elif manifest() != json.loads(normalized(LOCK)):
        raise ValueError("ZIP contents differ from release.json. Extract a fresh copy.")


if __name__ == "__main__":
    import sys
    validate(seal=sys.argv[1:] == ["--seal"])
    print("FamilyPantry V" + VERSION + " release verified.")
