package it.arcade.backend.site;

import java.util.Optional;
import org.springframework.jdbc.core.simple.JdbcClient;

/** L'edizione in vendita sul sito: la prima SALES_OPEN con un listino pubblicato. */
record SaleEdition(int editionId, int year) {

    static Optional<SaleEdition> find(JdbcClient jdbc) {
        return jdbc.sql("""
                        SELECT e.edition_id, e.year
                          FROM core.edition e
                          JOIN core.price_list pl ON pl.edition_id = e.edition_id AND pl.status = 'PUBLISHED'
                         WHERE e.status = 'SALES_OPEN'
                         ORDER BY e.year
                         LIMIT 1""")
                .query((rs, n) -> new SaleEdition(rs.getInt("edition_id"), rs.getInt("year")))
                .optional();
    }
}
