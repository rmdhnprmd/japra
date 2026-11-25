interface PixelCornerNodeProps {
  top?: number;
  right?: number;
  bottom?: number;
  left?: number;
}

/** 7x7 pixel-block square inside an 11x11 #121314 mask pad matching PixelXMarker. */
export function OgCornerNode({ top, right, bottom, left }: PixelCornerNodeProps) {
  return (
    <div
      style={{
        position: "absolute",
        ...(top !== undefined ? { top } : {}),
        ...(right !== undefined ? { right } : {}),
        ...(bottom !== undefined ? { bottom } : {}),
        ...(left !== undefined ? { left } : {}),
        width: "11px",
        height: "11px",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: "#121314",
      }}
    >
      <div
        style={{
          width: "7px",
          height: "7px",
          backgroundColor: "#afb8c2",
        }}
      />
    </div>
  );
}
