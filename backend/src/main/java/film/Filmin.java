package film;

import java.io.IOException;
import java.util.*;
import jakarta.servlet.*;
import jakarta.servlet.http.*;
import org.springframework.boot.*;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.context.annotation.Bean;
import org.springframework.web.filter.OncePerRequestFilter;

@SpringBootApplication
public class Filmin {
    public static void main(String[] args) {
        SpringApplication.run(Filmin.class, args);
    }

    @Bean
    OncePerRequestFilter sameOrigin() {
        return new OncePerRequestFilter() {
            protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res, FilterChain chain)
                    throws IOException, ServletException {
                res.setHeader("X-Content-Type-Options", "nosniff");
                res.setHeader("Referrer-Policy", "no-referrer");
                res.setHeader("Content-Security-Policy", "default-src 'self'; font-src 'self' data:; img-src 'self' https: data:; style-src 'self' 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
                if (req.getRequestURI().contains("/api/")) res.setHeader("Cache-Control", "no-store");
                if (!Set.of("GET","HEAD").contains(req.getMethod()) &&
                    (!"1".equals(req.getHeader("X-Filmin")) || "cross-site".equals(req.getHeader("Sec-Fetch-Site")))) {
                    res.sendError(403);
                    return;
                }
                chain.doFilter(req,res);
            }
        };
    }
}
