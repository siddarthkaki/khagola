/**
 * Generates tests/cspice_reference.json using official NASA NAIF CSPICE (N0067)
 * to independently validate js/spice-reader.js against cspice.a.
 *
 * Build & run (adjust MICE/CSPICE path to your local NAIF toolkit install):
 *   gcc tests/gen_cspice_ref.c -I/path/to/mice/include /path/to/mice/lib/cspice.a -lm -o /tmp/gen_cspice_ref
 *   /tmp/gen_cspice_ref > tests/cspice_reference.json
 */

#include <stdio.h>
#include "SpiceUsr.h"

static void dump_epoch(const char *utc, int is_last) {
    SpiceDouble et;
    SpiceDouble st_m_none[6], lt_m_none;
    SpiceDouble st_m_lts[6],  lt_m_lts;
    SpiceDouble st_s_none[6], lt_s_none;
    SpiceDouble st_s_lts[6],  lt_s_lts;

    str2et_c(utc, &et);
    spkezr_c("MOON", et, "J2000", "NONE", "EARTH", st_m_none, &lt_m_none);
    spkezr_c("MOON", et, "J2000", "LT+S", "EARTH", st_m_lts,  &lt_m_lts);
    spkezr_c("SUN",  et, "J2000", "NONE", "EARTH", st_s_none, &lt_s_none);
    spkezr_c("SUN",  et, "J2000", "LT+S", "EARTH", st_s_lts,  &lt_s_lts);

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
    printf("    \"sun_lt\": %.10f\n", lt_s_lts);
    printf("  }%s\n", is_last ? "" : ",");
}

int main(void) {
    furnsh_c("kernels/de432s.bsp");
    furnsh_c("kernels/latest_leapseconds.tls");

    const char *epochs[] = {
        "1975-06-15T12:00:00",
        "2000-01-01T12:00:00",
        "2024-04-08T18:18:00",
        "2024-04-08T19:17:53",
        "2025-03-14T06:58:00",
        "2026-03-20T14:46:00",
        "2027-08-02T10:06:40"
    };
    int n = (int)(sizeof(epochs) / sizeof(epochs[0]));
    printf("[\n");
    for (int i = 0; i < n; i++) {
        dump_epoch(epochs[i], i == n - 1);
    }
    printf("]\n");
    return 0;
}
