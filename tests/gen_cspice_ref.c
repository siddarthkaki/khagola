// Copyright 2026 Siddarth Kaki
// SPDX-License-Identifier: Apache-2.0

/**
 * Generates tests/cspice_reference.json using official NASA NAIF CSPICE (N0067)
 * to independently validate js/spice-reader.js (SPK + Binary Earth PCK) and
 * js/jyotisha-engine.js (IAU 1976/1980 precession/nutation + WGS-84 ITRF93 topocentric)
 * directly against cspice.a on the local machine.
 *
 * Build & run from the repository root (adjust CSPICE path to your local NAIF toolkit):
 *   gcc tests/gen_cspice_ref.c -I/path/to/cspice/include /path/to/cspice/lib/cspice.a -lm -o /tmp/gen_cspice_ref
 *   /tmp/gen_cspice_ref > tests/cspice_reference.json
 */

#include <stdio.h>
#include <math.h>
#include "SpiceUsr.h"

static void print_mat(const char *name, SpiceDouble m[3][3], int comma) {
    printf("    \"%s\": [\n", name);
    for (int i = 0; i < 3; i++) {
        printf("      [%.15f, %.15f, %.15f]%s\n", m[i][0], m[i][1], m[i][2], i < 2 ? "," : "");
    }
    printf("    ]%s\n", comma ? "," : "");
}

static void dump_epoch(const char *utc, int has_pck, int is_last) {
    SpiceDouble et;
    SpiceDouble st_m_none[6], lt_m_none;
    SpiceDouble st_m_lts[6],  lt_m_lts;
    SpiceDouble st_s_none[6], lt_s_none;
    SpiceDouble st_s_lts[6],  lt_s_lts;
    SpiceDouble st_mer[6], st_ven[6], st_mar[6], st_jup[6], st_sat[6], lt_p;
    SpiceDouble m_true_eq[3][3], m_mean_ecl[3][3], m_itrf[3][3];
    SpiceDouble sun_teq[3], moon_teq[3];

    str2et_c(utc, &et);
    spkezr_c("MOON", et, "J2000", "NONE", "EARTH", st_m_none, &lt_m_none);
    spkezr_c("MOON", et, "J2000", "LT+S", "EARTH", st_m_lts,  &lt_m_lts);
    spkezr_c("SUN",  et, "J2000", "NONE", "EARTH", st_s_none, &lt_s_none);
    spkezr_c("SUN",  et, "J2000", "LT+S", "EARTH", st_s_lts,  &lt_s_lts);
    spkezr_c("MERCURY", et, "J2000", "LT+S", "EARTH", st_mer, &lt_p);
    spkezr_c("VENUS",   et, "J2000", "LT+S", "EARTH", st_ven, &lt_p);
    spkezr_c("MARS BARYCENTER",    et, "J2000", "LT+S", "EARTH", st_mar, &lt_p);
    spkezr_c("JUPITER BARYCENTER", et, "J2000", "LT+S", "EARTH", st_jup, &lt_p);
    spkezr_c("SATURN BARYCENTER",  et, "J2000", "LT+S", "EARTH", st_sat, &lt_p);

    pxform_c("J2000", "KHAGOLA_TRUE_EQ",  et, m_true_eq);
    pxform_c("J2000", "KHAGOLA_MEAN_ECL", et, m_mean_ecl);
    mxv_c(m_true_eq, st_s_lts, sun_teq);
    mxv_c(m_true_eq, st_m_lts, moon_teq);

    printf("  {\n");
    printf("    \"utc\": \"%s\",\n", utc);
    printf("    \"et\": %.10f,\n", et);
    printf("    \"moon_none\": [%.10f, %.10f, %.10f, %.12f, %.12f, %.12f],\n",
           st_m_none[0], st_m_none[1], st_m_none[2], st_m_none[3], st_m_none[4], st_m_none[5]);
    printf("    \"moon_lts\":  [%.10f, %.10f, %.10f, %.12f, %.12f, %.12f],\n",
           st_m_lts[0], st_m_lts[1], st_m_lts[2], st_m_lts[3], st_m_lts[4], st_m_lts[5]);
    printf("    \"sun_none\":  [%.10f, %.10f, %.10f, %.12f, %.12f, %.12f],\n",
           st_s_none[0], st_s_none[1], st_s_none[2], st_s_none[3], st_s_none[4], st_s_none[5]);
    printf("    \"sun_lts\":   [%.10f, %.10f, %.10f, %.12f, %.12f, %.12f],\n",
           st_s_lts[0], st_s_lts[1], st_s_lts[2], st_s_lts[3], st_s_lts[4], st_s_lts[5]);
    printf("    \"moon_lt\": %.10f,\n", lt_m_lts);
    printf("    \"sun_lt\": %.10f,\n", lt_s_lts);
    printf("    \"mercury_lts\": [%.10f, %.10f, %.10f],\n", st_mer[0], st_mer[1], st_mer[2]);
    printf("    \"venus_lts\":   [%.10f, %.10f, %.10f],\n", st_ven[0], st_ven[1], st_ven[2]);
    printf("    \"mars_lts\":    [%.10f, %.10f, %.10f],\n", st_mar[0], st_mar[1], st_mar[2]);
    printf("    \"jupiter_lts\": [%.10f, %.10f, %.10f],\n", st_jup[0], st_jup[1], st_jup[2]);
    printf("    \"saturn_lts\":  [%.10f, %.10f, %.10f],\n", st_sat[0], st_sat[1], st_sat[2]);
    printf("    \"sun_true_eq_lts\":  [%.10f, %.10f, %.10f],\n", sun_teq[0], sun_teq[1], sun_teq[2]);
    printf("    \"moon_true_eq_lts\": [%.10f, %.10f, %.10f],\n", moon_teq[0], moon_teq[1], moon_teq[2]);
    print_mat("j2000_to_true_eq",  m_true_eq,  1);
    print_mat("j2000_to_mean_ecl", m_mean_ecl, 1);

    if (has_pck) {
        pxform_c("J2000", "ITRF93", et, m_itrf);
        SpiceDouble sun_itrf[3], u_sun[3], r_obs[3], r_obs_j2000[3];
        SpiceDouble phi = 23.1765 * rpd_c();
        SpiceDouble lam = 75.7885 * rpd_c();
        mxv_c(m_itrf, st_s_lts, sun_itrf);
        vhat_c(sun_itrf, u_sun);
        SpiceDouble z_obs[3] = { cos(phi) * cos(lam), cos(phi) * sin(lam), sin(phi) };
        SpiceDouble alt_deg = asin(vdot_c(z_obs, u_sun)) * dpr_c();
        georec_c(lam, phi, 0.0, 6378.137, 1.0 / 298.257223563, r_obs);
        mtxv_c(m_itrf, r_obs, r_obs_j2000);

        print_mat("j2000_to_itrf93", m_itrf, 1);
        printf("    \"ujjain_obs_j2000\": [%.10f, %.10f, %.10f],\n", r_obs_j2000[0], r_obs_j2000[1], r_obs_j2000[2]);
        printf("    \"ujjain_sun_alt_deg\": %.10f\n", alt_deg);
    } else {
        printf("    \"j2000_to_itrf93\": null,\n");
        printf("    \"ujjain_obs_j2000\": null,\n");
        printf("    \"ujjain_sun_alt_deg\": null\n");
    }
    printf("  }%s\n", is_last ? "" : ",");
}

int main(void) {
    furnsh_c("kernels/de432s.bsp");
    furnsh_c("kernels/latest_leapseconds.tls");
    /* Load historical 1962-2026 PCK first so latest 2000-2027 high-prec overrides on overlap */
    furnsh_c("kernels/earth_620120_260806.bpc");
    furnsh_c("kernels/earth_latest_high_prec.bpc");
    furnsh_c("tests/dynamic_frames.tf");

    const char *epochs[] = {
        "1975-06-15T12:00:00",
        "2000-01-01T12:00:00",
        "2024-04-08T18:18:00",
        "2024-04-08T19:17:53",
        "2025-03-14T06:58:00",
        "2026-03-20T14:46:00",
        "2027-08-02T10:06:40"
    };
    int has_pck[] = { 1, 1, 1, 1, 1, 1, 0 };
    int n = (int)(sizeof(epochs) / sizeof(epochs[0]));
    printf("[\n");
    for (int i = 0; i < n; i++) {
        dump_epoch(epochs[i], has_pck[i], i == n - 1);
    }
    printf("]\n");
    return 0;
}
