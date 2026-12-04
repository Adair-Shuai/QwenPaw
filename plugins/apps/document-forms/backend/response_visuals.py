# -*- coding: utf-8 -*-
"""Prepare read-only visual evidence for a response review."""

from contextlib import closing
from io import BytesIO
from pathlib import Path
from threading import Lock
from zipfile import BadZipFile, ZipFile

from PIL import Image, ImageOps
from pypdfium2 import PdfDocument, PdfiumError

MAX_VISUALS_PER_FILE = 60
MAX_IMAGE_BYTES = 15 * 1024 * 1024
IMAGE_EDGE = 2400
IMAGE_SUFFIXES = {".png", ".jpeg", ".jpg"}
OFFICE_MEDIA = {".docx": "word/media/", ".xlsx": "xl/media/"}
_pdf_lock = Lock()  # PDFium must not be called concurrently from threads.


def pdf_visuals(source, directory):
    with _pdf_lock, PdfDocument(source) as pdf:
        count = len(pdf)
        pages = list(range(count))
        if count > MAX_VISUALS_PER_FILE:
            half = MAX_VISUALS_PER_FILE // 2
            pages = pages[:half] + pages[-half:]
        visuals = []
        for index in pages:
            target = directory / f"page-{index + 1:04}.jpg"
            try:
                with closing(pdf[index]) as page:
                    edge = max(page.get_size())
                    if edge <= 0:
                        continue
                    scale = min(3.0, IMAGE_EDGE / edge)
                    with closing(
                        page.render(scale=scale, draw_annots=True),
                    ) as bitmap:
                        bitmap.to_pil().convert("RGB").save(target, quality=92)
            except (OSError, PdfiumError, ValueError):
                continue
            visuals.append({"PDF页码": index + 1, "只读图像路径": str(target)})
    return visuals, count


def office_visuals(source, directory):
    prefix = OFFICE_MEDIA[source.suffix]
    visuals = []
    with ZipFile(source) as archive:
        entries = [
            entry
            for entry in archive.infolist()
            if entry.filename.startswith(prefix) and not entry.is_dir()
        ]
        for index, entry in enumerate(entries[:MAX_VISUALS_PER_FILE], 1):
            if entry.file_size > MAX_IMAGE_BYTES:
                continue
            target = directory / f"image-{index:04}.jpg"
            try:
                with Image.open(BytesIO(archive.read(entry))) as image:
                    image = ImageOps.exif_transpose(image)
                    image.thumbnail((IMAGE_EDGE, IMAGE_EDGE))
                    rgba = image.convert("RGBA")
                    background = Image.new("RGB", rgba.size, "white")
                    background.paste(rgba, mask=rgba.getchannel("A"))
                    background.save(target, quality=92)
            except (
                BadZipFile,
                Image.DecompressionBombError,
                OSError,
                RuntimeError,
                ValueError,
            ):
                continue
            visuals.append(
                {
                    "嵌入图片": Path(entry.filename).name,
                    "只读图像路径": str(target),
                },
            )
    return visuals, len(entries)


def prepare_visuals(sources, directory):
    for entry in sources:
        source = Path(entry["只读路径"])
        suffix = source.suffix
        if suffix in IMAGE_SUFFIXES:
            entry["图像索引"] = [{"只读图像路径": str(source)}]
            continue
        if suffix not in OFFICE_MEDIA and suffix != ".pdf":
            entry["视觉准备说明"] = "该格式没有预提取图像，按原件内容核查并说明视觉范围。"
            continue
        target = directory / source.stem
        target.mkdir()
        renderer = pdf_visuals if suffix == ".pdf" else office_visuals
        try:
            visuals, total = renderer(source, target)
        except (BadZipFile, OSError, PdfiumError, ValueError):
            entry["视觉准备说明"] = "未能从原件准备图像，相关视觉项目须标为待人工复核。"
            continue
        entry["图像索引"] = visuals
        unit = "PDF页" if suffix == ".pdf" else "嵌入图片"
        entry["视觉准备说明"] = f"已准备 {len(visuals)}/{total} 个{unit}供查看。"
        if len(visuals) < total:
            entry["视觉准备说明"] += "图像索引未覆盖的内容须在原件中核对或列入人工复核。"
