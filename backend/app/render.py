from __future__ import annotations

from pathlib import Path
import shutil
import subprocess
from typing import List

import fitz  # PyMuPDF


def ensure_dir(path: Path) -> None:
    path.mkdir(parents=True, exist_ok=True)


def save_upload(file_name: str, file_bytes: bytes, dest_dir: Path) -> Path:
    ensure_dir(dest_dir)
    target = dest_dir / file_name
    target.write_bytes(file_bytes)
    return target


def convert_ppt_to_pdf(ppt_path: Path, output_dir: Path) -> Path:
    ensure_dir(output_dir)
    soffice = shutil.which("soffice")
    if not soffice:
        raise RuntimeError("LibreOffice (soffice) not installed for PPT conversion.")

    subprocess.run(
        [
            soffice,
            "--headless",
            "--convert-to",
            "pdf",
            "--outdir",
            str(output_dir),
            str(ppt_path),
        ],
        check=True,
        capture_output=True,
    )

    pdf_path = output_dir / f"{ppt_path.stem}.pdf"
    if not pdf_path.exists():
        raise RuntimeError("Failed to convert PPT to PDF.")
    return pdf_path


def normalize_to_pdf(input_path: Path, output_dir: Path) -> Path:
    suffix = input_path.suffix.lower()
    if suffix == ".pdf":
        return input_path
    if suffix in {".ppt", ".pptx"}:
        return convert_ppt_to_pdf(input_path, output_dir)
    raise ValueError("Unsupported file type. Please upload PDF or PPTX.")


def get_pdf_page_count(pdf_path: Path) -> int:
    doc = fitz.open(pdf_path)
    try:
        return doc.page_count
    finally:
        doc.close()


def render_pdf_page_to_image(
    pdf_path: Path,
    output_dir: Path,
    page_number: int,
    scale: float = 2.0,
) -> Path:
    ensure_dir(output_dir)
    image_path = output_dir / f"slide-{page_number}.png"
    if image_path.exists():
        return image_path

    doc = fitz.open(pdf_path)
    try:
        if page_number < 1 or page_number > doc.page_count:
            raise ValueError("Slide number out of range.")
        page = doc.load_page(page_number - 1)
        pix = page.get_pixmap(matrix=fitz.Matrix(scale, scale))
        pix.save(image_path)
        return image_path
    finally:
        doc.close()


def render_pdf_to_images(pdf_path: Path, output_dir: Path) -> List[Path]:
    ensure_dir(output_dir)
    doc = fitz.open(pdf_path)
    image_paths: List[Path] = []
    for page_index in range(doc.page_count):
        page = doc.load_page(page_index)
        pix = page.get_pixmap(matrix=fitz.Matrix(2, 2))
        image_path = output_dir / f"slide-{page_index + 1}.png"
        pix.save(image_path)
        image_paths.append(image_path)
    doc.close()
    return image_paths
