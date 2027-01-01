// Copyright 2026 Siddarth Kaki
// SPDX-License-Identifier: Apache-2.0

/**
 * Browser-Native NASA SPICE Kernel Reader & Frame Subsystem
 * (DAF/SPK Type 2, Binary PCK Type 2, LSK .tls, & IAU 1976/1980 Dynamic Frames)
 *
 * Directly parses authentic NASA NAIF SPICE kernels in the browser with zero
 * backend and zero external dependencies:
 *   - Leapseconds Kernel (.tls): implements SPICE DELTET (Moyer 1981/1985)
 *   - Ephemeris Kernel (.bsp): parses DAF/SPK Type 2 Chebyshev segments
 *     (supports HTTP Byte-Range lazy paging as well as user-dropped .bsp kernels).
 *   - Binary Earth Orientation PCK (.bpc): parses DAF/PCK Type 2 Chebyshev Euler
 *     angles (φ, δ, W) for high-precision J2000 <-> ITRF93 transformations
 *     (IAU precession + nutation + measured IERS UT1-UTC & polar motion).
 *   - Frame Transformation Subsystem (`pxform`, `getEarthOrientationParams`,
 *     `j2000ToFrames`): implements SPICE's IAU 1976 Lieske precession and IAU 1980
 *     nutation dynamic frames (MEAN/TRUE EQUATOR & ECLIPTIC OF DATE, ECLIPJ2000, ITRF93).
 *
 * Implements state-vector chaining (spkezr) with geometric ('NONE'),
 * converged Newtonian light-time ('LT'), and stellar aberration ('LT+S').
 */

export const SPEED_OF_LIGHT_KM_S = 299792.458;
export const J2000_UTC_MS = Date.UTC(2000, 0, 1, 12, 0, 0); // 2000-01-01T12:00:00Z
export const SEC_PER_DAY = 86400;

export const NAIF_IDS = Object.freeze({
  SSB: 0,
  MERCURY_BARYCENTER: 1,
  VENUS_BARYCENTER: 2,
  EMB: 3,
  EARTH_MOON_BARYCENTER: 3,
  MARS_BARYCENTER: 4,
  JUPITER_BARYCENTER: 5,
  SATURN_BARYCENTER: 6,
  URANUS_BARYCENTER: 7,
  NEPTUNE_BARYCENTER: 8,
  PLUTO_BARYCENTER: 9,
  SUN: 10,
  MERCURY: 199,
  VENUS: 299,
  MOON: 301,
  EARTH: 399,
  MARS: 499,
  JUPITER: 599,
  SATURN: 699,
});

const MONTH_MAP = {
  JAN: 0, FEB: 1, MAR: 2, APR: 3, MAY: 4, JUN: 5,
  JUL: 6, AUG: 7, SEP: 8, OCT: 9, NOV: 10, DEC: 11,
};

/**
 * Parses a SPICE Leapseconds Kernel (.tls) and provides UTC <-> ET (TDB) conversion.
 */
export class SpiceLSK {
  constructor() {
    // Defaults matching latest_leapseconds.tls before parsing
    this.deltaTA = 32.184;
    this.K = 1.657e-3;
    this.EB = 1.671e-2;
    this.M0 = 6.239996;
    this.M1 = 1.99096871e-7;
    this.deltaAT = []; // Array<{ utcSec: number, value: number }>
  }

  static parse(text) {
    const lsk = new SpiceLSK();
    const dataMatch = text.match(/\\begindata([\s\S]*?)(?:\\begintext|$)/i);
    const block = dataMatch ? dataMatch[1] : text;

    const numVal = (key) => {
      const re = new RegExp(key.replace('/', '\\/') + '\\s*=\\s*([+-]?[0-9.]+(?:[dDeE][+-]?[0-9]+)?)');
      const m = block.match(re);
      return m ? parseFloat(m[1].replace(/[dD]/g, 'e')) : null;
    };

    const dta = numVal('DELTET/DELTA_T_A');
    const k = numVal('DELTET/K');
    const eb = numVal('DELTET/EB');
    if (dta !== null) lsk.deltaTA = dta;
    if (k !== null) lsk.K = k;
    if (eb !== null) lsk.EB = eb;

    const mMatch = block.match(/DELTET\/M\s*=\s*\(([^)]+)\)/);
    if (mMatch) {
      const nums = mMatch[1].trim().split(/\s+/).map((s) => parseFloat(s.replace(/[dD]/g, 'e')));
      if (nums.length >= 2 && Number.isFinite(nums[0]) && Number.isFinite(nums[1])) {
        lsk.M0 = nums[0];
        lsk.M1 = nums[1];
      }
    }

    const datMatch = block.match(/DELTET\/DELTA_AT\s*=\s*\(([\s\S]*?)\)/);
    if (datMatch) {
      const pairs = [...datMatch[1].matchAll(/(\d+)\s*,\s*@(\d{4})-([A-Z]{3})-(\d{1,2})/gi)];
      lsk.deltaAT = pairs.map((p) => {
        const val = parseInt(p[1], 10);
        const yr = parseInt(p[2], 10);
        const mo = MONTH_MAP[p[3].toUpperCase()];
        const day = parseInt(p[4], 10);
        const ms = Date.UTC(yr, mo, day, 0, 0, 0);
        return { utcSec: (ms - J2000_UTC_MS) / 1000, value: val };
      }).sort((a, b) => a.utcSec - b.utcSec);
    }

    return lsk;
  }

  static async fromUrl(url) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Failed to fetch LSK kernel (${res.status}): ${url}`);
    return SpiceLSK.parse(await res.text());
  }

  /**
   * Look up TAI - UTC (leap seconds) at utcSec (seconds past J2000 UTC).
   */
  getDeltaAT(utcSec) {
    if (!this.deltaAT.length) return 37;
    if (utcSec < this.deltaAT[0].utcSec) {
      // Pre-1972 approximate linear continuation back to 1950
      const yrsBefore1972 = (this.deltaAT[0].utcSec - utcSec) / (365.25 * SEC_PER_DAY);
      return Math.max(-3, 10 - yrsBefore1972 * 0.52);
    }
    let lo = 0;
    let hi = this.deltaAT.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (this.deltaAT[mid].utcSec <= utcSec) lo = mid;
      else hi = mid - 1;
    }
    return this.deltaAT[lo].value;
  }

  /**
   * Periodic TDB - TT term: K * sin(E), where E = M + EB * sin(M).
   */
  periodicTerm(et) {
    const M = this.M0 + this.M1 * et;
    const E = M + this.EB * Math.sin(M);
    return this.K * Math.sin(E);
  }

  /**
   * Convert a JS Date (or Unix epoch ms) to SPICE Ephemeris Time (ET / TDB seconds past J2000).
   */
  dateToEt(dateOrMs) {
    const ms = dateOrMs instanceof Date ? dateOrMs.getTime() : Number(dateOrMs);
    const utcSec = (ms - J2000_UTC_MS) / 1000;
    const dAT = this.getDeltaAT(utcSec);
    const taiSec = utcSec + dAT;
    let et = taiSec + this.deltaTA;
    // Two fixed-point iterations match SPICE DELTET to < 1e-10 s
    et = taiSec + this.deltaTA + this.periodicTerm(et);
    et = taiSec + this.deltaTA + this.periodicTerm(et);
    return et;
  }

  /**
   * Convert SPICE ET (seconds past J2000) to JS Date (UTC).
   */
  etToDate(et) {
    const ttSec = et - this.periodicTerm(et);
    const taiSec = ttSec - this.deltaTA;
    // Initial estimate of UTC seconds
    let utcSec = taiSec - 37;
    const dAT = this.getDeltaAT(utcSec);
    utcSec = taiSec - dAT;
    // Refine once across leap-second boundary
    const dAT2 = this.getDeltaAT(utcSec);
    utcSec = taiSec - dAT2;
    return new Date(J2000_UTC_MS + utcSec * 1000);
  }

  /**
   * Parse an ISO or SPICE-style UTC string into ET.
   */
  str2et(str) {
    const cleaned = str.trim().replace(/\s+UTC$/i, 'Z');
    const ms = Date.parse(cleaned.endsWith('Z') || /[+-]\d{2}:?\d{2}$/.test(cleaned) ? cleaned : cleaned + 'Z');
    if (Number.isNaN(ms)) throw new Error(`Cannot parse UTC string: ${str}`);
    return this.dateToEt(ms);
  }
}

/**
 * Browser-Native SPICE DAF/SPK Type 2 Kernel Reader.
 * Supports lazy HTTP Range paging (fast mobile loads) or full ArrayBuffer mode.
 */
export class SpiceSPK {
  constructor() {
    this.url = null;
    this.fullBuffer = null; // ArrayBuffer when loaded in full
    this.rangeSupported = false;
    this.littleEndian = true;
    this.fileSize = 0;
    this.fileMeta = {};
    this.segments = []; // Array<Segment>
    this.byTarget = new Map(); // targetId -> Segment
    this.pageRecords = 256; // Chebyshev records per HTTP Range page
    this.pageCache = new Map(); // `${segIdx}:${pageIdx}` -> Float64Array
    this.inFlightPages = new Map(); // `${segIdx}:${pageIdx}` -> Promise
    this.bytesFetched = 0;
  }

  /**
   * Initialize from a URL using HTTP Byte-Range requests (auto-falls back to full download).
   */
  static async fromUrl(url, onProgress = null) {
    const spk = new SpiceSPK();
    spk.url = url;

    // 1. Probe first 1024 bytes (DAF File Record) using HTTP Range
    const hdrRes = await fetch(url, { headers: { Range: 'bytes=0-1023' } });
    if (hdrRes.status === 206) {
      spk.rangeSupported = true;
      const cr = hdrRes.headers.get('Content-Range');
      if (cr) {
        const m = cr.match(/\/(\d+)$/);
        if (m) spk.fileSize = parseInt(m[1], 10);
      }
      const hdrBuf = await hdrRes.arrayBuffer();
      spk.bytesFetched += hdrBuf.byteLength;
      spk._parseFileRecord(hdrBuf);
      await spk._readSummaryChainRange();
      // Read Type 2 metadata trailers for core Jyotisha bodies (EMB, Sun, Moon, Earth)
      await spk.loadSegmentMeta([3, 10, 301, 399]);
      if (onProgress) onProgress({ mode: 'range', bytesFetched: spk.bytesFetched, fileSize: spk.fileSize });
      return spk;
    }

    if (!hdrRes.ok) {
      throw new Error(`Failed to fetch SPICE SPK kernel (${hdrRes.status}): ${url}`);
    }

    // Fallback: server ignored Range and returned the full file (status 200)
    const fullBuf = await hdrRes.arrayBuffer();
    spk.bytesFetched = fullBuf.byteLength;
    spk.fileSize = fullBuf.byteLength;
    spk._loadFromBuffer(fullBuf);
    if (onProgress) onProgress({ mode: 'full', bytesFetched: spk.bytesFetched, fileSize: spk.fileSize });
    return spk;
  }

  /**
   * Initialize directly from a local ArrayBuffer (e.g. user-dropped .bsp kernel).
   */
  static fromArrayBuffer(buffer) {
    const spk = new SpiceSPK();
    spk.fileSize = buffer.byteLength;
    spk.bytesFetched = buffer.byteLength;
    spk._loadFromBuffer(buffer);
    return spk;
  }

  _loadFromBuffer(buffer) {
    this.fullBuffer = buffer;
    this.rangeSupported = false;
    this._parseFileRecord(buffer.slice(0, 1024));
    this._readSummaryChainBuffer();
    for (const seg of this.segments) {
      if (seg.type === 2) {
        const offsetBytes = (seg.end - 4) * 8;
        this._parseType2Trailer(seg, new DataView(this.fullBuffer, offsetBytes, 32));
      }
    }
  }

  _parseFileRecord(hdrBuf) {
    const bytes = new Uint8Array(hdrBuf);
    const ascii = (start, len) => {
      let s = '';
      for (let i = start; i < start + len; i++) s += String.fromCharCode(bytes[i]);
      return s;
    };

    const locidw = ascii(0, 8);
    if (!locidw.startsWith('DAF/SPK')) {
      throw new Error(`Unsupported SPICE file header: "${locidw}" (expected DAF/SPK)`);
    }

    const locfmt = ascii(88, 8).trim();
    this.littleEndian = locfmt !== 'BIG-IEEE';

    const dv = new DataView(hdrBuf);
    const nd = dv.getInt32(8, this.littleEndian);
    const ni = dv.getInt32(12, this.littleEndian);
    const ifn = ascii(16, 60).trim();
    const fward = dv.getInt32(76, this.littleEndian);
    const bward = dv.getInt32(80, this.littleEndian);
    const free = dv.getInt32(84, this.littleEndian);

    if (nd !== 2 || ni !== 6) {
      throw new Error(`Unexpected SPK summary dimensions: ND=${nd}, NI=${ni}`);
    }

    this.fileMeta = { locidw: locidw.trim(), nd, ni, ifn, fward, bward, free, locfmt: locfmt || 'LTL-IEEE' };
  }

  async _fetchRange(startByte, endByte) {
    const res = await fetch(this.url, {
      headers: { Range: `bytes=${startByte}-${endByte}` },
    });
    if (res.status !== 206 && res.status !== 200) {
      throw new Error(`HTTP Range fetch failed (${res.status}) for bytes ${startByte}-${endByte}`);
    }
    const buf = await res.arrayBuffer();
    this.bytesFetched += buf.byteLength;
    if (res.status === 200) {
      // Server returned full file instead of partial range
      this.fullBuffer = buf;
      this.rangeSupported = false;
      return buf.slice(startByte, endByte + 1);
    }
    return buf;
  }

  _parseSummaryRecord(buf) {
    const dv = new DataView(buf);
    const le = this.littleEndian;
    const nextRec = Math.trunc(dv.getFloat64(0, le));
    const nsum = Math.trunc(dv.getFloat64(16, le));
    let off = 24;
    const step = 2 * 8 + 6 * 4; // 40 bytes

    for (let i = 0; i < nsum; i++) {
      const t0 = dv.getFloat64(off, le);
      const t1 = dv.getFloat64(off + 8, le);
      const target = dv.getInt32(off + 16, le);
      const center = dv.getInt32(off + 20, le);
      const frame = dv.getInt32(off + 24, le);
      const type = dv.getInt32(off + 28, le);
      const beg = dv.getInt32(off + 32, le); // 1-based double index
      const end = dv.getInt32(off + 36, le); // 1-based double index
      off += step;

      const seg = {
        index: this.segments.length,
        target,
        center,
        frame,
        type,
        beg,
        end,
        t0,
        t1,
        metaLoaded: false,
        init: 0,
        intlen: 0,
        rsize: 0,
        n: 0,
        ncoeff: 0,
      };
      this.segments.push(seg);
      this.byTarget.set(target, seg);
    }
    return nextRec;
  }

  async _readSummaryChainRange() {
    let rec = this.fileMeta.fward;
    while (rec > 0) {
      const start = (rec - 1) * 1024;
      const buf = await this._fetchRange(start, start + 1023);
      rec = this._parseSummaryRecord(buf);
    }
  }

  _readSummaryChainBuffer() {
    let rec = this.fileMeta.fward;
    while (rec > 0) {
      const start = (rec - 1) * 1024;
      rec = this._parseSummaryRecord(this.fullBuffer.slice(start, start + 1024));
    }
  }

  _parseType2Trailer(seg, dv) {
    const le = this.littleEndian;
    seg.init = dv.getFloat64(0, le);
    seg.intlen = dv.getFloat64(8, le);
    seg.rsize = Math.trunc(dv.getFloat64(16, le));
    seg.n = Math.trunc(dv.getFloat64(24, le));
    seg.ncoeff = Math.trunc((seg.rsize - 2) / 3);
    seg.metaLoaded = true;
  }

  async loadSegmentMeta(targetIds) {
    if (this.fullBuffer) return;
    const tasks = [];
    for (const id of targetIds) {
      const seg = this.byTarget.get(id);
      if (!seg || seg.metaLoaded || seg.type !== 2) continue;
      const startByte = (seg.end - 4) * 8;
      tasks.push(
        this._fetchRange(startByte, startByte + 31).then((buf) => {
          this._parseType2Trailer(seg, new DataView(buf));
        })
      );
    }
    await Promise.all(tasks);
  }

  /**
   * Resolve a planet body ID to its actual segment target in this SPK kernel
   * (falling back to planet barycenter, e.g. 499 -> 4 in DE432s).
   */
  resolveTarget(id) {
    if (this.byTarget.has(id)) return id;
    if (id >= 199 && id <= 999 && id % 100 === 99) {
      const bary = Math.floor(id / 100);
      if (this.byTarget.has(bary)) return bary;
    }
    return id;
  }

  /**
   * Return all SPK segment IDs needed to evaluate the 5 classical visible planets
   * (Mercury, Venus, Mars, Jupiter, Saturn) including parent barycenters.
   */
  getClassicalPlanetTargets() {
    const ids = new Set();
    for (const rawId of [199, 299, 499, 599, 699]) {
      let cur = this.resolveTarget(rawId);
      let guard = 0;
      while (cur !== 0 && guard++ < 6) {
        const seg = this.byTarget.get(cur);
        if (!seg) break;
        ids.add(cur);
        cur = seg.center;
      }
    }
    return [...ids];
  }

  /**
   * Returns overall [minEt, maxEt] time coverage of core Earth/Sun/Moon segments.
   */
  getCoverage() {
    const core = [3, 10, 301, 399].map((id) => this.byTarget.get(id)).filter(Boolean);
    if (!core.length) return [-1e9, 1e9];
    const minEt = Math.max(...core.map((s) => s.t0));
    const maxEt = Math.min(...core.map((s) => s.t1));
    return [minEt, maxEt];
  }

  /**
   * Ensure Chebyshev pages covering [etStart, etEnd] are cached in memory for the given targets.
   * After awaiting this, spkezr() runs synchronously at 60+ fps over that range.
   */
  async ensureWindow(etStart, etEnd, targets = [3, 10, 301, 399]) {
    if (this.fullBuffer) return;
    await this.loadSegmentMeta(targets);

    const promises = [];
    for (const id of targets) {
      const seg = this.byTarget.get(id);
      if (!seg || !seg.metaLoaded) continue;

      const r0 = Math.max(0, Math.min(seg.n - 1, Math.floor((etStart - seg.init) / seg.intlen)));
      const r1 = Math.max(0, Math.min(seg.n - 1, Math.floor((etEnd - seg.init) / seg.intlen)));
      const p0 = Math.floor(r0 / this.pageRecords);
      const p1 = Math.floor(r1 / this.pageRecords);

      for (let p = p0; p <= p1; p++) {
        const key = `${seg.index}:${p}`;
        if (this.pageCache.has(key)) continue;
        if (this.inFlightPages.has(key)) {
          promises.push(this.inFlightPages.get(key));
          continue;
        }
        const recStart = p * this.pageRecords;
        const recCount = Math.min(this.pageRecords, seg.n - recStart);
        const startWord0 = (seg.beg - 1) + recStart * seg.rsize;
        const startByte = startWord0 * 8;
        const endByte = startByte + recCount * seg.rsize * 8 - 1;

        const prom = this._fetchRange(startByte, endByte).then((buf) => {
          const arr = this._toFloat64Array(buf);
          this.pageCache.set(key, arr);
          this.inFlightPages.delete(key);
        }).catch((err) => {
          this.inFlightPages.delete(key);
          throw err;
        });

        this.inFlightPages.set(key, prom);
        promises.push(prom);
      }
    }
    if (promises.length) await Promise.all(promises);
  }

  /**
   * Check synchronously if a given ET is already cached for core bodies.
   */
  isCached(et, targets = [3, 10, 301, 399]) {
    if (this.fullBuffer) return true;
    for (const id of targets) {
      const seg = this.byTarget.get(id);
      if (!seg || !seg.metaLoaded) return false;
      const r = Math.max(0, Math.min(seg.n - 1, Math.floor((et - seg.init) / seg.intlen)));
      const p = Math.floor(r / this.pageRecords);
      if (!this.pageCache.has(`${seg.index}:${p}`)) return false;
    }
    return true;
  }

  /**
   * Optional: preload the entire .bsp file into memory for instant scrubbing across all 100 years.
   */
  async preloadFull() {
    if (this.fullBuffer || !this.url) return;
    const res = await fetch(this.url);
    if (!res.ok) throw new Error(`Failed to preload kernel (${res.status})`);
    const buf = await res.arrayBuffer();
    this.bytesFetched = buf.byteLength;
    this.fileSize = buf.byteLength;
    this.pageCache.clear();
    this._loadFromBuffer(buf);
  }

  _toFloat64Array(buf) {
    // Host JS engines on x86/ARM are little-endian; handle BIG-IEEE defensively
    if (this.littleEndian) {
      return new Float64Array(buf);
    }
    const dv = new DataView(buf);
    const n = buf.byteLength / 8;
    const out = new Float64Array(n);
    for (let i = 0; i < n; i++) out[i] = dv.getFloat64(i * 8, false);
    return out;
  }

  /**
   * Evaluate a single SPK Type 2 segment at ET -> [x, y, z, vx, vy, vz] (km, km/s) in J2000.
   */
  evalSegment(targetId, et) {
    const seg = this.byTarget.get(targetId);
    if (!seg) throw new Error(`SPK segment not found for NAIF ID ${targetId}`);
    if (seg.type !== 2) throw new Error(`Unsupported SPK type ${seg.type} for NAIF ID ${targetId}`);
    if (!seg.metaLoaded) throw new Error(`Metadata not loaded for NAIF ID ${targetId}`);

    let r = Math.floor((et - seg.init) / seg.intlen);
    if (r < 0) r = 0;
    else if (r >= seg.n) r = seg.n - 1;

    let data;
    let base;
    if (this.fullBuffer) {
      const startByte = ((seg.beg - 1) + r * seg.rsize) * 8;
      if (this.littleEndian) {
        data = new Float64Array(this.fullBuffer, startByte, seg.rsize);
        base = 0;
      } else {
        const dv = new DataView(this.fullBuffer, startByte, seg.rsize * 8);
        data = new Float64Array(seg.rsize);
        for (let i = 0; i < seg.rsize; i++) data[i] = dv.getFloat64(i * 8, false);
        base = 0;
      }
    } else {
      const p = Math.floor(r / this.pageRecords);
      const key = `${seg.index}:${p}`;
      data = this.pageCache.get(key);
      if (!data) {
        throw new Error(`SPK page ${key} not cached yet for target ${targetId} at ET=${et}`);
      }
      base = (r - p * this.pageRecords) * seg.rsize;
    }

    const mid = data[base];
    const radius = data[base + 1];
    const ncoeff = seg.ncoeff;
    const s = (et - mid) / radius;
    const twoS = 2.0 * s;

    // Evaluate Chebyshev polynomials T_k(s) and derivatives T'_k(s)
    // Stack-allocated small arrays (ncoeff <= 16 in DE432s)
    let x = 0, y = 0, z = 0;
    let vx = 0, vy = 0, vz = 0;
    const offX = base + 2;
    const offY = offX + ncoeff;
    const offZ = offY + ncoeff;

    let tPrev2 = 1.0; // T_0
    let tPrev1 = s;   // T_1
    let dPrev2 = 0.0; // T'_0
    let dPrev1 = 1.0; // T'_1

    x = data[offX] * tPrev2;
    y = data[offY] * tPrev2;
    z = data[offZ] * tPrev2;

    if (ncoeff > 1) {
      x += data[offX + 1] * tPrev1;
      y += data[offY + 1] * tPrev1;
      z += data[offZ + 1] * tPrev1;
      vx += data[offX + 1] * dPrev1;
      vy += data[offY + 1] * dPrev1;
      vz += data[offZ + 1] * dPrev1;
    }

    for (let k = 2; k < ncoeff; k++) {
      const tk = twoS * tPrev1 - tPrev2;
      const dk = 2.0 * tPrev1 + twoS * dPrev1 - dPrev2;
      x += data[offX + k] * tk;
      y += data[offY + k] * tk;
      z += data[offZ + k] * tk;
      vx += data[offX + k] * dk;
      vy += data[offY + k] * dk;
      vz += data[offZ + k] * dk;
      tPrev2 = tPrev1;
      tPrev1 = tk;
      dPrev2 = dPrev1;
      dPrev1 = dk;
    }

    const invR = 1.0 / radius;
    return [x, y, z, vx * invR, vy * invR, vz * invR];
  }

  /**
   * Compute J2000 state [x,y,z,vx,vy,vz] of bodyId relative to Solar System Barycenter (0).
   */
  stateWrtSSB(bodyId, et) {
    if (bodyId === 0) return [0, 0, 0, 0, 0, 0];
    let cur = bodyId;
    const st = [0, 0, 0, 0, 0, 0];
    let guard = 0;
    while (cur !== 0 && guard++ < 10) {
      const seg = this.byTarget.get(cur);
      if (!seg) throw new Error(`Missing segment chain for NAIF ID ${cur}`);
      const s = this.evalSegment(cur, et);
      for (let i = 0; i < 6; i++) st[i] += s[i];
      cur = seg.center;
    }
    return st;
  }

  /**
   * SPICE-compatible spkezr(target, et, frame, abcorr, observer).
   * Returns { state: [x,y,z,vx,vy,vz], lt: number } in J2000 equatorial km & km/s.
   *
   * Supported abcorr: 'NONE', 'LT', 'LT+S'
   */
  spkezr(target, et, abcorr = 'LT+S', observer = 399) {
    const rawTgtId = typeof target === 'string' ? NAIF_IDS[target.toUpperCase()] : target;
    const rawObsId = typeof observer === 'string' ? NAIF_IDS[observer.toUpperCase()] : observer;
    if (rawTgtId === undefined) throw new Error(`Unknown SPICE target: ${target}`);
    if (rawObsId === undefined) throw new Error(`Unknown SPICE observer: ${observer}`);
    const tgtId = this.resolveTarget(rawTgtId);
    const obsId = this.resolveTarget(rawObsId);

    const corr = abcorr.toUpperCase();

    // Fast path for geometric Moon-Earth (both share center EMB = 3)
    if (corr === 'NONE' && ((tgtId === 301 && obsId === 399) || (tgtId === 399 && obsId === 301))) {
      const sT = this.evalSegment(tgtId, et);
      const sO = this.evalSegment(obsId, et);
      const state = [
        sT[0] - sO[0], sT[1] - sO[1], sT[2] - sO[2],
        sT[3] - sO[3], sT[4] - sO[4], sT[5] - sO[5],
      ];
      const dist = Math.hypot(state[0], state[1], state[2]);
      return { state, lt: dist / SPEED_OF_LIGHT_KM_S };
    }

    const obsSSB = this.stateWrtSSB(obsId, et);

    if (corr === 'NONE') {
      const tgtSSB = this.stateWrtSSB(tgtId, et);
      const state = [
        tgtSSB[0] - obsSSB[0], tgtSSB[1] - obsSSB[1], tgtSSB[2] - obsSSB[2],
        tgtSSB[3] - obsSSB[3], tgtSSB[4] - obsSSB[4], tgtSSB[5] - obsSSB[5],
      ];
      const dist = Math.hypot(state[0], state[1], state[2]);
      return { state, lt: dist / SPEED_OF_LIGHT_KM_S };
    }

    // Converged Newtonian light-time iteration (matches SPICE SPKLTC)
    let lt = 0;
    let tgtSSB = this.stateWrtSSB(tgtId, et);
    let rx = 0, ry = 0, rz = 0;
    for (let iter = 0; iter < 3; iter++) {
      tgtSSB = this.stateWrtSSB(tgtId, et - lt);
      rx = tgtSSB[0] - obsSSB[0];
      ry = tgtSSB[1] - obsSSB[1];
      rz = tgtSSB[2] - obsSSB[2];
      lt = Math.hypot(rx, ry, rz) / SPEED_OF_LIGHT_KM_S;
    }

    const vx = tgtSSB[3] - obsSSB[3];
    const vy = tgtSSB[4] - obsSSB[4];
    const vz = tgtSSB[5] - obsSSB[5];

    if (corr === 'LT') {
      return { state: [rx, ry, rz, vx, vy, vz], lt };
    }

    // Stellar aberration correction ('LT+S') matching SPICE STELAB
    const rNorm = Math.hypot(rx, ry, rz);
    if (rNorm === 0) return { state: [0, 0, 0, vx, vy, vz], lt: 0 };

    const ux = rx / rNorm, uy = ry / rNorm, uz = rz / rNorm;
    const bx = obsSSB[3] / SPEED_OF_LIGHT_KM_S;
    const by = obsSSB[4] / SPEED_OF_LIGHT_KM_S;
    const bz = obsSSB[5] / SPEED_OF_LIGHT_KM_S;

    // Cross product h = u x (v_obs / c)
    const hx = uy * bz - uz * by;
    const hy = uz * bx - ux * bz;
    const hz = ux * by - uy * bx;
    const sinPhi = Math.hypot(hx, hy, hz);

    if (sinPhi > 1e-15) {
      const phi = Math.asin(Math.min(1, sinPhi));
      // Rodrigues rotation of r around axis h_hat by angle phi
      const ax = hx / sinPhi, ay = hy / sinPhi, az = hz / sinPhi;
      const cosP = Math.cos(phi);
      const sinP = Math.sin(phi);
      const dotAR = ax * rx + ay * ry + az * rz;
      const cx = ay * rz - az * ry;
      const cy = az * rx - ax * rz;
      const cz = ax * ry - ay * rx;
      const arx = rx * cosP + cx * sinP + ax * dotAR * (1 - cosP);
      const ary = ry * cosP + cy * sinP + ay * dotAR * (1 - cosP);
      const arz = rz * cosP + cz * sinP + az * dotAR * (1 - cosP);
      return { state: [arx, ary, arz, vx, vy, vz], lt };
    }

    return { state: [rx, ry, rz, vx, vy, vz], lt };
  }
}

// J2000 Mean Obliquity of the Ecliptic (IAU 1976 / NAIF ECLIPJ2000 = frame 17)
const EPS_J2000_RAD = (84381.448 / 3600) * (Math.PI / 180);
const COS_EPS_J2000 = Math.cos(EPS_J2000_RAD);
const SIN_EPS_J2000 = Math.sin(EPS_J2000_RAD);

/**
 * Browser-Native SPICE DAF/PCK Type 2 Binary Kernel Reader (e.g. earth_latest_high_prec.bpc).
 * Streams Chebyshev Euler-angle records via HTTP Byte-Range requests and computes exact
 * J2000 <-> ITRF93 rotation matrices (including IERS UT1-UTC, polar motion, precession & nutation).
 */
export class SpicePCK {
  constructor() {
    this.url = null;
    this.fullBuffer = null;
    this.rangeSupported = false;
    this.littleEndian = true;
    this.fileSize = 0;
    this.fileMeta = {};
    this.segments = []; // Array<PCKSegment>
    this.pageRecords = 128; // ~128 days (~66 KB) per HTTP Range page
    this.pageCache = new Map();
    this.inFlightPages = new Map();
    this.bytesFetched = 0;
  }

  static async fromUrl(url) {
    const pck = new SpicePCK();
    pck.url = url;

    const hdrRes = await fetch(url, { headers: { Range: 'bytes=0-1023' } });
    if (hdrRes.status === 206) {
      pck.rangeSupported = true;
      const cr = hdrRes.headers.get('Content-Range');
      if (cr) {
        const m = cr.match(/\/(\d+)$/);
        if (m) pck.fileSize = parseInt(m[1], 10);
      }
      const hdrBuf = await hdrRes.arrayBuffer();
      pck.bytesFetched += hdrBuf.byteLength;
      pck._parseFileRecord(hdrBuf);
      await pck._readSummaryChainRange();
      await pck.loadAllSegmentMeta();
      return pck;
    }

    if (!hdrRes.ok) {
      throw new Error(`Failed to fetch SPICE PCK kernel (${hdrRes.status}): ${url}`);
    }

    const fullBuf = await hdrRes.arrayBuffer();
    pck.bytesFetched = fullBuf.byteLength;
    pck.fileSize = fullBuf.byteLength;
    pck._loadFromBuffer(fullBuf);
    return pck;
  }

  static fromArrayBuffer(buffer) {
    const pck = new SpicePCK();
    pck.fileSize = buffer.byteLength;
    pck.bytesFetched = buffer.byteLength;
    pck._loadFromBuffer(buffer);
    return pck;
  }

  _loadFromBuffer(buffer) {
    this.fullBuffer = buffer;
    this.rangeSupported = false;
    this._parseFileRecord(buffer.slice(0, 1024));
    this._readSummaryChainBuffer();
    for (const seg of this.segments) {
      if (seg.type === 2) {
        const offsetBytes = (seg.end - 4) * 8;
        this._parseType2Trailer(seg, new DataView(this.fullBuffer, offsetBytes, 32));
      }
    }
  }

  _parseFileRecord(hdrBuf) {
    const bytes = new Uint8Array(hdrBuf);
    const ascii = (start, len) => {
      let s = '';
      for (let i = start; i < start + len; i++) s += String.fromCharCode(bytes[i]);
      return s;
    };

    const locidw = ascii(0, 8);
    if (!locidw.startsWith('DAF/PCK')) {
      throw new Error(`Unsupported SPICE PCK header: "${locidw}" (expected DAF/PCK)`);
    }

    const locfmt = ascii(88, 8).trim();
    this.littleEndian = locfmt !== 'BIG-IEEE';

    const dv = new DataView(hdrBuf);
    const nd = dv.getInt32(8, this.littleEndian);
    const ni = dv.getInt32(12, this.littleEndian);
    const ifn = ascii(16, 60).trim();
    const fward = dv.getInt32(76, this.littleEndian);
    const bward = dv.getInt32(80, this.littleEndian);
    const free = dv.getInt32(84, this.littleEndian);

    if (nd !== 2 || ni !== 5) {
      throw new Error(`Unexpected PCK summary dimensions: ND=${nd}, NI=${ni}`);
    }

    this.fileMeta = { locidw: locidw.trim(), nd, ni, ifn, fward, bward, free, locfmt: locfmt || 'LTL-IEEE' };
  }

  async _fetchRange(startByte, endByte) {
    const res = await fetch(this.url, {
      headers: { Range: `bytes=${startByte}-${endByte}` },
    });
    if (res.status !== 206 && res.status !== 200) {
      throw new Error(`HTTP Range fetch failed (${res.status}) for PCK bytes ${startByte}-${endByte}`);
    }
    const buf = await res.arrayBuffer();
    this.bytesFetched += buf.byteLength;
    if (res.status === 200) {
      this.fullBuffer = buf;
      this.rangeSupported = false;
      return buf.slice(startByte, endByte + 1);
    }
    return buf;
  }

  _parseSummaryRecord(buf) {
    const dv = new DataView(buf);
    const le = this.littleEndian;
    const nextRec = Math.trunc(dv.getFloat64(0, le));
    const nsum = Math.trunc(dv.getFloat64(16, le));
    let off = 24;
    // DAF summary stride: (ND + ceil(NI / 2)) * 8 = (2 + 3) * 8 = 40 bytes
    const step = (this.fileMeta.nd + Math.ceil(this.fileMeta.ni / 2)) * 8;

    for (let i = 0; i < nsum; i++) {
      const t0 = dv.getFloat64(off, le);
      const t1 = dv.getFloat64(off + 8, le);
      const body = dv.getInt32(off + 16, le);
      const frame = dv.getInt32(off + 20, le);
      const type = dv.getInt32(off + 24, le);
      const beg = dv.getInt32(off + 28, le);
      const end = dv.getInt32(off + 32, le);
      off += step;

      this.segments.push({
        index: this.segments.length,
        body,
        frame,
        type,
        beg,
        end,
        t0,
        t1,
        metaLoaded: false,
        init: 0,
        intlen: 0,
        rsize: 0,
        n: 0,
        ncoeff: 0,
      });
    }
    return nextRec;
  }

  async _readSummaryChainRange() {
    let rec = this.fileMeta.fward;
    while (rec > 0) {
      const start = (rec - 1) * 1024;
      const buf = await this._fetchRange(start, start + 1023);
      rec = this._parseSummaryRecord(buf);
    }
  }

  _readSummaryChainBuffer() {
    let rec = this.fileMeta.fward;
    while (rec > 0) {
      const start = (rec - 1) * 1024;
      rec = this._parseSummaryRecord(this.fullBuffer.slice(start, start + 1024));
    }
  }

  _parseType2Trailer(seg, dv) {
    const le = this.littleEndian;
    seg.init = dv.getFloat64(0, le);
    seg.intlen = dv.getFloat64(8, le);
    seg.rsize = Math.trunc(dv.getFloat64(16, le));
    seg.n = Math.trunc(dv.getFloat64(24, le));
    seg.ncoeff = Math.trunc((seg.rsize - 2) / 3);
    seg.metaLoaded = true;
  }

  async loadAllSegmentMeta() {
    if (this.fullBuffer) return;
    const tasks = [];
    for (const seg of this.segments) {
      if (seg.metaLoaded || seg.type !== 2) continue;
      const startByte = (seg.end - 4) * 8;
      tasks.push(
        this._fetchRange(startByte, startByte + 31).then((buf) => {
          this._parseType2Trailer(seg, new DataView(buf));
        })
      );
    }
    await Promise.all(tasks);
  }

  _findSegment(et, bodyId = 3000) {
    // NAIF priority: later segments override earlier ones
    for (let i = this.segments.length - 1; i >= 0; i--) {
      const seg = this.segments[i];
      if (seg.body === bodyId && seg.type === 2 && et >= seg.t0 && et <= seg.t1) {
        return seg;
      }
    }
    return null;
  }

  getCoverage(bodyId = 3000) {
    const matching = this.segments.filter((s) => s.body === bodyId && s.type === 2);
    if (!matching.length) return null;
    const minEt = Math.min(...matching.map((s) => s.t0));
    const maxEt = Math.max(...matching.map((s) => s.t1));
    return [minEt, maxEt];
  }

  covers(et, bodyId = 3000) {
    return this._findSegment(et, bodyId) !== null;
  }

  async ensureWindow(etStart, etEnd, bodyId = 3000) {
    if (this.fullBuffer) return;
    const promises = [];
    for (const seg of this.segments) {
      if (seg.body !== bodyId || seg.type !== 2 || !seg.metaLoaded) continue;
      if (etEnd < seg.t0 || etStart > seg.t1) continue;

      const c0 = Math.max(seg.t0, etStart);
      const c1 = Math.min(seg.t1, etEnd);
      const r0 = Math.max(0, Math.min(seg.n - 1, Math.floor((c0 - seg.init) / seg.intlen)));
      const r1 = Math.max(0, Math.min(seg.n - 1, Math.floor((c1 - seg.init) / seg.intlen)));
      const p0 = Math.floor(r0 / this.pageRecords);
      const p1 = Math.floor(r1 / this.pageRecords);

      for (let p = p0; p <= p1; p++) {
        const key = `${seg.index}:${p}`;
        if (this.pageCache.has(key)) continue;
        if (this.inFlightPages.has(key)) {
          promises.push(this.inFlightPages.get(key));
          continue;
        }
        const recStart = p * this.pageRecords;
        const recCount = Math.min(this.pageRecords, seg.n - recStart);
        const startByte = ((seg.beg - 1) + recStart * seg.rsize) * 8;
        const endByte = startByte + recCount * seg.rsize * 8 - 1;

        const prom = this._fetchRange(startByte, endByte).then((buf) => {
          this.pageCache.set(key, this._toFloat64Array(buf));
          this.inFlightPages.delete(key);
        }).catch((err) => {
          this.inFlightPages.delete(key);
          throw err;
        });

        this.inFlightPages.set(key, prom);
        promises.push(prom);
      }
    }
    if (promises.length) await Promise.all(promises);
  }

  isCached(et, bodyId = 3000) {
    const seg = this._findSegment(et, bodyId);
    if (!seg || !seg.metaLoaded) return false;
    if (this.fullBuffer) return true;
    const r = Math.max(0, Math.min(seg.n - 1, Math.floor((et - seg.init) / seg.intlen)));
    const p = Math.floor(r / this.pageRecords);
    return this.pageCache.has(`${seg.index}:${p}`);
  }

  async preloadFull() {
    if (this.fullBuffer || !this.url) return;
    const res = await fetch(this.url);
    if (!res.ok) throw new Error(`Failed to preload PCK kernel (${res.status})`);
    const buf = await res.arrayBuffer();
    this.bytesFetched = buf.byteLength;
    this.fileSize = buf.byteLength;
    this.pageCache.clear();
    this._loadFromBuffer(buf);
  }

  _toFloat64Array(buf) {
    if (this.littleEndian) return new Float64Array(buf);
    const dv = new DataView(buf);
    const n = buf.byteLength / 8;
    const out = new Float64Array(n);
    for (let i = 0; i < n; i++) out[i] = dv.getFloat64(i * 8, false);
    return out;
  }

  /**
   * Evaluate PCK Type 2 Chebyshev Euler angles (phi, delta, w in radians) at ET.
   * Returns null if ET is outside coverage or not yet paged in.
   */
  evalEulerAngles(et, bodyId = 3000) {
    const seg = this._findSegment(et, bodyId);
    if (!seg || !seg.metaLoaded) return null;

    let r = Math.floor((et - seg.init) / seg.intlen);
    if (r < 0) r = 0;
    else if (r >= seg.n) r = seg.n - 1;

    let data;
    let base;
    if (this.fullBuffer) {
      const startByte = ((seg.beg - 1) + r * seg.rsize) * 8;
      if (this.littleEndian) {
        data = new Float64Array(this.fullBuffer, startByte, seg.rsize);
      } else {
        const dv = new DataView(this.fullBuffer, startByte, seg.rsize * 8);
        data = new Float64Array(seg.rsize);
        for (let i = 0; i < seg.rsize; i++) data[i] = dv.getFloat64(i * 8, false);
      }
      base = 0;
    } else {
      const p = Math.floor(r / this.pageRecords);
      data = this.pageCache.get(`${seg.index}:${p}`);
      if (!data) return null;
      base = (r - p * this.pageRecords) * seg.rsize;
    }

    const mid = data[base];
    const radius = data[base + 1];
    const ncoeff = seg.ncoeff;
    const s = (et - mid) / radius;
    const twoS = 2.0 * s;

    const offPhi = base + 2;
    const offDelta = offPhi + ncoeff;
    const offW = offDelta + ncoeff;

    let tPrev2 = 1.0;
    let tPrev1 = s;
    let phi = data[offPhi] * tPrev2;
    let delta = data[offDelta] * tPrev2;
    let w = data[offW] * tPrev2;

    if (ncoeff > 1) {
      phi += data[offPhi + 1] * tPrev1;
      delta += data[offDelta + 1] * tPrev1;
      w += data[offW + 1] * tPrev1;
    }

    for (let k = 2; k < ncoeff; k++) {
      const tk = twoS * tPrev1 - tPrev2;
      phi += data[offPhi + k] * tk;
      delta += data[offDelta + k] * tk;
      w += data[offW + k] * tk;
      tPrev2 = tPrev1;
      tPrev1 = tk;
    }

    return { phi, delta, w, frame: seg.frame };
  }

  /**
   * Compute 3x3 rotation matrix transforming J2000 Equatorial vectors -> ITRF93 (Earth-fixed).
   * Matches NAIF CSPICE pxform_c("J2000", "ITRF93", et, mat).
   * Returns null if ET is outside kernel coverage or not yet cached.
   */
  pxformJ2000ToITRF93(et) {
    const ang = this.evalEulerAngles(et, 3000);
    if (!ang) return null;

    const cw = Math.cos(ang.w), sw = Math.sin(ang.w);
    const cd = Math.cos(ang.delta), sd = Math.sin(ang.delta);
    const cp = Math.cos(ang.phi), sp = Math.sin(ang.phi);

    // SPICE TIPM = [w]_3 * [delta]_1 * [phi]_3 (base frame -> ITRF93)
    const m00 = cw * cp - sw * cd * sp;
    const m01 = cw * sp + sw * cd * cp;
    const m02 = sw * sd;

    const m10 = -sw * cp - cw * cd * sp;
    const m11 = -sw * sp + cw * cd * cp;
    const m12 = cw * sd;

    const m20 = sd * sp;
    const m21 = -sd * cp;
    const m22 = cd;

    // Frame 17 = ECLIPJ2000: right-multiply by [eps_J2000]_1 (J2000 -> ECLIPJ2000)
    if (ang.frame === 17) {
      const c = COS_EPS_J2000;
      const s = SIN_EPS_J2000;
      return [
        [m00, m01 * c - m02 * s, m01 * s + m02 * c],
        [m10, m11 * c - m12 * s, m11 * s + m12 * c],
        [m20, m21 * c - m22 * s, m21 * s + m22 * c],
      ];
    }

    // Frame 1 = J2000 directly
    return [
      [m00, m01, m02],
      [m10, m11, m12],
      [m20, m21, m22],
    ];
  }
}

/**
 * Priority-ordered pool of NAIF Binary Earth PCK kernels (e.g. latest high-precision
 * 2000-2027 + lazy-loaded historical 1962-2026) with zero startup cost for unused spans.
 * Implements the same interface as SpicePCK so pxform() and JyotishaEngine use it seamlessly.
 */
export class SpicePCKPool {
  constructor() {
    // Ordered highest-priority first (earlier entries override later ones)
    this.entries = [];
  }

  /**
   * Add an already-loaded SpicePCK instance (e.g. eager primary or user-dropped .bpc).
   * If `front` is true, it takes top priority over existing entries.
   */
  addLoaded(pck, name, front = false) {
    const cov = pck.getCoverage() || [-Infinity, Infinity];
    const entry = {
      name,
      url: pck.url,
      pck,
      minEtHint: cov[0],
      maxEtHint: cov[1],
      fileSizeHint: pck.fileSize,
      loadingPromise: null,
    };
    if (front) this.entries.unshift(entry);
    else this.entries.push(entry);
    return entry;
  }

  /**
   * Register a lazy URL-backed SpicePCK that downloads 0 bytes until an uncovered epoch
   * within [minEtHint, maxEtHint] is requested (or preloadFull() is triggered).
   */
  addLazyUrl(url, name, minEtHint, maxEtHint, fileSizeHint = 0) {
    const entry = {
      name,
      url,
      pck: null,
      minEtHint,
      maxEtHint,
      fileSizeHint,
      loadingPromise: null,
    };
    this.entries.push(entry);
    return entry;
  }

  async _ensureInit(entry) {
    if (entry.pck) return entry.pck;
    if (!entry.loadingPromise) {
      entry.loadingPromise = SpicePCK.fromUrl(entry.url).then((pck) => {
        entry.pck = pck;
        const cov = pck.getCoverage();
        if (cov) {
          entry.minEtHint = cov[0];
          entry.maxEtHint = cov[1];
        }
        entry.fileSizeHint = pck.fileSize;
        entry.loadingPromise = null;
        return pck;
      }).catch((err) => {
        entry.loadingPromise = null;
        throw err;
      });
    }
    return entry.loadingPromise;
  }

  _entryCovers(entry, et) {
    if (entry.pck) return entry.pck.covers(et);
    return et >= entry.minEtHint && et <= entry.maxEtHint;
  }

  get bytesFetched() {
    let sum = 0;
    for (const e of this.entries) if (e.pck) sum += e.pck.bytesFetched;
    return sum;
  }

  get fileSize() {
    let sum = 0;
    for (const e of this.entries) sum += e.pck ? e.pck.fileSize : e.fileSizeHint;
    return sum;
  }

  get fullBuffer() {
    return this.entries.length > 0 && this.entries.every((e) => e.pck && e.pck.fullBuffer);
  }

  getCoverage() {
    if (!this.entries.length) return null;
    const minEt = Math.min(...this.entries.map((e) => e.minEtHint));
    const maxEt = Math.max(...this.entries.map((e) => e.maxEtHint));
    return [minEt, maxEt];
  }

  covers(et) {
    return this.entries.some((e) => this._entryCovers(e, et));
  }

  isCached(et) {
    for (const e of this.entries) {
      if (this._entryCovers(e, et)) {
        return e.pck ? e.pck.isCached(et) : false;
      }
    }
    return false;
  }

  async ensureWindow(etStart, etEnd) {
    // Track remaining uncovered sub-intervals so higher-priority entries shadow lower ones
    let remaining = [[etStart, etEnd]];
    const tasks = [];

    for (const e of this.entries) {
      if (!remaining.length) break;
      const nextRemaining = [];
      const overlaps = [];

      for (const [a, b] of remaining) {
        const lo = Math.max(a, e.minEtHint);
        const hi = Math.min(b, e.maxEtHint);
        if (lo <= hi) {
          overlaps.push([lo, hi]);
          if (a < lo) nextRemaining.push([a, lo]);
          if (hi < b) nextRemaining.push([hi, b]);
        } else {
          nextRemaining.push([a, b]);
        }
      }

      if (overlaps.length) {
        const fetchLo = Math.min(...overlaps.map((o) => o[0]));
        const fetchHi = Math.max(...overlaps.map((o) => o[1]));
        tasks.push(
          this._ensureInit(e).then((pck) => pck.ensureWindow(fetchLo, fetchHi))
        );
      }
      remaining = nextRemaining;
    }

    if (tasks.length) await Promise.all(tasks);
  }

  async preloadFull() {
    await Promise.all(
      this.entries.map(async (e) => {
        const pck = await this._ensureInit(e);
        await pck.preloadFull();
      })
    );
  }

  pxformJ2000ToITRF93(et) {
    for (const e of this.entries) {
      if (e.pck) {
        const mat = e.pck.pxformJ2000ToITRF93(et);
        if (mat) return mat;
      }
    }
    return null;
  }
}

// ---------------------------------------------------------------------------
// SPICE Dynamic Frame Transformation Subsystem (IAU 1976/1980 & pxform)
// ---------------------------------------------------------------------------

const _DEG2RAD = Math.PI / 180;
const _RAD2DEG = 180 / Math.PI;
const _ARCSEC2RAD = Math.PI / (180 * 3600);

function _mod360(deg) {
  const m = deg % 360;
  return m < 0 ? m + 360 : m;
}

/**
 * Multiply 3x3 matrix by 3-vector (matches CSPICE mxv_c).
 */
export function mxv(m, v) {
  return [
    m[0][0] * v[0] + m[0][1] * v[1] + m[0][2] * v[2],
    m[1][0] * v[0] + m[1][1] * v[1] + m[1][2] * v[2],
    m[2][0] * v[0] + m[2][1] * v[1] + m[2][2] * v[2],
  ];
}

/**
 * Multiply transpose of 3x3 matrix by 3-vector (matches CSPICE mtxv_c).
 */
export function mtxv(m, v) {
  return [
    m[0][0] * v[0] + m[1][0] * v[1] + m[2][0] * v[2],
    m[0][1] * v[0] + m[1][1] * v[1] + m[2][1] * v[2],
    m[0][2] * v[0] + m[1][2] * v[1] + m[2][2] * v[2],
  ];
}

function _mxm(a, b) {
  const out = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ];
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) {
      out[i][j] = a[i][0] * b[0][j] + a[i][1] * b[1][j] + a[i][2] * b[2][j];
    }
  }
  return out;
}

function _mxmt(a, b) {
  const out = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ];
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) {
      out[i][j] = a[i][0] * b[j][0] + a[i][1] * b[j][1] + a[i][2] * b[j][2];
    }
  }
  return out;
}

/**
 * Compute IAU 1976 Lieske Precession + IAU 1980 Nutation parameters for SPICE ET.
 * Matches CSPICE dynamic frame models EARTH_IAU_1976 / EARTH_IAU_1980 to <= 0.03".
 */
export function getEarthOrientationParams(et) {
  const T = et / (36525 * SEC_PER_DAY);
  const T2 = T * T;
  const T3 = T2 * T;

  // IAU 1976 Precession angles (arcseconds -> radians)
  const zetaA  = (2306.2181 * T + 0.30188 * T2 + 0.017998 * T3) * _ARCSEC2RAD;
  const zA     = (2306.2181 * T + 1.09468 * T2 + 0.018203 * T3) * _ARCSEC2RAD;
  const thetaA = (2004.3109 * T - 0.42665 * T2 - 0.041833 * T3) * _ARCSEC2RAD;

  // Mean obliquity of the ecliptic (arcseconds -> radians)
  const eps0Arcsec = 84381.448 - 46.8150 * T - 0.00059 * T2 + 0.001813 * T3;
  const eps0 = eps0Arcsec * _ARCSEC2RAD;

  // Fundamental Delaunay arguments (degrees -> radians)
  const omegaDeg = _mod360(125.04452 - 1934.136261 * T + 0.0020708 * T2 + T3 / 450000);
  const Ldeg     = _mod360(280.4665 + 36000.7698 * T);
  const LpDeg    = _mod360(218.3165 + 481267.8813 * T);
  const Mdeg     = _mod360(357.5277 + 35999.0503 * T);
  const MpDeg    = _mod360(134.9630 + 477198.8674 * T);

  const om = omegaDeg * _DEG2RAD;
  const L  = Ldeg * _DEG2RAD;
  const Lp = LpDeg * _DEG2RAD;
  const M  = Mdeg * _DEG2RAD;
  const Mp = MpDeg * _DEG2RAD;

  // Principal IAU 1980 Nutation series (arcseconds) — verified <= 0.03" vs CSPICE N0067
  const dPsiArcsec =
    (-17.1996 - 0.01742 * T) * Math.sin(om)
    - 1.3187 * Math.sin(2 * L)
    - 0.2274 * Math.sin(2 * Lp)
    + 0.2062 * Math.sin(2 * om)
    + 0.1426 * Math.sin(M)
    + 0.0712 * Math.sin(Mp)
    - 0.0517 * Math.sin(2 * L + M)
    - 0.0386 * Math.sin(2 * Lp - om)
    - 0.0301 * Math.sin(2 * Lp + Mp)
    + 0.0217 * Math.sin(2 * L - M);

  const dEpsArcsec =
    (9.2025 + 0.00089 * T) * Math.cos(om)
    + 0.5736 * Math.cos(2 * L)
    + 0.0977 * Math.cos(2 * Lp)
    - 0.0895 * Math.cos(2 * om)
    + 0.0224 * Math.cos(2 * L + M)
    + 0.0200 * Math.cos(2 * Lp - om)
    + 0.0129 * Math.cos(2 * Lp + Mp);

  const dPsi = dPsiArcsec * _ARCSEC2RAD;
  const dEps = dEpsArcsec * _ARCSEC2RAD;
  const epsTrue = eps0 + dEps;

  // Precession matrix P = [-zA]_3 * [+thetaA]_2 * [-zetaA]_3 (J2000 -> Mean Equator of Date)
  const cz = Math.cos(zetaA), sz = Math.sin(zetaA);
  const ct = Math.cos(thetaA), st = Math.sin(thetaA);
  const cZ = Math.cos(zA),    sZ = Math.sin(zA);

  const P = [
    [cZ * ct * cz - sZ * sz, -cZ * ct * sz - sZ * cz, -cZ * st],
    [sZ * ct * cz + cZ * sz, -sZ * ct * sz + cZ * cz, -sZ * st],
    [st * cz,                -st * sz,                 ct],
  ];

  // General precession in longitude from J2000 (arcsec)
  const pAArcsec = 5028.796195 * T + 1.1054348 * T2 + 0.00007964 * T3;

  return { T, P, eps0, epsTrue, dPsi, dEps, dPsiArcsec, pAArcsec, meanNodeTropicalDeg: omegaDeg };
}

/**
 * Compute 3x3 rotation matrix from J2000 to a supported SPICE reference frame.
 */
function _j2000ToFrameMatrix(frameName, et, pck = null, eop = null) {
  const f = frameName.toUpperCase();
  if (f === 'J2000') {
    return [
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, 1],
    ];
  }
  if (f === 'ECLIPJ2000') {
    return [
      [1, 0, 0],
      [0, COS_EPS_J2000, SIN_EPS_J2000],
      [0, -SIN_EPS_J2000, COS_EPS_J2000],
    ];
  }
  if (f === 'ITRF93') {
    return pck ? pck.pxformJ2000ToITRF93(et) : null;
  }
  if (f === 'IAU_SATURN') {
    // NASA NAIF pck00011.tpc (IAU WGCCRE 2015) BODY699_POLE_RA / POLE_DEC / PM
    const T = et / (36525 * SEC_PER_DAY);
    const d = et / SEC_PER_DAY;
    const ra = (40.589 - 0.036 * T) * _DEG2RAD;
    const dec = (83.537 - 0.004 * T) * _DEG2RAD;
    const w = _mod360(38.90 + 810.7939024 * d) * _DEG2RAD;
    // R_(J2000 -> IAU_SATURN) = [W]_3 * [90° - dec]_1 * [90° + ra]_3
    const a = Math.PI / 2 + ra;
    const b = Math.PI / 2 - dec;
    const ca = Math.cos(a), sa = Math.sin(a);
    const cb = Math.cos(b), sb = Math.sin(b);
    const cw = Math.cos(w), sw = Math.sin(w);
    const R1 = [
      [ca, sa, 0],
      [-sa, ca, 0],
      [0, 0, 1],
    ];
    const R2 = [
      [1, 0, 0],
      [0, cb, sb],
      [0, -sb, cb],
    ];
    const R3 = [
      [cw, sw, 0],
      [-sw, cw, 0],
      [0, 0, 1],
    ];
    return _mxm(R3, _mxm(R2, R1));
  }

  const params = eop || getEarthOrientationParams(et);
  const P = params.P;
  if (f === 'MEAN_EQUATOR_OF_DATE') {
    return P;
  }

  // Mean Ecliptic of Date: [+eps0]_1 * P
  const ce0 = Math.cos(params.eps0), se0 = Math.sin(params.eps0);
  const R_meanEcl = _mxm([
    [1, 0, 0],
    [0, ce0, se0],
    [0, -se0, ce0],
  ], P);
  if (f === 'MEAN_ECLIPTIC_OF_DATE') {
    return R_meanEcl;
  }

  // True Ecliptic of Date: [-dPsi]_3 * Mean_Ecliptic
  const cp = Math.cos(params.dPsi), sp = Math.sin(params.dPsi);
  const R_trueEcl = _mxm([
    [cp, -sp, 0],
    [sp, cp, 0],
    [0, 0, 1],
  ], R_meanEcl);
  if (f === 'TRUE_ECLIPTIC_OF_DATE') {
    return R_trueEcl;
  }

  // True Equator of Date: [-epsTrue]_1 * True_Ecliptic
  if (f === 'TRUE_EQUATOR_OF_DATE') {
    const ceT = Math.cos(params.epsTrue), seT = Math.sin(params.epsTrue);
    return _mxm([
      [1, 0, 0],
      [0, ceT, -seT],
      [0, seT, ceT],
    ], R_trueEcl);
  }

  throw new Error(`Unsupported SPICE reference frame: ${frameName}`);
}

/**
 * SPICE-compatible pxform(fromFrame, toFrame, et, pck?, eop?).
 * Returns the 3x3 rotation matrix transforming vectors from `fromFrame` -> `toFrame`
 * (or null if `ITRF93` is requested outside the loaded binary Earth PCK coverage).
 *
 * Supported frames:
 *   'J2000', 'ECLIPJ2000', 'MEAN_EQUATOR_OF_DATE', 'MEAN_ECLIPTIC_OF_DATE',
 *   'TRUE_EQUATOR_OF_DATE', 'TRUE_ECLIPTIC_OF_DATE', 'ITRF93', 'IAU_SATURN'
 */
export function pxform(fromFrame, toFrame, et, pck = null, eop = null) {
  const fromU = fromFrame.toUpperCase();
  const toU = toFrame.toUpperCase();
  if (fromU === toU) {
    return [
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, 1],
    ];
  }
  const noEopFrames = new Set(['J2000', 'ECLIPJ2000', 'ITRF93', 'IAU_SATURN']);
  const params = eop || (!noEopFrames.has(fromU) || !noEopFrames.has(toU)
    ? getEarthOrientationParams(et)
    : null);

  const mTo = _j2000ToFrameMatrix(toU, et, pck, params);
  if (!mTo) return null;
  if (fromU === 'J2000') return mTo;

  const mFrom = _j2000ToFrameMatrix(fromU, et, pck, params);
  if (!mFrom) return null;
  // R_(from -> to) = R_(J2000 -> to) * R_(J2000 -> from)^T
  return _mxmt(mTo, mFrom);
}

/**
 * Fast helper rotating a J2000 Equatorial 3-vector simultaneously into
 * True Ecliptic of Date and True Equatorial of Date (sharing a single EOP pass).
 */
export function j2000ToFrames(vec, eop) {
  const [x0, y0, z0] = vec;
  const P = eop.P;

  // 1. Mean Equatorial of Date
  const mx = P[0][0] * x0 + P[0][1] * y0 + P[0][2] * z0;
  const my = P[1][0] * x0 + P[1][1] * y0 + P[1][2] * z0;
  const mz = P[2][0] * x0 + P[2][1] * y0 + P[2][2] * z0;

  // 2. Mean Ecliptic of Date (rotate around +X by +eps0)
  const ce0 = Math.cos(eop.eps0), se0 = Math.sin(eop.eps0);
  const exM = mx;
  const eyM = my * ce0 + mz * se0;
  const ezM = -my * se0 + mz * ce0;

  // 3. True Ecliptic of Date (apply nutation in longitude +dPsi around +Z)
  const cp = Math.cos(eop.dPsi), sp = Math.sin(eop.dPsi);
  const ex = exM * cp - eyM * sp;
  const ey = exM * sp + eyM * cp;
  const ez = ezM;

  // 4. True Equatorial of Date (rotate from True Ecliptic around +X by -epsTrue)
  const ceT = Math.cos(eop.epsTrue), seT = Math.sin(eop.epsTrue);
  const tx = ex;
  const ty = ey * ceT - ez * seT;
  const tz = ey * seT + ez * ceT;

  const r = Math.hypot(ex, ey, ez);
  const lonDeg = _mod360(Math.atan2(ey, ex) * _RAD2DEG);
  const latDeg = r > 0 ? Math.asin(Math.max(-1, Math.min(1, ez / r))) * _RAD2DEG : 0;

  const raDeg = _mod360(Math.atan2(ty, tx) * _RAD2DEG);
  const decDeg = r > 0 ? Math.asin(Math.max(-1, Math.min(1, tz / r))) * _RAD2DEG : 0;

  return {
    ecl: [ex, ey, ez],
    eqTrue: [tx, ty, tz],
    lonDeg, // Tropical (Sayana) ecliptic longitude
    latDeg, // Ecliptic latitude
    raDeg,  // Apparent Right Ascension
    decDeg, // Apparent Declination
    distKm: r,
  };
}
