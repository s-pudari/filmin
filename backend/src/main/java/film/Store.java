package film;

import java.net.URI;
import java.sql.PreparedStatement;
import java.sql.Statement;
import java.time.*;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.stereotype.Service;
import org.springframework.web.bind.annotation.*;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.ResponseEntity;

@Service
class Store {
    final JdbcTemplate db;
    Store(JdbcTemplate db) { this.db=db; }

    long add(String sql,Object... args) {
        var key=new GeneratedKeyHolder();
        db.update(c -> {
            PreparedStatement s=c.prepareStatement(sql,Statement.RETURN_GENERATED_KEYS);
            for(int i=0;i<args.length;i++) s.setObject(i+1,args[i]);
            return s;
        },key);
        return key.getKey().longValue();
    }

    List<Map<String,Object>> rows(String sql,Object... args) { return db.queryForList(sql,args); }

    Map<String,Object> get(String table,long id) {
        var found=rows("select * from "+table+" where id=?",id);
        if(found.isEmpty()) throw new Problem(404,"This item is unavailable.");
        return found.getFirst();
    }
    boolean exists(String condition,Object... args) {
        return db.queryForObject("select exists(select 1 from "+condition+")",Boolean.class,args);
    }
    void notify(long from,long to,String text,String page) {
        if(from!=to) db.update("insert into notices(author,recipient,body,route,created) values(?,?,?,?,?)",
                from,to,text,page,System.currentTimeMillis());
    }
    static LocalDate today() {return LocalDate.now(ZoneId.of("Asia/Kolkata"));}
    static void require(boolean allowed,String message) {
        if(!allowed) throw new Problem(400,message);
    }
    static void owner(Map<String,Object> row,long user) {
        if(!row.get("author").equals(user)) throw new Problem(403,"Only the creator can do that.");
    }
}

record Input(Map<String,String> fields) {
    String text(String key,int size) {
        String value=Objects.toString(fields.get(key),"").strip();
        Store.require(value.length()<=size,"Shorten "+key+" to "+size+" characters.");
        return value;
    }
    String need(String key,int size) {
        String value=text(key,size);
        Store.require(!value.isBlank(),"Please enter "+key+".");
        return value;
    }
    String url(String key) {
        String value=text(key,600);
        if(value.isEmpty()) return value;
        URI uri=URI.create(value);
        Store.require("https".equalsIgnoreCase(uri.getScheme()) && uri.getHost()!=null && uri.getUserInfo()==null,
                "Enter an HTTPS link.");
        return value;
    }
    long id() {return Long.parseLong(need("id",18));}
    String date(String key) {
        String date=need(key,10);
        Store.require(!LocalDate.parse(date).isBefore(Store.today()),"Choose today or later.");
        return date;
    }
    boolean flag(String key) {return Boolean.parseBoolean(fields.get(key));}
}

class Problem extends RuntimeException {
    final int status;
    Problem(int status,String message){ super(message); this.status=status; }
}

@RestControllerAdvice
class Errors {
    @ExceptionHandler(Problem.class)
    ResponseEntity<?> problem(Problem ex) {
        return ResponseEntity.status(ex.status).body(Map.of("error",ex.getMessage()));
    }
    @ExceptionHandler(DuplicateKeyException.class)
    ResponseEntity<?> duplicate() { return problem(new Problem(409,"This already exists.")); }
    @ExceptionHandler({IllegalArgumentException.class,DateTimeException.class})
    ResponseEntity<?> invalid() { return problem(new Problem(400,"Check the date, number or link.")); }
}
