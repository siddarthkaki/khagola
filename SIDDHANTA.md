# खगोलः • khagolaḥ — Mathematical & Textual Reference

This document details the classical *jyotiṣam* textual foundations, modern *dṛk-gaṇitam* observational standards, and exact mathematical formulations implemented in **khagolaḥ**, the interactive *jyotiṣa-siddhāntaḥ* NASA SPICE Planetarium.

---

## 1. Classical Textual Sources & *dṛk-gaṇitam* Philosophy

This tool follows the **dṛk-gaṇitam** (*dṛk-pañcāṅgam*) tradition: preserving the exact classical definitions, geometry, and terminology of traditional *jyotiṣam* texts while evaluating planetary positions from modern **NASA SPICE Ephemeris** so that computed values match the observed sky (*dṛk-sāmyam*).

| Text / Standard | Role in This Implementation |
|---|---|
| ***sūrya-siddhāntaḥ*** (*madhyamādhikāraḥ*, *spaṣṭādhikāraḥ*, *candragrahaṇādhikāraḥ*, *sūryagrahaṇādhikāraḥ*, *bhagrahayutyadhikāraḥ*) | Defines the five limbs of **pañcāṅgam** (*tithiḥ*, *vāsaraḥ*, *nakṣatram*, *yogaḥ*, *karaṇam*), **rāhuḥ & ketuḥ** (*pātaḥ*) as lunar orbital nodes governing eclipses, *yogatārā* junction stars, and **Ujjain (*avantī*)** as the classical prime meridian (*madhyarekhā*). |
| ***taittirīya-saṁhitā / brāhmaṇam*** & ***vedāṅga-jyotiṣam*** (Lagadha) | Classical enumeration of the 27 **nakṣatrāṇi** and their presiding **devatāḥ** (*aśvinīkumārau* through *pūṣā*). |
| ***siddhānta-śiromaṇiḥ*** (Bhāskarācārya II, 1150 CE) & **Kerala School** (Parameśvara's *dṛggaṇitam*, 1431 CE; Nīlakaṇṭha Somayājī's *tantrasaṅgrahaḥ*, 1500 CE) | Establishes *dṛk-sāmyam* (reconciling mathematical computation with astronomical observation) and explicit observer **parallax corrections** (*lambanam* and *natiḥ*) for local solar eclipse visibility. |
| ***nirṇayasindhuḥ*** & ***dharmasindhuḥ*** | Formalize the **udaya-tithiḥ** rule anchoring the governing *tithiḥ* of a civil day to local **sūryodayaḥ** (sunrise). |
| **Indian Calendar Reform Committee Report (1955)** / *Indian Astronomical Ephemeris* | Defines the default **Lahiri (*citrapakṣaḥ*) ayanāṁśaḥ**, anchoring *citrā* (Spica, $\alpha$ Virginis) at $180^\circ 00'$ sidereal longitude. |
| **NASA SPICE Ephemeris** & **IAU 1976/1980** | Provides high-precision planetary ephemerides, relativistic time scales (UTC ↔ TDB/ET), precession, nutation, and WGS-84 topocentric geometry. |
| **ESA Hipparcos Catalogue** (`I/311/hip2` & `I/239/hip_main`) | Provides J2000.0 ICRS astrometry, proper motions, Johnson $V$ magnitudes, and spectral types for all 27 *yogatārāḥ* junction stars. |

> **Note on Classical Epicycle Models:** This app intentionally uses modern NASA SPICE numerical ephemerides (*dṛk-gaṇitam*) rather than the historical *sūrya-siddhāntaḥ* mean-motion/epicycle tables or oscillatory $\pm 27^\circ$ trepidation (*ayanacalanam*), which drift from the observed sky today.

---

## 2. Ephemeris & Earth Orientation Data — NASA SPICE Kernels

Sun, Moon, and Earth state vectors (position and velocity in the `J2000` Equatorial frame), Ephemeris Time (`ET` / `TDB`), and high-precision Earth orientation (`J2000 ↔ ITRF93`) are evaluated directly in the browser from official **NASA SPICE** kernels via [`js/spice-reader.js`](js/spice-reader.js) using HTTP Byte-Range streaming (users may also drag-and-drop custom `.bsp` or `.bpc` files):

- **Planetary Ephemeris (`.bsp`):** Apparent positions (light-time + stellar aberration) for Sun and Moon sky longitudes (*tithiḥ*, *nakṣatram*, *yogaḥ*, *karaṇam*, *rāśiḥ*, and local sunrise/sunset), and geometric states for instantaneous lunar orbital angular momentum (True *rāhuḥ* / *ketuḥ* and orbital plane sampling).
- **Binary Earth Orientation PCK (`earth_latest_high_prec.bpc` + lazy `earth_620120_260806.bpc`, DAF/PCK Type 2):** Supplies measured IERS `J2000 → ITRF93` 3-1-3 Euler rotations $[W] _ 3 [\delta] _ 1 [\phi] _ 3 [\varepsilon _ {J2000}] _ 1$ (incorporating precession, nutation + IERS nutation corrections, measured `UT1 − UTC`, and polar motion to `< 3 μrad`) across **1962–2027** for local sunrise/sunset, solar/lunar altitude, Earth spin, and WGS-84 topocentric parallax (with 0 bytes fetched from the historical 1962–2026 kernel unless visiting pre-2000 dates), seamlessly falling back to the analytical IAU 1976/1980/1982 equations outside that span.

---

## 3. Reference Frames — J2000 Equatorial → True Ecliptic of Date & *ayanāṁśaḥ*

All celestial and terrestrial reference-frame transformations (`J2000`, `ECLIPJ2000`, `MEAN/TRUE_EQUATOR_OF_DATE`, `MEAN/TRUE_ECLIPTIC_OF_DATE`, and `ITRF93` via binary Earth PCK) are unified in the SPICE frame subsystem of [`js/spice-reader.js`](js/spice-reader.js) (`pxform()`, `getEarthOrientationParams()`, `j2000ToFrames()`), while sidereal *ayanāṁśaḥ* conversion and all *jyotiṣam* calculations live in [`js/jyotisha-engine.js`](js/jyotisha-engine.js). With Julian centuries since J2000.0:

$$
T = \frac{\mathrm{ET}}{36525 \times 86400}
$$

### 3.1 IAU 1976 Precession (Lieske et al.)

$$
\begin{aligned}
\zeta_A &= 2306.2181'' T + 0.30188'' T^2 + 0.017998'' T^3 \\
z_A &= 2306.2181'' T + 1.09468'' T^2 + 0.018203'' T^3 \\
\theta_A &= 2004.3109'' T - 0.42665'' T^2 - 0.041833'' T^3
\end{aligned}
$$

$$
\vec{r}_{\mathrm{eq,mean}} = R_z(+z_A)\,R_y(-\theta_A)\,R_z(+\zeta_A)\,\vec{r}_{J2000}
$$

### 3.2 Obliquity & IAU 1980 Nutation

Mean obliquity of the ecliptic:

$$
\varepsilon_0(T) = 84381.448'' - 46.8150'' T - 0.00059'' T^2 + 0.001813'' T^3
$$

Principal nutation terms in longitude ($\Delta\psi$) and obliquity ($\Delta\varepsilon$) are evaluated from the fundamental Delaunay arguments ($\Omega, L, L', M, M'$; accurate to $< 0.1''$):

$$
\begin{aligned}
\Delta\psi &\approx (-17.1996'' - 0.01742'' T)\sin\Omega - 1.3187''\sin(2L) - 0.2274''\sin(2L') + \dots \\
\Delta\varepsilon &\approx (9.2025'' + 0.00089'' T)\cos\Omega + 0.5736''\cos(2L) + 0.0977''\cos(2L') + \dots
\end{aligned}
$$

Rotating $\vec{r} _ {\mathrm{eq,mean}}$ around $+X$ by $+\varepsilon _ 0$ yields the Mean Ecliptic of Date; rotating around $+Z$ by $+\Delta\psi$ yields **True Ecliptic of Date** $\vec{r} _ {\mathrm{ecl}} = (x _ e, y _ e, z _ e)$, giving Tropical (*sāyanam*) ecliptic longitude $\lambda _ {\mathrm{say}}$ and latitude $\beta$:

$$
\lambda_{\mathrm{say}} = \mathrm{atan2}(y_e, x_e) \bmod 360^\circ, \qquad \beta = \arcsin\!\left(\frac{z_e}{\lVert \vec{r}_{\mathrm{ecl}} \rVert}\right)
$$

### 3.3 *ayanāṁśaḥ* (Sidereal *nirayanam* Conversion)

General precession in longitude from J2000.0:

$$
p_A(T) = 5028.796195'' T + 1.1054348'' T^2 + 0.00007964'' T^3
$$

For **True Lahiri (*citrapakṣaḥ*)**, anchored to the Indian Calendar Reform Committee (1955) baseline of $23^\circ 15' 00''$ on 1956-03-21 00:00 TT (which precesses to Mean Lahiri $23^\circ 51' 40.0''$ at J2000.0):

$$
A_{\mathrm{Lahiri}}(T) = 23^\circ 51' 40.0'' + \frac{p_A(T) + \Delta\psi(T)}{3600}
$$

Sidereal (*nirayanam*) longitude for any body:

$$
\lambda_{\mathrm{nir}} = (\lambda_{\mathrm{say}} - A) \bmod 360^\circ
$$

For comparison against the moving Vernal Equinox:
- **Tropical (*sāyanam*):** $A = 0^\circ$

---

## 4. The Five Limbs of *pañcāṅgam* (पञ्चाङ्गम्)

Let $\lambda _ S$ and $\lambda _ M$ denote the apparent ecliptic longitudes of the Sun and Moon respectively (with superscript $\mathrm{nir}$ for sidereal and $\mathrm{say}$ for tropical).

### 4.1 *tithiḥ* (तिथिः)

$$
\Delta\lambda = (\lambda_M - \lambda_S) \bmod 360^\circ, \qquad k_{\mathrm{tithi}} = \left\lfloor \frac{\Delta\lambda}{12^\circ} \right\rfloor \in \{0, 1, \dots, 29\}
$$

- $0 \le k _ {\mathrm{tithi}} \le 14$: **śuklapakṣaḥ** (Waxing, *pratipadā* through *pūrṇimā*)
- $15 \le k _ {\mathrm{tithi}} \le 29$: **kṛṣṇapakṣaḥ** (Waning, *pratipadā* through *amāvāsyā*)
- ***ayanāṁśaḥ* Invariance:** Since $\lambda _ M^{\mathrm{nir}} - \lambda _ S^{\mathrm{nir}} = (\lambda _ M^{\mathrm{say}} - A) - (\lambda _ S^{\mathrm{say}} - A) = \lambda _ M^{\mathrm{say}} - \lambda _ S^{\mathrm{say}}$, *tithiḥ* is completely independent of *ayanāṁśaḥ*.

### 4.2 *karaṇam* (करणम् — Half-*tithiḥ*)

$$
k_{\mathrm{karana}} = \left\lfloor \frac{\Delta\lambda}{6^\circ} \right\rfloor \in \{0, 1, \dots, 59\}
$$

- **4 Fixed (*sthiram*) *karaṇāni*:** $k = 0$ (*kiṁstughnaḥ*), $k = 57$ (*śakuniḥ*), $k = 58$ (*catuṣpadaḥ*), $k = 59$ (*nāgaḥ*).
- **7 Movable (*caram*) *karaṇāni*:** For $1 \le k \le 56$, index $(k - 1) \bmod 7$ cycles 8 times through *bavaḥ*, *bālavaḥ*, *kaulavaḥ*, *taitilaḥ*, *garajaḥ*, *vaṇijaḥ*, *viṣṭiḥ (bhadrā)*.

### 4.3 *nakṣatram* (नक्षत्रम्) & *pādaḥ* (पादः)

Each *nakṣatram* spans $\Delta\theta _ N = 360^\circ / 27 = 13^\circ 20'$, divided into 4 *pādāḥ* of $360^\circ / 108 = 3^\circ 20'$:

$$
\begin{aligned}
k_{\mathrm{nak}} &= \left\lfloor \frac{\lambda_M^{\mathrm{nir}}}{360^\circ / 27} \right\rfloor \in \{0, \dots, 26\} \\
p_{\mathrm{pada}} &= \left\lfloor \frac{\lambda_M^{\mathrm{nir}} - k_{\mathrm{nak}} \cdot (360^\circ / 27)}{360^\circ / 108} \right\rfloor + 1 \in \{1, 2, 3, 4\}
\end{aligned}
$$

*rāśiḥ* (sidereal $30^\circ$ ecliptic sector): $k _ {\mathrm{rashi}} = \lfloor \lambda^{\mathrm{nir}} / 30^\circ \rfloor$ (indices 0–11).

### 4.4 *yogatārāḥ* (योगताराः) — Hipparcos Junction Stars & 3D Projection

All 27 traditional *yogatārāḥ* junction stars ([`js/jyotisha-engine.js`](js/jyotisha-engine.js)) and their classical Vedic *nakṣatram* companion star groups (97 unique stars in [`js/nakshatra-asterisms.js`](js/nakshatra-asterisms.js) — e.g., *kṛttikā*'s Pleiades, *rohiṇī*'s 5-star chariot V, *hastaḥ*'s 5-star Corvus palm, *mūlam*'s 9-star tail, *śravaṇaḥ*'s 3-star line, *dhaniṣṭhā*'s 5-star drum, with solitary jewel stars *ārdrā*, *citrā*, and *svātī* standing alone) use official **ESA Hipparcos Catalogue** data (cross-verified against `IV/27A/catalog`):

- **Astrometry & Proper Motions:** `HIP` identifiers, ICRS coordinates propagated from epoch J1991.25 to J2000.0 ($\alpha _ 0, \delta _ 0$), and proper motions ($\mu _ {\alpha\ast} = \mu _ \alpha \cos\delta _ 0$, $\mu _ \delta$ in $\mathrm{mas/yr}$) from the **Hipparcos New Reduction** (`I/311/hip2`, van Leeuwen 2007).
- **Photometry & Spectral Class:** Johnson visual magnitudes ($V$) and spectral classes (`O/B/A/F/G/K/M`) from the **ESA Hipparcos Main Catalogue** (`I/239/hip_main`, 1997).

For any selected epoch $\Delta t = \mathrm{ET} / (365.25 \times 86400)$ Julian years from J2000.0, each star's ICRS coordinates are linearly propagated by its proper motion:

$$
\begin{aligned}
\delta(t) &= \delta_0 + \frac{\mu_\delta\,\Delta t}{3.6 \times 10^6} \\
\alpha(t) &= \alpha_0 + \frac{\mu_{\alpha\ast}\,\Delta t}{3.6 \times 10^6 \cos\delta_0}
\end{aligned}
$$

forming the epoch-propagated ICRS direction unit vector:

$$
\hat{u}_{\mathrm{ICRS}}(t) = \begin{bmatrix}
\cos\delta(t)\cos\alpha(t) \\
\cos\delta(t)\sin\alpha(t) \\
\sin\delta(t)
\end{bmatrix}
$$

Applying the IAU 1976/1980 precession and nutation pipeline of Section 3 maps $\hat{u} _ {\mathrm{ICRS}}(t)$ to True Ecliptic of Date $\hat{u} _ {\mathrm{ecl}} = (u _ x, u _ y, u _ z)$ — completely independent of *ayanāṁśaḥ*, so switching *ayanāṁśaḥ* rotates the *rāśiḥ*/*nakṣatram* rings relative to fixed physical stars.

In the 3D planetarium ([`js/planetarium-scene.js`](js/planetarium-scene.js)), each star's geocentric direction ray is intersected with a vertical cylinder at the outer *nakṣatram* rim radius $R _ {\mathrm{nak,out}}$:

$$
h = \sqrt{u_x^2 + u_y^2}, \qquad (x,\; y,\; z)_{\mathrm{3D}} = R_{\mathrm{nak,out}}\!\left(\frac{u_x}{h},\; \frac{u_z}{h},\; -\frac{u_y}{h}\right)
$$

This preserves every star's exact 3D geocentric direction ray while ensuring every vertical drop-line lands directly on the outer *nakṣatram* rim at its true ecliptic longitude $\lambda _ {\mathrm{say}}$, with height $y = R _ {\mathrm{nak,out}}\tan\beta$ reflecting its true ecliptic latitude $\beta$. Because the 27 *nakṣatram* sectors divide the ecliptic into equal $13^\circ 20'$ mathematical arcs while physical stars are unevenly spaced, a few real stars fall outside their namesake sector — notably *svātī*'s **Arcturus** ($\alpha$ Boötis, `HIP 69673`, $180.38^\circ$ Lahiri sidereal, $+30.74^\circ$ latitude) projecting inside *citrā*'s arc beside Spica ($179.99^\circ$), and *jyeṣṭhā*'s **Antares** ($\alpha$ Scorpii, `HIP 80763`, $225.91^\circ$) lying $0.76^\circ$ inside *anurādhā*'s arc.

### 4.5 *yogaḥ* (योगः)

$$
\Sigma\lambda = \left(\lambda_S^{\mathrm{nir}} + \lambda_M^{\mathrm{nir}}\right) \bmod 360^\circ, \qquad k_{\mathrm{yoga}} = \left\lfloor \frac{\Sigma\lambda}{360^\circ / 27} \right\rfloor \in \{0, \dots, 26\}
$$

### 4.6 *vāsaraḥ* (वासरः), Local *sūryodayaḥ*, & *udaya-tithiḥ*

For observer geodetic latitude $\phi$ and longitude $\lambda _ {\mathrm{obs}}$, Greenwich Apparent Sidereal Time $\theta _ {\mathrm{GAST}}$ (IAU 1982 GMST + equation of the equinoxes $\Delta\psi\cos\varepsilon _ {\mathrm{true}}$), and apparent Sun Right Ascension $\alpha _ S$ and Declination $\delta _ S$:

$$
\begin{aligned}
H &= \theta_{\mathrm{GAST}} + \lambda_{\mathrm{obs}} - \alpha_S \\
\sin h_S &= \sin\phi\sin\delta_S + \cos\phi\cos\delta_S\cos H
\end{aligned}
$$

- **Local Sunrise (*sūryodayaḥ*) & Sunset (*sūryāstaḥ*):** Found via bracketed bisection on SPICE for $h _ S = -0.8333^\circ$ (accounting for standard solar semi-diameter $16'$ + atmospheric refraction $34'$).
- **Vedic *vāsaraḥ* Rule:** Let $d _ {\mathrm{civil}}$ (0–6) be the observer's IANA DST-aware local civil weekday. If $t < t _ {\mathrm{sunrise}}$, the active Vedic day belongs to the previous weekday:

$$
d_{\mathrm{vedic}} = \begin{cases}
(d_{\mathrm{civil}} + 6) \bmod 7, & t < t_{\mathrm{sunrise}} \\
d_{\mathrm{civil}}, & t \ge t_{\mathrm{sunrise}}
\end{cases}
$$

- ***udaya-tithiḥ*:** Evaluated at the active Vedic sunrise instant $t _ {\mathrm{udaya}}$ (today's sunrise if $t \ge t _ {\mathrm{sunrise}}$, or yesterday's sunrise if $t < t _ {\mathrm{sunrise}}$).
- **Exact Boundary Finding:** Start and end instants of the active *tithiḥ*, *nakṣatram*, and *yogaḥ* are solved directly via 18-iteration bisection on the SPICE ephemeris (to $< 1\ \mathrm{s}$ precision).

### 4.7 *cāndramāsaḥ* (चान्द्रमासः), *adhikamāsaḥ*, *saṁvatsaraḥ*, & *ayanam*

Let $t _ 0 < t < t _ 1$ be the immediately preceding and following exact *amāvāsyā* instants ($\Delta\lambda = 0^\circ$), found by SPICE bisection, and let $r _ 0 = \lfloor \lambda _ S^{\mathrm{nir}}(t _ 0) / 30^\circ \rfloor$ and $r _ 1 = \lfloor \lambda _ S^{\mathrm{nir}}(t _ 1) / 30^\circ \rfloor$ be the Sun's sidereal *rāśiḥ* indices ($0\text{–}11$, *meṣaḥ*–*mīnaḥ*) at those two new moons. The number of solar *saṅkrāntiḥ* crossings in the synodic month is $c = (r _ 1 - r _ 0 + 12) \bmod 12$:

- **Normal month ($c = 1$):** The *amāntaḥ* lunar month index is $m _ {\mathrm{am}} = r _ 1$ (*caitraḥ* $= 0$ through *phālgunaḥ* $= 11$). In the *pūrṇimāntaḥ* tradition, *kṛṣṇapakṣaḥ* ($k _ {\mathrm{tithi}} \ge 15$) advances to $(m _ {\mathrm{am}} + 1) \bmod 12$.
- **Intercalary leap month (*adhikamāsaḥ*, $c = 0$):** Both consecutive *amāvāsye* fall inside the same solar *rāśiḥ* (0 solar *saṅkrāntiḥ* crossings, e.g., May–June 2026 in *vṛṣabhaḥ*). The month takes the name of the upcoming month $m _ {\mathrm{am}} = (r _ 0 + 1) \bmod 12$ prefixed with *adhika-* (*adhika-jyeṣṭhaḥ*), spanning *amāvāsyā* to *amāvāsyā* identically in both *amāntaḥ* and *pūrṇimāntaḥ* traditions.
- **60-year *prabhavādi saṁvatsaraḥ*:** Indexed from the Śaka era year $Y _ {\mathrm{śaka}}$ (advancing at *caitra śukla pratipadā*, with Vikrama $Y _ {\mathrm{vikrama}} = Y _ {\mathrm{śaka}} + 135$) anchored to *prabhavaḥ* at $Y _ {\mathrm{śaka}} = 1909$:

$$
k_{\mathrm{samvatsara}} = (Y_{\mathrm{saka}} - 1909) \bmod 60 \in \{0, \dots, 59\}
$$

- **Tropical vs. Sidereal *ayanam*:** *uttarāyaṇam* holds when $\lambda _ S \in [270^\circ, 360^\circ) \cup [0^\circ, 90^\circ)$ and *dakṣiṇāyanam* when $\lambda _ S \in [90^\circ, 270^\circ)$. Evaluating this predicate on both tropical $\lambda _ S^{\mathrm{say}}$ and sidereal $\lambda _ S^{\mathrm{nir}}$ directly exposes the $\sim 24.2^\circ$ *ayanāṁśaḥ* gap between the tropical solstices (Dec 21 / Jun 21) and sidereal *makarasaṅkrāntiḥ* / *karkaṭasaṅkrāntiḥ* (Jan 14 / Jul 16).

### 4.8 Local Sky Dome (*khagoladarśanam*) & Rising *lagnam*

For observer geodetic latitude $\phi$ and east longitude $\lambda _ {\mathrm{obs}}$, the rotation from Earth-fixed `ITRF93` to local East–North–Up (`ENU`) is:

$$
R_{\mathrm{ITRF93}\to\mathrm{ENU}} = \begin{bmatrix}
-\sin\lambda_{\mathrm{obs}} & \cos\lambda_{\mathrm{obs}} & 0 \\
-\sin\phi\cos\lambda_{\mathrm{obs}} & -\sin\phi\sin\lambda_{\mathrm{obs}} & \cos\phi \\
\cos\phi\cos\lambda_{\mathrm{obs}} & \cos\phi\sin\lambda_{\mathrm{obs}} & \sin\phi
\end{bmatrix}
$$

Composing $R _ {\mathrm{J2000}\to\mathrm{ENU}} = R _ {\mathrm{ITRF93}\to\mathrm{ENU}} R _ {\mathrm{J2000}\to\mathrm{ITRF93}}$ and $R _ {\mathrm{Ecl}\to\mathrm{ENU}} = R _ {\mathrm{J2000}\to\mathrm{ENU}} R _ {\mathrm{J2000}\to\mathrm{Ecl}}^T$ maps any sky vector $\vec{u} _ {\mathrm{ENU}} = (E, N, U)$ directly to local altitude $h = \arcsin(U)$ and azimuth $A = \mathrm{atan2}(E, N) \bmod 360^\circ$. The rising eastern-horizon intersection of the ecliptic (***lagnam***, where $U(\lambda) = R _ {20}\cos\lambda + R _ {21}\sin\lambda = 0$ and $E(\lambda) > 0$) is solved analytically as:

$$
\lambda_{\mathrm{lagna}}^{\mathrm{say}} = \mathrm{atan2}(-R_{20},\; R_{21}) \quad (+180^\circ\ \text{if } E < 0), \qquad \lambda_{\mathrm{lagna}}^{\mathrm{nir}} = \left(\lambda_{\mathrm{lagna}}^{\mathrm{say}} - A\right) \bmod 360^\circ
$$

---

## 5. *rāhuḥ* (☊) & *ketuḥ* (☋) — Lunar Orbital Nodes

### 5.1 True (Osculating) Nodes (*sphuṭaḥ rāhuḥ / ketuḥ*)

From the geocentric geometric (`NONE`) lunar state $(\vec{r} _ M, \vec{v} _ M)$ rotated into True Ecliptic of Date, the Moon's instantaneous specific orbital angular momentum is:

$$
\vec{h}_M = \vec{r}_M \times \vec{v}_M, \qquad \hat{h}_M = \frac{\vec{h}_M}{\lVert \vec{h}_M \rVert}
$$

The North Ecliptic Pole is $\hat{z} = (0, 0, 1)$. The **Ascending Node (True *rāhuḥ* ☊)** — where the Moon crosses from south to north of the ecliptic — and **Descending Node (True *ketuḥ* ☋)** are:

$$
\vec{n} = \hat{z} \times \hat{h}_M = (-h_{M,y},\; h_{M,x},\; 0), \qquad \hat{n}_{\mathrm{rahu}} = \frac{\vec{n}}{\lVert \vec{n} \rVert}, \qquad \hat{n}_{\mathrm{ketu}} = -\hat{n}_{\mathrm{rahu}}
$$

Instantaneous lunar orbital inclination relative to the ecliptic (oscillating between $4.99^\circ$ and $5.30^\circ$):

$$
i = \arccos(h_{M,z}) \approx 5.145^\circ
$$

### 5.2 Mean Node (*madhyamaḥ rāhuḥ*)

$$
\Omega_{\mathrm{mean}}(T) = \left(125.04452^\circ - 1934.136261^\circ T + 0.0020708^\circ T^2 + \frac{T^3}{450000}\right) \bmod 360^\circ
$$

Regressing retrograde at $-19.3414^\circ/\mathrm{yr}$ (one full $360^\circ$ revolution every **18.61 tropical years**).

---

## 6. WGS-84 Topocentric Parallax (*lambanam* & *natiḥ*)

For local solar eclipse visibility (and optional topocentric *pañcāṅgam* mode), the observer's surface position on the WGS-84 ellipsoid ($a = 6378.137\ \mathrm{km}$, $f = 1/298.257223563$, $e^2 = 2f - f^2$) is:

$$
N(\phi) = \frac{a}{\sqrt{1 - e^2 \sin^2\phi}}
$$

$$
\vec{r}_{\mathrm{ECEF}} = \begin{bmatrix}
N\cos\phi\cos\lambda_{\mathrm{obs}} \\
N\cos\phi\sin\lambda_{\mathrm{obs}} \\
N(1 - e^2)\sin\phi
\end{bmatrix}
$$

When the epoch lies within the loaded binary Earth PCK (`earth_latest_high_prec.bpc`) coverage window, $\vec{r} _ {\mathrm{ECEF}}$ (`ITRF93`) is transformed to `J2000` via $R _ {\mathrm{J2000}\to\mathrm{ITRF93}}^T\,\vec{r} _ {\mathrm{ECEF}}$ (incorporating measured `UT1 − UTC` and polar motion) before rotating to True Ecliptic of Date; outside PCK coverage, rotating $\vec{r} _ {\mathrm{ECEF}}$ by $+\theta _ {\mathrm{GAST}}$ around $+Z$ into True Equatorial of Date and by $+\varepsilon _ {\mathrm{true}}$ around $+X$ into True Ecliptic of Date gives $\vec{r} _ {\mathrm{obs,ecl}}$. The topocentric vector to a body is:

$$
\vec{r}_{\mathrm{topo}} = \vec{r}_{\mathrm{geo}} - \vec{r}_{\mathrm{obs,ecl}}
$$

Because Earth's radius subtends up to $\arcsin(a / r _ M) \approx 0.95^\circ$ to $1.02^\circ$ at lunar distance, topocentric parallax shifts the Moon's apparent sky position by up to $\sim 1^\circ$ depending on observer location — essential for distinguishing local solar eclipse totality (e.g., Austin, TX on 2024-04-08) from non-visibility elsewhere on Earth.

---

## 7. Independent Verification Suites

Three reproducible verification suites live under [`tests/`](tests/) to validate the SPICE ephemeris reader, the end-to-end *pañcāṅgam* & sunrise pipeline, and the 27 Hipparcos *yogatārāḥ* star calculations.

### 7.1 Layer 1 — Pure-JS SPICE Reader vs. Official NASA CSPICE N0067

- **Reference Generator:** [`tests/gen_cspice_ref.c`](tests/gen_cspice_ref.c) (with [`tests/dynamic_frames.tf`](tests/dynamic_frames.tf)) links directly against official NASA `cspice.a` (N0067) to dump ground-truth `str2et_c`, `spkezr_c`, `pxform_c("J2000", "ITRF93")`, dynamic IAU 1976/1980 `TRUE_EQUATOR_AND_EQUINOX_OF_DATE` frames, and WGS-84 `georec_c` / Ujjain solar altitudes into [`tests/cspice_reference.json`](tests/cspice_reference.json) across 7 epochs (1975–2027).
- **Browser Test Runner:** `http://127.0.0.1:8090/tests/verify-spice.html` ([`tests/verify-spice.html`](tests/verify-spice.html)) compares [`js/spice-reader.js`](js/spice-reader.js) and [`js/jyotisha-engine.js`](js/jyotisha-engine.js) against `cspice_reference.json`:

| Quantity (7 Epochs, 1975–2027) | Max Discrepancy vs. CSPICE N0067 | Status |
|---|---|---|
| Time Conversion ($\lvert\Delta\mathrm{ET}\rvert$) | $3.11 \times 10^{-11}\ \mathrm{s}$ | PASS |
| Moon Geometric Position (`J2000`) | $9.57 \times 10^{-11}\ \mathrm{km}$ ($\sim 0.1\ \mu\mathrm{m}$) | PASS |
| Sun Geometric Position (`J2000`) | $3.09 \times 10^{-8}\ \mathrm{km}$ ($\sim 31\ \mu\mathrm{m}$) | PASS |
| Moon Apparent Direction | $0.00435''$ ($< 5\ \mathrm{mas}$) | PASS |
| Sun Apparent Direction | $0.00435''$ ($< 5\ \mathrm{mas}$) | PASS |
| 5 Classical Planets Apparent Direction (`LT+S`) | $< 0.005''$ ($< 5\ \mathrm{mas}$) | PASS |
| Binary Earth PCK (`J2000 → ITRF93`, 6 covered epochs 1975–2026) | $\max\lvert\Delta M\rvert \le 2.80 \times 10^{-15}$ (machine precision) | PASS |
| Mean Ecliptic of Date (`IAU 1976` precession + $\varepsilon _ 0$) | $\max\lvert\Delta M\rvert < 10^{-12}$ | PASS |
| Ujjain Solar Altitude (`ITRF93`, 6 covered epochs 1975–2026) | $< 0.005''$ | PASS |
| True Equator of Date (`IAU 1976/1980` precession + nutation) | $\le 0.030''$ | PASS |

### 7.2 Layer 2 — End-to-End *pañcāṅgam* & Sunrise vs. Published Drik Panchang & TimeAndDate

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
| 2026-01-14 New Delhi | *makarasaṅkrāntiḥ* ($\lambda _ S^{\mathrm{nir}} = 270^\circ$) | 15:13 IST | 15:12:59 IST | $-0.02\ \mathrm{min}$ |
| 2024-04-08 Ujjain | Sunrise / Sunset | 06:12 / 18:44 IST | 06:12 / 18:45 IST | $+0.41 / +1.15\ \mathrm{min}$ |

*(Sub-minute to ~1.5-minute differences in rounded published transition times reflect differences in minute truncation/rounding and minor geocentric vs. topocentric/nutation conventions across pañcāṅgam publishers; e.g., exact NASA geocentric conjunction on 2024-04-08 was `18:20:49 UTC` = `23:50:49 IST` and exact Full Moon on 2025-03-14 was `06:54:40 UTC` = `12:24:40 IST`.)*

### 7.3 Layer 3 — Hipparcos *yogatārāḥ* Astrometry, Proper Motion, Background Starfield, & 3D Projection

- **Browser Test Runner:** `http://127.0.0.1:8090/tests/verify-stars.html` ([`tests/verify-stars.html`](tests/verify-stars.html)) validates `NAKSHATRAS`, `NAKSHATRA_ASTERISMS`, `HIPPARCOS_STARS`, `computeYogataraEcliptic()`, and `projectEclipticToRim()` across 24 automated checks (`24/24 PASS`):
  - **Catalog & asterism integrity:** All 27 *yogatārāḥ* entries, 27 classical *nakṣatram* star groups (97 unique Hipparcos stars), and 5,041 naked-eye background stars ($V \le 6.0$ from `I/239/hip_main`) present with valid `HIP` IDs, bounded ICRS coordinates, finite proper motions, and realistic `B−V` chromaticity.
  - ***citrapakṣaḥ* anchor:** Spica (`HIP 65474`) Lahiri sidereal longitude within `< 2'` of $180^\circ 00'$ at 1956-03-21 (ICRC baseline), J2000.0, and 2026.
  - **J2000 ecliptic benchmarks:** 6 landmark stars (Aldebaran, Regulus, Spica, Arcturus, Antares, Altair) matching reference J2000 mean ecliptic $(\lambda, \beta)$ to `< 0.25''`.
  - **Proper motion (+100 yr):** Arcturus, Altair, and Pollux matching Hipparcos `I/311/hip2` proper-motion shifts to `< 0.01''`.
  - **Precession vs. sidereal stability (2000 → 2050):** Spica tropical longitude advances by $+0.70^\circ$ while Lahiri sidereal longitude stays stationary to within proper motion (`< 0.01°`).
  - **3D cylindrical rim projection & starfield frame alignment:** All 27 drop-lines land on $R _ {\mathrm{nak,out}} = 7.82$ preserving geocentric rays to `< 10⁻¹²`, and the `pxform('J2000', 'TRUE_ECLIPTIC_OF_DATE')`-rotated background sky aligns with *yogatārā* Spica to `< 1'`.
