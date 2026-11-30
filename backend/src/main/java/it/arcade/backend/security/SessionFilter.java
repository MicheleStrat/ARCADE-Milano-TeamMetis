package it.arcade.backend.security;

import it.arcade.backend.error.ProblemWriter;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataAccessException;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.transaction.TransactionException;
import org.springframework.web.filter.OncePerRequestFilter;

/** Dopo la verifica della firma controlla che la sessione del token sia ancora attiva. */
public class SessionFilter extends OncePerRequestFilter {

    private static final Logger log = LoggerFactory.getLogger(SessionFilter.class);

    private final SessionService sessions;
    private final ProblemWriter problems;

    public SessionFilter(SessionService sessions, ProblemWriter problems) {
        this.sessions = sessions;
        this.problems = problems;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication instanceof JwtAuthenticationToken token) {
            boolean active;
            try {
                active = sessions.touch(token.getToken());
            } catch (DataAccessException | TransactionException e) {
                // Nel dubbio non si accetta.
                log.error("Impossibile verificare la sessione", e);
                SecurityContextHolder.clearContext();
                problems.write(response, HttpStatus.SERVICE_UNAVAILABLE, "SESSION_CHECK_UNAVAILABLE",
                        "Verifica della sessione non disponibile", null);
                return;
            }
            if (!active) {
                SecurityContextHolder.clearContext();
                response.setHeader(HttpHeaders.WWW_AUTHENTICATE, "Bearer");
                problems.write(response, HttpStatus.UNAUTHORIZED, "UNAUTHENTICATED",
                        "Token mancante o non valido", null);
                return;
            }
        }
        chain.doFilter(request, response);
    }
}
