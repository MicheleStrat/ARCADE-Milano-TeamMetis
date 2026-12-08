package it.arcade.backend.api;

import com.fasterxml.jackson.annotation.JsonProperty;
import it.arcade.backend.db.DbRole;
import it.arcade.backend.db.ScopedDb;
import it.arcade.backend.error.ApiException;
import it.arcade.backend.security.CurrentUser;
import java.math.BigDecimal;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.LocalDate;
import java.util.List;
import java.util.function.Function;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Dati del portale. Le viste portal.* filtrano da sole sull'espositore della sessione
 * (core.current_exhibitor_id()), che viene SOLO dal token: nessun parametro del client lo cambia.
 */
@RestController
public class PortalDataController {

    public record PortalContract(int contractId, String contractNumber, int editionYear, String status,
                                 LocalDate signedOn, BigDecimal listAmount, BigDecimal discountPct,
                                 BigDecimal netAmount, @JsonProperty("isRenewal") boolean isRenewal, String stands,
                                 LocalDate depositDueOn, LocalDate depositPaidOn,
                                 LocalDate balanceDueOn, LocalDate balancePaidOn) {}

    public record PortalVisit(int editionYear, String standCode, LocalDate visitDate, int visitHour, int visits) {}

    public record PortalKpi(int editionYear, Integer contracts, BigDecimal contractedNet, BigDecimal sqm,
                            BigDecimal revenuePerSqm, Long visits, BigDecimal visitsPerSqm,
                            Integer leadsCollected, Integer leadsQualified, BigDecimal contractValuePerVisit,
                            Integer prevYear, BigDecimal contractedNetDeltaPct, BigDecimal visitsDeltaPct) {}

    private final ScopedDb db;

    public PortalDataController(ScopedDb db) {
        this.db = db;
    }

    @GetMapping("/portal/me/contracts")
    public List<PortalContract> contracts(@AuthenticationPrincipal Jwt jwt) {
        return forExhibitor(jwt, jdbc -> jdbc.sql("""
                        SELECT contract_id, contract_number, edition_year, status, signed_on, list_amount,
                               discount_pct, net_amount, is_renewal, stands, deposit_due_on, deposit_paid_on,
                               balance_due_on, balance_paid_on
                          FROM portal.v_my_contracts
                         ORDER BY edition_year DESC, contract_id""")
                .query((rs, n) -> new PortalContract(rs.getInt("contract_id"), rs.getString("contract_number"),
                        rs.getInt("edition_year"), rs.getString("status"), date(rs, "signed_on"),
                        rs.getBigDecimal("list_amount"), rs.getBigDecimal("discount_pct"),
                        rs.getBigDecimal("net_amount"), rs.getBoolean("is_renewal"), rs.getString("stands"),
                        date(rs, "deposit_due_on"), date(rs, "deposit_paid_on"),
                        date(rs, "balance_due_on"), date(rs, "balance_paid_on")))
                .list());
    }

    @GetMapping("/portal/me/visits")
    public List<PortalVisit> visits(@AuthenticationPrincipal Jwt jwt,
                                    @RequestParam(required = false) Integer editionId) {
        String filter = editionId == null ? ""
                : " WHERE edition_year = (SELECT year FROM core.edition WHERE edition_id = :edition)";
        return forExhibitor(jwt, jdbc -> {
            var statement = jdbc.sql("SELECT edition_year, stand_code, visit_date, visit_hour, visits "
                    + "FROM portal.v_my_visits_hourly" + filter
                    + " ORDER BY edition_year, stand_code, visit_date, visit_hour");
            if (editionId != null) {
                statement = statement.param("edition", editionId);
            }
            return statement.query((rs, n) -> new PortalVisit(rs.getInt("edition_year"), rs.getString("stand_code"),
                    date(rs, "visit_date"), rs.getInt("visit_hour"), rs.getInt("visits"))).list();
        });
    }

    @GetMapping("/portal/me/kpi")
    public List<PortalKpi> kpi(@AuthenticationPrincipal Jwt jwt) {
        return forExhibitor(jwt, jdbc -> jdbc.sql("""
                        SELECT edition_year, contracts, contracted_net, sqm, revenue_per_sqm, visits,
                               visits_per_sqm, leads_collected, leads_qualified, contract_value_per_visit,
                               prev_year, contracted_net_delta_pct, visits_delta_pct
                          FROM portal.v_my_kpi
                         ORDER BY edition_year""")
                .query((rs, n) -> new PortalKpi(rs.getInt("edition_year"), integer(rs, "contracts"),
                        rs.getBigDecimal("contracted_net"), rs.getBigDecimal("sqm"),
                        rs.getBigDecimal("revenue_per_sqm"), longValue(rs, "visits"),
                        rs.getBigDecimal("visits_per_sqm"), integer(rs, "leads_collected"),
                        integer(rs, "leads_qualified"), rs.getBigDecimal("contract_value_per_visit"),
                        integer(rs, "prev_year"), rs.getBigDecimal("contracted_net_delta_pct"),
                        rs.getBigDecimal("visits_delta_pct")))
                .list());
    }

    /** Sempre il ruolo PORTAL, anche se il token ha pure un ruolo staff. */
    private <T> List<T> forExhibitor(Jwt jwt, Function<JdbcClient, List<T>> query) {
        Integer exhibitorId = CurrentUser.from(jwt).exhibitorId();
        if (exhibitorId == null) {
            throw ApiException.notFound("PORTAL_PROFILE_NOT_FOUND", "Profilo espositore non trovato");
        }
        return db.read(DbRole.PORTAL, exhibitorId, query);
    }

    private static LocalDate date(ResultSet rs, String column) throws SQLException {
        return rs.getObject(column, LocalDate.class);
    }

    private static Integer integer(ResultSet rs, String column) throws SQLException {
        int value = rs.getInt(column);
        return rs.wasNull() ? null : value;
    }

    private static Long longValue(ResultSet rs, String column) throws SQLException {
        long value = rs.getLong(column);
        return rs.wasNull() ? null : value;
    }
}
