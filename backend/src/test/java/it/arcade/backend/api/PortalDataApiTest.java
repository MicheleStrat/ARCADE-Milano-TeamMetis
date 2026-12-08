package it.arcade.backend.api;

import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import it.arcade.backend.security.Role;
import it.arcade.backend.support.ApiTest;
import it.arcade.backend.support.Fixtures;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;
import org.springframework.test.web.servlet.ResultActions;

class PortalDataApiTest extends ApiTest {

    private static final List<String> PATHS =
            List.of("/portal/me/contracts", "/portal/me/visits", "/portal/me/kpi");

    private ResultActions as(String code, String path) throws Exception {
        return mvc.perform(get(path).header(HttpHeaders.AUTHORIZATION, bearer(exhibitorId(code), Role.EXHIBITOR)))
                .andExpect(status().isOk());
    }

    @Test
    void i_contratti_sono_solo_i_propri_con_stand_e_pagamenti() throws Exception {
        as("ESP911", "/portal/me/contracts")
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].contractNumber").value("T2025-911"))
                .andExpect(jsonPath("$[0].editionYear").value(2025))
                .andExpect(jsonPath("$[0].status").value("SIGNED"))
                .andExpect(jsonPath("$[0].signedOn").value("2025-09-01"))
                .andExpect(jsonPath("$[0].discountPct").value(0.1))
                .andExpect(jsonPath("$[0].netAmount").value(1800.0))
                .andExpect(jsonPath("$[0].isRenewal").value(false))
                .andExpect(jsonPath("$[0].stands").value("P3-Z91"))
                .andExpect(jsonPath("$[0].depositPaidOn").value("2025-09-10"))
                .andExpect(jsonPath("$[0].balanceDueOn").value("2025-11-19"))
                .andExpect(jsonPath("$[0].balancePaidOn").value(nullValue()))
                .andExpect(jsonPath("$[1].contractNumber").value("T2024-911"));
        as("ESP912", "/portal/me/contracts")
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].contractNumber").value("T2025-912"));
    }

    @Test
    void le_visite_sono_solo_dei_propri_stand() throws Exception {
        as("ESP911", "/portal/me/visits")
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].standCode").value("P3-Z91"))
                .andExpect(jsonPath("$[0].visitDate").value("2025-12-19"))
                .andExpect(jsonPath("$[0].visitHour").value(10))
                .andExpect(jsonPath("$[0].visits").value(5))
                .andExpect(jsonPath("$[1].visits").value(7));
        as("ESP912", "/portal/me/visits")
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].visits").value(99));
    }

    @Test
    void le_visite_si_filtrano_per_edizione() throws Exception {
        as("ESP911", "/portal/me/visits?editionId=" + Fixtures.edition(2025))
                .andExpect(jsonPath("$.length()").value(2));
        as("ESP911", "/portal/me/visits?editionId=" + Fixtures.edition(2024))
                .andExpect(jsonPath("$.length()").value(0));
        as("ESP911", "/portal/me/visits?editionId=999999")
                .andExpect(jsonPath("$.length()").value(0));
    }

    @Test
    void i_risultati_hanno_null_dove_il_dato_manca() throws Exception {
        as("ESP911", "/portal/me/kpi")
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].editionYear").value(2024))
                .andExpect(jsonPath("$[0].visits").value(nullValue()))
                .andExpect(jsonPath("$[0].prevYear").value(nullValue()))
                .andExpect(jsonPath("$[1].editionYear").value(2025))
                .andExpect(jsonPath("$[1].contractedNet").value(1800.0))
                .andExpect(jsonPath("$[1].sqm").value(16.0))
                .andExpect(jsonPath("$[1].visits").value(12))
                .andExpect(jsonPath("$[1].visitsPerSqm").value(0.75))
                .andExpect(jsonPath("$[1].prevYear").value(2024))
                .andExpect(jsonPath("$[1].contractedNetDeltaPct").value(80.0))
                .andExpect(jsonPath("$[1].visitsDeltaPct").value(nullValue()))
                .andExpect(jsonPath("$[1].revenuePerSqm").value(nullValue()));
    }

    @Test
    void senza_dati_le_liste_sono_vuote() throws Exception {
        for (String path : PATHS) {
            as("ESP913", path).andExpect(jsonPath("$.length()").value(0));
        }
    }

    @Test
    void senza_exhibitor_id_nel_token_risponde_404() throws Exception {
        for (String path : PATHS) {
            mvc.perform(get(path).header(HttpHeaders.AUTHORIZATION, bearer(null, Role.EXHIBITOR)))
                    .andExpect(status().isNotFound())
                    .andExpect(jsonPath("$.code").value("PORTAL_PROFILE_NOT_FOUND"));
        }
    }

    @Test
    void lo_staff_e_chi_non_ha_token_non_entrano() throws Exception {
        for (String path : PATHS) {
            mvc.perform(get(path).header(HttpHeaders.AUTHORIZATION, bearer(null, Role.ADMIN)))
                    .andExpect(status().isForbidden());
            mvc.perform(get(path)).andExpect(status().isUnauthorized());
        }
    }
}
