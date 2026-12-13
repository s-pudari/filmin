package film;

import java.util.*;
import org.springframework.stereotype.Service;
import static film.Store.*;

@Service
class Network {
    final Store s;
    Network(Store store){s=store;}

    long perform(String action,long u,Input b){
        long now=System.currentTimeMillis();
        if(action.equals("post")) {
            Long original=b.text("original",18).isEmpty()?null:Long.valueOf(b.text("original",18));
            Long space=b.text("space",18).isEmpty()?null:Long.valueOf(b.text("space",18));
            if(space!=null){
                var page=s.get("spaces",space);
                if("Studio".equals(page.get("kind"))) owner(page,u);
                else require(s.exists("links where kind='join' and author=? and target=?",u,space),"Join first.");
            }
            if(original!=null) s.get("posts",original);
            long id=s.add("insert into posts(author,body,media,original,spaceid,created) values(?,?,?,?,?,?)",
                    u,original==null?b.need("body",4000):b.text("body",4000),b.url("media"),original,space,now);
            if(original!=null) s.notify(u,(long)s.get("posts",original).get("author"),"reposted your update","post/"+id);
            return id;
        }
        if(action.equals("space")) {
            String kind=b.need("kind",20);
            require(Set.of("Group","Event","Studio").contains(kind),"Choose a community type.");
            long id=s.add("insert into spaces(author,kind,title,body,dayofevent,link) values(?,?,?,?,?,?)",
                    u,kind,b.need("title",100),b.need("body",2400),kind.equals("Event")?b.date("dayofevent"):"",b.url("link"));
            s.db.update("insert into links values(?,?,'join')",u,id);
            return id;
        }
        if(action.equals("read")){
            s.db.update("update notices set seen=true where recipient=?",u);
            return u;
        }
        long t=b.id();
        switch(action){
            case "comment" -> {
                var post=s.get("posts",t);
                s.add("insert into replies(author,postid,body,created) values(?,?,?,?)",u,t,b.need("body",1000),now);
                s.notify(u,(long)post.get("author"),"commented on your post","post/"+t);
            }
            case "editPost","deletePost" -> {
                owner(s.get("posts",t),u);
                if(action.equals("editPost")) s.db.update("update posts set body=? where id=?",b.need("body",4000),t);
                else {
                    s.db.update("update posts set original=null where original=?",t);
                    s.db.update("delete from replies where postid=?",t);
                    s.db.update("delete from links where target=? and kind in ('like','bookmark')",t);
                    s.db.update("delete from posts where id=?",t);
                }
            }
            case "like","bookmark","follow","endorse","saveJob","join" -> {
                String table=switch(action){
                    case "saveJob" -> "jobs";
                    case "follow","endorse" -> "members";
                    case "join" -> "spaces";
                    default -> "posts";
                };
                var item=s.get(table,t);
                require(!table.equals("members")||u!=t,"Choose another member.");
                if(s.db.update("delete from links where author=? and target=? and kind=?",u,t,action)==0) {
                    s.db.update("insert into links values(?,?,?)",u,t,action);
                    if(action.equals("like"))s.notify(u,(long)item.get("author"),"liked your post","post/"+t);
                    if(table.equals("members"))s.notify(u,t,action.equals("follow")?"followed you":"endorsed your profile","person/"+u);
                }
            }
            case "invite","accept","remove","message","seen" -> {
                require(u!=t,"Choose another member.");
                require(s.get("members",t).get("secret")!=null,"Demo profiles cannot receive invitations or messages.");
                long low=Math.min(u,t),high=Math.max(u,t);
                switch(action) {
                    case "invite" -> {
                        s.db.update("insert into connections(lowid,highid,sender) values(?,?,?)",low,high,u);
                        s.notify(u,t,"wants to connect","network");
                    }
                    case "accept" -> {
                        require(s.db.update("update connections set accepted=true where lowid=? and highid=? and sender=? and accepted=false",low,high,t)==1,"No pending invitation.");
                        s.notify(u,t,"accepted your invitation","person/"+u);
                    }
                    case "remove" -> s.db.update("delete from connections where lowid=? and highid=?",low,high);
                    case "seen" -> s.db.update("update messages set seen=true where author=? and recipient=?",t,u);
                    case "message" -> {
                        require(s.exists("connections where lowid=? and highid=? and accepted=true",low,high),"Connect before messaging.");
                        s.add("insert into messages(author,recipient,body,created) values(?,?,?,?)",u,t,b.need("body",3000),now);
                    }
                }
            }
            default -> throw new Problem(404,"Unknown action.");
        }
        return t;
    }
}
