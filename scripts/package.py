"""Create and verify static and source archives."""
from argparse import ArgumentParser
from hashlib import sha256
from json import loads
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

parser = ArgumentParser(description=__doc__)
parser.add_argument("--local", action="store_true", help="Name the source archive as a local classroom kit")
args = parser.parse_args()

project = Path(__file__).resolve().parents[1]
public = project / "public"
version = loads((project / "package.json").read_text(encoding="utf-8"))["version"]
release = project / "release"
release.mkdir(exist_ok=True)
package = release / f"culture-spot-v{version}.zip"
files = sorted(path for path in public.rglob("*") if path.is_file() and not path.name.startswith("."))
with ZipFile(package, "w") as archive:
    for path in files:
        name = path.relative_to(public).as_posix()
        archive.writestr(ZipInfo(name, (2026, 12, 31, 0, 0, 0)), path.read_bytes(), compress_type=ZIP_DEFLATED)
with ZipFile(package) as archive:
    assert archive.testzip() is None
    assert "index.html" in archive.namelist()
digest = sha256(package.read_bytes()).hexdigest()
(release / "SHA256SUMS.txt").write_text(f"{digest}  {package.name}\n", encoding="utf-8")
print(f"{package.name} · {len(files)} files · {package.stat().st_size:,} B · SHA-256 {digest}")

source_label = "local-kit" if args.local else "ai-studio-source"
builder = release / f"culture-spot-v{version}-{source_label}.zip"
builder_files = [
    *files,
    *(project / name for name in (
        "package.json", "package-lock.json", "metadata.json", ".gitignore", "README.md",
        "scripts/build.mjs", "scripts/serve.mjs", "scripts/teacher-access.mjs", "scripts/package.py",
        "src/index.html", "src/app.mjs", "tools/pilot/record.html",
        "scripts/verify-release.mjs", "scripts/release-gate.mjs", "scripts/generate-scene-qr.swift",
        "tests/engine.test.mjs", "tests/browser.mjs", "tests/classroom.mjs", "tests/student.mjs", "tests/teacher.mjs",
        "tests/accessibility.mjs", "tests/service-quality.mjs", "tests/decode-qr.swift", "tests/interaction.mjs",
        "tests/network-speed.mjs", "tests/network-recovery.mjs", "tests/release-smoke.mjs", "tests/assessment.mjs",
        "tests/pilot.mjs", "tests/rehearsal.mjs", "tests/sound.mjs", "tests/teacher-auth.mjs", "tests/teacher-context.mjs",
    )),
    *sorted((project / "docs").glob("*.md")),
]
with ZipFile(builder, "w") as archive:
    for path in builder_files:
        name = path.relative_to(project).as_posix()
        archive.writestr(ZipInfo(name, (2026, 12, 31, 0, 0, 0)), path.read_bytes(), compress_type=ZIP_DEFLATED)
with ZipFile(builder) as archive:
    assert archive.testzip() is None
    assert {
        "package.json", "public/index.html", "scripts/serve.mjs", "src/index.html",
        "tools/pilot/record.html", "docs/REHEARSAL_CHECKLIST.md",
    } <= set(archive.namelist())
builder_digest = sha256(builder.read_bytes()).hexdigest()
with (release / "SHA256SUMS.txt").open("a", encoding="utf-8") as manifest:
    manifest.write(f"{builder_digest}  {builder.name}\n")
print(f"{builder.name} · {len(builder_files)} files · {builder.stat().st_size:,} B · SHA-256 {builder_digest}")
