import qrcode from "qrcode-generator";

// The default encoder keeps only the low byte of each character ("汉" became "I"); UTF-8 leaves ASCII unchanged.
qrcode.stringToBytes = qrcode.stringToBytesFuncs["UTF-8"];

// Code 128 (set B) bar widths for values 0–106; 106 is the stop pattern.
const CODE128 = (
  "212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 112232 122132 122231 113222 " +
  "123122 123221 223211 221132 221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 212123 212321 " +
  "232121 111323 131123 131321 112313 132113 132311 211313 231113 231311 112133 112331 132131 113123 113321 133121 " +
  "313121 211331 231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 314111 221411 431111 111224 " +
  "111422 121124 121421 141122 141221 112214 112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 " +
  "111242 121142 121241 114212 124112 124211 411212 421112 421211 212141 214121 412121 111143 111341 131141 114113 " +
  "114311 411113 411311 113141 114131 311141 411131 211412 211214 211232 2331112"
).split(" ");

const Unprintable = ({ why }: { why: string }) => <span className="cms-code-missing" title={why} />;

export function Barcode({ text, height = 40 }: { text: string; height?: number }) {
  if (/[^\x20-\x7e]/.test(text || "")) return <Unprintable why="Code 128 can hold only basic letters, digits and symbols" />;
  const chars = [...(text || " ")].map((ch) => ch.charCodeAt(0) - 32);
  const checksum = chars.reduce((sum, v, i) => sum + v * (i + 1), 104) % 103;
  const codes = [104, ...chars, checksum, 106];
  const bars: { x: number; w: number }[] = [];
  let x = 10;
  codes.forEach((code) =>
    [...CODE128[code]].forEach((w, i) => {
      if (i % 2 === 0) bars.push({ x, w: Number(w) });
      x += Number(w);
    })
  );
  const width = x + 10;
  return (
    <svg viewBox={`0 0 ${width} ${height}`} width="100%" height="100%" preserveAspectRatio="none" role="img" aria-label={`Barcode ${text}`}>
      <rect width={width} height={height} fill="#fff" />
      {bars.map((b, i) => (
        <rect key={i} x={b.x} y={0} width={b.w} height={height} fill="#000" />
      ))}
    </svg>
  );
}

export function QrCode({ text }: { text: string }) {
  const qr = qrcode(0, "M");
  try {
    qr.addData(text || " ");
    qr.make();
  } catch {
    return <Unprintable why="The text is too long for a QR code" />;
  }
  const n = qr.getModuleCount();
  const cells: string[] = [];
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) cells.push(`M${c + 2} ${r + 2}h1v1h-1z`);
  return (
    <svg viewBox={`0 0 ${n + 4} ${n + 4}`} width="100%" height="100%" shapeRendering="crispEdges" role="img" aria-label={`QR code ${text}`}>
      <rect width={n + 4} height={n + 4} fill="#fff" />
      <path d={cells.join("")} fill="#000" />
    </svg>
  );
}
