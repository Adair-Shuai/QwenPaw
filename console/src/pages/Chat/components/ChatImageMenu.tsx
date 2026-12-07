import { useCallback, useState, type MouseEvent, type ReactNode } from "react";
import { App } from "antd";
import { Copy, Download, Link } from "lucide-react";
import { useTranslation } from "react-i18next";
import { ContextMenu } from "../../../components/ContextMenu";
import { copyText } from "../../../utils/clipboard";
import { clipboardPng } from "../../../utils/clipboardImage";
import {
  DownloadCancelledError,
  downloadFileFromUrl,
  triggerBrowserDownload,
} from "../../../utils/downloadFileFromUrl";

function findImage(target: EventTarget) {
  if (!(target instanceof Element)) return null;
  if (target instanceof HTMLImageElement) return target;
  // Ant Design overlays a mask on its thumbnail while the pointer is over it.
  return (
    target
      .closest('[class$="-image-mask"]')
      ?.parentElement?.querySelector("img") ?? null
  );
}

function imageFilename(url: URL, alt: string, mime?: string) {
  const extension = mime
    ?.split(";")[0]
    .split("/")[1]
    ?.replace("jpeg", "jpg")
    .replace("svg+xml", "svg");
  const pathName = /^https?:$/.test(url.protocol)
    ? url.pathname.split("/").pop()
    : "";
  let name = pathName || "";
  try {
    name = decodeURIComponent(name);
  } catch {
    /* Keep the literal filename. */
  }
  if (/\.(png|jpe?g|gif|webp|svg|avif|bmp|tiff?|ico)$/i.test(alt)) return alt;
  if (/\.(png|jpe?g|gif|webp|svg|avif|bmp|tiff?|ico)$/i.test(name)) return name;
  return extension ? "image." + extension : "image";
}

async function readImage(url: URL) {
  const response = await fetch(url);
  if (!response.ok) throw new Error("HTTP " + response.status);
  return response.blob();
}

export function ChatImageMenu({
  children,
  scope,
}: {
  children: ReactNode;
  scope: string;
}) {
  const { t } = useTranslation();
  const { message } = App.useApp();
  const [target, setTarget] = useState<{
    url: URL;
    alt: string;
    x: number;
    y: number;
    scope: string;
  } | null>(null);
  const close = useCallback(() => setTarget(null), []);
  const open = (event: MouseEvent) => {
    const image = findImage(event.target);
    if (!image || image.closest('[class*="-avatar"], [data-chat-avatar]'))
      return;
    const source = image.currentSrc || image.src;
    if (!source) return;
    const url = new URL(source, document.baseURI);
    if (!["http:", "https:", "data:", "blob:"].includes(url.protocol)) return;
    event.preventDefault();
    event.stopPropagation();
    setTarget({
      url,
      alt: image.alt,
      x: event.clientX,
      y: event.clientY,
      scope,
    });
  };
  const act = (operation: () => Promise<void>, copy: boolean) => async () => {
    try {
      await operation();
      if (copy) message.success(t("delivery.copied"));
    } catch (error) {
      if (!(error instanceof DownloadCancelledError))
        message.error(
          t(copy ? "delivery.copyFailed" : "delivery.saveImageFailed"),
        );
    }
  };
  // React capture also sees the image preview rendered into the body through a portal.
  return (
    <div style={{ display: "contents" }} onContextMenuCapture={open}>
      {children}
      {target && target.scope === scope && (
        <ContextMenu
          visible
          x={target.x}
          y={target.y}
          onClose={close}
          items={[
            {
              key: "copy",
              label: t("delivery.copyImage"),
              icon: <Copy size={15} />,
              disabled:
                !navigator.clipboard?.write ||
                typeof ClipboardItem === "undefined",
              onClick: act(async () => {
                await navigator.clipboard.write([
                  new ClipboardItem({
                    "image/png": readImage(target.url).then(clipboardPng),
                  }),
                ]);
              }, true),
            },
            ...(/^https?:$/.test(target.url.protocol)
              ? [
                  {
                    key: "address",
                    label: t("delivery.copyImageAddress"),
                    icon: <Link size={15} />,
                    onClick: act(() => copyText(target.url.href), true),
                  },
                ]
              : []),
            {
              key: "save",
              label: t("delivery.saveImage"),
              icon: <Download size={15} />,
              onClick: act(async () => {
                if (/^https?:$/.test(target.url.protocol)) {
                  await downloadFileFromUrl(
                    target.url.href,
                    imageFilename(target.url, target.alt),
                    { preferResponseFilename: true },
                  );
                } else {
                  const blob = await readImage(target.url);
                  triggerBrowserDownload(
                    blob,
                    imageFilename(target.url, target.alt, blob.type),
                  );
                }
              }, false),
            },
          ]}
        />
      )}
    </div>
  );
}
