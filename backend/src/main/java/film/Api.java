package film;

import java.nio.charset.StandardCharsets;
import java.util.*;
import jakarta.servlet.http.*;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import static film.Store.*;

@RestController
@RequestMapping("/api")
class Api {
    private final Store store;
    private final Network network;
    private final Casting casting;
    private final BCryptPasswordEncoder encoder=new BCryptPasswordEncoder(11);
    private final String dummy=encoder.encode(UUID.randomUUID().toString());
    private final Map<String,ArrayDeque<Long>> attempts=new HashMap<>();

    Api(Store store,Network network,Casting casting) {
        this.store=store; this.network=network; this.casting=casting;
    }

    private synchronized void throttle(String address) {
        long now=System.currentTimeMillis();
        attempts.values().removeIf(q->q.isEmpty()||q.getLast()<now-60000);
        var recent=attempts.computeIfAbsent(address,k->new ArrayDeque<>());
        recent.removeIf(t->t<now-60000);
        if(recent.size()>=15) throw new Problem(429,"Try again in one minute.");
        recent.add(now);
    }

    private long user(HttpServletRequest request) {
        var session=request.getSession(false);
        return session!=null && session.getAttribute("uid") instanceof Long uid ? uid : 0;
    }

    @PostMapping("/auth/{action}")
    Map<String,Object> auth(@PathVariable String action,@RequestBody Map<String,String> data,HttpServletRequest request) {
        if(action.equals("logout")) {
            if(request.getSession(false)!=null) request.getSession(false).invalidate();
            return Map.of("uid",0);
        }
        throttle(request.getRemoteAddr());
        var b=new Input(data);
        String email=b.need("email",254).toLowerCase(Locale.ROOT);
        require(email.matches("[^@\\s]+@[^@\\s]+\\.[^@\\s]+"),"Enter a valid email.");
        String pass=Objects.toString(data.get("password"),"");
        require(pass.length()>=8 && !pass.isBlank() && pass.getBytes(StandardCharsets.UTF_8).length<=72,
                "Use at least 8 characters and at most 72 bytes.");
        long uid;
        if(action.equals("register")) {
            uid=store.add("insert into members(email,secret,name,role) values(?,?,?,?)",
                email,encoder.encode(pass),b.need("name",90),b.need("role",100));
        } else {
            require(action.equals("login"),"Unknown action.");
            var found=store.rows("select id,secret from members where email=? and secret is not null",email);
            if(!encoder.matches(pass,found.isEmpty()?dummy:(String)found.getFirst().get("secret"))||found.isEmpty())
                throw new Problem(401,"Check your email and password.");
            uid=(long)found.getFirst().get("id");
        }
        if(request.getSession(false)!=null) request.getSession(false).invalidate();
        request.getSession(true).setAttribute("uid",uid);
        return Map.of("uid",uid);
    }

    @GetMapping("/state")
    Map<String,Object> state(HttpServletRequest req) {
        long uid=user(req);
        Map<String,Object> state=new HashMap<>();
        state.put("uid",uid);
        state.put("today",today());
        state.put("people",store.rows("select id,name,role,city,bio,skills,portfolio,experience,education,available,photo,secret is null as sample from members order by id desc"));
        state.put("posts",store.rows("select * from posts order by id desc"));
        state.put("comments",store.rows("select * from replies order by id"));
        state.put("spaces",store.rows("select * from spaces order by id desc"));
        state.put("links",store.rows("select * from links where kind not in ('bookmark','saveJob') or author=?",uid));
        state.put("jobs",store.rows("select * from jobs order by id desc"));
        state.put("connections",store.rows("select * from connections where lowid=? or highid=?",uid,uid));
        state.put("messages",store.rows("select * from messages where author=? or recipient=? order by id",uid,uid));
        state.put("notifications",store.rows("select * from notices where recipient=? order by id desc limit 100",uid));
        state.put("applications",store.rows("""
          select a.*,m.email from applications a join members m on a.author=m.id join jobs j on j.id=a.jobid
          where a.author=? or j.author=? order by a.id desc""",uid,uid));
        return state;
    }

    @Transactional
    @PostMapping("/{action}")
    Map<String,Long> mutate(@PathVariable String action,@RequestBody Map<String,String> data,HttpServletRequest req) {
        long uid=user(req);
        if(uid==0) throw new Problem(401,"Please sign in.");
        Input b=new Input(data);
        long id=switch(action) {
            case "profile" -> {
                store.db.update("""
                   update members set name=?,role=?,city=?,bio=?,skills=?,experience=?,education=?,portfolio=?,available=?
                   where id=?""",b.need("name",90),b.need("role",100),b.text("city",100),b.text("bio",1600),
                   b.text("skills",500),b.text("experience",1600),b.text("education",500),b.url("portfolio"),b.flag("available"),uid);
                yield uid;
            }
            case "job","close","apply","decision" -> casting.perform(action,uid,b);
            default -> network.perform(action,uid,b);
        };
        return Map.of("id",id);
    }
}
