# खगोलः • khagolaḥ — Mathematical & Textual Reference

This document details the classical *jyotiṣam* textual foundations, modern *dṛk-gaṇitam* observational standards, and exact mathematical formulations implemented in **khagolaḥ**, the interactive *jyotiṣa-siddhāntaḥ* NASA SPICE Planetarium.

---

## 1. Classical Textual Sources & *dṛk-gaṇitam* Philosophy

This tool follows the **dṛk-gaṇitam** (*dṛk-pañcāṅgam*) tradition: preserving the exact classical definitions, geometry, and terminology of traditional *jyotiṣam* texts while evaluating planetary positions from modern **NASA JPL SPICE** ephemerides (`de432s.bsp`) so that computed values match the observed sky (*dṛk-sāmyam*).

| Text / Standard | Role in This Implementation |
|---|---|
| ***sūrya-siddhāntaḥ*** (*madhyamādhikāraḥ*, *spaṣṭādhikāraḥ*, *candragrahaṇādhikāraḥ*, *sūryagrahaṇādhikāraḥ*, *bhagrahayutyadhikāraḥ*) | Defines the five limbs of **pañcāṅgam** (*tithiḥ*, *vāsaraḥ*, *nakṣatram*, *yogaḥ*, *karaṇam*), **rāhuḥ & ketuḥ** (*pātaḥ*) as lunar orbital nodes governing eclipses, *yogatārā* junction stars, and **Ujjain (*avantī*)** as the classical prime meridian (*madhyarekhā*). |
| ***taittirīya-saṁhitā / brāhmaṇam*** & ***vedāṅga-jyotiṣam*** (Lagadha) | Classical enumeration of the 27 **nakṣatrāṇi** and their presiding **devatāḥ** (*aśvinīkumārau* through *pūṣā*). |
| ***siddhānta-śiromaṇiḥ*** (Bhāskarācārya II, 1150 CE) & **Kerala School** (Parameśvara's *dṛggaṇitam*, 1431 CE; Nīlakaṇṭha Somayājī's *tantrasaṅgrahaḥ*, 1500 CE) | Establishes *dṛk-sāmyam* (reconciling mathematical computation with astronomical observation) and explicit observer **parallax corrections** (*lambanam* and *natiḥ*) for local solar eclipse visibility. |
| ***nirṇayasindhuḥ*** & ***dharmasindhuḥ*** | Formalize the **udaya-tithiḥ** rule anchoring the governing *tithiḥ* of a civil day to local **sūryodayaḥ** (sunrise). |
| **Indian Calendar Reform Committee Report (1955)** / *Indian Astronomical Ephemeris* | Defines the default **Lahiri (*citrapakṣaḥ*) ayanāṁśaḥ**, anchoring *citrā* (Spica, $\alpha$ Virginis) at $180^\circ 00'$ sidereal longitude. |
| **NASA NAIF SPICE** (`de432s.bsp`, `latest_leapseconds.tls`) & **IAU 1976/1980** | Provides high-precision barycentric Chebyshev ephemerides (1949–2050), relativistic time scales (UTC ↔ TDB/ET), precession, nutation, and WGS-84 topocentric geometry. |

> **Note on Classical Epicycle Models:** This app intentionally uses modern JPL SPICE numerical ephemerides (*dṛk-gaṇitam*) rather than the historical *sūrya-siddhāntaḥ* mean-motion/epicycle tables or oscillatory $\pm 27^\circ$ trepidation (*ayanacalanam*), which drift from the observed sky today.

---

## 2. Time Conversion — UTC ↔ SPICE Ephemeris Time (ET / TDB)

Implemented in [`js/spice-reader.js`](js/spice-reader.js) by directly parsing `kernels/latest_leapseconds.tls` using Moyer's formulation (SPICE `DELTET`):

```math
\Delta\mathrm{ET} = \mathrm{ET} - \mathrm{UTC} = \Delta\mathrm{AT} + \Delta T_A + K \sin E
```

where:
- $\Delta\mathrm{AT} = \mathrm{TAI} - \mathrm{UTC}$ is the integer leap-second step table from `DELTET/DELTA_AT` ($37\ \mathrm{s}$ since 2017-01-01).
- $\Delta T_A = 32.184\ \mathrm{s}$ (`DELTET/DELTA_T_A`), $K = 1.657 \times 10^{-3}\ \mathrm{s}$ (`DELTET/K`), and $EB = 1.671 \times 10^{-2}$ (`DELTET/EB`).
- $E = M + EB \sin M$ is the eccentric anomaly of the heliocentric Earth–Moon barycenter orbit, with mean anomaly ($t$ in seconds past J2000.0, `2000-01-01 12:00:00 TDB`):

```math
M(t) = M_0 + M_1 t, \qquad M_0 = 6.239996, \quad M_1 = 1.99096871 \times 10^{-7}\ \mathrm{rad/s}
```

---

## 3. SPICE DAF / SPK Type 2 Ephemeris & Aberration (`spkezr`)

Implemented in [`js/spice-reader.js`](js/spice-reader.js) reading `kernels/de432s.bsp` directly via IEEE-754 `Float64Array` (streamed lazily via HTTP Byte-Range requests).

### 3.1 Chebyshev Polynomial Evaluation (SPK Type 2)

Each segment stores fixed-duration intervals of length $\mathrm{INTLEN}$ containing midpoint $`t_{\mathrm{mid}}`$, half-width $R = \mathrm{INTLEN}/2$, and $N$ Chebyshev coefficients $`(c_{x,k}, c_{y,k}, c_{z,k})`$ per Cartesian axis in the `J2000` (ICRF) frame. For normalized time:

```math
s = \frac{t - t_{\mathrm{mid}}}{R} \in [-1, 1]
```

the Chebyshev polynomials $T_k(s)$ and their derivatives $T_k'(s)$ obey:

```math
\begin{aligned}
T_0(s) &= 1, \quad T_1(s) = s, \quad T_k(s) = 2s\,T_{k-1}(s) - T_{k-2}(s) \\
T_0'(s) &= 0, \quad T_1'(s) = 1, \quad T_k'(s) = 2\,T_{k-1}(s) + 2s\,T_{k-1}'(s) - T_{k-2}'(s)
\end{aligned}
```

Position $\vec{r}(t)$ (km) and velocity $\vec{v}(t)$ (km/s) are evaluated as:

```math
r_\alpha(t) = \sum_{k=0}^{N-1} c_{\alpha,k}\,T_k(s), \qquad v_\alpha(t) = \frac{1}{R} \sum_{k=0}^{N-1} c_{\alpha,k}\,T_k'(s), \qquad \alpha \in \{x, y, z\}
```

### 3.2 State Chaining, Light-Time (`LT`), and Stellar Aberration (`+S`)

Barycentric states relative to the Solar System Barycenter ($\mathrm{SSB} = 0$) are chained from the `de432s.bsp` segments (`3` EMB, `10` Sun, `301` Moon, `399` Earth):

```math
\vec{r}_{\mathrm{Earth}\to\mathrm{SSB}} = \vec{r}_{3\to 0} + \vec{r}_{399\to 3}, \qquad \vec{r}_{\mathrm{Moon}\to\mathrm{SSB}} = \vec{r}_{3\to 0} + \vec{r}_{301\to 3}
```

**1. Geometric (`NONE`)** — Used for osculating orbital angular momentum (True *rāhuḥ* / *ketuḥ*):

```math
\vec{r}_{\mathrm{geom}}(t) = \vec{r}_{\mathrm{tgt}}(t) - \vec{r}_{\mathrm{obs}}(t)
```

**2. Converged Newtonian Light-Time (`LT`)** — Iterated 3 times with $c = 299792.458\ \mathrm{km/s}$:

```math
\begin{aligned}
\tau^{(0)} &= 0, \qquad \tau^{(m+1)} = \frac{\lVert \vec{r}_{\mathrm{tgt}}(t - \tau^{(m)}) - \vec{r}_{\mathrm{obs}}(t) \rVert}{c} \\
\vec{p} &= \vec{r}_{\mathrm{tgt}}(t - \tau) - \vec{r}_{\mathrm{obs}}(t)
\end{aligned}
```

**3. Stellar Aberration (`LT+S`, SPICE `STELAB`)** — Let $`\hat{u} = \vec{p} / \lVert \vec{p} \rVert`$ and $`\vec{\beta} = \vec{v}_{\mathrm{obs}}(t) / c`$. With $`\vec{h} = \hat{u} \times \vec{\beta}`$ and $`\phi = \arcsin\lVert \vec{h} \rVert`$, the apparent vector $`\vec{p}_{\mathrm{app}}`$ is obtained by rotating $\vec{p}$ about $`\hat{h} = \vec{h} / \lVert \vec{h} \rVert`$ by $+\phi$ via Rodrigues' rotation formula:

```math
\vec{p}_{\mathrm{app}} = \vec{p}\cos\phi + (\hat{h} \times \vec{p})\sin\phi + \hat{h}(\hat{h}\cdot\vec{p})(1 - \cos\phi)
```

---

## 4. Reference Frames — J2000 Equatorial → True Ecliptic of Date & *ayanāṁśaḥ*

Implemented in [`js/jyotisha-engine.js`](js/jyotisha-engine.js) with Julian centuries since J2000.0:

```math
T = \frac{\mathrm{ET}}{36525 \times 86400}
```

### 4.1 IAU 1976 Precession (Lieske et al.)

```math
\begin{aligned}
\zeta_A &= 2306.2181'' T + 0.30188'' T^2 + 0.017998'' T^3 \\
z_A &= 2306.2181'' T + 1.09468'' T^2 + 0.018203'' T^3 \\
\theta_A &= 2004.3109'' T - 0.42665'' T^2 - 0.041833'' T^3
\end{aligned}
```

```math
\vec{r}_{\mathrm{eq,mean}} = R_z(+z_A)\,R_y(-\theta_A)\,R_z(+\zeta_A)\,\vec{r}_{J2000}
```

### 4.2 Obliquity & IAU 1980 Nutation

Mean obliquity of the ecliptic:

```math
\varepsilon_0(T) = 84381.448'' - 46.8150'' T - 0.00059'' T^2 + 0.001813'' T^3
```

Principal nutation terms in longitude ($\Delta\psi$) and obliquity ($\Delta\varepsilon$) are evaluated from the fundamental Delaunay arguments ($\Omega, L, L', M, M'$; accurate to $< 0.1''$):

```math
\begin{aligned}
\Delta\psi &\approx (-17.1996'' - 0.01742'' T)\sin\Omega - 1.3187''\sin(2L) - 0.2274''\sin(2L') + \dots \\
\Delta\varepsilon &\approx (9.2025'' + 0.00089'' T)\cos\Omega + 0.5736''\cos(2L) + 0.0977''\cos(2L') + \dots
\end{aligned}
```

Rotating $`\vec{r}_{\mathrm{eq,mean}}`$ around $+X$ by $+\varepsilon_0$ yields the Mean Ecliptic of Date; rotating around $+Z$ by $+\Delta\psi$ yields **True Ecliptic of Date** $`\vec{r}_{\mathrm{ecl}} = (x_e, y_e, z_e)`$, giving Tropical (*sāyanam*) ecliptic longitude $`\lambda_{\mathrm{say}}`$ and latitude $\beta$:

```math
\lambda_{\mathrm{say}} = \mathrm{atan2}(y_e, x_e) \bmod 360^\circ, \qquad \beta = \arcsin\!\left(\frac{z_e}{\lVert \vec{r}_{\mathrm{ecl}} \rVert}\right)
```

### 4.3 *ayanāṁśaḥ* (Sidereal *nirayanam* Conversion)

General precession in longitude from J2000.0:

```math
p_A(T) = 5028.796195'' T + 1.1054348'' T^2 + 0.00007964'' T^3
```

For **True Lahiri (*citrapakṣaḥ*)**, anchored to the Indian Calendar Reform Committee (1955) baseline of $23^\circ 15' 00''$ on 1956-03-21 00:00 TT (which precesses to Mean Lahiri $23^\circ 51' 40.0''$ at J2000.0):

```math
A_{\mathrm{Lahiri}}(T) = 23^\circ 51' 40.0'' + \frac{p_A(T) + \Delta\psi(T)}{3600}
```

Sidereal (*nirayanam*) longitude for any body:

```math
\lambda_{\mathrm{nir}} = (\lambda_{\mathrm{say}} - A) \bmod 360^\circ
```

Alternative selectable references:
- **B. V. Raman:** $22^\circ 27' 37.6'' + p_A(T)/3600$
- **Fagan–Bradley:** $24^\circ 44' 12.1'' + (p_A(T) + \Delta\psi)/3600$
- **Tropical (*sāyanam*):** $A = 0^\circ$

---

## 5. The Five Limbs of *pañcāṅgam* (पञ्चाङ्गम्)

Let $\lambda_S$ and $\lambda_M$ denote the apparent ecliptic longitudes of the Sun and Moon respectively (with superscript $\mathrm{nir}$ for sidereal and $\mathrm{say}$ for tropical).

### 5.1 *tithiḥ* (तिथिः)

```math
\Delta\lambda = (\lambda_M - \lambda_S) \bmod 360^\circ, \qquad k_{\mathrm{tithi}} = \left\lfloor \frac{\Delta\lambda}{12^\circ} \right\rfloor \in \{0, 1, \dots, 29\}
```

- $`0 \le k_{\mathrm{tithi}} \le 14`$: **śuklapakṣaḥ** (Waxing, *pratipadā* through *pūrṇimā*)
- $`15 \le k_{\mathrm{tithi}} \le 29`$: **kṛṣṇapakṣaḥ** (Waning, *pratipadā* through *amāvāsyā*)
- ***ayanāṁśaḥ* Invariance:** Since $`\lambda_M^{\mathrm{nir}} - \lambda_S^{\mathrm{nir}} = (\lambda_M^{\mathrm{say}} - A) - (\lambda_S^{\mathrm{say}} - A) = \lambda_M^{\mathrm{say}} - \lambda_S^{\mathrm{say}}`$, *tithiḥ* is completely independent of *ayanāṁśaḥ*.

### 5.2 *karaṇam* (करणम् — Half-*tithiḥ*)

```math
k_{\mathrm{karana}} = \left\lfloor \frac{\Delta\lambda}{6^\circ} \right\rfloor \in \{0, 1, \dots, 59\}
```

- **4 Fixed (*sthiram*) *karaṇāni*:** $k = 0$ (*kiṁstughnaḥ*), $k = 57$ (*śakuniḥ*), $k = 58$ (*catuṣpadaḥ*), $k = 59$ (*nāgaḥ*).
- **7 Movable (*caram*) *karaṇāni*:** For $1 \le k \le 56$, index $(k - 1) \bmod 7$ cycles 8 times through *bavaḥ*, *bālavaḥ*, *kaulavaḥ*, *taitilaḥ*, *garajaḥ*, *vaṇijaḥ*, *viṣṭiḥ (bhadrā)*.

### 5.3 *nakṣatram* (नक्षत्रम्) & *pādaḥ* (पादः)

Each *nakṣatram* spans $\Delta\theta_N = \frac{360^\circ}{27} = 13^\circ 20'$, divided into 4 *pādāḥ* of $\frac{360^\circ}{108} = 3^\circ 20'$:

```math
\begin{aligned}
k_{\mathrm{nak}} &= \left\lfloor \frac{\lambda_M^{\mathrm{nir}}}{360^\circ / 27} \right\rfloor \in \{0, \dots, 26\} \\
p_{\mathrm{pada}} &= \left\lfloor \frac{\lambda_M^{\mathrm{nir}} - k_{\mathrm{nak}} \cdot (360^\circ / 27)}{360^\circ / 108} \right\rfloor + 1 \in \{1, 2, 3, 4\}
\end{aligned}
```

*rāśiḥ* (sidereal zodiac sign, $30^\circ$ each): $`k_{\mathrm{rashi}} = \lfloor \lambda^{\mathrm{nir}} / 30^\circ \rfloor \in \{0, \dots, 11\}`$.

### 5.4 *yogaḥ* (योगः)

```math
\Sigma\lambda = \left(\lambda_S^{\mathrm{nir}} + \lambda_M^{\mathrm{nir}}\right) \bmod 360^\circ, \qquad k_{\mathrm{yoga}} = \left\lfloor \frac{\Sigma\lambda}{360^\circ / 27} \right\rfloor \in \{0, \dots, 26\}
```

### 5.5 *vāsaraḥ* (वासरः), Local *sūryodayaḥ* & *udaya-tithiḥ*

For observer geodetic latitude $\phi$ and longitude $`\lambda_{\mathrm{obs}}`$, Greenwich Apparent Sidereal Time $`\theta_{\mathrm{GAST}}`$ (IAU 1982 GMST + equation of the equinoxes $`\Delta\psi\cos\varepsilon_{\mathrm{true}}`$), and apparent Sun Right Ascension $\alpha_S$ and Declination $\delta_S$:

```math
\begin{aligned}
H &= \theta_{\mathrm{GAST}} + \lambda_{\mathrm{obs}} - \alpha_S \\
\sin h_S &= \sin\phi\sin\delta_S + \cos\phi\cos\delta_S\cos H
\end{aligned}
```

- **Local Sunrise (*sūryodayaḥ*) & Sunset (*sūryāstaḥ*):** Found via bracketed bisection on SPICE for $h_S = -0.8333^\circ$ (accounting for standard solar semi-diameter $16'$ + atmospheric refraction $34'$).
- **Vedic *vāsaraḥ* Rule:** Let $`d_{\mathrm{civil}} \in \{0, \dots, 6\}`$ be the observer's IANA DST-aware local civil weekday. If $`t < t_{\mathrm{sunrise}}`$, the active Vedic day belongs to the previous weekday:

```math
d_{\mathrm{vedic}} = \begin{cases}
(d_{\mathrm{civil}} + 6) \bmod 7, & t < t_{\mathrm{sunrise}} \\
d_{\mathrm{civil}}, & t \ge t_{\mathrm{sunrise}}
\end{cases}
```

- ***udaya-tithiḥ*:** Evaluated at the active Vedic sunrise instant $`t_{\mathrm{udaya}}`$ (today's sunrise if $`t \ge t_{\mathrm{sunrise}}`$, or yesterday's sunrise if $`t < t_{\mathrm{sunrise}}`$).
- **Exact Boundary Finding:** Start and end instants of the active *tithiḥ*, *nakṣatram*, and *yogaḥ* are solved directly via 18-iteration bisection on the SPICE ephemeris (to $< 1\ \mathrm{s}$ precision).

---

## 6. *rāhuḥ* (☊) & *ketuḥ* (☋) — Lunar Orbital Nodes

### 6.1 True (Osculating) Nodes (*sphuṭaḥ rāhuḥ / ketuḥ*)

From the geocentric geometric (`NONE`) lunar state $`(\vec{r}_M, \vec{v}_M)`$ rotated into True Ecliptic of Date, the Moon's instantaneous specific orbital angular momentum is:

```math
\vec{h}_M = \vec{r}_M \times \vec{v}_M, \qquad \hat{h}_M = \frac{\vec{h}_M}{\lVert \vec{h}_M \rVert}
```

The North Ecliptic Pole is $\hat{z} = (0, 0, 1)$. The **Ascending Node (True *rāhuḥ* ☊)** — where the Moon crosses from south to north of the ecliptic — and **Descending Node (True *ketuḥ* ☋)** are:

```math
\vec{n} = \hat{z} \times \hat{h}_M = (-h_{M,y},\; h_{M,x},\; 0), \qquad \hat{n}_{\mathrm{rahu}} = \frac{\vec{n}}{\lVert \vec{n} \rVert}, \qquad \hat{n}_{\mathrm{ketu}} = -\hat{n}_{\mathrm{rahu}}
```

Instantaneous lunar orbital inclination relative to the ecliptic (oscillating between $4.99^\circ$ and $5.30^\circ$):

```math
i = \arccos(h_{M,z}) \approx 5.145^\circ
```

### 6.2 Mean Node (*madhyamaḥ rāhuḥ*)

```math
\Omega_{\mathrm{mean}}(T) = \left(125.04452^\circ - 1934.136261^\circ T + 0.0020708^\circ T^2 + \frac{T^3}{450000}\right) \bmod 360^\circ
```

Regressing retrograde at $-19.3414^\circ/\mathrm{yr}$ (one full $360^\circ$ revolution every **18.61 tropical years**).

---

## 7. WGS-84 Topocentric Parallax (*lambanam* & *natiḥ*)

For local solar eclipse visibility (and optional topocentric *pañcāṅgam* mode), the observer's surface position on the WGS-84 ellipsoid ($a = 6378.137\ \mathrm{km}$, $f = 1/298.257223563$, $e^2 = 2f - f^2$) is:

```math
N(\phi) = \frac{a}{\sqrt{1 - e^2 \sin^2\phi}}
```

```math
\vec{r}_{\mathrm{ECEF}} = \begin{bmatrix}
N\cos\phi\cos\lambda_{\mathrm{obs}} \\
N\cos\phi\sin\lambda_{\mathrm{obs}} \\
N(1 - e^2)\sin\phi
\end{bmatrix}
```

Rotating $`\vec{r}_{\mathrm{ECEF}}`$ by $`+\theta_{\mathrm{GAST}}`$ around $+Z$ into True Equatorial of Date and by $`+\varepsilon_{\mathrm{true}}`$ around $+X$ into True Ecliptic of Date gives $`\vec{r}_{\mathrm{obs,ecl}}`$. The topocentric vector to a body is:

```math
\vec{r}_{\mathrm{topo}} = \vec{r}_{\mathrm{geo}} - \vec{r}_{\mathrm{obs,ecl}}
```

Because Earth's radius subtends up to $\arcsin(a / r_M) \approx 0.95^\circ$ to $1.02^\circ$ at lunar distance, topocentric parallax shifts the Moon's apparent sky position by up to $\sim 1^\circ$ depending on observer location — essential for distinguishing local solar eclipse totality (e.g., Austin, TX on 2024-04-08) from non-visibility elsewhere on Earth.

---

## 8. Independent Verification Suites

Two reproducible verification suites live under [`tests/`](tests/) to validate both the low-level SPICE binary reader and the full end-to-end *pañcāṅgam* & sunrise pipeline.

### 8.1 Layer 1 — Pure-JS SPICE Reader vs. Official NASA NAIF CSPICE N0067

- **Reference Generator:** [`tests/gen_cspice_ref.c`](tests/gen_cspice_ref.c) links directly against official NASA NAIF `cspice.a` (N0067) to dump ground-truth `str2et_c` and `spkezr_c` (`NONE` & `LT+S`) state vectors into [`tests/cspice_reference.json`](tests/cspice_reference.json) across 7 epochs (1975–2027).
- **Browser Test Runner:** `http://127.0.0.1:8090/tests/verify-spice.html` ([`tests/verify-spice.html`](tests/verify-spice.html)) compares [`js/spice-reader.js`](js/spice-reader.js) in HTTP Byte-Range mode against `cspice_reference.json`:

| Quantity (7 Epochs, 1975–2027) | Max Discrepancy vs. CSPICE N0067 | Status |
|---|---|---|
| `str2et` ($\lvert\Delta\mathrm{ET}\rvert$) | $3.11 \times 10^{-11}\ \mathrm{s}$ | PASS |
| Moon `NONE` Position (`J2000`) | $9.57 \times 10^{-11}\ \mathrm{km}$ ($\sim 0.1\ \mu\mathrm{m}$) | PASS |
| Sun `NONE` Position (`J2000`) | $3.09 \times 10^{-8}\ \mathrm{km}$ ($\sim 31\ \mu\mathrm{m}$) | PASS |
| Moon `LT+S` Direction | $0.00435''$ ($< 5\ \mathrm{mas}$) | PASS |
| Sun `LT+S` Direction | $0.00435''$ ($< 5\ \mathrm{mas}$) | PASS |

### 8.2 Layer 2 — End-to-End *pañcāṅgam* & Sunrise vs. Published Drik Panchang & TimeAndDate

- **Browser Test Runner:** `http://127.0.0.1:8090/tests/verify-panchanga.html` ([`tests/verify-panchanga.html`](tests/verify-panchanga.html)) runs 24 end-to-end checks across multiple years and cities (New Delhi, Ujjain, Austin) comparing [`js/jyotisha-engine.js`](js/jyotisha-engine.js) against published **Drik Panchang** and **timeanddate.com** reference values (`24/24 PASS`):

| Date & Location | Benchmark Metric | Published Reference | Our SPICE Engine | Delta |
|---|---|---|---|---|
| 2024-04-08 New Delhi | *vāsaraḥ* / *tithiḥ* / *nakṣatram* / *yogaḥ* / *karaṇam* (@ 09:00 IST) | *somavāsaraḥ* / *amāvāsyā* / *uttarabhādrapadā* / *indraḥ* / *catuṣpadaḥ* | Identical | EXACT |
| 2024-04-08 New Delhi | Sunrise / Sunset | 06:03 / 18:43 IST | 06:03 / 18:43 IST | $+0.09 / +0.20\ \mathrm{min}$ |
| 2024-04-08 New Delhi | *amāvāsyā* ends | 23:50 IST | 23:50 IST | $+0.86\ \mathrm{min}$ |
| 2024-04-08 New Delhi | *uttarabhādrapadā* ends | 10:12 IST | 10:13 IST | $+1.09\ \mathrm{min}$ |
| 2024-04-08 New Delhi | *indraḥ yogaḥ* ends | 18:14 IST | 18:14 IST | $+0.40\ \mathrm{min}$ |
| 2024-04-08 New Delhi | *catuṣpadaḥ* → *nāgaḥ* | 13:34 IST | 13:35 IST | $+1.43\ \mathrm{min}$ |
| 2025-03-14 New Delhi | *vāsaraḥ* / *tithiḥ* / *nakṣatram* / *yogaḥ* / *karaṇam* / *rāśiḥ* (@ 09:00 IST) | *śukravāsaraḥ* / *pūrṇimā* / *uttaraphālgunī* / *śūlaḥ* / *bavaḥ* / *siṁhaḥ* | Identical | EXACT |
| 2025-03-14 New Delhi | Sunrise / Sunset | 06:32 / 18:29 IST | 06:32 / 18:29 IST | $+0.05 / +0.01\ \mathrm{min}$ |
| 2025-03-14 New Delhi | *pūrṇimā* ends | 12:23 IST | 12:24 IST | $+1.65\ \mathrm{min}$ |
| 2025-03-14 New Delhi | *śūlaḥ yogaḥ* ends | 13:24 IST | 13:24 IST | $+0.39\ \mathrm{min}$ |
| 2026-01-14 New Delhi | *makarasaṅkrāntiḥ* ($`\lambda_S^{\mathrm{nir}} = 270^\circ`$) | 15:13 IST | 15:12:59 IST | $-0.02\ \mathrm{min}$ |
| 2024-04-08 Ujjain | Sunrise / Sunset | 06:12 / 18:44 IST | 06:12 / 18:45 IST | $+0.41 / +1.15\ \mathrm{min}$ |

*(Sub-minute to ~1.5-minute differences in rounded published transition times reflect differences in minute truncation/rounding and minor geocentric vs. topocentric/nutation conventions across pañcāṅgam publishers; e.g., exact NASA geocentric conjunction on 2024-04-08 was `18:20:49 UTC` = `23:50:49 IST` and exact Full Moon on 2025-03-14 was `06:54:40 UTC` = `12:24:40 IST`.)*
