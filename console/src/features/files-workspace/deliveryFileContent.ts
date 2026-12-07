import { clipboardPng } from "../../utils/clipboardImage";
import type { SessionFilesScope } from "../../api/modules/turnFiles";
import {
  downloadFileFromUrl,
  triggerBrowserDownload,
} from "../../utils/downloadFileFromUrl";
import { prepareDeliveryFileRequest } from "./deliveryFileNative";
import type { FileTarget } from "./types";

export async function readDeliveryFileBlob(
  target: FileTarget,
  scope: SessionFilesScope,
): Promise<Blob> {
  const request = prepareDeliveryFileRequest(target, scope);
  const response = await fetch(request.url, {
    headers: request.headers,
    credentials: request.credentials,
    redirect: "error",
    cache: "no-store",
  });
  if (!response.ok)
    throw new Error(`Delivery file read failed: ${response.status}`);
  return response.blob();
}

export async function downloadDeliveryContent(
  target: FileTarget,
  scope: SessionFilesScope,
): Promise<void> {
  const request = prepareDeliveryFileRequest(target, scope);
  if (request.url.startsWith("data:")) {
    triggerBrowserDownload(
      await readDeliveryFileBlob(target, scope),
      request.fileName,
    );
    return;
  }
  await downloadFileFromUrl(request.url, request.fileName, {
    headers: request.headers,
  });
}

export async function copyDeliveryImage(
  target: FileTarget,
  scope: SessionFilesScope,
  isCurrent: () => boolean,
): Promise<void> {
  if (!navigator.clipboard?.write || typeof ClipboardItem === "undefined") {
    throw new Error("Image clipboard is unavailable");
  }
  const bytes = readDeliveryFileBlob(target, scope)
    .then(clipboardPng)
    .then((blob) => {
      if (!isCurrent())
        throw new DOMException(
          "File request is no longer current",
          "AbortError",
        );
      return blob;
    });
  await navigator.clipboard.write([new ClipboardItem({ "image/png": bytes })]);
}
