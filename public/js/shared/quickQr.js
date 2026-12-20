(() => {
  // Lightweight ISO/IEC 18004 QR Code SVG generator (Byte mode, ECC Level L, Versions 1–6, up to 134 UTF-8 bytes)
  // Zero external dependencies; renders a scannable SVG in ~1–3ms on the client.

  const GF_EXP = new Uint8Array(512);
  const GF_LOG = new Uint8Array(256);
  {
    let x = 1;
    for (let i = 0; i < 255; i++) {
      GF_EXP[i] = x;
      GF_LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11d;
    }
    for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255];
  }

  function gfMul(a, b) {
    return a === 0 || b === 0 ? 0 : GF_EXP[GF_LOG[a] + GF_LOG[b]];
  }

  function rsGeneratorPoly(degree) {
    let poly = [1];
    for (let i = 0; i < degree; i++) {
      const next = new Array(poly.length + 1).fill(0);
      const factor = GF_EXP[i];
      for (let j = 0; j < poly.length; j++) {
        next[j] ^= poly[j];
        next[j + 1] ^= gfMul(poly[j], factor);
      }
      poly = next;
    }
    return poly;
  }

  function rsComputeRemainder(data, ecLen) {
    const gen = rsGeneratorPoly(ecLen);
    const rem = new Uint8Array(ecLen);
    for (let i = 0; i < data.length; i++) {
      const factor = data[i] ^ rem[0];
      for (let j = 0; j < ecLen - 1; j++) rem[j] = rem[j + 1];
      rem[ecLen - 1] = 0;
      if (factor !== 0) {
        for (let j = 0; j < ecLen; j++) rem[j] ^= gfMul(gen[j + 1], factor);
      }
    }
    return rem;
  }

  // Version specs for ECC-L: [version, size, totalDataBytes, blocks, ecPerBlock, alignmentCenters]
  const VERSIONS = [
    { ver: 1, size: 21, dataBytes: 19, blocks: 1, ecLen: 7, align: [] },
    { ver: 2, size: 25, dataBytes: 34, blocks: 1, ecLen: 10, align: [6, 18] },
    { ver: 3, size: 29, dataBytes: 55, blocks: 1, ecLen: 15, align: [6, 22] },
    { ver: 4, size: 33, dataBytes: 80, blocks: 1, ecLen: 20, align: [6, 26] },
    { ver: 5, size: 37, dataBytes: 108, blocks: 1, ecLen: 26, align: [6, 30] },
    { ver: 6, size: 41, dataBytes: 136, blocks: 2, ecLen: 18, align: [6, 34] }
  ];

  // Precomputed 15-bit format info for ECC-L (bits 01) and masks 0..7 (with XOR mask 0x5412)
  const FORMAT_BITS_L = [
    0x77c4, 0x72f3, 0x7daa, 0x789d, 0x662f, 0x6318, 0x6c41, 0x6976
  ];

  function toUtf8Bytes(str) {
    if (typeof TextEncoder !== 'undefined') {
      return Array.from(new TextEncoder().encode(str));
    }
    const out = [];
    for (let i = 0; i < str.length; i++) {
      const c = str.charCodeAt(i);
      if (c < 0x80) out.push(c);
      else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f));
      else out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
    }
    return out;
  }

  function buildCodewords(bytes, spec) {
    const bits = [];
    const pushBits = (val, len) => {
      for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
    };

    // Mode indicator: Byte mode (0100), 8-bit character count (versions 1–9)
    pushBits(0b0100, 4);
    pushBits(bytes.length, 8);
    for (const b of bytes) pushBits(b, 8);

    const capacityBits = spec.dataBytes * 8;
    const termLen = Math.min(4, capacityBits - bits.length);
    for (let i = 0; i < termLen; i++) bits.push(0);
    while (bits.length % 8 !== 0) bits.push(0);

    const data = [];
    for (let i = 0; i < bits.length; i += 8) {
      let byte = 0;
      for (let j = 0; j < 8; j++) byte = (byte << 1) | bits[i + j];
      data.push(byte);
    }

    const padBytes = [0xec, 0x11];
    let padIdx = 0;
    while (data.length < spec.dataBytes) {
      data.push(padBytes[padIdx % 2]);
      padIdx++;
    }

    // Split into blocks, compute Reed-Solomon EC, interleave
    const blockSize = Math.floor(spec.dataBytes / spec.blocks);
    const dataBlocks = [];
    const ecBlocks = [];
    let offset = 0;
    for (let b = 0; b < spec.blocks; b++) {
      const slice = data.slice(offset, offset + blockSize);
      offset += blockSize;
      dataBlocks.push(slice);
      ecBlocks.push(rsComputeRemainder(slice, spec.ecLen));
    }

    const finalBytes = [];
    for (let i = 0; i < blockSize; i++) {
      for (let b = 0; b < spec.blocks; b++) finalBytes.push(dataBlocks[b][i]);
    }
    for (let i = 0; i < spec.ecLen; i++) {
      for (let b = 0; b < spec.blocks; b++) finalBytes.push(ecBlocks[b][i]);
    }
    return finalBytes;
  }

  function createMatrix(size) {
    return Array.from({ length: size }, () => new Int8Array(size)); // 0=unset, 1=dark, -1=light
  }

  function setFinder(mat, isFunc, row, col) {
    const size = mat.length;
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const r = row + dr;
        const c = col + dc;
        if (r < 0 || r >= size || c < 0 || c >= size) continue;
        const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        const isDark =
          inOuter &&
          (dr === 0 || dr === 6 || dc === 0 || dc === 6 || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
        mat[r][c] = isDark ? 1 : -1;
        isFunc[r][c] = 1;
      }
    }
  }

  function setAlignment(mat, isFunc, cr, cc) {
    for (let dr = -2; dr <= 2; dr++) {
      for (let dc = -2; dc <= 2; dc++) {
        const isDark = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
        mat[cr + dr][cc + dc] = isDark ? 1 : -1;
        isFunc[cr + dr][cc + dc] = 1;
      }
    }
  }

  function writeFormatBits(mat, maskIdx) {
    const size = mat.length;
    const bits = FORMAT_BITS_L[maskIdx];
    const getBit = (i) => ((bits >> i) & 1 ? 1 : -1);

    // Top-left around finder
    for (let i = 0; i <= 5; i++) mat[8][i] = getBit(14 - i);
    mat[8][7] = getBit(8);
    mat[8][8] = getBit(7);
    mat[7][8] = getBit(6);
    for (let i = 0; i <= 5; i++) mat[5 - i][8] = getBit(5 - i);

    // Top-right & bottom-left
    for (let i = 0; i <= 7; i++) mat[8][size - 1 - i] = getBit(i);
    for (let i = 0; i <= 6; i++) mat[size - 1 - i][8] = getBit(14 - i);
  }

  function maskCond(mask, r, c) {
    switch (mask) {
      case 0: return (r + c) % 2 === 0;
      case 1: return r % 2 === 0;
      case 2: return c % 3 === 0;
      case 3: return (r + c) % 3 === 0;
      case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
      case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
      case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
      default: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
    }
  }

  function penaltyScore(mat) {
    const n = mat.length;
    let score = 0;

    // Rule 1: adjacent modules in row/column
    for (let r = 0; r < n; r++) {
      let run = 1;
      for (let c = 1; c < n; c++) {
        if (mat[r][c] === mat[r][c - 1]) {
          run++;
          if (run === 5) score += 3;
          else if (run > 5) score += 1;
        } else {
          run = 1;
        }
      }
    }
    for (let c = 0; c < n; c++) {
      let run = 1;
      for (let r = 1; r < n; r++) {
        if (mat[r][c] === mat[r - 1][c]) {
          run++;
          if (run === 5) score += 3;
          else if (run > 5) score += 1;
        } else {
          run = 1;
        }
      }
    }

    // Rule 2: 2x2 blocks
    for (let r = 0; r < n - 1; r++) {
      for (let c = 0; c < n - 1; c++) {
        const v = mat[r][c];
        if (v === mat[r][c + 1] && v === mat[r + 1][c] && v === mat[r + 1][c + 1]) {
          score += 3;
        }
      }
    }

    // Rule 4: dark/light balance
    let dark = 0;
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) if (mat[r][c] === 1) dark++;
    }
    const ratio = Math.abs((dark * 100) / (n * n) - 50);
    score += Math.floor(ratio / 5) * 10;
    return score;
  }

  function encodeMatrix(text) {
    const bytes = toUtf8Bytes(String(text || ''));
    // Byte mode uses 4 mode bits + 8 length bits = 12 bits -> need dataBytes >= bytes.length + 2
    const spec = VERSIONS.find((v) => v.dataBytes >= bytes.length + 2);
    if (!spec) return null;

    const size = spec.size;
    const base = createMatrix(size);
    const isFunc = createMatrix(size);

    // Finder patterns
    setFinder(base, isFunc, 0, 0);
    setFinder(base, isFunc, 0, size - 7);
    setFinder(base, isFunc, size - 7, 0);

    // Timing patterns
    for (let i = 8; i < size - 8; i++) {
      const v = i % 2 === 0 ? 1 : -1;
      base[6][i] = v;
      isFunc[6][i] = 1;
      base[i][6] = v;
      isFunc[i][6] = 1;
    }

    // Alignment patterns
    for (const r of spec.align) {
      for (const c of spec.align) {
        if ((r < 8 && c < 8) || (r < 8 && c > size - 9) || (r > size - 9 && c < 8)) continue;
        setAlignment(base, isFunc, r, c);
      }
    }

    // Reserve format info areas & dark module
    for (let i = 0; i <= 8; i++) {
      isFunc[8][i] = 1;
      isFunc[i][8] = 1;
    }
    for (let i = size - 8; i < size; i++) {
      isFunc[8][i] = 1;
      isFunc[i][8] = 1;
    }
    base[size - 8][8] = 1;
    isFunc[size - 8][8] = 1;

    // Place data + EC bits in standard upward/downward 2-column zigzag
    const codewords = buildCodewords(bytes, spec);
    let bitIdx = 0;
    const totalBits = codewords.length * 8;
    let upward = true;
    for (let right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5; // skip vertical timing column
      for (let step = 0; step < size; step++) {
        const r = upward ? size - 1 - step : step;
        for (let dx = 0; dx < 2; dx++) {
          const c = right - dx;
          if (isFunc[r][c]) continue;
          let bit = 0;
          if (bitIdx < totalBits) {
            bit = (codewords[bitIdx >> 3] >> (7 - (bitIdx & 7))) & 1;
            bitIdx++;
          }
          base[r][c] = bit ? 1 : -1;
        }
      }
      upward = !upward;
    }

    // Pick lowest-penalty mask 0..7
    let bestMat = null;
    let bestScore = Infinity;
    for (let m = 0; m < 8; m++) {
      const cand = base.map((row) => Int8Array.from(row));
      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
          if (!isFunc[r][c] && maskCond(m, r, c)) {
            cand[r][c] = cand[r][c] === 1 ? -1 : 1;
          }
        }
      }
      writeFormatBits(cand, m);
      const sc = penaltyScore(cand);
      if (sc < bestScore) {
        bestScore = sc;
        bestMat = cand;
      }
    }
    return bestMat;
  }

  function toSvg(text, opts = {}) {
    const mat = encodeMatrix(text);
    if (!mat) return null;
    const n = mat.length;
    const margin = Number.isFinite(opts.margin) ? opts.margin : 1;
    const dark = opts.dark || '#1f1712';
    const light = opts.light || '#faf4e6';
    const dim = n + margin * 2;

    const parts = [];
    for (let r = 0; r < n; r++) {
      let c = 0;
      while (c < n) {
        if (mat[r][c] === 1) {
          const start = c;
          while (c < n && mat[r][c] === 1) c++;
          parts.push(`M${start + margin} ${r + margin}h${c - start}v1h-${c - start}z`);
        } else {
          c++;
        }
      }
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${dim} ${dim}" shape-rendering="crispEdges"><rect width="${dim}" height="${dim}" fill="${light}"/><path fill="${dark}" d="${parts.join('')}"/></svg>`;
  }

  function toSvgDataUri(text, opts = {}) {
    const svg = toSvg(text, opts);
    if (!svg) return null;
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  }

  window.QuickQR = { encodeMatrix, toSvg, toSvgDataUri };
})();
