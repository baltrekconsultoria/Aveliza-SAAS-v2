"""Package the exact contents of dist/ at ZIP root for Hostinger."""

from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

root = Path(__file__).resolve().parents[1]
dist = root / "dist"
output = root / "release" / "aveliza-hostinger.zip"

if not (dist / "index.html").is_file() or not (dist / ".htaccess").is_file():
    raise SystemExit("Build dist/ first; index.html or .htaccess is missing.")

files = sorted(path for path in dist.rglob("*") if path.is_file())
if not files:
    raise SystemExit("Build output is empty.")
if any(path.is_symlink() for path in dist.rglob("*")):
    raise SystemExit("Symlinks are not allowed in the release ZIP.")
if any(path.name.startswith(".env") for path in files):
    raise SystemExit("Refusing to include environment files in the ZIP.")

output.parent.mkdir(parents=True, exist_ok=True)
with ZipFile(output, "w", compression=ZIP_DEFLATED, compresslevel=6) as archive:
    for path in files:
        archive.write(path, arcname=path.relative_to(dist).as_posix())

with ZipFile(output, "r") as archive:
    names = archive.namelist()
    if archive.testzip() or "index.html" not in names or ".htaccess" not in names:
        raise SystemExit("ZIP validation failed.")
    if any(name.startswith("dist/") or "\\" in name or name.startswith("/") for name in names):
        raise SystemExit("ZIP entry paths are not Hostinger-compatible.")
    if not any(name.startswith("assets/") and name.endswith(".js") for name in names):
        raise SystemExit("ZIP is missing JavaScript assets.")

print(f"[Hostinger] Verified ZIP: {output} ({len(files)} files, root=index.html).")
