"""Package the CULTURE SPOT SP track: static preview ZIP, source ZIP (git HEAD) and SHA256SUMS."""
import hashlib, pathlib, subprocess, zipfile

root = pathlib.Path(__file__).resolve().parent.parent
out = root / "release" / "spot"
out.mkdir(parents=True, exist_ok=True)

static = out / "culture-spot-sp-static-preview.zip"
with zipfile.ZipFile(static, "w", zipfile.ZIP_DEFLATED) as z:
    for f in sorted((root / "public" / "spot").rglob("*")):
        if not f.is_file():
            continue
        rel = f.relative_to(root / "public")
        data = f.read_bytes()
        if rel.as_posix() == "spot/index.html":
            data = data.replace(b'data-content-base="../../content/"', b'data-content-base="../content/"')
        z.writestr(rel.as_posix(), data)
    for f in sorted((root / "content").glob("*.json")):
        z.writestr(f"content/{f.name}", f.read_bytes())
    z.write(root / "public" / "assets" / "guide" / "dori-poses.webp", "assets/guide/dori-poses.webp")
    z.writestr("index.html", '<!doctype html><meta charset="utf-8"><title>CULTURE SPOT SP 미리보기</title>'
               '<meta http-equiv="refresh" content="0; url=./spot/#play"><a href="./spot/#play">CULTURE SPOT SP 열기</a>\n')

source = out / "culture-spot-sp-source.zip"
subprocess.run(["git", "-C", str(root), "archive", "--format=zip", "-o", str(source), "HEAD"], check=True)

lines = []
for f in (static, source):
    lines.append(f"{hashlib.sha256(f.read_bytes()).hexdigest()}  {f.name}")
(out / "SHA256SUMS.txt").write_text("\n".join(lines) + "\n", encoding="utf-8")
print("\n".join(lines))
