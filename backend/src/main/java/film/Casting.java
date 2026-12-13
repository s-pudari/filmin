package film;

import java.util.*;
import org.springframework.stereotype.Service;
import static film.Store.*;

@Service
class Casting {
    final Store s;
    Casting(Store store){s=store;}

    long perform(String action,long u,Input b) {
        if(action.equals("job")) {
            String category=b.need("category",60);
            int image=Integer.parseInt(b.need("image",1));
            require(image>=0 && image<6,"Select a cover.");
            Object[] fields={b.need("title",100),b.need("role",100),category,b.need("city",100),
                    b.need("pay",100),b.date("deadline"),b.need("body",4000),image,u};
            if(b.text("id",18).isEmpty()) {
                return s.add("insert into jobs(title,role,category,city,pay,deadline,body,image,author) values(?,?,?,?,?,?,?,?,?)",fields);
            }
            owner(s.get("jobs",b.id()),u);
            fields[8]=b.id();
            s.db.update("update jobs set title=?,role=?,category=?,city=?,pay=?,deadline=?,body=?,image=? where id=?",fields);
            return b.id();
        }
        long id=b.id();
        if(action.equals("decision")){
            var a=s.get("applications",id);
            long job=(long)a.get("jobid");
            owner(s.get("jobs",job),u);
            String next=b.need("status",15),current=(String)a.get("status");
            require(current.equals("Submitted")&&next.equals("Shortlisted") ||
                current.equals("Shortlisted")&&Set.of("Accepted","Rejected").contains(next),"Invalid decision.");
            require(s.db.update("update applications set status=? where id=? and status=?",next,id,current)==1,"Decision changed. Refresh.");
            s.notify(u,(long)a.get("author"),"updated your application to "+next,"applications");
            return id;
        }
        var jobs=s.rows("select * from jobs where id=? for update",id);
        require(!jobs.isEmpty(),"Listing unavailable.");
        var j=jobs.getFirst();
        if(action.equals("close")){
            owner(j,u);
            s.db.update("update jobs set closed=not closed where id=?",id);
        }else{
            long author=(long)j.get("author");
            require(author!=u,"You posted this role.");
            require(!(boolean)j.get("closed") && j.get("deadline").toString().compareTo(today().toString())>=0,"Applications closed.");
            s.add("insert into applications(jobid,author,body,reel,created) values(?,?,?,?,?)",
                    id,u,b.need("body",2000),b.url("reel"),System.currentTimeMillis());
            s.notify(u,author,"applied for "+j.get("role"),"job/"+id);
        }
        return id;
    }
}
