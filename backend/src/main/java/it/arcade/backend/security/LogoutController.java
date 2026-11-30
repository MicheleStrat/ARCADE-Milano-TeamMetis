package it.arcade.backend.security;

import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class LogoutController {

    private final SessionService sessions;

    public LogoutController(SessionService sessions) {
        this.sessions = sessions;
    }

    /** Chiude tutte le sessioni dell'utente del token. Non legge parametri ne' corpo. */
    @PostMapping("/auth/logout")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void logout(@AuthenticationPrincipal Jwt jwt) {
        sessions.revokeAll(jwt.getSubject());
    }
}
