"""Package the CULTURE SPOT SP track: static preview ZIP, source ZIP (git HEAD) and SHA256SUMS."""
import hashlib, json, pathlib, subprocess, zipfile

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

# Google AI Studio Build package: `npm start` serves the static preview on port 3000 (no dependencies, no API).
aistudio = out / "culture-spot-sp-aistudio.zip"
with zipfile.ZipFile(static) as src, zipfile.ZipFile(aistudio, "w", zipfile.ZIP_DEFLATED) as z:
    for name in src.namelist():
        if name != "index.html":
            z.writestr(name, src.read(name))
    z.write(root / "server" / "spot-preview-server.mjs", "server.mjs")
    z.writestr("package.json", json.dumps({"name": "culture-spot-sp-preview", "version": "0.12.0-draft", "private": True, "type": "module",
        "engines": {"node": ">=22"}, "scripts": {"start": "node server.mjs", "dev": "node server.mjs"}}, indent=2) + "\n")
    z.writestr("metadata.json", json.dumps({"name": "CULTURE SPOT SP 미리보기", "description": "가상 교육용 초안. 3장면 4영역 안전문화 관찰 미리보기(합성 데이터, 수집 없음)", "requestFramePermissions": []}, ensure_ascii=False, indent=2) + "\n")
    z.writestr("README.md", "# CULTURE SPOT SP 미리보기 (NSC-EDU-003)\n\n가상 교육용 초안 미리보기입니다. `npm start`가 포트 3000에서 정적 화면만 제공합니다. 수업 세션·응답 수집·QR은 없습니다. 원본: GitHub worldinyj/nsc-edu-003 브랜치 develop/culture-spot-sp. 운영 배포 NO-GO.\n")

source = out / "culture-spot-sp-source.zip"
subprocess.run(["git", "-C", str(root), "archive", "--format=zip", "-o", str(source), "HEAD"], check=True)

lines = []
for f in (static, aistudio, source):
    lines.append(f"{hashlib.sha256(f.read_bytes()).hexdigest()}  {f.name}")
(out / "SHA256SUMS.txt").write_text("\n".join(lines) + "\n", encoding="utf-8")
print("\n".join(lines))
