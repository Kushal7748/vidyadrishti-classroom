import os
import zipfile
from pathlib import Path

src_dir = Path(__file__).resolve().parent.parent
dst_zip = src_dir.parent / "vidhyadhirsti_submission.zip"

exclude_dirs = {"node_modules", ".git", "dist", ".vite", "__pycache__", ".venv", "audition_output"}
exclude_files = {".env", ".env.local"}

print(f"Creating zip {dst_zip} from {src_dir}...")
with zipfile.ZipFile(dst_zip, "w", zipfile.ZIP_DEFLATED) as zf:
    for root, dirs, files in os.walk(src_dir):
        dirs[:] = [d for d in dirs if d not in exclude_dirs]
        for f in files:
            if f in exclude_files or f.startswith(".env.") and f != ".env.example":
                continue
            full_path = os.path.join(root, f)
            rel_path = os.path.relpath(full_path, src_dir)
            zf.write(full_path, os.path.join("vidhyadhirsti", rel_path))

size_mb = os.path.getsize(dst_zip) / (1024 * 1024)
print(f"SUCCESS: Zip created at {dst_zip} ({size_mb:.2f} MB)")
