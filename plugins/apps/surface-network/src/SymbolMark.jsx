import { equipment } from "./equipment.js";
import { kitAssetId, networkKit, networkKitAssets } from "./networkKit.js";
const React = window.QwenPaw.host.React;

export function SymbolMark({ type, scheme, mirrored }) {
  const item = equipment[type];
  const customPath = scheme.symbols?.[type];
  const assetId = kitAssetId(type, scheme);
  if (assetId && scheme.id !== "tags" && !customPath) {
    return (
      <g
        className="sn-symbol"
        data-icon-scheme={scheme.id}
        data-kit-asset={assetId}
        transform={mirrored ? "scale(-1 1)" : undefined}
      >
        <g
          className={
            scheme.id === networkKit.id
              ? "sn-kit-symbol"
              : "sn-kit-symbol sn-kit-mono"
          }
          transform="translate(-17 -17) scale(.53125)"
          fill="none"
          stroke="var(--sn-kit-ink)"
          strokeWidth="2.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          {networkKitAssets[assetId].shapes.map(([Shape, props], index) => (
            <Shape key={index} {...props} />
          ))}
        </g>
      </g>
    );
  }
  return (
    <g
      className="sn-symbol"
      data-icon-scheme={scheme.id}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      {scheme.id === "tags" ? (
        <>
          <path d="M-18 0H-15M15 0H18M-14-9H14Q15-9 15-8V8Q15 9 14 9H-14Q-15 9 -15 8V-8Q-15 -9 -14 -9Z" />
          <text className="sn-symbol-code" textAnchor="middle" y="3">
            {item.tag}
          </text>
        </>
      ) : (
        <path d={customPath ?? item.path} />
      )}
    </g>
  );
}
