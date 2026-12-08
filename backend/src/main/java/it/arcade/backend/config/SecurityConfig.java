package it.arcade.backend.config;

import it.arcade.backend.error.ProblemWriter;
import it.arcade.backend.security.JwtService;
import it.arcade.backend.security.SessionFilter;
import it.arcade.backend.security.SessionService;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationConverter;
import org.springframework.security.oauth2.server.resource.authentication.JwtGrantedAuthoritiesConverter;
import org.springframework.security.oauth2.server.resource.web.authentication.BearerTokenAuthenticationFilter;
import org.springframework.security.web.AuthenticationEntryPoint;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.access.AccessDeniedHandler;

@Configuration
@EnableWebSecurity
public class SecurityConfig {

    @Bean
    JwtDecoder jwtDecoder(JwtService jwtService) {
        return jwtService.decoder();
    }

    @Bean
    SecurityFilterChain filterChain(HttpSecurity http, ProblemWriter problems, SessionService sessions)
            throws Exception {
        AuthenticationEntryPoint unauthenticated = (request, response, ex) -> {
            response.setHeader(HttpHeaders.WWW_AUTHENTICATE, "Bearer");
            problems.write(response, HttpStatus.UNAUTHORIZED, "UNAUTHENTICATED", "Token mancante o non valido", null);
        };
        AccessDeniedHandler forbidden = (request, response, ex) ->
                problems.write(response, HttpStatus.FORBIDDEN, "FORBIDDEN", "Ruolo non autorizzato", null);

        JwtGrantedAuthoritiesConverter authorities = new JwtGrantedAuthoritiesConverter();
        authorities.setAuthoritiesClaimName("roles");
        authorities.setAuthorityPrefix("ROLE_");
        JwtAuthenticationConverter converter = new JwtAuthenticationConverter();
        converter.setJwtGrantedAuthoritiesConverter(authorities);

        http
                .csrf(AbstractHttpConfigurer::disable)
                .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .authorizeHttpRequests(a -> a
                        .requestMatchers("/health", "/dev/token").permitAll()
                        .requestMatchers(HttpMethod.GET, "/public/stands").permitAll()
                        .requestMatchers(HttpMethod.POST, "/public/stand-requests").permitAll()
                        .requestMatchers("/me").authenticated()
                        .requestMatchers(HttpMethod.POST, "/auth/logout").authenticated()
                        .requestMatchers("/editions").hasAnyRole("ADMIN", "COMMERCIAL", "OPS", "EXHIBITOR")
                        .requestMatchers("/portal/me").hasRole("EXHIBITOR")
                        .requestMatchers(HttpMethod.GET, "/portal/me/contracts", "/portal/me/visits",
                                "/portal/me/kpi").hasRole("EXHIBITOR")
                        .requestMatchers(HttpMethod.POST, "/quotes", "/quotes/*/send", "/quotes/*/confirm",
                                "/quotes/*/contract").hasAnyRole("ADMIN", "COMMERCIAL")
                        .requestMatchers(HttpMethod.GET, "/quotes/*").hasAnyRole("ADMIN", "COMMERCIAL")
                        .requestMatchers(HttpMethod.GET, "/contracts/*").hasAnyRole("ADMIN", "COMMERCIAL", "OPS")
                        .anyRequest().denyAll())
                .exceptionHandling(e -> e
                        .authenticationEntryPoint(unauthenticated)
                        .accessDeniedHandler(forbidden))
                .oauth2ResourceServer(o -> o
                        .jwt(j -> j.jwtAuthenticationConverter(converter))
                        .authenticationEntryPoint(unauthenticated)
                        .accessDeniedHandler(forbidden))
                .addFilterAfter(new SessionFilter(sessions, problems), BearerTokenAuthenticationFilter.class);
        return http.build();
    }
}
